// colori piatti, a indici: i pezzi scrivono 0..3, la palette decide cosa sono. niente gradienti.
import type { PaletteId } from './types'

export const BG = 0
export const INK = 1
export const MID = 2
export const LIGHT = 3

export interface Palette {
  name: string
  colors: readonly [string, string, string, string]
}

export const PALETTES: Record<PaletteId, Palette> = {
  grigi: { name: 'grigi', colors: ['#0a0a0a', '#f0f0f0', '#6e6e6e', '#b8b8b8'] },
  carta: { name: 'carta e inchiostro', colors: ['#e6e6e6', '#111111', '#6e6e6e', '#a8a8a8'] },
  pervinca: { name: 'pervinca e prugna', colors: ['#7d82fa', '#660d33', '#660d33', '#660d33'] },
  arancio: { name: 'arancio e prugna', colors: ['#ff5500', '#660d33', '#660d33', '#660d33'] },
  crema: { name: 'crema e rosa', colors: ['#dde9a6', '#ff85fb', '#ff85fb', '#ff85fb'] },
  neon: { name: 'neon su nero', colors: ['#000000', '#00f0ff', '#8cff00', '#f0f0f0'] },
}

export const FONT_FAMILY = '"JetBrains Mono"'
export const FONT = `${FONT_FAMILY}, monospace`
