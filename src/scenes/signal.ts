// 01 segnale: terminale brutalista, pannelli di dati che si ridisegnano a tempo.
import type { Grid } from '../engine/grid'
import { TAU, clamp, frac, hash, loopNoise, mod, rng } from '../engine/noise'
import { BOLD, DIM, GREY, INK, INKBOLD, LIGHT, NONE, WHITE } from '../engine/palette'
import { textMask } from '../engine/textmask'
import { displayLines } from '../engine/words'
import { footer, header, wordAt } from './caption'
import type { Scene, SceneEnv } from './types'

const HEX = '0123456789abcdef'
const SPARK = ' ▏▎▍▌▋▊▉█'

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

// divide lo spazio in pannelli (bsp con seed)
function split(q: Rect, depth: number, r: () => number, aspect: number, out: Rect[]): Rect[] {
  const { x, y, w, h } = q
  const wide = w > h * aspect * 1.1
  const canX = w >= 30
  const canY = h >= 14
  if (depth <= 0 || (!canX && !canY)) {
    out.push(q)
    return out
  }
  const vertical = canX && (wide || !canY)
  const cut = 0.32 + r() * 0.36
  if (vertical) {
    const a = Math.round(w * cut)
    split({ x, y, w: a - 1, h }, depth - 1, r, aspect, out)
    split({ x: x + a, y, w: w - a, h }, depth - 1, r, aspect, out)
  } else {
    const a = Math.round(h * cut)
    split({ x, y, w, h: a }, depth - 1, r, aspect, out)
    split({ x, y: y + a, w, h: h - a }, depth - 1, r, aspect, out)
  }
  return out
}

type Panel = (g: Grid, q: Rect, t: number, s: number, env: SceneEnv) => void

const PANELS: Record<'esa' | 'onda' | 'barre' | 'registro' | 'matrice' | 'codice' | 'parola', Panel> = {
  esa(g, { x, y, w, h }, t, s) {
    const off = Math.floor(t * 64)
    for (let j = 0; j < h; j++) {
      const row = mod(j + off, 64)
      let str = (row * 16).toString(16).padStart(4, '0') + '  '
      for (let i = 0; str.length < w; i++) {
        const n = (hash(row, i, s) * 256) | 0
        str += HEX[n >> 4] + HEX[n & 15] + ' '
      }
      if (hash(row, s, 9) > 0.9) g.text(x, y + j, str, INKBOLD, WHITE, w)
      else g.text(x, y + j, str, j % 2 ? DIM : GREY, undefined, w)
    }
  },
  onda(g, { x, y, w, h }, t, s, { noise }) {
    for (let i = 0; i < w; i++) {
      const env = 0.35 + 0.65 * Math.abs(loopNoise(noise, i * 0.05 + s, 0, t, 1.5))
      const v = Math.sin((i / w) * TAU * (2 + (s % 4)) + frac(t * 4) * TAU) * env
      const py = Math.round((0.5 - v * 0.48) * (h - 1))
      const mid = (h - 1) >> 1
      g.set(x + i, y + mid, '·', DIM)
      for (let j = Math.min(py, mid); j <= Math.max(py, mid); j++) g.set(x + i, y + j, '│', GREY)
      g.set(x + i, y + py, '█', WHITE)
    }
  },
  barre(g, { x, y, w, h }, t, s, { noise }) {
    for (let j = 0; j < h; j += 2) {
      const v = clamp(0.5 + loopNoise(noise, j * 0.7 + s, 2, t * 2, 1.4) * 0.8, 0.04, 1)
      const label = `ch${String(j / 2 + 1).padStart(2, '0')} `
      const tail = ` ${String(Math.round(v * 99)).padStart(2, '0')}`
      const len = Math.max(1, w - label.length - tail.length)
      g.text(x, y + j, label, DIM, undefined, w)
      const full = v * len
      for (let i = 0; i < len; i++) {
        const c = i < Math.floor(full) ? '█' : i < full ? SPARK[Math.floor(frac(full) * 8)] : '·'
        g.set(x + label.length + i, y + j, c, i >= full ? DIM : v > 0.75 ? WHITE : GREY)
      }
      g.text(x + label.length + len, y + j, tail, v > 0.75 ? BOLD : GREY)
    }
  },
  registro(g, { x, y, w, h }, t, s, { words }) {
    const verbs = ['avvia', 'leggi', 'unisci', 'emetti', 'carica', 'traccia', 'lega', 'rendi']
    const N = 24
    const head = Math.floor(t * N)
    for (let j = 0; j < h; j++) {
      const line = mod(head - (h - 1 - j), N)
      const verb = verbs[(hash(line, s) * verbs.length) | 0]
      const last = j === h - 1
      let str = `> ${verb} ${wordAt(words, line + s, '...')}`
      const alert = !last && hash(line, s, 2) > 0.8
      if (last) str = str.slice(0, Math.floor(clamp(frac(t * N) * 1.6) * str.length)) + '█'
      else str = `${str.slice(0, Math.max(0, w - 5))}${alert ? '  [!]' : '  ok'}`
      if (alert) g.text(x, y + j, str, INKBOLD, WHITE, w)
      else g.text(x, y + j, str, last ? BOLD : GREY, undefined, w)
    }
  },
  matrice(g, { x, y, w, h }, t, s) {
    const scan = frac(t * 2 + (s % 10) / 10) * (w + h)
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i += 2) {
        const d = scan - (i * 0.6 + j)
        const on = hash(i, j, s) > 0.72
        if (d > 0 && d < 3) g.set(x + i, y + j, '█', WHITE)
        else g.set(x + i, y + j, on ? '■' : '·', on ? (d > 0 && d < 12 ? WHITE : GREY) : DIM)
      }
    }
  },
  codice(g, { x, y, w, h }, t, s) {
    const off = Math.floor(t * 48)
    for (let i = 0; i < w; i++) {
      const n = hash(mod(i + off, 48), s)
      const c = n > 0.66 ? '█' : n > 0.45 ? '▌' : ' '
      for (let j = 0; j < h - 2; j++) g.set(x + i, y + j, c, LIGHT)
    }
    g.text(x, y + h - 1, `8 ${String((hash(s) * 1e9) | 0).padStart(9, '0')} ${s % 10}`, GREY, undefined, w)
  },
  parola(g, { x, y, w, h }, t, s, { words }) {
    const beat = Math.floor(t * 8) % 8
    const word = wordAt(words, beat + s, 'segnale')
    const inv = beat % 4 === 3
    if (inv) g.fill(x - 1, y, w + 2, h, ' ', INK, WHITE)
    // nei pannelli stretti la parola va a capo prima, così le lettere restano leggibili
    const m = textMask(displayLines(word, Math.max(3, Math.min(10, Math.floor(w / 4))), 4), w, h, g.aspect, { fill: 0.94, stretch: true, gap: 0.12 })
    const wipe = clamp(0.2 + frac(t * 8) * 4) // mai vuoto, nemmeno nel primo fotogramma
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        if (i > wipe * w) break
        const v = m[j * w + i]
        if (v > 0.6) g.set(x + i, y + j, '█', inv ? INK : WHITE)
        else if (v > 0.2) g.set(x + i, y + j, '▒', inv ? INK : GREY)
      }
    }
  },
}

export const signal: Scene = {
  id: 'signal',
  name: 'segnale',
  duration: 8,
  cell: 16,
  params: [
    { key: 'depth', label: 'suddivisioni', type: 'range', min: 1, max: 5, step: 1, def: 3 },
    { key: 'glitch', label: 'disturbo', type: 'range', min: 0, max: 1, step: 0.05, def: 0.5 },
    { key: 'shuffle', label: 'cambi di disposizione', type: 'range', min: 1, max: 8, step: 1, def: 2 },
  ],
  render(g, t, env) {
    const { p, seed, words } = env
    const { cols, rows, aspect } = g
    const shuffle = Number(p.shuffle)
    const layout = Math.floor(t * shuffle) % shuffle
    const r = rng(seed * 31 + layout * 977)
    const panels = split({ x: 0, y: 2, w: cols, h: rows - 4 }, Number(p.depth), r, aspect, [])

    // il pannello più grande ospita sempre la parola
    const order = panels.map((_, i) => i).sort((a, b) => panels[b].w * panels[b].h - panels[a].w * panels[a].h)
    const kinds = ['registro', 'barre', 'onda', 'esa', 'matrice', 'codice'] as const
    const start = Math.floor(r() * kinds.length)
    order.forEach((idx, rank) => {
      const q = panels[idx]
      const kind = rank === 0 ? 'parola' : kinds[(start + rank) % kinds.length]
      g.box(q.x, q.y, q.w, q.h, rank === 0 ? GREY : DIM)
      const title = ` ${String(idx + 1).padStart(2, '0')}.${kind} `
      if (rank === 0) g.text(q.x + 2, q.y, title, INKBOLD, WHITE, q.w - 4)
      else g.text(q.x + 2, q.y, title, GREY, undefined, q.w - 4)
      const inner = { x: q.x + 2, y: q.y + 1, w: q.w - 4, h: q.h - 2 }
      if (inner.w > 2 && inner.h > 0) PANELS[kind](g, inner, t, idx * 7 + layout + seed, env)
    })

    // testata e piede
    const beat8 = Math.floor(t * 8)
    const tc = `00:${String(beat8).padStart(2, '0')}:${String(Math.floor(frac(t * 8) * 30)).padStart(2, '0')}`
    header(g, 'segnale 01', tc)
    footer(g, wordAt(words, beat8 % 8, 'segnale'))
    const fy = rows - 1
    const from = Math.min(cols, wordAt(words, beat8 % 8, 'segnale').length + 2)
    const span = cols - from
    for (let i = 0; i < span; i++) g.set(from + i, fy, i / span < t ? '▀' : '·', i / span < t ? WHITE : DIM)

    // disturbo: righe intere traslate e invertite, solo per un istante dopo ogni battuta
    const beat = Math.floor(t * 16) % 16
    const glitch = Number(p.glitch)
    if (glitch > 0 && frac(t * 16) < 0.3 * glitch) {
      const n = Math.ceil(glitch * 5)
      for (let k = 0; k < n; k++) {
        const y = 3 + Math.floor(hash(beat, k, seed) * (rows - 6))
        const hh = 1 + Math.floor(hash(beat, k, 4) * 3)
        const dx = Math.round((hash(beat, k, 8) - 0.5) * cols * 0.3 * glitch)
        for (let j = y; j < Math.min(rows - 2, y + hh); j++) {
          const i0 = j * cols
          const c = g.chars.slice(i0, i0 + cols)
          const f = g.fg.slice(i0, i0 + cols)
          const b = g.bg.slice(i0, i0 + cols)
          for (let x = 0; x < cols; x++) {
            const from = mod(x - dx, cols)
            const invert = k === 0 && j === y && b[from] === NONE
            g.set(x, j, c[from], invert ? INK : f[from], invert ? WHITE : b[from])
          }
        }
      }
    }
  },
}
