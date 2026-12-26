// immagini e video ridotti a una luminanza per cella.
import { Lru } from '../engine/lru'
import { clamp, frac } from '../engine/noise'
import type { Source } from '.'

let scratch: CanvasRenderingContext2D | null = null

/**
 * il fondo a tinta unita di un'immagine opaca: le celle collegate al bordo che ne hanno il colore.
 * null se l'immagine ha trasparenze, se il bordo non è uniforme o se non resterebbe quasi niente.
 */
export function backgroundMask(d: Uint8ClampedArray, cols: number, rows: number): Uint8Array | null {
  let x0 = cols
  let y0 = rows
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (d[(y * cols + x) * 4 + 3] < 250) continue
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
  if (x1 - x0 < 4 || y1 - y0 < 4) return null
  // una trasparenza dentro il riquadro dice che il fondo è già stato tolto
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (d[(y * cols + x) * 4 + 3] < 250) return null

  const border: number[] = []
  for (let x = x0; x <= x1; x++) border.push(y0 * cols + x, y1 * cols + x)
  for (let y = y0 + 1; y < y1; y++) border.push(y * cols + x0, y * cols + x1)
  const median = [0, 1, 2].map((c) => border.map((i) => d[i * 4 + c]).sort((a, b) => a - b)[border.length >> 1])
  const near = (i: number) => median.every((m, c) => Math.abs(d[i * 4 + c] - m) <= 24)
  if (border.filter(near).length < border.length * 0.8) return null

  const mask = new Uint8Array(cols * rows)
  const stack = border.filter(near)
  for (const i of stack) mask[i] = 1
  let removed = stack.length
  while (stack.length) {
    const i = stack.pop()!
    const x = i % cols
    const y = (i / cols) | 0
    for (const j of [x > x0 ? i - 1 : -1, x < x1 ? i + 1 : -1, y > y0 ? i - cols : -1, y < y1 ? i + cols : -1]) {
      if (j < 0 || mask[j] || !near(j)) continue
      mask[j] = 1
      removed++
      stack.push(j)
    }
  }
  return removed > (x1 - x0 + 1) * (y1 - y0 + 1) * 0.98 ? null : mask
}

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
  const ground = backgroundMask(d, cols, rows)
  let lo = 1
  let hi = 0
  for (let i = 0; i < out.length; i++) {
    if (d[i * 4 + 3] < 128 || ground?.[i]) {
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
    else if (silhouette || ground) out[i] = 1
    // tolto il fondo, anche le parti più scure del soggetto devono restare
    if (ground && !flat) out[i] = 0.3 + out[i] * 0.7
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
