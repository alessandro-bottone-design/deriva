// immagine a indici di colore a bassa risoluzione, ingrandita senza smussatura.
import type { Palette } from './palette'

export class Raster {
  /** dimensioni di uscita in px (a scala 1) */
  readonly W: number
  readonly H: number
  /** lato di un punto in px di uscita */
  readonly dot: number
  readonly cols: number
  readonly rows: number
  /** indice di palette 0..3 per punto, riga per riga */
  readonly data: Uint8Array

  constructor(W: number, H: number, dot: number) {
    this.W = W
    this.H = H
    this.dot = Math.max(1, Math.round(dot))
    // l'ultimo punto può sbordare: viene tagliato dal canvas
    this.cols = Math.ceil(W / this.dot)
    this.rows = Math.ceil(H / this.dot)
    this.data = new Uint8Array(this.cols * this.rows)
  }

  clear(color = 0): void {
    this.data.fill(color)
  }

  set(x: number, y: number, color: number): void {
    x |= 0
    y |= 0
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return
    this.data[y * this.cols + x] = color
  }

  get(x: number, y: number): number {
    x |= 0
    y |= 0
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return 0
    return this.data[y * this.cols + x]
  }

  rect(x: number, y: number, w: number, h: number, color: number): void {
    const x0 = Math.max(0, Math.round(x))
    const y0 = Math.max(0, Math.round(y))
    const x1 = Math.min(this.cols, Math.round(x + w))
    const y1 = Math.min(this.rows, Math.round(y + h))
    for (let j = y0; j < y1; j++) this.data.fill(color, j * this.cols + x0, j * this.cols + Math.max(x0, x1))
  }
}

let scratch: HTMLCanvasElement | null = null

/** disegna il raster sul canvas, che deve misurare W*scale x H*scale. */
export function paint(ctx: CanvasRenderingContext2D, r: Raster, palette: Palette, scale = 1): void {
  scratch ??= document.createElement('canvas')
  if (scratch.width !== r.cols || scratch.height !== r.rows) {
    scratch.width = r.cols
    scratch.height = r.rows
  }
  const g = scratch.getContext('2d')!
  const image = g.createImageData(r.cols, r.rows)
  // little endian: abgr
  const lut = Uint32Array.from(palette.colors, (hex) => {
    const n = parseInt(hex.slice(1), 16)
    return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0
  })
  const out = new Uint32Array(image.data.buffer)
  for (let i = 0; i < out.length; i++) out[i] = lut[r.data[i] & 3]
  g.putImageData(image, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(scratch, 0, 0, r.cols * r.dot * scale, r.rows * r.dot * scale)
}
