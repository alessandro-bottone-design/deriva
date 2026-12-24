// Contratto tra il motore (src/engine, scenes, sources, export) e l'interfaccia.
export type FormatId = 'h' | 'v' | 'p'
export type SceneId = 'signal' | 'type' | 'flow' | 'solid' | 'voyage'
export type RampId = 'classico' | 'blocchi' | 'punti' | 'codice' | 'binario' | 'linee'
export type ParamValue = number | string | boolean

export type ParamDef =
  | { key: string; label: string; type: 'range'; min: number; max: number; step: number; def: number }
  | { key: string; label: string; type: 'select'; options: readonly string[]; def: string }
  | { key: string; label: string; type: 'toggle'; def: boolean }

export interface SceneMeta {
  id: SceneId
  name: string // minuscolo
  duration: number // secondi
  cell: number // altezza cella in px: 8, 16, 24 o 32
  params: ParamDef[]
}

export interface SceneConfig {
  cell: number
  duration: number
  speed: number // cicli per loop, intero 1..4
  ramp: RampId
  seed: number // intero 0..99999
  p: Record<string, ParamValue>
}

export interface ProjectState {
  scene: SceneId
  format: FormatId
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

export interface Studio {
  /** Aggiorna stato e ridisegna. */
  setState(state: ProjectState): void
  play(): void
  pause(): void
  /** t in [0,1); mette in pausa. */
  seek(t: number): void
  /** Chiamata a ogni fotogramma disegnato. Ritorna la funzione per smettere. */
  onTick(cb: (t: number, playing: boolean) => void): () => void
  onError(cb: (message: string) => void): () => void
  loadFile(file: File): Promise<SourceInfo>
  clearFile(): void
  /** PNG del fotogramma corrente, già scaricato. */
  savePng(): Promise<void>
  /** MP4 per ogni job; con più job prova a chiedere una cartella. 'cancelled' se annullato. */
  exportMp4(
    jobs: ExportJob[],
    opts: { signal: AbortSignal; onProgress: (ratio: number, fileName: string) => void },
  ): Promise<'done' | 'cancelled'>
  destroy(): void
}

// src/engine/studio.ts esporta:  createStudio(host: HTMLElement, initial: ProjectState): Promise<Studio>
// src/scenes/index.ts esporta:   SCENES: SceneMeta[] (nell'ordine 01..05), RAMPS: Record<RampId, string>
// src/engine/formats.ts esporta: FORMATS: Record<FormatId, { w: number; h: number; label: string }>
