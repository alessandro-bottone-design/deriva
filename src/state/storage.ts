import type { ProjectState } from '../engine/types'
import type { Catalog } from './defaults'
import { sanitizeState } from './sanitize'

// da aumentare quando cambiano i default, così le vecchie impostazioni non li coprono
export const STORE_KEY = 'ascii-motion-v3'

export function loadState(catalog: Catalog): ProjectState {
  let data: unknown = null
  try {
    data = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null')
  } catch {
    // archivio illeggibile o negato: si riparte dai default
  }
  return sanitizeState(data, catalog)
}

export function saveState(state: ProjectState): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state))
  } catch {
    // spazio pieno o negato: il tool funziona lo stesso
  }
}
