// ciò che esce da localstorage può essere vecchio, rotto o manomesso: ogni campo si controlla da solo.
import type { FormatId, ProjectState } from '../engine/types'
import { createDefaults, PHRASE_MAX, SEED_MAX } from './defaults'

export const STORE_KEY = 'deriva-1'

/** solo proprietà proprie: __proto__ e simili non passano */
const own = (data: unknown, key: string): unknown =>
  typeof data === 'object' && data !== null && Object.hasOwn(data, key) ? (data as Record<string, unknown>)[key] : undefined

/** una riga di testo, senza caratteri di controllo né emoji tagliate a metà */
export const cleanPhrase = (v: string): string =>
  v
    .slice(0, PHRASE_MAX)
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')

export function sanitizeState(data: unknown, format: FormatId): ProjectState {
  const base = createDefaults(format)
  const seed = own(data, 'seed')
  const phrase = own(data, 'phrase')
  const chaos = own(data, 'chaos')
  const saved = own(data, 'format')
  return {
    seed: Number.isInteger(seed) && (seed as number) >= 0 && (seed as number) <= SEED_MAX ? (seed as number) : base.seed,
    phrase: typeof phrase === 'string' ? cleanPhrase(phrase) : base.phrase,
    chaos: typeof chaos === 'number' && Number.isFinite(chaos) ? Math.min(1, Math.max(0, chaos)) : base.chaos,
    format: saved === 'v' || saved === 'h' ? saved : base.format,
  }
}

export function loadState(format: FormatId): ProjectState {
  let data: unknown = null
  try {
    data = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null')
  } catch {
    // archivio illeggibile o negato: si parte dai default
  }
  return sanitizeState(data, format)
}

export function saveState(state: ProjectState): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state))
  } catch {
    // spazio pieno o negato: il tool funziona lo stesso
  }
}
