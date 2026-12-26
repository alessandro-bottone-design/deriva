// numeri casuali con seed, hash e piccola matematica. tutto deterministico.

export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
export const smooth = (a: number, b: number, v: number): number => {
  const k = clamp((v - a) / (b - a))
  return k * k * (3 - 2 * k)
}
export const frac = (v: number): number => v - Math.floor(v)
export const mod = (v: number, n: number): number => ((v % n) + n) % n

/** hash intero -> [0,1) */
export function hash(a: number, b = 0, c = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
