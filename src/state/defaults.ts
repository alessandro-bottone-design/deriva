import type { FormatId, ProjectState } from '../engine/types'

export const SEED_MAX = 2 ** 31 - 1
export const PHRASE_MAX = 240

/** la composizione che si vede alla prima visita */
export const DEFAULT_SEED = 20260107

/** il formato segue la forma della finestra */
export const formatFor = (width: number, height: number): FormatId => (width > height ? 'h' : 'v')

export const createDefaults = (format: FormatId): ProjectState => ({
  seed: DEFAULT_SEED,
  phrase: 'tutto scorre',
  chaos: 0.4,
  format,
})
