// i sistemi, uno per file. quale tocca lo decide il seed.
import type { SystemDef, SystemId } from '../engine/types'
import { crescita } from './crescita'
import { interferenza } from './interferenza'
import { divisione } from './divisione'
import { flusso } from './flusso'
import { spirali } from './spirali'
import { erosione } from './erosione'
import { ripetizione } from './ripetizione'
import { moduli } from './moduli'

export const SYSTEMS: Record<SystemId, SystemDef> = { crescita, interferenza, divisione, flusso, spirali, erosione, ripetizione, moduli }
