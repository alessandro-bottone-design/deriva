// didascalie comuni ai pezzi: stessa posizione, stessa gerarchia.
import type { Grid } from '../engine/grid'
import { BOLD, DIM, INKBOLD, NONE, WHITE } from '../engine/palette'
import { mod } from '../engine/noise'
import { textMask } from '../engine/textmask'
import { displayLines } from '../engine/words'

/** righe riservate in alto e in basso */
export const HEAD = 2

export function clearBands(g: Grid): void {
  g.fill(0, 0, g.cols, HEAD)
  g.fill(0, g.rows - HEAD, g.cols, HEAD)
}

/** testata: titolo in blocco bianco a sinistra, un solo dato a destra */
export function header(g: Grid, title: string, info = ''): void {
  g.text(0, 0, ` ${title} `, INKBOLD, WHITE)
  if (info && g.cols - info.length > title.length + 3) g.text(g.cols - info.length, 0, info, BOLD)
}

/** piede: avanzamento del loop a tutta larghezza */
export function progress(g: Grid, t: number): void {
  for (let x = 0; x < g.cols; x++) {
    const done = x < t * g.cols
    g.set(x, g.rows - 1, done ? '▄' : '·', done ? WHITE : DIM)
  }
}

/**
 * parola a blocchi centrata nel riquadro di righe [top, top + h).
 * `halo` stacca le lettere dal fondo con un bordo vuoto di una cella.
 */
export function bigWord(
  g: Grid,
  word: string,
  { top, h, maxChars = 8, color = WHITE, halo = false }: { top: number; h: number; maxChars?: number; color?: number; halo?: boolean },
): void {
  const { cols, aspect } = g
  const lines = displayLines(word, maxChars, 3)
  // righe diverse hanno tutte lo stesso corpo: stirarle una a una deforma le corte
  const m = textMask(lines, cols, h, aspect, { fill: 0.92, gap: 0.16, stretch: lines.length === 1 })
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < h && m[y * cols + x] > 0.5
  for (let y = -1; y <= h; y++) {
    for (let x = 0; x < cols; x++) {
      if (on(x, y)) g.set(x, top + y, '█', color)
      else if (halo && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) g.set(x, top + y, ' ', color, NONE)
    }
  }
}

export const wordAt = (words: string[], i: number, fallback: string): string =>
  words.length ? words[mod(i, words.length)] : fallback
