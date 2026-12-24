// il soggetto per glifi e mosaico: con "nessuno" diventa un campo di rumore a isole.
import { loopNoise } from '../engine/noise'
import type { SceneEnv } from './types'

export function gmSubject(env: SceneEnv, t: number, cols: number, rows: number): Float32Array {
  if (env.subjectId !== 'nessuno') return env.subject(cols, rows)
  const out = new Float32Array(cols * rows)
  const s = 2.6 / Math.min(cols, rows)
  const ox = (env.seed % 211) * 1.37
  const oy = (env.seed % 97) * 2.11
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const u = (x - cols / 2) * s
      const v = (y - rows / 2) * s
      const warp = loopNoise(env.noise, u * 0.7 + oy, v * 0.7 + ox, t, 0.35)
      const n = loopNoise(env.noise, u + warp * 0.7 + ox, v - warp * 0.7 + oy, t, 0.45)
      out[y * cols + x] = n > -0.02 ? Math.min(1, 0.22 + (n + 0.02) * 1.35) : -1
    }
  }
  return out
}
