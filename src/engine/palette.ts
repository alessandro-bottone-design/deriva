// una sola palette di grigi neutri (r = g = b). la gerarchia si fa con luminosità, peso e inversione.

export const WHITE = 0
export const LIGHT = 1
export const GREY = 2
export const DIM = 3
/** colore del fondo: testo sopra i blocchi bianchi */
export const INK = 4
/** bianco in 700 */
export const BOLD = 5
/** inchiostro in 700 */
export const INKBOLD = 6
export const NONE = 255

export const BACKGROUND = '#0a0a0a'
export const COLORS: readonly { color: string; weight: 400 | 700 }[] = [
  { color: '#f0f0f0', weight: 400 },
  { color: '#c4c4c4', weight: 400 },
  { color: '#8a8a8a', weight: 400 },
  { color: '#4c4c4c', weight: 400 },
  { color: BACKGROUND, weight: 400 },
  { color: '#ffffff', weight: 700 },
  { color: BACKGROUND, weight: 700 },
]

export const FONT_FAMILY = '"JetBrains Mono"'
export const FONT = `${FONT_FAMILY}, monospace`
