import type { Noise4 } from '../engine/noise'
import type { Raster } from '../engine/raster'
import type { ParamValue, PixelSize, SceneMeta, SubjectId } from '../engine/types'

export interface MeshData {
  positions: Float32Array
  faces: Uint32Array
}

/** il file dell'utente */
export interface SceneSource {
  name: string
  mesh?: MeshData
  /** luminanza 0..1 per punto, -1 dove non c'è immagine. aspect = altezza/larghezza del punto (qui 1) */
  sample?(cols: number, rows: number, aspect: number): Float32Array
}

export interface SceneEnv {
  p: Record<string, ParamValue>
  seed: number
  /** già in minuscolo e ripulite; può essere vuoto */
  words: string[]
  noise: Noise4
  /** 0 = a scatti, 1 = fluido. il tempo t arriva già quantizzato di conseguenza */
  motion: number
  pixel: PixelSize
  subjectId: SubjectId
  /**
   * il soggetto scelto, al tempo corrente, campionato su una griglia cols x rows di celle quadrate
   * che copre il riquadro richiesto: luminanza 0..1, -1 = vuoto.
   */
  subject(cols: number, rows: number): Float32Array
}

export interface Scene extends SceneMeta {
  /** lato in px di uscita di un punto del raster, dato il modulo scelto (intero >= 1) */
  dot(pixel: PixelSize): number
  render(r: Raster, t: number, env: SceneEnv): void
}
