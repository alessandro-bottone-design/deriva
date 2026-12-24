import type { Grid } from '../engine/grid'
import type { Noise4 } from '../engine/noise'
import type { ParamValue, SceneMeta } from '../engine/types'

export interface MeshData {
  positions: Float32Array
  faces: Uint32Array
}

/** il file dell'utente visto dalla scena */
export interface SceneSource {
  name: string
  mesh?: MeshData
  /** luminanza 0..1 per cella, -1 dove non c'è immagine */
  sample?(cols: number, rows: number, aspect: number): Float32Array
}

export interface SceneEnv {
  p: Record<string, ParamValue>
  seed: number
  /** già in minuscolo e ripulite; può essere vuoto */
  words: string[]
  noise: Noise4
  ramp: string[]
  source: SceneSource | null
}

export interface Scene extends SceneMeta {
  render(g: Grid, t: number, env: SceneEnv): void
}
