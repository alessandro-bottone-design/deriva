// 02 tipo: parole giganti; una si disfa mentre la successiva si compone.
import { TAU, clamp, frac, hash, loopNoise, mod, smooth } from '../engine/noise'
import { BOLD, DIM, GREY, WHITE } from '../engine/palette'
import { textMask } from '../engine/textmask'
import { displayLines } from '../engine/words'
import { header, progress, wordAt } from './caption'
import type { Grid } from '../engine/grid'
import type { Scene, SceneEnv } from './types'

const STYLES = ['sciame', 'lamelle', 'pioggia']
/** durata del passaggio, in frazione del tempo di una parola */
const SWAP = 0.26

/** disegna la parola `wi` composta al netto di `away` (0 ferma, 1 dispersa); `dir` è il verso di caduta */
function drawWord(g: Grid, t: number, env: SceneEnv, wi: number, away: number, dir: number, style: string): void {
  const { p, words, noise, ramp, seed } = env
  const { cols, rows, aspect } = g
  const count = words.length || 1
  const word = wordAt(words, wi, 'tipo')
  const letters = [...word.replace(/\s+/g, '')]
  const spread = Number(p.spread)

  // quante volte ripetere la parola per riempire il formato
  let lines = displayLines(word)
  let reps = 1
  const single = lines.length === 1
  if (p.repeat && single) {
    const ratio = (rows * aspect) / cols
    reps = ratio > 1.4 ? 5 : ratio > 1 ? 3 : 1
    if (word.length <= 3) reps = Math.max(1, reps - 2)
    lines = Array<string>(reps).fill(lines[0])
  }
  const height = rows - 5
  const mask = textMask(lines, cols, height, aspect, { fill: 0.94, gap: 0.14, stretch: single })
  const band = Math.max(1, Math.floor(height / reps))
  const u = frac(t * count + 0.5)

  for (let my = 0; my < height; my++) {
    for (let x = 0; x < cols; x++) {
      const v = mask[my * cols + x]
      if (v < 0.35) continue
      const h1 = hash(x, my, seed)
      const h2 = hash(x, my, seed + 1)
      const d = clamp((away - h1 * 0.35) / 0.65) // partenza sfalsata
      let px = x
      let py = my + 2
      if (style === 'sciame') {
        const a = loopNoise(noise, x * 0.03, my * 0.05, t, 0.4) * TAU * 2
        px += (Math.cos(a) + (h1 - 0.5)) * d * cols * 0.35 * spread
        py += (Math.sin(a) + (h2 - 0.5)) * d * rows * 0.25 * spread
      } else if (style === 'lamelle') {
        const s = Math.floor(my / 3)
        const side = hash(s, wi, seed) > 0.5 ? 1 : -1
        px += side * clamp(away * 1.4 - hash(s, wi) * 0.4) ** 2 * cols * 1.1
      } else {
        const fall = clamp(away * 1.5 - hash(x, wi, seed) * 0.5)
        py += fall * fall * rows * (1 + h2 * spread) * dir
      }
      px = Math.round(px)
      py = Math.round(py)
      if (py < 2 || py >= rows - 2) continue

      // ferma è piena; in volo, e sulla riga in evidenza, si vede che è fatta delle sue lettere
      const open = d > 0.04 || (reps > 1 && Math.floor(my / band) === mod(Math.floor(u * reps * 2), reps))
      if (v > 0.6) {
        const sweep = frac((x + my * 2) / cols - t * count * 2) < 0.08
        if (open || sweep) g.set(px, py, letters[mod(x + my * 3 + (Math.floor(t * 24) % 24), letters.length)], BOLD)
        else g.set(px, py, '█', WHITE)
      } else g.set(px, py, ramp[clamp(Math.floor(v * ramp.length), 1, ramp.length - 1)], GREY)
    }
  }
}

export const type: Scene = {
  id: 'type',
  name: 'tipografia',
  duration: 8,
  cell: 24,
  params: [
    { key: 'style', label: 'transizione', type: 'select', options: ['misto', ...STYLES], def: 'misto' },
    { key: 'spread', label: 'dispersione', type: 'range', min: 0.1, max: 2, step: 0.05, def: 0.9 },
    { key: 'repeat', label: 'ripeti in verticale', type: 'toggle', def: true },
  ],
  render(g, t, env) {
    const { p, words, noise, seed } = env
    const { cols, rows } = g
    const count = words.length || 1
    // mezzo passo di anticipo: a t = 0 la prima parola è già composta
    const q = t * count + 0.5
    const wi = Math.floor(q) % count
    const u = frac(q)

    // fondo: reticolo e rumore tenue
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 0; x < cols; x++) {
        if (x % 8 === 0 && y % 4 === 2) g.set(x, y, '+', DIM)
        else if (loopNoise(noise, x * 0.04, y * 0.07, t, 1.2) > 0.62) g.set(x, y, '·', DIM)
      }
    }

    const styleOf = (i: number) => (p.style === 'misto' ? STYLES[mod(i + seed, 3)] : String(p.style))
    if (u >= SWAP / 2 && u <= 1 - SWAP / 2) drawWord(g, t, env, wi, 0, 1, styleOf(wi))
    else {
      // passaggio: chi esce e chi entra sono insieme in pagina
      const from = u < 0.5 ? mod(wi - 1, count) : wi
      const to = (from + 1) % count
      const k = smooth(0, 1, u < 0.5 ? 0.5 + u / SWAP : (u - (1 - SWAP / 2)) / SWAP)
      drawWord(g, t, env, from, k, 1, styleOf(to))
      drawWord(g, t, env, to, 1 - k, -1, styleOf(to))
    }

    header(g, 'tipografia', `${String(wi + 1).padStart(2, '0')}/${String(count).padStart(2, '0')}`)
    progress(g, t)
  },
}
