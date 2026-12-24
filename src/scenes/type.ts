// 02 tipo: parole giganti che si compongono, restano, si disfano.
import { TAU, clamp, frac, hash, loopNoise, mod, smooth } from '../engine/noise'
import { BOLD, DIM, GREY, INKBOLD, WHITE } from '../engine/palette'
import { textMask } from '../engine/textmask'
import { displayLines } from '../engine/words'
import { footer, header, wordAt } from './caption'
import type { Scene } from './types'

const easeOut = (k: number) => 1 - (1 - k) ** 3
const STYLES = ['sciame', 'lamelle', 'pioggia']

export const type: Scene = {
  id: 'type',
  name: 'tipografia',
  duration: 8,
  cell: 16,
  params: [
    { key: 'style', label: 'transizione', type: 'select', options: ['misto', ...STYLES], def: 'misto' },
    { key: 'spread', label: 'dispersione', type: 'range', min: 0.1, max: 2, step: 0.05, def: 0.9 },
    { key: 'repeat', label: 'ripeti in verticale', type: 'toggle', def: true },
  ],
  render(g, t, { p, words, noise, ramp, seed }) {
    const { cols, rows, aspect } = g
    const count = words.length || 1
    const wi = Math.floor(t * count) % count
    const u = frac(t * count)
    const word = wordAt(words, wi, 'tipo')
    const letters = [...word.replace(/\s+/g, '')]
    const spread = Number(p.spread)

    // quante volte ripetere la parola per riempire il formato
    let lines = displayLines(word)
    let reps = 1
    if (p.repeat && lines.length === 1) {
      const ratio = (rows * aspect) / cols
      reps = ratio > 1.4 ? 5 : ratio > 1 ? 3 : 1
      if (word.length <= 3) reps = Math.max(1, reps - 2)
      lines = Array<string>(reps).fill(lines[0])
    }
    const mask = textMask(lines, cols, rows - 6, aspect, { fill: 0.94, gap: 0.14, stretch: true })

    // 0..1: quanto la parola è composta
    const k = easeOut(smooth(0.02, 0.36, u)) * (1 - smooth(0.74, 0.98, u) ** 1.5)
    const away = 1 - k
    const style = p.style === 'misto' ? STYLES[mod(wi + seed, 3)] : p.style

    // fondo: reticolo e rumore tenue
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 0; x < cols; x++) {
        if (x % 8 === 0 && y % 4 === 2) g.set(x, y, '+', DIM)
        else if (loopNoise(noise, x * 0.04, y * 0.07, t, 1.2) > 0.62) g.set(x, y, '·', DIM)
      }
    }

    const band = Math.max(1, Math.floor((rows - 6) / reps))
    for (let my = 0; my < rows - 6; my++) {
      for (let x = 0; x < cols; x++) {
        const v = mask[my * cols + x]
        if (v < 0.25) continue
        const h1 = hash(x, my, seed)
        const h2 = hash(x, my, seed + 1)
        const d = clamp((away - h1 * 0.35) / 0.65) // partenza sfalsata
        let px = x
        let py = my + 3
        if (style === 'sciame') {
          const a = loopNoise(noise, x * 0.03, my * 0.05, t, 0.4) * TAU * 2
          px += (Math.cos(a) + (h1 - 0.5)) * d * cols * 0.35 * spread
          py += (Math.sin(a) + (h2 - 0.5)) * d * rows * 0.25 * spread
        } else if (style === 'lamelle') {
          const s = Math.floor(my / 3)
          const dir = hash(s, wi, seed) > 0.5 ? 1 : -1
          px += dir * clamp(away * 1.4 - hash(s, wi) * 0.4) ** 2 * cols * 1.1
        } else {
          const fall = clamp(away * 1.5 - hash(x, wi, seed) * 0.5)
          py += fall * fall * rows * (1 + h2 * spread) * (u < 0.5 ? -1 : 1)
        }
        px = Math.round(px)
        py = Math.round(py)
        if (py < 2 || py >= rows - 2) continue

        const moving = d > 0.04
        // la riga in evidenza si inverte: blocco bianco, lettere nere
        const marked = reps > 1 && !moving && Math.floor(my / band) === mod(Math.floor(u * reps * 2), reps)
        let ch: string
        let color: number
        if (v > 0.75) {
          ch = letters[mod(x + my * 3 + (Math.floor(t * 24) % 24), letters.length)]
          if (!moving && u > 0.42 && u < 0.7 && loopNoise(noise, x * 0.05 - frac(t * 8) * 8, my * 0.08, t, 0.3) > 0.1) ch = '█'
          color = BOLD
        } else {
          ch = ramp[clamp(Math.floor(v * ramp.length), 1, ramp.length - 1)]
          color = GREY
        }
        if (moving && h2 > 0.8) color = GREY
        if (marked && v > 0.75) g.set(px, py, ch === '█' ? ' ' : ch, INKBOLD, WHITE)
        else g.set(px, py, ch, color)
      }
    }

    // didascalie
    header(g, 'tipografia 02', `${String(wi + 1).padStart(2, '0')}/${String(count).padStart(2, '0')}`)
    footer(g, word)
    const from = word.length + 2
    const bar = Math.max(0, cols - from)
    for (let i = 0; i < bar; i++) g.set(from + i, rows - 1, i < u * bar ? '─' : '·', i < u * bar ? WHITE : DIM)
  },
}
