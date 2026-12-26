// una composizione: tutto ciò che nasce da un seed e muore con il "genera" successivo.
import { createFinish } from './finish'
import type { Gl, Target } from './gl'
import { createLetters, type ReadyLetters } from './letters'
import { lerp, rng } from './noise'
import { createTears } from './tears'
import { STEP, type FormatId, type Frame, type Pointer, type Recipe, type System, type SystemDef } from './types'

export interface Composition {
  readonly recipe: Recipe
  readonly format: FormatId
  readonly frame: Readonly<Frame>
  /** un passo vale 1/60 s */
  step(chaos: number, pointer?: Pointer): void
  /** disegna il momento corrente. target null = canvas. non cambia lo stato */
  draw(target: Target | null): void
  /** la lastra nuda, senza finitura: serve solo alle prove */
  plate(width: number, height: number): Target
  setWords(words: string[]): void
  /** vero mentre una parola si scioglie nell'altra */
  readonly changing: boolean
  /** vero finché la prima parola, o la prima forma, non è pronta */
  readonly empty: boolean
  /**
   * per chi simula più in fretta del vero: finché è vero, `await ready` prima di ogni step().
   * nello studio non serve, e leggere ready costerebbe uno scatto
   */
  readonly pending: boolean
  readonly ready: Promise<void>
  dispose(): void
}

export interface CompositionOptions {
  recipe: Recipe
  /** il sistema arriva da fuori, così un sistema rotto non blocca gli altri */
  def: SystemDef
  format: FormatId
  /** larghezza / altezza */
  aspect: number
  words: string[]
}

/** a caos 1 nessuna ricetta corre più di così */
const CALM = 0.9
/** il cursore può scattare, il visual no: il caos lo insegue in circa mezzo secondo */
const EASE = 1 - Math.exp(-STEP * 2.5)

const NOBODY: Pointer = { x: 0.5, y: 0.5, vx: 0, vy: 0, force: 0 }

export function createComposition(gl: Gl, { recipe, def, format, aspect, words }: CompositionOptions): Composition {
  const scope = gl.scope()
  // la lastra ha il suo scope: cambia misura tra anteprima e video
  const plateScope = gl.scope()
  let plate: Target | null = null
  let letters: ReadyLetters | undefined
  let system: System | undefined

  const dispose = () => {
    system?.dispose?.()
    letters?.dispose()
    plateScope.dispose()
    scope.dispose()
  }

  try {
    letters = createLetters(scope, { style: recipe.type, aspect, seed: recipe.seed })
    letters.setWords(words)
    system = def.create({ gl: scope, recipe, letters, format, aspect, random: rng(recipe.seed ^ 0x5bd1e995) })
  } catch (err) {
    dispose()
    throw err
  }

  const finish = createFinish(scope)
  const tears = createTears(recipe.seed)
  const frame: Frame = { time: 0, flow: 0, chaos: 0, tear: { count: 0, amount: 0 }, pointer: { ...NOBODY } }
  let steps = 0

  function drawPlate(width: number, height: number): Target {
    if (plate?.width !== width || plate.height !== height) {
      plateScope.dispose()
      plate = plateScope.target(width, height)
    }
    system!.draw(plate, frame)
    return plate
  }

  return {
    recipe,
    format,
    frame,
    step(chaos, pointer = NOBODY) {
      const { count } = frame.tear
      steps++
      frame.time = steps * STEP
      frame.chaos += (chaos - frame.chaos) * (steps === 1 ? 1 : EASE)
      frame.tear = { ...tears.step(frame.chaos) }
      Object.assign(frame.pointer, pointer)
      // il caos fa respirare il tempo e disfa le forme, ma non le fa correre: alla velocità massima lampeggerebbero
      const pace = lerp(recipe.speed, Math.min(recipe.speed, CALM), frame.chaos)
      const unrest = 0.3 * Math.sin(frame.time * 0.9) * Math.sin(frame.time * 0.37 + 1)
      frame.flow += STEP * pace * (1 + frame.chaos * unrest + frame.tear.amount)
      letters!.step(frame)
      if (frame.tear.count > count) system!.tear?.(frame.tear.count)
      system!.step(frame)
    },
    draw(target) {
      const { drawingBufferWidth, drawingBufferHeight } = gl.raw
      finish.draw(drawPlate(target?.width ?? drawingBufferWidth, target?.height ?? drawingBufferHeight), target, recipe, frame)
    },
    plate: drawPlate,
    setWords: (next) => letters!.setWords(next),
    get changing() {
      return letters!.mix < 1
    },
    get empty() {
      return letters!.empty
    },
    get pending() {
      return letters!.pending
    },
    get ready() {
      return letters!.ready
    },
    dispose,
  }
}
