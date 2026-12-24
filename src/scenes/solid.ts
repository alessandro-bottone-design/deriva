// 04 solido: 3d in ascii, sdf in morphing oppure un file dell'utente.
import type { Grid } from '../engine/grid'
import { TAU, clamp, frac, hash, lerp, mod, smooth } from '../engine/noise'
import { BOLD, DIM, GREY, LIGHT, WHITE } from '../engine/palette'
import { normalizeWords } from '../engine/words'
import { HEAD, clearBands, footer, header, wordAt } from './caption'
import type { MeshData, Scene, SceneSource } from './types'

const len = Math.hypot
type Sdf = (x: number, y: number, z: number, t: number) => number

const SHAPES: Record<string, Sdf> = {
  toro: (x, y, z) => len(len(x, z) - 0.95, y) - 0.4,
  cubo: (x, y, z) => {
    const qx = Math.abs(x) - 0.82
    const qy = Math.abs(y) - 0.82
    const qz = Math.abs(z) - 0.82
    return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.1
  },
  telaio: (x, y, z) => {
    const b = 1
    const e = 0.13
    const px = Math.abs(x) - b
    const py = Math.abs(y) - b
    const pz = Math.abs(z) - b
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
const SEQUENCE = ['toro', 'sfere', 'telaio', 'onda', 'ottaedro', 'cubo']

function drawMesh(g: Grid, mesh: MeshData, t: number, zoom: number, ramp: string[]) {
  const { cols, rows, aspect } = g
  const { positions, faces } = mesh
  const zbuf = new Float32Array(cols * rows).fill(-1e9)
  const ay = t * TAU
  const ax = 0.35 * Math.sin(t * TAU)
  const cy = Math.cos(ay)
  const sy = Math.sin(ay)
  const cx = Math.cos(ax)
  const sx = Math.sin(ax)
  const scale = Math.min(cols, rows * aspect) * 0.33 * zoom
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
    pts[o + 1] = rows / 2 - (y1 * f * scale) / aspect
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
    const y0 = Math.max(HEAD, Math.floor(Math.min(ay0, by, ccy)))
    const y1 = Math.min(rows - HEAD - 1, Math.ceil(Math.max(ay0, by, ccy)))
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
          // la normale serve solo se il triangolo tocca almeno una cella
          const ux = pts[b + 3] - pts[a + 3]
          const uy = pts[b + 4] - pts[a + 4]
          const uz = pts[b + 2] - pts[a + 2]
          const vx = pts[c + 3] - pts[a + 3]
          const vy = pts[c + 4] - pts[a + 4]
          const vz = pts[c + 2] - pts[a + 2]
          let nx = uy * vz - uz * vy
          let ny = uz * vx - ux * vz
          let nz = ux * vy - uy * vx
          const l = len(nx, ny, nz) || 1
          nx /= l
          ny /= l
          nz /= l
          if (nz < 0) {
            nx = -nx
            ny = -ny
            nz = -nz
          }
          light = clamp(0.15 + Math.max(0, nx * -0.5 + ny * 0.6 + nz * 0.62))
        }
        g.set(x, y, ramp[clamp(Math.ceil(light * (ramp.length - 1)), 1, ramp.length - 1)], light > 0.82 ? BOLD : light < 0.35 ? GREY : LIGHT)
      }
    }
  }
}

function drawImage(g: Grid, source: SceneSource, t: number, ramp: string[]) {
  const { cols, rows } = g
  const lum = source.sample!(cols, rows, g.aspect)
  const scan = frac(t * 2) * 1.3 - 0.15
  const tick = Math.floor(t * 48) % 48
  for (let y = HEAD; y < rows - HEAD; y++) {
    const d = y / rows - scan
    const line = Math.abs(d) < 0.06
    const shift = line ? Math.round((hash(y, tick) - 0.5) * 8) : 0
    for (let x = 0; x < cols; x++) {
      const v = lum[y * cols + clamp(x + shift, 0, cols - 1)]
      if (v < 0) continue
      const i = clamp(Math.floor(v * ramp.length), 0, ramp.length - 1)
      g.set(x, y, ramp[i], line ? BOLD : v < 0.3 ? GREY : v < 0.7 ? LIGHT : WHITE)
    }
  }
}

export const solid: Scene = {
  id: 'solid',
  name: 'solido',
  duration: 6,
  cell: 16,
  params: [
    { key: 'shape', label: 'solido', type: 'select', options: ['sequenza', ...SEQUENCE], def: 'sequenza' },
    { key: 'count', label: 'forme nel loop', type: 'range', min: 2, max: 6, step: 1, def: 3 },
    { key: 'zoom', label: 'grandezza', type: 'range', min: 0.5, max: 1.5, step: 0.05, def: 1 },
    { key: 'floor', label: 'pavimento e sfondo', type: 'toggle', def: true },
  ],
  render(g, t, { p, words, ramp, source, seed }) {
    const { cols, rows, aspect } = g
    const unit = Math.min(cols, rows * aspect)
    const zoom = Number(p.zoom)

    // sfondo: parole che scorrono e pavimento in prospettiva
    if (p.floor) {
      const horizon = Math.floor(rows * 0.64)
      const n = [...((words.length ? words : ['solido']).join(' / ') + ' / ')]
      for (let y = 3; y < horizon; y += 4) {
        const off = (Math.floor(t * n.length) % n.length) * (y % 8 === 3 ? 1 : -1)
        for (let x = 0; x < cols; x++) g.set(x, y, n[mod(x + off + y * 3, n.length)], DIM)
      }
      for (let y = horizon; y < rows - HEAD; y++) {
        const depth = (rows - horizon) / (y - horizon + 1)
        for (let x = 0; x < cols; x++) {
          const wx = ((x - cols / 2) / unit) * depth * 4
          const rail = Math.abs(frac(wx) - 0.5) < (depth * 4) / unit / 2
          const tie = frac(depth * 2 + frac(t * 4)) < 0.14
          g.set(x, y, rail && tie ? '+' : rail ? '│' : tie ? '─' : ' ', depth > 4 ? DIM : GREY)
        }
      }
    }

    let label: string
    if (source?.mesh) {
      drawMesh(g, source.mesh, t, zoom, ramp)
      label = source.name
    } else if (source?.sample) {
      drawImage(g, source, t, ramp)
      label = source.name
    } else {
      const shape = String(p.shape)
      const single = shape in SHAPES
      const n = Number(p.count)
      const i = Math.floor(t * n) % n
      const nameA = single ? shape : SEQUENCE[mod(i + seed, SEQUENCE.length)]
      const nameB = single ? shape : SEQUENCE[mod(((i + 1) % n) + seed, SEQUENCE.length)]
      const m = single ? 0 : smooth(0.6, 1, frac(t * n))
      const A = SHAPES[nameA]
      const B = SHAPES[nameB]
      label = m > 0.5 ? nameB : nameA
      const sdf = (x: number, y: number, z: number) =>
        m === 0 ? A(x, y, z, t) : m === 1 ? B(x, y, z, t) : lerp(A(x, y, z, t), B(x, y, z, t), m)

      const ay = t * TAU
      const ax = 0.55 + 0.35 * Math.sin(t * TAU)
      const cy = Math.cos(ay)
      const sy = Math.sin(ay)
      const cx = Math.cos(ax)
      const sx = Math.sin(ax)
      // ruota un vettore dallo spazio camera a quello dell'oggetto
      const rot = (x: number, y: number, z: number) => {
        const y1 = y * cx - z * sx
        const z1 = y * sx + z * cx
        return [x * cy + z1 * sy, y1, -x * sy + z1 * cy] as const
      }
      const [lx, ly, lz] = rot(-0.55, 0.65, 0.52)
      const [vx, vy, vz] = rot(0, 0, -1)
      const ro = rot(0, 0, 5)
      const scale = 3.6 / (unit * zoom)
      const R2 = 2.1 ** 2
      for (let y = HEAD; y < rows - HEAD; y++) {
        for (let x = 0; x < cols; x++) {
          const sxp = (x - cols / 2 + 0.5) * scale
          const syp = -(y - rows * 0.47) * aspect * scale
          // scarta i raggi che non toccano la sfera di ingombro
          const l = len(sxp, syp, 5)
          const b = 5 * (5 / l)
          if (25 - b * b > R2) continue
          const [dx, dy, dz] = rot(sxp / l, syp / l, -5 / l)
          let dist = 2.6
          let hit = false
          let px = 0
          let py = 0
          let pz = 0
          for (let s = 0; s < 48 && dist < 7.5; s++) {
            px = ro[0] + dx * dist
            py = ro[1] + dy * dist
            pz = ro[2] + dz * dist
            const d = sdf(px, py, pz)
            if (d < 0.008) {
              hit = true
              break
            }
            dist += d * 0.85
          }
          if (!hit) continue
          const e = 0.02
          let nx = sdf(px + e, py, pz) - sdf(px - e, py, pz)
          let ny = sdf(px, py + e, pz) - sdf(px, py - e, pz)
          let nz = sdf(px, py, pz + e) - sdf(px, py, pz - e)
          const nl = len(nx, ny, nz) || 1
          nx /= nl
          ny /= nl
          nz /= nl
          const diff = Math.max(0, nx * lx + ny * ly + nz * lz)
          const rim = 1 - Math.abs(nx * vx + ny * vy + nz * vz)
          const light = clamp(0.2 + diff * 0.8)
          const ch = ramp[clamp(Math.ceil(light * (ramp.length - 1)), 1, ramp.length - 1)]
          g.set(x, y, ch, rim > 0.62 ? BOLD : light < 0.3 ? GREY : LIGHT)
        }
      }
    }

    clearBands(g)
    header(g, 'solido 04', `rot ${String(Math.round(t * 360) % 360).padStart(3, '0')}°`)
    // anche il nome del file passa dalla pulizia: minuscolo e senza emoji
    const name = normalizeWords(label.replace(/\n/g, ' '))[0] ?? 'file'
    footer(g, name)
    const word = wordAt(words, Math.floor(t * (words.length || 1)) % (words.length || 1), 'solido')
    if (cols - word.length > name.length + 4) g.text(cols - word.length, rows - 1, word, GREY)
  },
}
