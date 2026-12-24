import { FORMATS } from '../engine/formats'
import { RAMPS, SCENES } from '../scenes'
import type { Catalog } from './defaults'

export const CATALOG: Catalog = { scenes: SCENES, formats: Object.keys(FORMATS), ramps: Object.keys(RAMPS) }
