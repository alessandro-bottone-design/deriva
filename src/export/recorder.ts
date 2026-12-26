// rec 4k: un fotogramma alla volta dentro un mp4 (webcodecs + mediabunny).
import type { StreamTargetChunk } from 'mediabunny'
import { MAX_SECONDS } from '../engine/types'

export interface Recorder {
  /** cattura subito il canvas. si risolve quando c'è posto per il fotogramma dopo */
  add(): Promise<void>
  /** chiude il file. chiamarlo due volte dà lo stesso file */
  stop(): Promise<Blob>
  cancel(): Promise<void>
  readonly seconds: number
}

/** high 5.2: il livello che arriva a 4k60, letto da quicktime, instagram, premiere e after effects */
const CODEC = 'avc1.640034'
/** secondi tra due fotogrammi chiave: abbastanza fitti per montare */
const KEY_EVERY = 2
/** bit al secondo, in media, nelle scene più difficili. quelle a grandi campiture pesano molto meno */
const MAX_RATE = 90e6
/** quantizzatore: più basso, più fedele */
const BEST = 26
const WORST = 44
/** usati solo dove il browser non lascia scegliere il quantizzatore */
const PLAIN_RATES = [90e6, 60e6, 35e6, 20e6]

/** da chiamare senza costi per decidere se mostrare "rec" */
export const canRecord = (): boolean => typeof VideoEncoder === 'function' && typeof VideoFrame === 'function'

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/**
 * qualità costante, che scende solo se la scena supera MAX_RATE.
 * i fotogrammi chiave sono molto più fini degli altri: con il controllo automatico del browser
 * perdono dettaglio e la trama "batte" a ogni chiave.
 */
function createQuality(fps: number) {
  const sent: { qp: number; key: boolean }[] = []
  const total = MAX_RATE / 8 / fps
  let cost = 0 // byte medi di un fotogramma, riportati al quantizzatore BEST
  let keyShare = 0 // byte della chiave spalmati sui fotogrammi che la seguono

  return {
    next(n: number): number {
      const budget = Math.max(total - keyShare, total / 2)
      const qp = clamp(Math.round(BEST + 9 * Math.log2(Math.max(cost, 1) / budget)), BEST, WORST)
      const key = n % (KEY_EVERY * fps) === 0
      sent.push({ qp, key })
      return key ? qp - 12 : qp
    },
    /** i pacchetti escono nello stesso ordine in cui sono entrati */
    seen(bytes: number): void {
      const frame = sent.shift()
      if (!frame) return
      if (frame.key) keyShare = bytes / (KEY_EVERY * fps)
      else cost += (bytes * 2 ** ((frame.qp - BEST) / 9) - cost) * 0.04
    },
  }
}

function explain(cause: unknown): Error {
  const full = cause instanceof DOMException && cause.name === 'QuotaExceededError'
  return new Error(full ? 'spazio su disco finito' : 'la registrazione si è interrotta', { cause })
}

export async function createRecorder(canvas: HTMLCanvasElement, fps: number): Promise<Recorder> {
  if (!canRecord()) throw new Error('per registrare serve chrome o edge')
  const { CanvasSource, Mp4OutputFormat, Output, Quality, StreamTarget, canEncodeVideo } = await import('mediabunny')

  const encoding = { fullCodecString: CODEC, latencyMode: 'quality' } as const
  const size = { width: canvas.width, height: canvas.height, frameRate: fps }
  const qualities = [new Quality({ quantizer: BEST }), ...PLAIN_RATES.map((bitrate) => new Quality({ bitrate }))]
  let quality: InstanceType<typeof Quality> | undefined
  for (const q of qualities) {
    if (!(await canEncodeVideo('avc', { ...encoding, ...size, quality: q }))) continue
    quality = q
    break
  }
  if (!quality) throw new Error('questo computer non registra in 4k')

  const constant = quality === qualities[0] ? createQuality(fps) : null
  const scratch = await openScratch()
  const output = new Output({
    // l'indice sta in testa al file, in uno spazio lasciato libero: parte subito anche in rete
    format: new Mp4OutputFormat({ fastStart: 'reserve' }),
    target: new StreamTarget(scratch.writable, { chunked: true }),
  })
  const source = new CanvasSource(canvas, {
    ...encoding,
    codec: 'avc',
    quality,
    keyFrameInterval: KEY_EVERY,
    onEncodedPacket: (packet) => constant?.seen(packet.byteLength),
  })
  output.addVideoTrack(source, { frameRate: fps, maximumPacketCount: (MAX_SECONDS + 1) * fps })

  const discard = async () => {
    await output.cancel().catch(() => {})
    await scratch.remove()
  }
  try {
    await output.start()
  } catch (err) {
    await discard()
    throw explain(err)
  }

  let frames = 0
  let failure: Error | null = null
  let closing: Promise<Blob> | null = null
  let canceled: Promise<void> | null = null

  const finish = async (): Promise<Blob> => {
    try {
      if (failure) throw failure
      if (!frames) throw new Error('nessun fotogramma registrato')
      await output.finalize().catch((err) => {
        throw explain(err)
      })
      return await scratch.read()
    } catch (err) {
      await discard()
      throw err
    }
  }

  return {
    get seconds() {
      return frames / fps
    },
    async add() {
      if (failure) throw failure
      if (closing || canceled) throw new Error('la registrazione è già chiusa')
      const n = frames++
      try {
        await source.add(n / fps, 1 / fps, constant ? { avc: { quantizer: constant.next(n) } } : undefined)
      } catch (err) {
        if (canceled) return
        failure ??= explain(err)
        throw failure
      }
    },
    stop() {
      if (canceled) return Promise.reject(new Error('registrazione annullata'))
      return (closing ??= finish())
    },
    async cancel() {
      if (closing) await closing.catch(() => {})
      else await (canceled ??= discard())
    },
  }
}

// ---- file provvisorio: su disco, nello spazio privato del sito, oppure in memoria ----

interface Scratch {
  writable: WritableStream<StreamTargetChunk>
  /** da chiamare a scrittura finita */
  read(): Promise<Blob>
  remove(): Promise<void>
}

const FOLDER = 'rec'
const FILE = 'video.mp4'
/** il file resta su disco finché il browser non ha finito di copiarlo in download */
const KEEP = 2 * 60_000
/** sotto questo spazio libero non si prova nemmeno a scrivere su disco */
const ROOM = 1e9

/** ogni registrazione ha la sua cartella, che si chiama come l'ora di inizio */
const drop = (folder: FileSystemDirectoryHandle, name: string) => folder.removeEntry(name, { recursive: true }).catch(() => {})

/** cancella ciò che resta delle registrazioni vecchie o di una scheda chiusa a metà */
async function sweepScratch(): Promise<void> {
  try {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER)
    const { entries } = folder as unknown as { entries(): AsyncIterable<[string, FileSystemDirectoryHandle]> } // manca nei tipi
    for await (const [name, dir] of entries.call(folder)) {
      // l'età si conta dalla fine: una registrazione lenta appena chiusa potrebbe essere ancora in copia
      const file = await dir.getFileHandle(FILE).then((f) => f.getFile()).catch(() => null)
      // quelle in corso in un'altra scheda sono bloccate dal browser: drop() non ci riesce, ed è giusto così
      if (Date.now() - (file?.lastModified ?? 0) > KEEP) await drop(folder, name)
    }
  } catch {
    // cartella mai creata, o browser senza spazio privato
  }
}

async function openDisk(): Promise<Scratch | null> {
  try {
    await sweepScratch()
    const { quota = 0, usage = 0 } = await navigator.storage.estimate()
    if (quota - usage < ROOM) return null
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER, { create: true })
    const name = String(Date.now())
    const file = await (await folder.getDirectoryHandle(name, { create: true })).getFileHandle(FILE, { create: true })
    return {
      writable: await file.createWritable(),
      read: async () => {
        setTimeout(() => void drop(folder, name), KEEP)
        return file.getFile()
      },
      remove: () => drop(folder, name),
    }
  } catch {
    return null
  }
}

/** un blob che cresce: i pezzi già scritti si riusano senza copiarli */
function openMemory(): Scratch {
  let blob = new Blob([], { type: 'video/mp4' })
  return {
    writable: new WritableStream<StreamTargetChunk>({
      write({ data, position }) {
        blob = new Blob([blob.slice(0, position), data, blob.slice(position + data.byteLength)], { type: 'video/mp4' })
      },
    }),
    read: async () => blob,
    remove: async () => {
      blob = new Blob()
    },
  }
}

const openScratch = async (): Promise<Scratch> => (await openDisk()) ?? openMemory()

if (canRecord()) void sweepScratch()
