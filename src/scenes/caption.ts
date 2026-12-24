// didascalie comuni ai pezzi: stessa posizione, stessa gerarchia.
import type { Grid } from '../engine/grid'
import { BOLD, GREY, INKBOLD, WHITE } from '../engine/palette'
import { mod } from '../engine/noise'

/** righe riservate in alto e in basso */
export const HEAD = 2

export function clearBands(g: Grid): void {
  g.fill(0, 0, g.cols, HEAD)
  g.fill(0, g.rows - HEAD, g.cols, HEAD)
}

/** testata: titolo in blocco bianco a sinistra, dato in grigio a destra */
export function header(g: Grid, title: string, info = ''): void {
  g.text(0, 0, ` ${title} `, INKBOLD, WHITE)
  if (info && g.cols - info.length > title.length + 3) g.text(g.cols - info.length, 0, info, GREY)
}

/** piede: etichetta in bianco pieno */
export function footer(g: Grid, label: string): void {
  g.text(0, g.rows - 1, label, BOLD, undefined, g.cols)
}

export const wordAt = (words: string[], i: number, fallback: string): string =>
  words.length ? words[mod(i, words.length)] : fallback
