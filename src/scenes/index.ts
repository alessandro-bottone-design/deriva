import type { SceneId, SceneMeta, ShapeId, SubjectId } from '../engine/types'
import { fasce } from './fasce'
import { glifi } from './glifi'
import { moire } from './moire'
import { mosaico } from './mosaico'
import type { Scene } from './types'

export const SCENE_MAP: Record<SceneId, Scene> = { moire, glifi, fasce, mosaico }
export const SCENES: SceneMeta[] = [moire, glifi, fasce, mosaico]
export const SHAPES: readonly ShapeId[] = ['sequenza', 'toro', 'sfere', 'telaio', 'onda', 'ottaedro', 'cubo']
export const SUBJECTS: readonly SubjectId[] = ['nessuno', 'forma', 'parole', 'file']
