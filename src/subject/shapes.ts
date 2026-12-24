// forme 3d (sdf) in morphing: luminanza per cella. periodiche in t.
import { TAU, clamp, frac, lerp, mod, smooth } from '../engine/noise'
import type { ShapeId } from '../engine/types'

const len = Math.hypot
type Sdf = (x: number, y: number, z: number, t: number) => number

const SDF: Record<Exclude<ShapeId, 'sequenza'>, Sdf> = {
  toro: (x, y, z) => len(len(x, z) - 0.95, y) - 0.4,
  cubo: (x, y, z) => {
    const qx = Math.abs(x) - 0.82
    const qy = Math.abs(y) - 0.82
    const qz = Math.abs(z) - 0.82
    return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.1
  },
  telaio: (x, y, z) => {
    const e = 0.13
    const px = Math.abs(x) - 1
    const py = Math.abs(y) - 1
    const pz = Math.abs(z) - 1
    const qx = Math.abs(px + e) - e
    const qy = Math.abs(py + e) - e
    const qz = Math.abs(pz + e) - e
    const edge = (a: number, c: number, d: number) =>
      len(Math.max(a, 0), Math.max(c, 0), Math.max(d, 0)) + Math.min(Math.max(a, c, d), 0)
    return Math.min(edge(px, qy, qz), edge(qx, py, qz), edge(qx, qy, pz))
  },
  sfere: (x, y, z, t) => {
    let d = 9
    for (let i = 0; i < 4; i++) {
      const a = TAU * (frac(t * 2) + i / 4)
      const s = len(x - Math.cos(a) * 0.8, y - Math.sin(a * 2 + i) * 0.45, z - Math.sin(a) * 0.8) - 0.48
      const h = clamp(0.5 + (0.5 * (s - d)) / 0.5)
      d = lerp(s, d, h) - 0.5 * h * (1 - h)
    }
    return d
  },
  ottaedro: (x, y, z) => (Math.abs(x) + Math.abs(y) + Math.abs(z) - 1.45) * 0.577,
  onda: (x, y, z, t) =>
    len(x, y, z) - 1.05 - 0.16 * Math.sin(5 * x + TAU * frac(t * 3)) * Math.sin(5 * y) * Math.sin(5 * z + TAU * frac(t * 2)),
}
const SEQUENCE = Object.keys(SDF) as (keyof typeof SDF)[]

export function renderShape(shape: ShapeId, cols: number, rows: number, t: number, seed: number): Float32Array {
  const out = new Float32Array(cols * rows).fill(-1)
  const n = 3
  const i = Math.floor(t * n) % n
  const single = shape !== 'sequenza'
  const A = SDF[single ? shape : SEQUENCE[mod(i + seed, SEQUENCE.length)]]
  const B = single ? A : SDF[SEQUENCE[mod(((i + 1) % n) + seed, SEQUENCE.length)]]
  const m = single ? 0 : smooth(0.6, 1, frac(t * n))
  const sdf: Sdf = (x, y, z, u) => (m === 0 ? A(x, y, z, u) : lerp(A(x, y, z, u), B(x, y, z, u), m))

  const ay = t * TAU
  const ax = 0.55 + 0.35 * Math.sin(t * TAU)
  const cy = Math.cos(ay)
  const sy = Math.sin(ay)
  const cx = Math.cos(ax)
  const sx = Math.sin(ax)
  // dallo spazio camera a quello dell'oggetto
  const rot = (x: number, y: number, z: number): [number, number, number] => {
    const y1 = y * cx - z * sx
    const z1 = y * sx + z * cx
    return [x * cy + z1 * sy, y1, -x * sy + z1 * cy]
  }
  const [lx, ly, lz] = rot(-0.55, 0.65, 0.52)
  const ro = rot(0, 0, 5)
  const scale = 3.5 / Math.max(1, Math.min(cols, rows))
  const R2 = 2.1 ** 2
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const u = (x - cols / 2 + 0.5) * scale
      const v = -(y - rows / 2 + 0.5) * scale
      const l = len(u, v, 5)
      const b = 25 / l
      if (25 - b * b > R2) continue
      const [dx, dy, dz] = rot(u / l, v / l, -5 / l)
      let dist = 2.6
      let hit = false
      let px = 0
      let py = 0
      let pz = 0
      for (let s = 0; s < 40 && dist < 7.5; s++) {
        px = ro[0] + dx * dist
        py = ro[1] + dy * dist
        pz = ro[2] + dz * dist
        const d = sdf(px, py, pz, t)
        if (d < 0.01) {
          hit = true
          break
        }
        dist += d * 0.85
      }
      if (!hit) continue
      const e = 0.02
      const d0 = sdf(px, py, pz, t)
      const nx = sdf(px + e, py, pz, t) - d0
      const ny = sdf(px, py + e, pz, t) - d0
      const nz = sdf(px, py, pz + e, t) - d0
      const nl = len(nx, ny, nz) || 1
      out[y * cols + x] = clamp(0.2 + Math.max(0, (nx * lx + ny * ly + nz * lz) / nl) * 0.8)
    }
  }
  return out
}
