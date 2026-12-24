import type { RampId, SceneId, SceneMeta } from '../engine/types'
import { flow } from './flow'
import { signal } from './signal'
import { solid } from './solid'
import { type } from './type'
import type { Scene } from './types'
import { voyage } from './voyage'

export const SCENE_MAP: Record<SceneId, Scene> = { signal, type, flow, solid, voyage }

export const SCENES: SceneMeta[] = [signal, type, flow, solid, voyage]

export const RAMPS: Record<RampId, string> = {
  classico: ' .:-=+*#%@',
  blocchi: ' ░▒▓█',
  punti: ' ·∙•●',
  codice: ' .;=+x$&#@',
  binario: '  .01',
  linee: ' .-~=≡#',
}
