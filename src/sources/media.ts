// immagini e video ridotti a una luminanza per cella.
import { Lru } from '../engine/lru'
import { clamp, frac } from '../engine/noise'
import type { Source } from '.'

let scratch: CanvasRenderingContext2D | null = null

/** luminanza per cella; -1 fuori dall'immagine. adattata con proporzioni corrette. */
function luminance(
  media: CanvasImageSource,
  mw: number,
  mh: number,
  cols: number,
  rows: number,
  aspect: number,
  silhouette = false,
) {
  scratch ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const g = scratch
  g.canvas.width = cols
  g.canvas.height = rows
  const scale = Math.min((cols * 0.92) / mw, (rows * aspect * 0.86) / mh)
  const w = mw * scale
  const h = (mh * scale) / aspect
  g.drawImage(media, (cols - w) / 2, (rows - h) / 2, w, h)
  const d = g.getImageData(0, 0, cols, rows).data
  const out = new Float32Array(cols * rows)
  let lo = 1
  let hi = 0
  for (let i = 0; i < out.length; i++) {
    if (d[i * 4 + 3] < 128) {
      out[i] = -1
      continue
    }
    const v = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255
    out[i] = v
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  // un logo nero su trasparente sparirebbe nel fondo nero: una tinta unica diventa sagoma piena
  const flat = hi - lo <= 0.05
  for (let i = 0; i < out.length; i++) {
    if (out[i] < 0) continue
    if (!flat) out[i] = clamp((out[i] - lo) / (hi - lo))
    else if (silhouette) out[i] = 1
  }
  return out
}

/** promessa che scade: un file illeggibile non deve bloccare il tool */
function waitFor(el: HTMLMediaElement, event: string, ms: number, message: string, start: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (error?: Error) => {
      clearTimeout(timer)
      el.removeEventListener(event, ok)
      el.removeEventListener('error', fail)
      if (error) reject(error)
      else resolve()
    }
    const ok = () => done()
    const fail = () => done(new Error(message))
    const timer = setTimeout(fail, ms)
    el.addEventListener(event, ok)
    el.addEventListener('error', fail)
    start()
  })
}

export async function loadImage(file: File, name: string): Promise<Source> {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.src = url
  try {
    await img.decode()
  } catch {
    URL.revokeObjectURL(url)
    throw new Error('immagine non leggibile')
  }
  const cache = new Lru<string, Float32Array>(8)
  return {
    kind: 'image',
    name,
    sample: (cols, rows, aspect) =>
      cache.get(`${cols}x${rows}`, () =>
        luminance(img, img.naturalWidth || 1000, img.naturalHeight || 1000, cols, rows, aspect, true),
      ),
    dispose() {
      cache.clear()
      img.removeAttribute('src')
      URL.revokeObjectURL(url)
    },
  }
}

export async function loadVideo(file: File, name: string): Promise<Source> {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  const dispose = () => {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  try {
    await waitFor(video, 'loadeddata', 15000, 'video non leggibile', () => {
      video.src = url
    })
    if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0) {
      throw new Error('video senza immagine o senza durata: prova un mp4')
    }
  } catch (err) {
    dispose()
    throw err
  }
  return {
    kind: 'video',
    name,
    // il video copre un intero loop
    async seek(t) {
      const target = frac(t) * video.duration * 0.999
      if (Math.abs(video.currentTime - target) < 1e-3) return
      await waitFor(video, 'seeked', 8000, 'il video non risponde: prova un mp4', () => {
        video.currentTime = target
      })
    },
    sample: (cols, rows, aspect) => luminance(video, video.videoWidth, video.videoHeight, cols, rows, aspect),
    dispose,
  }
}
