// contratto tra il motore (src/engine, scenes, subject, sources, export) e l'interfaccia.
export type FormatId = 'h' | 'v' | 'p'
export type SceneId = 'moire' | 'glifi' | 'fasce' | 'mosaico'
export type PaletteId = 'grigi' | 'carta' | 'pervinca' | 'arancio' | 'crema' | 'neon'
export type SubjectId = 'nessuno' | 'forma' | 'parole' | 'file'
export type ShapeId = 'sequenza' | 'toro' | 'sfere' | 'telaio' | 'onda' | 'ottaedro' | 'cubo'
/** modulo grafico in px di uscita */
export type PixelSize = 8 | 16 | 24 | 32
export type ParamValue = number | string | boolean

export type ParamDef =
  | { key: string; label: string; type: 'range'; min: number; max: number; step: number; def: number }
  | { key: string; label: string; type: 'select'; options: readonly string[]; def: string }
  | { key: string; label: string; type: 'toggle'; def: boolean }

export interface SceneMeta {
  id: SceneId
  name: string // minuscolo
  duration: number // secondi
  pixel: PixelSize
  subject: SubjectId // soggetto di partenza
  params: ParamDef[]
}

export interface SceneConfig {
  pixel: PixelSize
  duration: number // 2..30
  speed: number // cicli per loop, intero 1..4
  seed: number // intero 0..99999
  /** 0 = a scatti, 1 = fluido */
  motion: number
  subject: SubjectId
  shape: ShapeId
  p: Record<string, ParamValue>
}

export interface ProjectState {
  scene: SceneId
  format: FormatId
  palette: PaletteId
  words: string // una per riga; il motore le mette in minuscolo
  fps: 30 | 60
  scenes: Record<SceneId, SceneConfig>
}

export interface SourceInfo {
  name: string
  kind: 'image' | 'video' | 'model'
}

export interface ExportJob {
  scene: SceneId
  format: FormatId
}

/** moltiplicatore del png: 1x, 2x, 4x */
export type PngScale = 1 | 2 | 4

export interface Studio {
  /** aggiorna stato e ridisegna. */
  setState(state: ProjectState): void
  play(): void
  pause(): void
  /** t in [0,1); mette in pausa. */
  seek(t: number): void
  /** chiamata a ogni fotogramma disegnato. ritorna la funzione per smettere. */
  onTick(cb: (t: number, playing: boolean) => void): () => void
  onError(cb: (message: string) => void): () => void
  loadFile(file: File): Promise<SourceInfo>
  clearFile(): void
  /** png del fotogramma corrente, già scaricato. */
  savePng(scale?: PngScale): Promise<void>
  /** 6 png dello stesso pezzo con seed consecutivi; prova a chiedere una cartella (chiamare dal clic). */
  saveSeries(
    scale?: PngScale,
    opts?: { signal?: AbortSignal; onProgress?: (ratio: number, fileName: string) => void },
  ): Promise<'done' | 'cancelled'>
  /** mp4 per ogni job; con più job prova a chiedere una cartella. 'cancelled' se annullato. */
  exportMp4(
    jobs: ExportJob[],
    opts: { signal: AbortSignal; onProgress: (ratio: number, fileName: string) => void },
  ): Promise<'done' | 'cancelled'>
  destroy(): void
}

// src/engine/studio.ts   createStudio(host: HTMLElement, initial: ProjectState): Promise<Studio>
// src/scenes/index.ts    SCENES: SceneMeta[] (ordine 01..04), SHAPES: readonly ShapeId[], SUBJECTS: readonly SubjectId[]
// src/engine/formats.ts  FORMATS: Record<FormatId, { w; h; label }>, PIXELS
// src/engine/palette.ts  PALETTES: Record<PaletteId, { name: string; colors: [fondo, inchiostro, medio, chiaro] }>
