// riempie la griglia per un pezzo al tempo u: funzione pura di (u, seed, parametri).
import { RAMPS, SCENE_MAP } from '../scenes'
import type { Grid } from './grid'
import { frac, type Noise4 } from './noise'
import type { SceneSource } from '../scenes/types'
import type { SceneConfig, SceneId } from './types'

export function compose(
  grid: Grid,
  id: SceneId,
  conf: SceneConfig,
  u: number,
  words: string[],
  noise: Noise4,
  source: SceneSource | null,
): void {
  const scene = SCENE_MAP[id]
  const p = Object.fromEntries(scene.params.map((d) => [d.key, d.def]))
  grid.clear()
  scene.render(grid, frac(u * conf.speed), {
    p: { ...p, ...conf.p },
    seed: conf.seed,
    words,
    noise,
    ramp: [...(RAMPS[conf.ramp] ?? RAMPS.classico)],
    source: id === 'solid' ? source : null,
  })
}
