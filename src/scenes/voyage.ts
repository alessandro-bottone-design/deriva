// 05 viaggio: tre fasi, tunnel di parole, terreno, salto nello spazio.
import type { Grid } from '../engine/grid'
import { TAU, clamp, frac, hash, mod, smooth } from '../engine/noise'
import { BOLD, DIM, GREY, INK, INKBOLD, LIGHT, WHITE } from '../engine/palette'
import { textMask } from '../engine/textmask'
import { displayLines } from '../engine/words'
import { HEAD, clearBands, header, wordAt } from './caption'
import type { Scene, SceneEnv } from './types'

type Phase = (g: Grid, t: number, env: SceneEnv) => void

const tunnel: Phase = (g, t, { p, words, ramp }) => {
  const { cols, rows, aspect } = g
  const unit = Math.min(cols, rows * aspect)
  const sway = t * TAU
  const ox = cols / 2 + Math.sin(sway * 2) * cols * 0.05
  const oy = rows / 2 + Math.cos(sway * 3) * rows * 0.04
  const sides = 40
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const dx = (x - ox) / unit
      const dy = ((y - oy) * aspect) / unit
      const r = Math.hypot(dx, dy)
      if (r < 0.035) continue
      const depth = 0.42 / r
      const ang = frac(Math.atan2(dy, dx) / TAU + Math.sin(depth * 0.5 - sway) * 0.04 * Number(p.twist))
      const z = depth * 3 + t * 15 * Number(p.speed)
      const ring = Math.floor(z)
      const near = r > 0.3
      const id = mod(ring, 15)
      if (id % 5 === 0) {
        // anello di testo: la parola avvolta intorno al tunnel
        const chars = [...`${wordAt(words, id / 5, 'viaggio')} · `]
        const c = chars[Math.floor(frac(ang + t * (id % 2 ? -1 : 1)) * sides * 2) % chars.length]
        if (id === 0) g.set(x, y, c, INKBOLD, WHITE)
        else g.set(x, y, c, BOLD)
      } else {
        const rail = frac((ang * sides) / 2) < 0.12
        const edge = frac(z) < 0.18
        if (rail) g.set(x, y, '·', near ? WHITE : GREY)
        else if (edge) g.set(x, y, near ? '=' : '-', near ? GREY : DIM)
        else if (hash(Math.floor(ang * sides), ring % 15) > 0.86)
          g.set(x, y, ramp[1 + Math.floor(clamp(r * 1.6) * (ramp.length - 2))], DIM)
      }
    }
  }
}

const terrain: Phase = (g, t, { p, words, noise }) => {
  const { cols, rows, aspect } = g
  const horizon = Math.floor(rows * 0.52)
  const unit = Math.min(cols, rows * aspect)

  // sole a lamelle
  const rad = Math.min(unit * 0.24, rows * aspect * 0.2)
  const cy = horizon - (rad * 0.25) / aspect
  for (let y = 0; y < horizon; y++) {
    for (let x = 0; x < cols; x++) {
      const d = Math.hypot(x - cols / 2, (y - cy) * aspect)
      if (d < rad) {
        const slice = frac(y / 3 - frac(t * 24))
        if (y < cy || slice > 0.4) g.set(x, y, '█', LIGHT)
      } else if (hash(x, y, 3) > 0.985) {
        g.set(x, y, frac(t * 8 + hash(x, y)) > 0.5 ? '+' : '·', GREY)
      }
    }
  }

  // rilievo a colonne, dal vicino al lontano
  const travel = t * 15 * Number(p.speed)
  const period = 15
  const height = (wx: number, wz: number) => {
    const a = (mod(wz, period) / period) * TAU
    const n =
      noise(wx * 0.22, Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0.5) +
      0.4 * noise(wx * 0.6, Math.cos(a) * 4, Math.sin(a) * 4, 2.5)
    return Math.max(0, n + 0.15) * clamp((Math.abs(wx) - 0.45) / 2.4) * 3.4
  }
  for (let x = 0; x < cols; x++) {
    let top = rows
    const side = ((x - cols / 2) / cols) * 1.8 // stessa apertura in ogni formato
    for (let k = 0; k < 90 && top > 0; k++) {
      const dist = 0.7 * 1.036 ** k
      const wz = dist + travel
      const h = height(side * dist * 2.2, wz)
      const sy = Math.floor(horizon + ((1.25 - h) / dist) * (unit / aspect) * 0.55)
      if (sy >= top) continue
      const ridge = dist < 14 && frac(wz) < 0.14
      for (let y = Math.max(0, sy); y < top; y++) {
        const crest = y === sy
        let c = ' '
        let col = DIM
        if (crest) {
          c = h > 1.6 ? '▲' : '─'
          col = h > 1.6 ? BOLD : dist < 8 ? WHITE : GREY
        } else if (ridge) {
          c = dist < 3 ? '=' : '-'
          col = dist < 6 ? GREY : DIM
        } else if (mod(Math.round(side * dist * 4.4), 3) === 0 && dist < 9) c = '·'
        g.set(x, y, c, col)
      }
      top = sy
    }
  }

  // la parola sta nel cielo, sopra il sole
  const word = wordAt(words, Math.floor(t * 6) % 6, 'viaggio')
  const hw = Math.max(3, Math.floor(cy - rad / aspect - 4))
  const m = textMask(displayLines(word, 16, 2), cols, hw, aspect, { fill: 0.9 })
  for (let y = 0; y < hw; y++) for (let x = 0; x < cols; x++) if (m[y * cols + x] > 0.5) g.set(x, y + 3, '█', WHITE)
}

const warp: Phase = (g, t, { p, words }) => {
  const { cols, rows, aspect } = g
  const unit = Math.min(cols, rows * aspect)
  const beat = t * 24
  const i = Math.floor(beat) % 24
  const u = frac(beat)
  const inv = i % 4 === 3
  if (inv) g.fill(0, 0, cols, rows, ' ', INK, WHITE)
  // scie radiali
  const count = Math.floor((cols * rows) / 45)
  for (let n = 0; n < count; n++) {
    const a = hash(n, 1) * TAU
    const z = frac(hash(n, 2) + frac(t * 30 * Number(p.speed)))
    const r = z * z * unit * 1.4 + 2
    const c = Math.cos(a)
    const s = Math.sin(a) / aspect
    const ch = '-\\|/'[Math.round(mod(a, Math.PI) / (Math.PI / 4)) % 4]
    const tail = Math.floor(z * 6) + 1
    for (let k = 0; k < tail; k++) {
      const color = inv ? INK : k === 0 ? BOLD : z > 0.5 ? GREY : DIM
      g.set(Math.round(cols / 2 + c * (r - k)), Math.round(rows / 2 + s * (r - k)), ch, color)
    }
  }
  // parole che arrivano addosso
  const word = wordAt(words, i, 'viaggio')
  const base = textMask(displayLines(word, 9), cols, rows, aspect, { fill: 0.86 })
  const s = 0.15 + u ** 2.2 * 2.6
  for (let y = 0; y < rows; y++) {
    const my = Math.floor((y - rows / 2) / s + rows / 2)
    if (my < 0 || my >= rows) continue
    for (let x = 0; x < cols; x++) {
      const mx = Math.floor((x - cols / 2) / s + cols / 2)
      if (mx < 0 || mx >= cols) continue
      if (base[my * cols + mx] > 0.5) g.set(x, y, u > 0.7 ? '▓' : '█', inv ? INK : WHITE)
    }
  }
}

const PHASES = [
  { name: 'tunnel', fn: tunnel, start: 0 },
  { name: 'terreno', fn: terrain, start: 0.36 },
  { name: 'salto', fn: warp, start: 0.72 },
]

export const voyage: Scene = {
  id: 'voyage',
  name: 'viaggio',
  duration: 15,
  cell: 16,
  params: [
    { key: 'speed', label: 'velocità di volo', type: 'range', min: 1, max: 3, step: 1, def: 1 },
    { key: 'twist', label: 'torsione del tunnel', type: 'range', min: 0, max: 3, step: 0.1, def: 1 },
    { key: 'phase', label: 'fase', type: 'select', options: ['tutte', ...PHASES.map((f) => f.name)], def: 'tutte' },
  ],
  render(g, t, env) {
    const { cols, rows } = g
    const solo = PHASES.findIndex((f) => f.name === env.p.phase)
    let idx = solo
    if (solo < 0) {
      t = mod(t, 1)
      idx = PHASES.length - 1
      while (idx > 0 && t < PHASES[idx].start) idx--
    }
    PHASES[idx].fn(g, t, env)

    // passaggio a blocchi: la fase precedente resiste in celle casuali
    if (solo < 0) {
      const since = mod(t - PHASES[idx].start, 1)
      const w = 0.035
      if (since < w) {
        const chars = g.chars.slice()
        const fg = g.fg.slice()
        const bg = g.bg.slice()
        g.clear()
        PHASES[mod(idx - 1, PHASES.length)].fn(g, t, env)
        const k = smooth(0, 1, since / w)
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const i = y * cols + x
            const h = hash(x >> 3, y >> 1, idx)
            if (h < k) {
              g.chars[i] = chars[i]
              g.fg[i] = fg[i]
              g.bg[i] = bg[i]
            }
            if (k > 0.01 && Math.abs(h - k) < 0.05) g.set(x, y, '█', WHITE)
          }
        }
      }
    }

    clearBands(g)
    header(g, 'viaggio 05', `${PHASES[idx].name} ${idx + 1}/3`)
    for (let x = 0; x < cols; x++) g.set(x, rows - HEAD + 1, x / cols < t ? '█' : '·', x / cols < t ? WHITE : DIM)
  },
}
