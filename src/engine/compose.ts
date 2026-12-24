// un fotogramma di un pezzo al tempo u: funzione pura di (u, seed, parametri).
import { SCENE_MAP } from '../scenes'
import type { SceneSource } from '../scenes/types'
import { sampleSubject } from '../subject'
import { frac, type Noise4 } from './noise'
import type { Raster } from './raster'
import type { SceneConfig, SceneId } from './types'

/** con il movimento a scatti il tempo avanza a gradini: da 8 a 30 passi al secondo */
export function stepTime(u: number, conf: Pick<SceneConfig, 'duration' | 'motion'>): number {
  if (conf.motion >= 1) return frac(u)
  const n = Math.max(1, Math.round(conf.duration * (8 + conf.motion * 22)))
  return frac(Math.floor(frac(u) * n + 1e-6) / n)
}

export function compose(
  raster: Raster,
  id: SceneId,
  conf: SceneConfig,
  u: number,
  words: string[],
  noise: Noise4,
  source: SceneSource | null,
): void {
  const scene = SCENE_MAP[id]
  const p = Object.fromEntries(scene.params.map((d) => [d.key, d.def]))
  const t = frac(stepTime(u, conf) * conf.speed)
  raster.clear()
  scene.render(raster, t, {
    p: { ...p, ...conf.p },
    seed: conf.seed,
    words,
    noise,
    motion: conf.motion,
    pixel: conf.pixel,
    subjectId: conf.subject,
    subject: (cols, rows) =>
      sampleSubject({ id: conf.subject, shape: conf.shape, words, source, seed: conf.seed, t }, cols, rows),
  })
}
