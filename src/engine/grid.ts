// griglia di caratteri: le scene scrivono qui, il renderer la disegna.
import { FORMATS } from './formats'
import { NONE, WHITE } from './palette'
import type { FormatId } from './types'

const MARGIN = 32

/**
 * quante celle stanno in `size` lasciando un margine multiplo di 8.
 * se possibile il margine è uguale sui due lati.
 */
function fit(size: number, cell: number): { count: number; offset: number } {
  const max = Math.floor((size - MARGIN * 2) / cell)
  for (let count = max; count > max - 16 && count > 0; count--) {
    if ((size - count * cell) % 16 === 0) return { count, offset: (size - count * cell) / 2 }
  }
  return { count: max, offset: Math.floor((size - max * cell) / 16) * 8 }
}

export class Grid {
  readonly format: FormatId
  readonly W: number
  readonly H: number
  readonly ch: number
  readonly cw: number
  readonly cols: number
  readonly rows: number
  readonly ox: number
  readonly oy: number
  readonly aspect: number
  readonly chars: string[]
  readonly fg: Uint8Array
  readonly bg: Uint8Array

  constructor(format: FormatId, cell: number) {
    const { w, h } = FORMATS[format]
    this.format = format
    this.W = w
    this.H = h
    this.ch = Math.max(8, Math.round(cell))
    this.cw = Math.max(5, Math.round(this.ch * 0.62))
    const x = fit(w, this.cw)
    const y = fit(h, this.ch)
    this.cols = x.count
    this.rows = y.count
    this.ox = x.offset
    this.oy = y.offset
    this.aspect = this.ch / this.cw
    const n = this.cols * this.rows
    this.chars = new Array<string>(n)
    this.fg = new Uint8Array(n)
    this.bg = new Uint8Array(n)
    this.clear()
  }

  clear(): void {
    this.chars.fill(' ')
    this.fg.fill(WHITE)
    this.bg.fill(NONE)
  }

  set(x: number, y: number, c: string, color: number = WHITE, bg?: number): void {
    x |= 0
    y |= 0
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return
    const i = y * this.cols + x
    this.chars[i] = c
    this.fg[i] = color
    if (bg !== undefined) this.bg[i] = bg
  }

  text(x: number, y: number, str: string, color: number = WHITE, bg?: number, maxW = Infinity): void {
    let k = 0
    for (const c of str) {
      if (k >= maxW) break
      this.set(x + k, y, c, color, bg)
      k++
    }
  }

  fill(x: number, y: number, w: number, h: number, c = ' ', color: number = WHITE, bg: number = NONE): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c, color, bg)
  }

  box(x: number, y: number, w: number, h: number, color: number): void {
    for (let i = 1; i < w - 1; i++) {
      this.set(x + i, y, '─', color)
      this.set(x + i, y + h - 1, '─', color)
    }
    for (let j = 1; j < h - 1; j++) {
      this.set(x, y + j, '│', color)
      this.set(x + w - 1, y + j, '│', color)
    }
    this.set(x, y, '┌', color)
    this.set(x + w - 1, y, '┐', color)
    this.set(x, y + h - 1, '└', color)
    this.set(x + w - 1, y + h - 1, '┘', color)
  }
}
