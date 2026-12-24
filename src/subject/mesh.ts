// rasterizzatore dei modelli dell'utente: luminanza per cella, un giro completo per loop.
import { TAU, clamp } from '../engine/noise'
import type { MeshData } from '../scenes/types'

export function renderMesh(mesh: MeshData, cols: number, rows: number, t: number): Float32Array {
  const { positions, faces } = mesh
  const out = new Float32Array(cols * rows).fill(-1)
  const zbuf = new Float32Array(cols * rows).fill(-1e9)
  const ay = t * TAU
  const ax = 0.35 * Math.sin(t * TAU)
  const cy = Math.cos(ay)
  const sy = Math.sin(ay)
  const cx = Math.cos(ax)
  const sx = Math.sin(ax)
  const scale = Math.min(cols, rows) * 0.33
  // per vertice: x schermo, y schermo, profondità, x e y ruotate
  const pts = new Float32Array((positions.length / 3) * 5)
  for (let i = 0, o = 0; i < positions.length; i += 3, o += 5) {
    const x = positions[i]
    const y = positions[i + 1]
    const z = positions[i + 2]
    const x1 = x * cy + z * sy
    const z1 = -x * sy + z * cy
    const y1 = y * cx - z1 * sx
    const z2 = y * sx + z1 * cx
    const f = 3.5 / (3.5 - z2)
    pts[o] = cols / 2 + x1 * f * scale
    pts[o + 1] = rows / 2 - y1 * f * scale
    pts[o + 2] = z2
    pts[o + 3] = x1
    pts[o + 4] = y1
  }
  for (let f = 0; f < faces.length; f += 3) {
    const a = faces[f] * 5
    const b = faces[f + 1] * 5
    const c = faces[f + 2] * 5
    const ax0 = pts[a]
    const ay0 = pts[a + 1]
    const bx = pts[b]
    const by = pts[b + 1]
    const ccx = pts[c]
    const ccy = pts[c + 1]
    const area = (bx - ax0) * (ccy - ay0) - (by - ay0) * (ccx - ax0)
    if (!(Math.abs(area) > 1e-6)) continue
    const x0 = Math.max(0, Math.floor(Math.min(ax0, bx, ccx)))
    const x1 = Math.min(cols - 1, Math.ceil(Math.max(ax0, bx, ccx)))
    const y0 = Math.max(0, Math.floor(Math.min(ay0, by, ccy)))
    const y1 = Math.min(rows - 1, Math.ceil(Math.max(ay0, by, ccy)))
    let light = -1
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5
        const py = y + 0.5
        const w0 = ((bx - px) * (ccy - py) - (by - py) * (ccx - px)) / area
        const w1 = ((ccx - px) * (ay0 - py) - (ccy - py) * (ax0 - px)) / area
        const w2 = 1 - w0 - w1
        if (w0 < 0 || w1 < 0 || w2 < 0) continue
        const z = w0 * pts[a + 2] + w1 * pts[b + 2] + w2 * pts[c + 2]
        const i = y * cols + x
        if (z <= zbuf[i]) continue
        zbuf[i] = z
        if (light < 0) {
          const ux = pts[b + 3] - pts[a + 3]
          const uy = pts[b + 4] - pts[a + 4]
          const uz = pts[b + 2] - pts[a + 2]
          const vx = pts[c + 3] - pts[a + 3]
          const vy = pts[c + 4] - pts[a + 4]
          const vz = pts[c + 2] - pts[a + 2]
          let nx = uy * vz - uz * vy
          let ny = uz * vx - ux * vz
          let nz = ux * vy - uy * vx
          if (nz < 0) {
            nx = -nx
            ny = -ny
            nz = -nz
          }
          const l = Math.hypot(nx, ny, nz) || 1
          light = clamp(0.2 + Math.max(0, (nx * -0.5 + ny * 0.6 + nz * 0.62) / l))
        }
        out[i] = light
      }
    }
  }
  return out
}
