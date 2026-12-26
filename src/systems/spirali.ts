// spirali: un automa ciclico. ogni casella viene mangiata dalla vicina che sta uno stato più avanti.
import type { Gl, Pair } from '../engine/gl'
import { clamp, hash, rng, TAU } from '../engine/noise'
import type { SystemDef } from '../engine/types'
import { BIRTHS, DRAW, MASK, RULE, SCORE, START, TRACE } from './spirali-glsl'
import { makePlan, spread, type Core, type Layer, type Score } from './spirali-plan'

const SHORT = 2160
/** raggio del mouse, in lati corti */
const TOUCH = 0.22
/** spessore dei fronti in accento, in lati corti */
const ACCENT = 0.02
/** secondi reali che l'onda dello strappo impiega a coprire tutto */
const SWEEP = 1.4

interface Birth extends Core {
  /** passi dalla nascita; negativo = posto libero */
  age: number
}

/** una griglia di caselle con il suo orologio */
function createField(gl: Gl, layer: Layer, aspect: number, salt: number, grip: number) {
  const width = (SHORT * Math.max(1, aspect)) / layer.cell
  const height = (SHORT * Math.max(1, 1 / aspect)) / layer.cell
  const cells: Pair = gl.pair(Math.round(width), Math.round(height), { filter: 'nearest' })
  const rule = gl.program(RULE)
  const births: Birth[] = Array.from({ length: BIRTHS }, () => ({ x: 0, y: 0, arms: 0, age: -1 }))
  const range = [...layer.range, ...layer.inner]
  // di solito una spirale nuova conquista tutto; tra i riccioli ne prende solo una parte
  const side = SHORT / layer.cell / Math.max(...layer.range)
  const far = layer.need > 1 ? side * 0.6 : 2 * (width + height)
  let phase = 0
  let tick = 0
  let square = layer.square
  let turn = 0

  const place = (list: (Core & { age?: number })[]) =>
    Array.from({ length: BIRTHS }, (_, i) => {
      const b = list[i]
      return b ? [b.x * cells.read.width, b.y * cells.read.height, b.arms, b.age ?? (b.lead ?? 0) * layer.states] : [0, 0, 0, 0]
    }).flat()

  const wide = hash(salt, layer.cell, layer.states) < 0.5
  const block = (wide ? [0.17, 0.07] : [0.08, 0.15]).map((v) => Math.max(2, Math.round((v * SHORT) / layer.cell)))
  const common = { u_range: range, u_block: block, u_square: layer.square, u_n: layer.states, u_salt: salt, u_young: side * 0.45, u_ring: ACCENT * side, u_glow: Math.max(1, Math.round(ACCENT * side)) }
  gl.pass(gl.program(START), cells, { ...common, u_birth: place(layer.cores), u_births: layer.cores.length, u_random: !layer.cores.length })

  return {
    cells,
    range,
    get phase() {
      return phase
    },
    bear(core: Core) {
      const free = births.find((b) => b.age < 0) ?? births.reduce((a, b) => (b.age > a.age ? b : a))
      Object.assign(free, core, { age: 0 })
    },
    /** la forma dei fronti cambia piano: rombo, ottagono, quadrato */
    bend(amount: number) {
      if (layer.need < 2) square = clamp(layer.square + amount)
    },
    advance(dt: number, letters: Parameters<typeof rule.use>[0], touch: number[], drag: number, fault: number) {
      phase += (dt * layer.states) / layer.period
      while (phase >= 1) {
        phase--
        tick++
        turn += Math.min(1, square)
        const diagonal = turn >= 1
        if (diagonal) turn--
        gl.pass(rule, cells, {
          ...letters,
          ...common,
          u_square: square,
          u_state: cells,
          u_birth: place(births),
          u_need: layer.need,
          u_grip: layer.need > 1 ? 1 : grip,
          u_beat: tick % layer.states,
          u_tick: tick % 1048576,
          u_edge: layer.edge,
          u_diagonal: diagonal,
          u_drag: drag,
          u_fault: fault,
          u_spark: 2e-5,
          u_touch: [touch[0] * cells.read.width, touch[1] * cells.read.height, (touch[2] * SHORT) / layer.cell, touch[3]],
        })
        for (const b of births) if (b.age >= 0) b.age = b.age > far ? -1 : b.age + 1
      }
    },
  }
}

export const spirali: SystemDef = {
  id: 'spirali',
  shaders: [[START], [RULE], [MASK], [TRACE], [DRAW]],
  create({ gl, recipe, letters, aspect, random }) {
    const plan = makePlan(random, recipe.scale, aspect)
    const halfX = Math.max(1, aspect) / 2
    const halfY = Math.max(1, 1 / aspect) / 2
    const macro = createField(gl, plan.macro, aspect, 1, Math.ceil(plan.macro.states / 8))
    const micro = createField(gl, plan.micro, aspect, 2, 1)
    const score = gl.target(SCORE, 10, { channels: 1, filter: 'nearest' })
    const mask = gl.target(Math.round((halfX * 2 * SHORT) / plan.type), Math.round((halfY * 2 * SHORT) / plan.type), { channels: 1, filter: 'nearest' })
    const trace = gl.pair(Math.round(halfX * 270), Math.round(halfY * 270), { bits: 16, channels: 1 })
    const maskProgram = gl.program(MASK)
    const traceProgram = gl.program(TRACE)
    const drawProgram = gl.program(DRAW)

    /** scrive una partitura in una riga della texture */
    function write(row: number, value: Score, states: number): void {
      const g = gl.raw
      const line = new Uint8Array(SCORE)
      line.set(spread(value, states))
      g.activeTexture(g.TEXTURE0)
      g.bindTexture(g.TEXTURE_2D, score.texture)
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, row, SCORE, 1, g.RED, g.UNSIGNED_BYTE, line)
    }
    let words = letters.hasWords
    let current = plan.scores(words)
    const print = (from: number) => current.forEach((s, i) => write(from + i, s, plan.macro.states))
    print(0)
    print(4)
    plan.lace.forEach((s, i) => write(i + 8, s, plan.micro.states))

    // dal disordine alle spirali ci vuole un po': si fa prima di cominciare
    for (const [field, layer] of [[macro, plan.macro], [micro, plan.micro]] as const)
      for (let i = 0; !layer.cores.length && i < 180; i++) field.advance(layer.period / layer.states, letters.uniforms(), [0, 0, 1, 0], 0, 0)

    const lean = random() * TAU
    // con le caselle enormi troppi anelli non ci stanno
    const turns = clamp((TOUCH * SHORT) / plan.macro.cell / 6, 0.9, 1.6)
    let last = 0
    let wait = plan.renew
    let made = 0
    let sweep = { x: 0, y: 0, age: 99 }
    const dice = () => rng(hash(recipe.seed, made++, 31) * 2 ** 31)

    /** la partitura vecchia resta davanti all'onda, dietro ce n'è un'altra */
    function rewrite({ x, y }: Core): void {
      print(0)
      const before = JSON.stringify(current)
      for (let i = 0; i < 6 && JSON.stringify(current) === before; i++) current = plan.scores(words)
      print(4)
      sweep = { x: (x - 0.5) * 2 * halfX, y: (y - 0.5) * 2 * halfY, age: 0 }
    }

    return {
      step(f) {
        if (letters.hasWords !== words) {
          words = letters.hasWords
          rewrite({ x: 0.5, y: 0.5, arms: 0 })
        }
        const dt = clamp(f.flow - last, 0, 0.1)
        last = f.flow
        const { pointer: p, chaos } = f
        const touch = [p.x, p.y, 0.07, p.force]
        const type = letters.uniforms()
        gl.pass(maskProgram, mask, type)
        gl.pass(traceProgram, trace, { u_trace: trace, u_touch: [(p.x - 0.5) * 2 * halfX, (p.y - 0.5) * 2 * halfY, TOUCH, p.force], u_turns: turns })
        // con una parola le faglie si calmano, altrimenti non si legge più
        macro.advance(dt, type, touch, (words ? 0.4 : 0.6) * chaos, (words ? 0.03 : 0.08) * chaos * chaos)
        micro.advance(dt, type, touch, 0, 0.12 * chaos)
        macro.bend(0.35 * Math.sin(f.flow * 0.045 + lean))
        sweep.age += 1 / 60
        wait -= dt * (1 + 2 * chaos)
        if (wait <= 0) {
          wait = plan.renew
          macro.bear(plan.born(dice()))
        }
      },
      tear() {
        const core = plan.born(dice())
        macro.bear(core)
        rewrite(core)
      },
      draw(plate, f) {
        const drift = [0.1 * Math.sin(f.flow * 0.11 + lean), 0.1 * Math.sin(f.flow * 0.083 + lean * 2)]
        gl.pass(drawProgram, plate, {
          u_macro: macro.cells,
          u_micro: micro.cells,
          u_mask: mask,
          u_score: score,
          u_trace: trace,
          u_macroRange: macro.range,
          u_microRange: micro.range,
          u_macroN: plan.macro.states,
          u_microN: plan.micro.states,
          u_macroPhase: macro.phase,
          u_microPhase: micro.phase,
          u_wave: [sweep.x, sweep.y, sweep.age < SWEEP ? (sweep.age / SWEEP) * 2.4 : 9, 0.06],
          u_zone: [plan.zone.x + drift[0], plan.zone.y + drift[1], plan.zone.a, plan.zone.b],
          u_zoneMore: [plan.zone.kind, 0, 0, 0],
        })
      },
    }
  },
}
