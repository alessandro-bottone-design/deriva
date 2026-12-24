// tessere 8x8 disegnate a mano: un byte per riga, il bit alto è il punto a sinistra.
import type { Raster } from '../engine/raster'

export type Tile = Uint8Array

/** 8 righe di 8 caratteri separate da spazi, '#' acceso */
export function tile(art: string): Tile {
  const rows = art.split(' ')
  return Uint8Array.from({ length: 8 }, (_, y) => {
    let b = 0
    for (let x = 0; x < 8; x++) if (rows[y]?.[x] === '#') b |= 128 >> x
    return b
  })
}

/** tessera da una regola (x, y) */
export function rule(f: (x: number, y: number) => boolean): Tile {
  return Uint8Array.from({ length: 8 }, (_, y) => {
    let b = 0
    for (let x = 0; x < 8; x++) if (f(x, y)) b |= 128 >> x
    return b
  })
}

export function coverage(t: Tile): number {
  let n = 0
  for (const row of t) for (let b = row; b; b &= b - 1) n++
  return n / 64
}

/** disegna la tessera ingrandita di k; paper < 0 lascia il fondo com'è */
export function blit(r: Raster, x0: number, y0: number, t: Tile, ink: number, paper = -1, k = 1): void {
  const { cols, rows, data } = r
  const size = 8 * k
  const ya = Math.max(0, -y0)
  const yb = Math.min(size, rows - y0)
  const xa = Math.max(0, -x0)
  const xb = Math.min(size, cols - x0)
  for (let j = ya; j < yb; j++) {
    const bits = t[k === 1 ? j : (j / k) | 0]
    const o = (y0 + j) * cols + x0
    for (let i = xa; i < xb; i++) {
      if (bits & (128 >> (k === 1 ? i : (i / k) | 0))) data[o + i] = ink
      else if (paper >= 0) data[o + i] = paper
    }
  }
}
