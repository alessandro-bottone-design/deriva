// lo studio: p5 possiede canvas e ciclo di disegno, il resto passa da qui.
import p5 from 'p5'
import { download, safeName } from '../export/download'
import { recordMp4 } from '../export/mp4'
import { SCENES } from '../scenes'
import { loadSource, type Source } from '../sources'
import { compose } from './compose'
import { Painter } from './atlas'
import { loadFonts } from './fonts'
import { FORMATS, snapCell } from './formats'
import { Grid } from './grid'
import { Lru } from './lru'
import { clamp, frac, makeNoise } from './noise'
import { clearMasks } from './textmask'
import type { ExportJob, FormatId, ProjectState, SceneConfig, SceneId, SourceInfo, Studio } from './types'
import { normalizeWords } from './words'

type DirectoryPicker = (opts: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>

const finite = (v: number, fallback: number) => (Number.isFinite(v) ? v : fallback)

/** rete di sicurezza: valori fuori scala non devono rompere il disegno */
function safeConf(c: SceneConfig): SceneConfig {
  return {
    ...c,
    cell: snapCell(c.cell),
    duration: clamp(finite(c.duration, 8), 1, 60),
    speed: Math.round(clamp(finite(c.speed, 1), 1, 4)),
    seed: Math.round(clamp(finite(c.seed, 0), 0, 99999)),
  }
}

export async function createStudio(host: HTMLElement, initial: ProjectState): Promise<Studio> {
  await loadFonts()

  let state = structuredClone(initial)
  let words = normalizeWords(state.words)
  let source: Source | null = null
  let t = 0
  let playing = true
  let dirty = true
  let destroyed = false
  let loadId = 0
  let exporting: AbortController | null = null
  let painting: Promise<void> | null = null
  let last = performance.now()
  const ticks = new Set<(t: number, playing: boolean) => void>()
  const errors = new Set<(message: string) => void>()

  const trash: Source[] = []
  const painter = new Painter()
  const grids = new Lru<string, Grid>(8)
  const noises = new Lru<number, ReturnType<typeof makeNoise>>(16)

  let canvas!: HTMLCanvasElement
  let ctx!: CanvasRenderingContext2D
  let sketch!: p5

  function resize(format: FormatId) {
    const { w, h } = FORMATS[format]
    if (canvas.width !== w || canvas.height !== h) sketch.resizeCanvas(w, h, true)
    // p5 scrive le dimensioni in px: si rimette l'adattamento al contenitore
    Object.assign(canvas.style, { width: '100%', height: '100%', objectFit: 'contain', display: 'block' })
  }

  /** disegna il fotogramma u (0..1) di un pezzo in un formato */
  async function frame(u: number, s: ProjectState, list: string[], scene: SceneId, format: FormatId, src: Source | null) {
    const conf = safeConf(s.scenes[scene])
    if (scene === 'solid' && src?.kind === 'video') await src.seek(frac(u * conf.speed))
    if (destroyed) return
    const grid = grids.get(`${format}:${conf.cell}`, () => new Grid(format, conf.cell))
    compose(grid, scene, conf, u, list, noises.get(conf.seed, () => makeNoise(conf.seed)), src)
    resize(format)
    painter.draw(ctx, grid)
  }

  /** un file sostituito si libera solo quando nessuno lo sta più usando */
  function retire(old: Source | null) {
    if (!old) return
    if (exporting) trash.push(old)
    else void (painting ?? Promise.resolve()).then(() => old.dispose())
  }

  const report = (err: unknown) => {
    console.error(err)
    const message = err instanceof Error ? err.message : String(err)
    errors.forEach((cb) => cb(message))
  }

  function tick() {
    const now = performance.now()
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (destroyed || exporting || painting || !(playing || dirty)) return
    if (playing) t = frac(t + dt / safeConf(state.scenes[state.scene]).duration)
    dirty = false
    const at = t
    painting = frame(at, state, words, state.scene, state.format, source)
      .then(() => ticks.forEach((cb) => cb(at, playing)))
      .catch((err) => {
        playing = false
        report(err)
        ticks.forEach((cb) => cb(at, playing))
      })
      .finally(() => {
        painting = null
      })
  }

  p5.disableFriendlyErrors = true
  await new Promise<void>((resolve) => {
    sketch = new p5((p) => {
      p.setup = () => {
        p.pixelDensity(1)
        const { w, h } = FORMATS[state.format]
        const renderer = p.createCanvas(w, h) as unknown as { elt: HTMLCanvasElement }
        canvas = renderer.elt
        ctx = canvas.getContext('2d')!
        p.frameRate(60)
        resolve()
      }
      p.draw = tick
    }, host)
  })
  resize(state.format)

  const fileName = (scene: SceneId, format: FormatId, ext: string) => {
    const i = SCENES.findIndex((s) => s.id === scene)
    const { w, h } = FORMATS[format]
    return `${String(i + 1).padStart(2, '0')}-${safeName(SCENES[i].name)}-${w}x${h}.${ext}`
  }

  async function runExport(
    jobs: ExportJob[],
    signal: AbortSignal,
    onProgress: (ratio: number, fileName: string) => void,
  ): Promise<'done' | 'cancelled'> {
    // tutto ciò che serve è fotografato adesso: le modifiche durante l'export non contano
    const snapshot = structuredClone(state)
    const list = words
    const src = source

    // la finestra di scelta va aperta subito, finché vale il clic dell'utente
    let dir: FileSystemDirectoryHandle | null = null
    const picker = (window as unknown as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker
    if (jobs.length > 1 && picker) {
      try {
        dir = await picker.call(window, { mode: 'readwrite' })
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
        // cartella non disponibile: si scaricano i file uno per uno
        console.warn(err)
      }
    }
    await painting

    for (let i = 0; i < jobs.length; i++) {
      if (signal.aborted) return 'cancelled'
      const { scene, format } = jobs[i]
      const name = fileName(scene, format, 'mp4')
      resize(format)
      const blob = await recordMp4({
        canvas,
        duration: safeConf(snapshot.scenes[scene]).duration,
        fps: snapshot.fps === 60 ? 60 : 30,
        renderFrame: (u) => frame(u, snapshot, list, scene, format, src),
        signal,
        onProgress: (k) => onProgress((i + k) / jobs.length, name),
      })
      if (!blob) return 'cancelled'
      if (dir) {
        const writer = await (await dir.getFileHandle(name, { create: true })).createWritable()
        await writer.write(blob)
        await writer.close()
      } else download(blob, name)
    }
    return 'done'
  }

  return {
    setState(next) {
      if (next.scene !== state.scene) t = 0
      if (next.words !== state.words) {
        words = normalizeWords(next.words)
        clearMasks()
      }
      state = structuredClone(next)
      dirty = true
    },
    play() {
      playing = true
      dirty = true
    },
    pause() {
      playing = false
      dirty = true
    },
    seek(u) {
      playing = false
      t = clamp(finite(u, 0), 0, 0.999999)
      dirty = true
    },
    onTick(cb) {
      ticks.add(cb)
      dirty = true
      return () => ticks.delete(cb)
    },
    onError(cb) {
      errors.add(cb)
      return () => errors.delete(cb)
    },
    async loadFile(file): Promise<SourceInfo> {
      const id = ++loadId
      const next = await loadSource(file)
      // nel frattempo è stato scelto un altro file, o lo studio è stato chiuso
      if (id !== loadId || destroyed) {
        next.dispose()
        // se il file più recente è già pronto, è quello che l'interfaccia deve mostrare
        const current = source ?? next
        return { name: current.name, kind: current.kind }
      }
      const old = source
      source = next
      dirty = true
      retire(old)
      return { name: next.name, kind: next.kind }
    },
    clearFile() {
      loadId++
      const old = source
      source = null
      dirty = true
      retire(old)
    },
    async savePng() {
      if (exporting) throw new Error("aspetta la fine dell'export")
      while (painting) await painting
      const { scene, format } = state
      const work = frame(t, state, words, scene, format, source)
      // intanto l'anteprima aspetta
      painting = work.catch(() => {}).finally(() => (painting = null))
      await work
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('png non creato')
      download(blob, fileName(scene, format, 'png'))
    },
    async exportMp4(jobs, { signal, onProgress }) {
      if (exporting) throw new Error('un export è già in corso')
      const own = new AbortController()
      exporting = own
      sketch.noLoop()
      try {
        return await runExport(jobs, AbortSignal.any([signal, own.signal]), onProgress)
      } finally {
        exporting = null
        dirty = true
        trash.splice(0).forEach((s) => s.dispose())
        if (!destroyed) {
          resize(state.format)
          last = performance.now()
          sketch.loop()
        }
      }
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      exporting?.abort()
      ticks.clear()
      errors.clear()
      void sketch.remove()
      canvas.remove()
      source?.dispose()
      source = null
      trash.splice(0).forEach((s) => s.dispose())
      painter.clear()
      grids.clear()
      clearMasks()
    },
  }
}
