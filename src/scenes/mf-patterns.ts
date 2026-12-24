// i motivi del moiré: ognuno risponde 0 o 1 per punto. tutti periodici in t.
import { TAU, hash, mod, type Noise4 } from '../engine/noise'

export const PATTERNS = ['anelli', 'scacchi', 'righe', 'blocchi', 'triangoli', 'archi', 'flusso'] as const
export type PatternId = (typeof PATTERNS)[number]
export type Pattern = (x: number, y: number) => number

export interface Ctx {
  w: number
  h: number
  U: number
  t: number
  phase: number
  def: number
  scale: number
  noise: Noise4
  snap: (v: number) => number
}

export function makePattern(id: PatternId, c: Ctx, cx: number, cy: number, R: () => number): Pattern {
  const { t, phase, def, U, snap } = c
  const size = (base: number, min = 2) => Math.max(min, Math.round(base * c.scale))
  const sign = () => (R() < 0.5 ? -1 : 1)
  const seed = (R() * 1e6) | 0

  if (id === 'anelli') {
    const P = size(4 + R() * 3, 3)
    const P2 = size(4 + R() * 4, 3)
    const ax = cx + (R() - 0.5) * U * 0.7
    const ay = cy + (R() - 0.5) * U * 0.7
    const bx = cx + (R() - 0.5) * U * 0.9
    const by = cy + (R() - 0.5) * U * 0.9
    const orbit = U * 0.08 * def
    const square = R() < 0.3 ? 1 : 0
    const dir = sign()
    const x2 = bx + snap(Math.cos(phase) * orbit)
    const y2 = by + snap(Math.sin(phase) * orbit)
    // ogni sistema di anelli avanza di un numero intero di coppie
    const flow = dir * t * P * 4
    const flow2 = dir * t * P2 * 4
    return (x, y) => {
      const dx = x - ax
      const dy = y - ay
      const r1 = square ? Math.max(Math.abs(dx), Math.abs(dy)) + Math.min(Math.abs(dx), Math.abs(dy)) * 0.4 : Math.sqrt(dx * dx + dy * dy)
      const ex = x - x2
      const ey = y - y2
      const r2 = Math.sqrt(ex * ex + ey * ey)
      return (Math.floor((r1 - flow) / P) ^ Math.floor((r2 + flow2) / (P2 * 2))) & 1
    }
  }

  if (id === 'scacchi') {
    const S = size(5 + R() * 4, 3)
    const half = U * (0.35 + R() * 0.25)
    const ox = cx + (R() - 0.5) * U * 0.3
    const oy = cy + (R() - 0.5) * U * 0.3
    const vertical = R() < 0.5
    const waist = 0.22 + 0.2 * (1 - def)
    const sway = Math.sin(phase) * def * 0.22
    const dir = sign()
    return (x, y) => {
      let u = vertical ? y - oy : x - ox
      let v = vertical ? x - ox : y - oy
      // clessidra: le caselle si stringono verso il centro
      const k = Math.min(1.5, waist + Math.abs(v) / half + sway * Math.sin((v / half) * 3))
      u = u / k + Math.sin((v / half) * 2.4 + phase) * S * def
      v = v + Math.sin((u / half) * 2.1 - phase) * S * def * 0.7
      return (Math.floor(snap(u + dir * t * S * 4) / S) + Math.floor(v / S)) & 1
    }
  }

  if (id === 'righe') {
    const P = size(3 + R() * 2.5, 3)
    const vertical = R() < 0.5
    const f1 = (1.5 + R() * 2.5) / U
    const f2 = (1 + R() * 2) / U
    const A = U * (0.05 + 0.13 * def)
    const slope = (R() - 0.5) * 1.6
    const wide = size(14 + R() * 14, 6)
    const dir = sign()
    return (x, y) => {
      const u = vertical ? y : x
      const v = vertical ? x : y
      const a = v + snap(A * Math.sin(u * f1 * TAU + phase) + A * 0.5 * Math.sin((u + v) * f2 * TAU - phase))
      const b = u + v * slope + A * 1.6 * Math.sin(v * f2 * TAU + phase)
      return (Math.floor((a - dir * t * P * 4) / P) ^ (mod(Math.floor((b + dir * t * wide * 2) / wide), 2) & 1)) & 1
    }
  }

  if (id === 'blocchi') {
    const S = size(7 + R() * 5, 3)
    const n = 6
    const vertical = R() < 0.5
    return (x, y) => {
      const u = vertical ? y : x
      const v = vertical ? x : y
      // nastri di altezza diversa, ognuno con il suo passo
      const big = Math.floor(v / (S * 2))
      const row = hash(big, seed, 1) < 0.5 ? big * 2 : big * 2 + (v - big * S * 2 >= S * 1.25 ? 1 : 0)
      const dir = hash(row, seed, 2) < 0.5 ? -1 : 1
      const width = S * (hash(row, seed, 3) < 0.3 ? 2 : 1)
      const step = snap(u + dir * t * n * width + hash(row, seed, 4) * 97)
      const cell = mod(Math.floor(step / width), n)
      const k = hash(cell, row, seed)
      if (k < 0.42) return 1
      if (k < 0.6) return mod(step, width) < width / 2 ? 1 : 0
      if (k < 0.68) return Math.floor(u / 2) & 1
      return 0
    }
  }

  if (id === 'triangoli') {
    const S = size(10 + R() * 9, 4)
    const slide = sign()
    return (x, y) => {
      const j = Math.floor(y / S)
      const sx = x + snap((j & 1 ? slide : -slide) * Math.sin(phase + j) * S * 0.6 * def)
      const i = Math.floor(sx / S)
      const u = (sx - i * S + 0.5) / S
      const v = (y - j * S + 0.5) / S
      const o = (((hash(i, j, seed) * 4) | 0) + Math.floor(t * 4 + hash(j, i, seed + 1))) & 3
      let inside = o === 0 ? u + v < 1 : o === 1 ? u > v : o === 2 ? u + v > 1 : u < v
      // qualche tessera porta un secondo triangolo
      if (hash(i, j, seed + 2) < 0.3) inside = o & 1 ? u < v !== u + v < 1 : u > v !== u + v > 1
      return inside ? 1 : 0
    }
  }

  if (id === 'archi') {
    const S = size(30 + R() * 22, 8)
    const P = size(3 + R() * 2.5)
    const tooth = size(5, 2)
    const dir = sign()
    return (x, y) => {
      const i = Math.floor(x / S)
      const j = Math.floor(y / S)
      const corner = (hash(i, j, seed) * 4) | 0
      let u = x - i * S + 0.5
      let v = y - j * S + 0.5
      if (hash(i, j, seed + 3) < 0.24) {
        // semicerchio pieno con pettine sotto
        const dx = u - S / 2
        const dy = v - S * 0.72
        if (dy > 0) return mod(Math.floor((x + dir * t * tooth * 4) / tooth), 2)
        const q = Math.sqrt(dx * dx + dy * dy)
        const rad = S * (0.42 + 0.06 * def * Math.sin(phase + i + j))
        return q < rad ? 0 : 1
      }
      if (corner & 1) u = S - u
      if (corner & 2) v = S - v
      const q = Math.sqrt(u * u + v * v)
      return Math.floor((q - dir * t * P * 4) / P + (q > S ? 1 : 0)) & 1
    }
  }

  // flusso: righe trascinate da un campo di rumore, con grana
  const P = size(3 + R() * 2, 3)
  const f = (1.1 + R() * 1.1) / U
  const A = U * (0.14 + 0.3 * def)
  const tilt = (R() - 0.5) * 1.4
  const ca = Math.cos(phase) * 0.35
  const sa = Math.sin(phase) * 0.35
  const dir = sign()
  return (x, y) => {
    const n = c.noise(x * f + seed * 0.001, y * f, ca, sa)
    const a = y + x * tilt + n * A
    let on = Math.floor((a - dir * t * P * 4) / P) & 1
    if (n > 0.18 && hash(x >> 1, y, seed) < (n - 0.18) * 1.6) on ^= 1
    return on
  }
}
