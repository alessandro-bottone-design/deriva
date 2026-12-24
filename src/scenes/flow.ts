// 03 flusso: campo di noise deformato, disegnato a curve di livello.
import { TAU, frac, hash, loopNoise, mod, smooth } from '../engine/noise'
import { BOLD, DIM, GREY, LIGHT, WHITE } from '../engine/palette'
import { textMask } from '../engine/textmask'
import { displayLines } from '../engine/words'
import { HEAD, clearBands, header, progress, wordAt } from './caption'
import type { Scene } from './types'

export const flow: Scene = {
  id: 'flow',
  name: 'flusso',
  duration: 6,
  cell: 24,
  params: [
    { key: 'scale', label: 'scala del campo', type: 'range', min: 0.4, max: 3, step: 0.05, def: 1.2 },
    { key: 'warp', label: 'deformazione', type: 'range', min: 0, max: 2.5, step: 0.05, def: 1.1 },
    { key: 'bands', label: 'curve di livello', type: 'range', min: 3, max: 18, step: 1, def: 8 },
    { key: 'relief', label: 'parola in rilievo', type: 'range', min: 0, max: 2, step: 0.05, def: 1.2 },
  ],
  render(g, t, { p, words, noise }) {
    const { cols, rows, aspect } = g
    const unit = Math.min(cols, rows * aspect)
    const k = (Number(p.scale) * 1.6) / unit
    const warp = Number(p.warp)
    const bands = Number(p.bands)
    const relief = Number(p.relief)

    // parola corrente: sale e scende nel campo
    const count = words.length || 1
    // la parola resta intera per quasi tutto il suo tempo; a t = 0 è già emersa
    const q = t * count + 0.5
    const wi = Math.floor(q) % count
    const word = wordAt(words, wi, 'flusso')
    const rise = smooth(0, 0.16, frac(q)) * (1 - smooth(0.84, 1, frac(q)))
    // nei formati alti la parola si allunga, ma non oltre un riquadro leggibile
    const boxH = Math.min(rows - HEAD * 2, Math.round((cols * 0.9) / aspect))
    const top = (rows - boxH) >> 1
    const mask = new Float32Array(cols * rows)
    const lines = displayLines(word, 9)
    mask.set(textMask(lines, cols, boxH, aspect, { fill: 0.92, gap: 0.16, stretch: lines.length === 1 }), top * cols)
    const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && mask[y * cols + x] * rise > 0.55

    const v = new Float32Array((cols + 1) * (rows + 1))
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= cols; x++) {
        const u = (x - cols / 2) * k
        const w = (y - rows / 2) * aspect * k
        const qx = loopNoise(noise, u + 7.1, w, t, 0.35)
        const qy = loopNoise(noise, u, w + 3.3, t, 0.35)
        let n = loopNoise(noise, u + qx * warp, w + qy * warp, t, 0.45)
        n += mask[Math.min(rows - 1, y) * cols + Math.min(cols - 1, x)] * relief * rise
        v[y * (cols + 1) + x] = n * bands * 0.5 + t * bands // un giro completo di bande per loop
      }
    }

    for (let y = HEAD; y < rows - HEAD; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * (cols + 1) + x
        const a = v[i]
        const b = v[i + 1]
        const c = v[i + cols + 1]
        const fa = Math.floor(a)
        const m = mask[y * cols + x] * rise
        // un bordo vuoto di una cella stacca le lettere dalle linee
        if (m <= 0.55 && (m > 0.12 || solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) continue
        if (m < 0.55 && (Math.floor(b) !== fa || Math.floor(c) !== fa)) {
          // tangente alla curva = gradiente ruotato di 90°
          const ang = mod(Math.atan2((c - a) / aspect, b - a) + Math.PI / 2, Math.PI)
          const ch = '-\\|/'[Math.round(ang / (TAU / 8)) % 4]
          const level = mod(Math.floor(Math.max(a, b, c)), bands)
          // fuori dalla parola le linee si abbassano: la parola emerge
          const color = m > 0.5 ? WHITE : level === 0 ? BOLD : level % 2 ? GREY : DIM
          g.set(x, y, ch, color)
        } else if (m > 0.55) {
          // poche venature: il campo passa attraverso senza mangiare la lettera
          g.set(x, y, frac(a) > 0.14 ? '█' : '▓', WHITE)
        } else if (mod(fa, bands) === 1) {
          g.set(x, y, hash(x, y) > 0.5 ? '·' : ':', LIGHT)
        } else if (hash(x, y, 5) > 0.93) {
          g.set(x, y, '·', DIM)
        }
      }
    }

    clearBands(g)
    header(g, 'flusso', `${String(wi + 1).padStart(2, '0')}/${String(count).padStart(2, '0')}`)
    progress(g, t)
  },
}
