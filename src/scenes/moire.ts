// manifesto a zone: anelli, scacchiere, righe che interferiscono, blocchi, triangoli, archi a gradini.
import { TAU, frac, hash, mod, rng } from '../engine/noise'
import { BG, INK, MID } from '../engine/palette'
import { dilate, snapper } from './mf-util'
import { makePattern, PATTERNS, type Ctx, type Pattern, type PatternId } from './mf-patterns'
import type { Scene } from './types'

interface Cut {
  axis: 0 | 1
  c: number
  skew: number
  a: Node
  b: Node
}
type Node = Cut | number

/** taglia il riquadro in n zone, sempre la più grande, con tagli anche obliqui */
function layout(n: number, ratio: number, r: () => number): Node {
  interface Leaf { x: number; y: number; w: number; h: number; path: ('a' | 'b')[] }
  let root: Node = 0
  const leaves: Leaf[] = [{ x: 0, y: 0, w: ratio, h: 1, path: [] }]
  for (let k = 1; k < n; k++) {
    let best = 0
    for (let i = 1; i < leaves.length; i++) if (leaves[i].w * leaves[i].h > leaves[best].w * leaves[best].h) best = i
    const L = leaves[best]
    const axis = L.w > L.h * 1.15 ? 0 : L.h > L.w * 1.15 ? 1 : r() < 0.5 ? 0 : 1
    const at = 0.34 + r() * 0.32
    const c = axis === 0 ? (L.x + L.w * at) / ratio : L.y + L.h * at
    const skew = r() < 0.4 ? (r() - 0.5) * 0.5 : 0
    const old: Node = read(root, L.path)
    const cut: Cut = { axis, c, skew, a: old, b: k }
    if (!L.path.length) root = cut
    else (read(root, L.path.slice(0, -1)) as Cut)[L.path[L.path.length - 1]] = cut
    const first: Leaf = { ...L, path: [...L.path, 'a'] }
    const second: Leaf = { ...L, path: [...L.path, 'b'] }
    if (axis === 0) {
      first.w = L.w * at
      second.x = L.x + first.w
      second.w = L.w - first.w
    } else {
      first.h = L.h * at
      second.y = L.y + first.h
      second.h = L.h - first.h
    }
    leaves.splice(best, 1, first, second)
  }
  return root
}
function read(root: Node, path: ('a' | 'b')[]): Node {
  let n = root
  for (const s of path) n = (n as Cut)[s]
  return n
}

export const moire: Scene = {
  id: 'moire',
  name: 'moiré',
  duration: 8,
  pixel: 8,
  subject: 'nessuno',
  params: [
    { key: 'composizione', label: 'composizione', type: 'select', options: ['misto', ...PATTERNS], def: 'misto' },
    { key: 'zone', label: 'zone', type: 'range', min: 2, max: 4, step: 1, def: 3 },
    { key: 'scala', label: 'scala', type: 'range', min: 0.5, max: 2, step: 0.1, def: 1 },
    { key: 'deformazione', label: 'deformazione', type: 'range', min: 0, max: 1, step: 0.05, def: 0.55 },
    { key: 'strappo', label: 'strappo', type: 'range', min: 0, max: 1, step: 0.05, def: 0.4 },
    { key: 'innesto', label: 'innesto del soggetto', type: 'select', options: ['intarsio', 'ritaglio'], def: 'intarsio' },
    { key: 'tono', label: 'tono medio', type: 'toggle', def: false },
  ],
  dot: (pixel) => pixel,
  render(r, t, env) {
    const d = r.dot
    const margin = Math.max(1, Math.round(72 / d))
    const x0 = margin
    const y0 = margin
    const w = Math.max(4, Math.round(r.W / d) - margin * 2)
    const h = Math.max(4, Math.round(r.H / d) - margin * 2)
    const U = Math.min(w, h)

    const zones = Math.round(Number(env.p.zone))
    const def = Number(env.p.deformazione)
    const tear = Number(env.p.strappo)
    const choice = String(env.p.composizione)
    const snap = snapper(env.motion)
    const phase = t * TAU

    const R = rng(Math.floor(hash(env.seed, 17, 3) * 4294967296))
    const tree = layout(zones, w / h, R)
    const ctx: Ctx = {
      w, h, U, t, phase, def, snap, noise: env.noise,
      scale: Number(env.p.scala) * Math.max(0.55, Math.sqrt(U / 117)),
    }

    // centro di ogni zona, per ancorare anelli e archi
    const sum = Array.from({ length: zones }, () => [0, 0, 0])
    const find = (u: number, v: number): number => {
      let n = tree
      while (typeof n !== 'number') {
        const pos = n.axis === 0 ? u - n.skew * (v - 0.5) : v - n.skew * (u - 0.5)
        n = pos < n.c ? n.a : n.b
      }
      return n
    }
    for (let j = 0; j < 40; j++)
      for (let i = 0; i < 40; i++) {
        const s = sum[find((i + 0.5) / 40, (j + 0.5) / 40)]
        s[0] += (i + 0.5) / 40
        s[1] += (j + 0.5) / 40
        s[2]++
      }

    // motivi senza ripetizioni; il primo ruota con il seed, così i seed vicini cambiano molto
    const pool: PatternId[] = [...PATTERNS]
    for (let i = pool.length - 1; i > 0; i--) {
      const k = (R() * (i + 1)) | 0
      ;[pool[i], pool[k]] = [pool[k], pool[i]]
    }
    const lead = PATTERNS[mod(env.seed, PATTERNS.length)]
    pool.splice(pool.indexOf(lead), 1)
    pool.unshift(lead)
    const patterns: Pattern[] = sum.map((s, i) => {
      const id = choice === 'misto' ? pool[i % pool.length] : (choice as PatternId)
      const n = Math.max(1, s[2])
      return makePattern(id, ctx, (s[0] / n) * w, (s[1] / n) * h, R)
    })

    // un grande occhio di anelli a cavallo delle zone
    const eye = choice === 'misto' && R() < 0.6
    const eyeX = (0.22 + R() * 0.56) * w
    const eyeY = (0.22 + R() * 0.56) * h
    const eyeR = U * (0.17 + R() * 0.13)
    const eyeP = Math.max(2, Math.round((3 + R() * 3) * ctx.scale))
    const eyeSquash = 0.7 + R() * 0.6

    const zoneTone = env.p.tono && zones > 1 ? (R() * zones) | 0 : -1

    // soggetto campionato a mezza risoluzione; le parole punto per punto, o le aste si perdono
    let lum: Float32Array | null = null
    let body: Uint8Array | null = null
    let halo: Uint8Array | null = null
    const q = env.subjectId === 'parole' ? 1 : 2
    const sc = Math.ceil(w / q)
    const sr = Math.ceil(h / q)
    if (env.subjectId !== 'nessuno') {
      // le parole in un riquadro basso, o nel verticale le lettere diventano aste
      const bh = env.subjectId === 'parole' ? Math.min(sr, Math.round(sc * 0.78)) : sr
      const sample = env.subject(sc, bh)
      lum = new Float32Array(sc * sr).fill(-1)
      lum.set(sample, ((sr - bh) >> 1) * sc)
      // le aste delle lettere si ingrossano di un punto
      if (env.subjectId === 'parole')
        for (let i = lum.length - 1; i > 0; i--) if (i % sc) lum[i] = Math.max(lum[i], lum[i - 1])
      body = new Uint8Array(sc * sr)
      for (let i = 0; i < body.length; i++) body[i] = lum[i] >= 0 ? 1 : 0
      halo = dilate(body, sc, sr, env.subjectId === 'parole' ? 3 : U < 60 ? 1 : 2)
    }
    const cutout = env.p.innesto === 'ritaglio'

    r.clear(BG)
    const bend = def * U * 0.07
    const period = Math.max(3, Math.round(4 * Math.min(1.5, ctx.scale)))
    for (let y = 0; y < h; y++) {
      // fasce sfilacciate a dente di sega
      const band = Math.floor(y / 6)
      let shift = 0
      if (hash(band, env.seed, 5) < tear * 0.65) {
        const amp = tear * (1 + hash(band, env.seed, 6) * 2.5)
        shift = Math.round((y % 6) * amp * Math.sin(phase + hash(band, env.seed, 7) * TAU))
      }
      const v = y / h
      for (let x = 0; x < w; x++) {
        const px = x + shift
        const zu = px / w + (snap(Math.sin(v * 9 + phase) * bend)) / w
        const zv = v + snap(Math.sin((x / w) * 7 - phase) * bend) / h
        const z = find(zu, zv)
        let on = patterns[z](px, y)
        if (eye) {
          const dx = (px - eyeX) * eyeSquash
          const dy = y - eyeY
          const q = Math.sqrt(dx * dx + dy * dy)
          const edge = eyeR * (1 + 0.08 * def * Math.sin(phase * 2))
          if (q < edge) on = q < eyeP * 1.4 ? 1 : Math.floor(q / eyeP - frac(t * 2) * 2 + 8) & 1
          else if (q < edge + eyeP) on = on ^ 1
        }
        let color = on ? (z === zoneTone ? MID : INK) : BG
        if (halo && cutout) {
          // il motivo vive solo dentro la sagoma, chiusa da un filo pieno
          const k = ((y / q) | 0) * sc + ((x / q) | 0)
          if (!body![k]) color = BG
          else if (!body![k - 1] || !body![k + 1] || !body![k - sc] || !body![k + sc]) color = INK
        } else if (halo) {
          const k = ((y / q) | 0) * sc + ((x / q) | 0)
          if (body![k]) {
            const l = lum![k]
            {
              // le aste sottili restano quasi piene, o le lettere si sbriciolano
              const least = env.subjectId === 'parole' ? period - 1 : 1
              const duty = Math.max(least, Math.min(period, Math.round((0.2 + l * 0.85) * period)))
              color = mod(y - Math.round(t * period * 2), period) < duty ? INK : BG
            }
          } else if (halo[k]) color = BG
        }
        if (color !== BG) r.data[(y + y0) * r.cols + x + x0] = color
      }
    }
  },
}
