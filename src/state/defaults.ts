import type { ProjectState, SceneConfig, SceneId, SceneMeta } from '../engine/types'

/** Ciò che il motore sa offrire: serve a costruire e controllare lo stato. */
export interface Catalog {
  scenes: readonly SceneMeta[]
  formats: readonly string[]
  palettes: readonly string[]
  shapes: readonly string[]
  subjects: readonly string[]
}

export const LIMITS = {
  duration: { min: 2, max: 30 },
  speed: { min: 1, max: 4 },
  motion: { min: 0, max: 1, step: 0.05 },
  seed: { min: 0, max: 99999 },
  words: 2000,
} as const

export const DEFAULT_WORDS = 'forma\nsegnale\nrumore\nciclo\nil codice è design'

export function sceneDefaults(scene: SceneMeta): SceneConfig {
  return {
    pixel: scene.pixel,
    duration: scene.duration,
    speed: 1,
    seed: 7,
    motion: 0.5,
    subject: scene.subject,
    shape: 'sequenza',
    p: Object.fromEntries(scene.params.map((def) => [def.key, def.def])),
  }
}

export function createDefaults(catalog: Catalog): ProjectState {
  return {
    scene: 'moire',
    format: 'h',
    palette: 'grigi',
    words: DEFAULT_WORDS,
    fps: 30,
    scenes: Object.fromEntries(catalog.scenes.map((s) => [s.id, sceneDefaults(s)])) as Record<SceneId, SceneConfig>,
  }
}
