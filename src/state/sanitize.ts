// Tutto ciò che arriva da fuori (localStorage, preset) passa di qui: niente è dato per buono.
import { PIXELS, snapPixel } from '../engine/formats'
import type { FormatId, PaletteId, ParamDef, ParamValue, ProjectState, SceneConfig, SceneMeta, ShapeId, SubjectId } from '../engine/types'
import { createDefaults, LIMITS, type Catalog } from './defaults'

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const own = (o: unknown, key: string): unknown => (isObj(o) && Object.hasOwn(o, key) ? o[key] : undefined)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

const int = (v: unknown, { min, max }: { min: number; max: number }, def: number) =>
  isNum(v) ? clamp(Math.round(v), min, max) : def

const oneOf = <T>(v: unknown, list: readonly unknown[], def: T): T => (list.includes(v) ? (v as T) : def)

/** Porta un numero dentro i limiti e sul passo dello slider. */
export function snap(v: number, min: number, max: number, step: number): number {
  const decimals = String(step).split('.')[1]?.length ?? 0
  const stepped = step > 0 ? min + Math.round((clamp(v, min, max) - min) / step) * step : v
  return clamp(Number(stepped.toFixed(decimals)), min, max)
}

export function sanitizeParam(def: ParamDef, v: unknown): ParamValue {
  switch (def.type) {
    case 'range':
      return isNum(v) ? snap(v, def.min, def.max, def.step) : def.def
    case 'select':
      return oneOf(v, def.options, def.def)
    case 'toggle':
      return typeof v === 'boolean' ? v : def.def
  }
}

function sanitizeScene(meta: SceneMeta, base: SceneConfig, data: unknown, catalog: Catalog): SceneConfig {
  const pixel = own(data, 'pixel')
  const motion = own(data, 'motion')
  const { min, max, step } = LIMITS.motion
  return {
    pixel: isNum(pixel) ? (PIXELS.includes(pixel as SceneConfig['pixel']) ? (pixel as SceneConfig['pixel']) : snapPixel(pixel)) : base.pixel,
    duration: int(own(data, 'duration'), LIMITS.duration, base.duration),
    speed: int(own(data, 'speed'), LIMITS.speed, base.speed),
    seed: int(own(data, 'seed'), LIMITS.seed, base.seed),
    motion: isNum(motion) ? snap(motion, min, max, step) : base.motion,
    subject: oneOf<SubjectId>(own(data, 'subject'), catalog.subjects, base.subject),
    shape: oneOf<ShapeId>(own(data, 'shape'), catalog.shapes, base.shape),
    p: Object.fromEntries(meta.params.map((def) => [def.key, sanitizeParam(def, own(own(data, 'p'), def.key))])),
  }
}

/** Parole: solo testo, senza caratteri di controllo, lunghezza limitata. */
export const sanitizeWords = (v: string) =>
  v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, LIMITS.words)

export function sanitizeState(data: unknown, catalog: Catalog): ProjectState {
  const base = createDefaults(catalog)
  const words = own(data, 'words')
  return {
    scene: oneOf(own(data, 'scene'), catalog.scenes.map((s) => s.id), base.scene),
    format: oneOf<FormatId>(own(data, 'format'), catalog.formats, base.format),
    palette: oneOf<PaletteId>(own(data, 'palette'), catalog.palettes, base.palette),
    words: typeof words === 'string' ? sanitizeWords(words) : base.words,
    fps: oneOf<30 | 60>(own(data, 'fps'), [30, 60], base.fps),
    scenes: Object.fromEntries(
      catalog.scenes.map((meta) => [meta.id, sanitizeScene(meta, base.scenes[meta.id], own(own(data, 'scenes'), meta.id), catalog)]),
    ) as ProjectState['scenes'],
  }
}

/** Legge il testo di un file preset. null se non è un preset di questo tool. */
export function parsePreset(text: string, catalog: Catalog): ProjectState | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  const scenes = own(data, 'scenes')
  if (!isObj(scenes) || !catalog.scenes.some((s) => isObj(own(scenes, s.id)))) return null
  return sanitizeState(data, catalog)
}
