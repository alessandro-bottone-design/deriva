import type { ProjectState, SceneConfig, SceneId, SceneMeta } from '../engine/types'

/** Ciò che il motore sa offrire: serve a costruire e controllare lo stato. */
export interface Catalog {
  scenes: readonly SceneMeta[]
  formats: readonly string[]
  ramps: readonly string[]
}

export const LIMITS = {
  cell: [8, 16, 24, 32],
  duration: { min: 2, max: 30 },
  speed: { min: 1, max: 4 },
  seed: { min: 0, max: 99999 },
  words: 2000,
} as const

export const DEFAULT_WORDS = 'form\nsignal\nnoise\nloop\ncode is design'

export function sceneDefaults(scene: SceneMeta): SceneConfig {
  return {
    cell: scene.cell,
    duration: scene.duration,
    speed: 1,
    ramp: 'classico',
    seed: 7,
    p: Object.fromEntries(scene.params.map((def) => [def.key, def.def])),
  }
}

export function createDefaults(catalog: Catalog): ProjectState {
  return {
    scene: 'signal',
    format: 'h',
    words: DEFAULT_WORDS,
    fps: 30,
    scenes: Object.fromEntries(catalog.scenes.map((s) => [s.id, sceneDefaults(s)])) as Record<SceneId, SceneConfig>,
  }
}
