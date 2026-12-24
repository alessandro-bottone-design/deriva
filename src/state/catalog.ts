import { FORMATS } from '../engine/formats'
import { PALETTES } from '../engine/palette'
import { SCENES, SHAPES, SUBJECTS } from '../scenes'
import type { Catalog } from './defaults'

export const CATALOG: Catalog = {
  scenes: SCENES,
  formats: Object.keys(FORMATS),
  palettes: Object.keys(PALETTES),
  shapes: SHAPES,
  subjects: SUBJECTS,
}
