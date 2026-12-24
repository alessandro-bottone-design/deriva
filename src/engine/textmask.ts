// maschere di testo: copertura (0..1) per cella di una o più righe, centrate e adattate al riquadro.
import { Lru } from './lru'
import { clamp } from './noise'
import { FONT } from './palette'

export interface MaskOptions {
  fill?: number
  gap?: number
  stretch?: boolean
}

const cache = new Lru<string, Float32Array>(80)
let scratch: CanvasRenderingContext2D | null = null

const S = 4 // supersampling orizzontale

function draw(lines: string[], cols: number, rows: number, aspect: number, fill: number, gap: number, stretch: boolean) {
  const m = new Float32Array(cols * rows)
  scratch ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const g = scratch
  const w = cols * S
  const h = Math.round(rows * S * aspect)
  g.canvas.width = w
  g.canvas.height = h
  g.fillStyle = '#fff'
  g.textBaseline = 'alphabetic'
  g.textAlign = 'left'
  g.font = `700 100px ${FONT}`

  const boxW = w * fill
  const lineH = (h * fill) / lines.length
  const metrics = lines.map((l) => g.measureText(l))
  const asc = Math.max(...metrics.map((t) => t.actualBoundingBoxAscent)) || 72
  const desc = Math.max(0, ...metrics.map((t) => t.actualBoundingBoxDescent))
  const capH = asc + desc
  const widest = Math.max(...metrics.map((t) => t.width)) || 1
  const sy0 = (lineH * (1 - gap)) / capH
  const uni = Math.min(boxW / widest, sy0)
  const total = (stretch ? lineH : (uni * capH) / (1 - gap)) * lines.length
  const top = (h - total) / 2

  lines.forEach((l, i) => {
    const t = metrics[i]
    // anche stirando, una riga cortissima non diventa più di tre volte larga quanto alta
    const sx = stretch ? Math.min(boxW / (t.width || 1), sy0 * 3) : uni
    const sy = stretch ? sy0 : uni
    const slot = total / lines.length
    g.save()
    g.translate(w / 2 - (t.width * sx) / 2, top + slot * i + slot / 2 - (capH * sy) / 2 + asc * sy)
    g.scale(sx, sy)
    g.fillText(l, 0, 0)
    g.restore()
  })

  const data = g.getImageData(0, 0, w, h).data
  for (let y = 0; y < rows; y++) {
    const y0 = Math.floor((y * h) / rows)
    const y1 = Math.floor(((y + 1) * h) / rows)
    for (let x = 0; x < cols; x++) {
      let sum = 0
      for (let j = y0; j < y1; j++) for (let i = x * S; i < (x + 1) * S; i++) sum += data[(j * w + i) * 4 + 3]
      m[y * cols + x] = clamp(sum / (255 * S * Math.max(1, y1 - y0)))
    }
  }
  return m
}

/** le proporzioni tengono conto della cella non quadrata. */
export function textMask(
  lines: string[],
  cols: number,
  rows: number,
  aspect: number,
  { fill = 0.9, gap = 0.08, stretch = false }: MaskOptions = {},
): Float32Array {
  const list = lines.filter((l) => l.length)
  cols = Math.max(0, cols | 0)
  rows = Math.max(0, rows | 0)
  if (!list.length || !cols || !rows) return new Float32Array(cols * rows)
  const key = `${list.join('\n')}|${cols}|${rows}|${aspect.toFixed(2)}|${fill}|${gap}|${stretch}`
  return cache.get(key, () => draw(list, cols, rows, aspect, fill, gap, stretch))
}

export function clearMasks(): void {
  cache.clear()
}
