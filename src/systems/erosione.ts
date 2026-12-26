// erosione: la parola sta in piedi come una massa, le colonne cedono, cadono, si schiacciano, e da lì sale la prossima.
import type { Gl, Target } from '../engine/gl'
import { clamp } from '../engine/noise'
import type { Frame, Letters, System, SystemContext, SystemDef } from '../engine/types'
import { createMatter, FLOATS, MAX_PIECES, ROWS, UNIT, type Lane, type Matter, type Run, type Touch } from './erosione-materia'
import { PIECE_FRAG, PIECE_VERT, PRESS, SURVEY } from './erosione-shader'
import { createStrata } from './erosione-strati'

/** texel dell'atlante per lato corto, quando ci stanno */
const SIDE = 1080
const ATLAS = 7800
/** passi di attesa prima di leggere la mappa: a quel punto la scheda grafica ha finito e non si ferma nessuno */
const PATIENCE = 20

/** un'impaginazione: come si cade, dove sta la parola, che materia è */
interface Layout {
  lanes: Lane[]
  fall: 0 | 1 | 2
  /** riquadro della parola: t0 t1 s0 s1 */
  place: number[]
  /** la parola su una riga sola invece che composta a tutto campo */
  row: boolean
  floor: number
  /** parole tenute in memoria */
  slots: number
  /** quanto è alta la zona da tenere in memoria */
  extent: number
  matter: Matter
}

type Random = () => number

/** colonne a gruppi: matasse di capelli accanto a lastre enormi. `scale` sposta l'equilibrio */
function makeLanes(random: Random, width: number, scale: number, coarse = 1): Lane[] {
  const span = (a: number, b: number) => a + (b - a) * random()
  const kinds = [
    { odds: 1.4 - 1.1 * scale, count: [14, 40], size: [1, 2] },
    { odds: 0.9, count: [4, 12], size: [2, 5] },
    { odds: 0.25 + 0.7 * scale, count: [2, 6], size: [8, 15] },
    { odds: 0.12 + 1.1 * scale * scale, count: [1, 3], size: [20, 34] },
  ]
  const lanes: Lane[] = []
  const total = Math.round(width / UNIT)
  let at = 0
  let last = -1
  for (let group = 0; at < total; group++) {
    const odds = kinds.map((k, i) => (i === last ? 0 : k.odds))
    let r = random() * odds.reduce((a, b) => a + b, 0)
    last = Math.max(0, odds.findIndex((o) => (r -= o) <= 0))
    const { count, size } = kinds[last]
    const many = Math.round(span(count[0], count[1]))
    for (let k = 0; k < many && at < total; k++) {
      let w = Math.min(total - at, Math.round(span(size[0], size[1]) * coarse))
      if (total - at - w < 2) w = total - at
      lanes.push({ t0: at * UNIT, t1: (at + w) * UNIT, group })
      at += w
    }
  }
  return lanes
}

function makeLayout({ recipe, aspect, random, format }: SystemContext): Layout {
  const span = (a: number, b: number) => a + (b - a) * random()
  const { seed, scale, margin } = recipe
  const w = Math.max(1, aspect)
  const h = Math.max(1, 1 / aspect)
  const wide = format === 'h'

  const layouts = [
    // frana: la parola composta a tutto campo si sbriciola e risale
    (): Layout => {
      const lanes = makeLanes(random, w, scale)
      const plan = { lanes, width: w, height: h, floor: margin, gravity: 1.5, tails: 0, squash: 0.35, shatter: 1, slides: 1, dash: 0 }
      return { lanes, fall: 0, place: [0, w, h * 0.2, h], row: false, floor: margin, slots: 2, extent: h, matter: createMatter(plan, seed, 2) }
    },
    // architrave: la parola è una trave in alto, da cui pendono poche colonne lunghissime. sotto, il vuoto
    (): Layout => {
      const lanes = makeLanes(random, w, 0.35 + 0.65 * scale)
      const low = h * (wide ? span(0.42, 0.52) : span(0.52, 0.66))
      const plan = { lanes, width: w, height: h, floor: margin, gravity: 1.3, tails: low * span(0.9, 1.5), squash: 0.3, shatter: 0.6, slides: 0.7, dash: 0 }
      const side = margin + 0.03
      return { lanes, fall: 0, place: [side, w - side, low, h - side], row: true, floor: margin, slots: 2, extent: h, matter: createMatter(plan, seed, 2) }
    },
    // strati: la parola viene pressata sull'orizzonte, e sotto resta la sezione di tutte le precedenti
    (): Layout => {
      const lanes = makeLanes(random, w, scale)
      const floor = h * (wide ? span(0.34, 0.5) : span(0.3, 0.52))
      const tall = h - floor - margin - 0.06
      const plan = { lanes, width: w, floor, tall, thick: (floor - margin) * span(0.2, 0.3), bedrock: random() < 0.7 }
      return { lanes, fall: 0, place: [margin, w - margin, 0, tall], row: true, floor, slots: 8, extent: tall, matter: createStrata(plan, seed, 8) }
    },
    // vento: righe che si sfilacciano in trattini e se ne vanno di lato
    (): Layout => {
      const lanes = makeLanes(random, h, 0.15 + 0.5 * scale, 2)
      const plan = { lanes, width: h, height: w, floor: margin, gravity: 0.45 * w, tails: 0.35, squash: 0.4, shatter: 0, slides: 0, dash: 0.02 + 0.05 * scale }
      return { lanes, fall: random() < 0.6 ? 1 : 2, place: [0, h, 0, w], row: false, floor: margin, slots: 2, extent: w, matter: createMatter(plan, seed, 2) }
    },
  ]
  return layouts[Math.floor(random() * layouts.length)]()
}

/** i tratti pieni di ogni colonna, dalla mappa */
function readRuns(map: Uint8Array, lanes: Lane[], rows: number, extent: number): Run[][] {
  const unit = extent / rows
  return lanes.map(({ t0, t1 }, i) => {
    const ink = (j: number) => (j >= 0 && j < rows ? map[(j * lanes.length + i) * 4] : 0)
    const runs: Run[] = []
    for (let j = 0; j < rows; j++) {
      if (ink(j) < 12) continue
      const from = j
      let peak = 0
      while (ink(j) >= 12) peak = Math.max(peak, ink(j++))
      let foot = from
      while (ink(foot) < peak * 0.6) foot++
      // una scheggia sotto i sei pixel è solo lo spigolo di una curva: non si vede, ma sfarfalla
      if (j - from < 2 || (peak / 255) * (t1 - t0) < UNIT * 0.8) continue
      runs.push({ a: Math.max(0, (from - 1) * unit), b: Math.min(extent, (j + 1) * unit), foot: (foot + 1) * unit })
    }
    return runs
  })
}

/** la parola passa dal campo delle lettere a una fascia dell'atlante, e di lì ai tratti che la simulazione conosce */
function createPress(gl: Gl, letters: Letters, layout: Layout, across: number) {
  const g = gl.raw
  const { slots, extent } = layout
  const lanes = layout.lanes.length
  const rows = Math.round(extent * ROWS)
  const field = gl.target(Math.round(across * SIDE), Math.min(Math.round(extent * SIDE), Math.floor(ATLAS / slots)) * slots, { bits: 16, channels: 1 })
  gl.clear(field, -1)
  const table = gl.target(lanes, 1, { bits: 32, channels: 2, data: new Float32Array(layout.lanes.flatMap((l) => [l.t0, l.t1])) })
  const map = gl.target(lanes, rows)
  const press = gl.program(PRESS)
  const survey = gl.program(SURVEY)
  const pixels = new Uint8Array(lanes * rows * 4)
  const buffer = g.createBuffer()!
  g.bindBuffer(g.PIXEL_PACK_BUFFER, buffer)
  g.bufferData(g.PIXEL_PACK_BUFFER, pixels.length, g.STREAM_READ)
  g.bindBuffer(g.PIXEL_PACK_BUFFER, null)
  gl.onDispose(() => g.deleteBuffer(buffer))

  return {
    field,
    /** chiede la mappa della parola corrente */
    ask(slot: number): void {
      const own = { u_slot: slot, u_slots: slots, u_extent: [across, extent] }
      const word = letters.uniforms()
      // la parola intera, senza il passaggio del motore: qui il passaggio è la frana
      const state = [1, ...(word.l_state as number[]).slice(1)]
      gl.pass(press, field, { ...word, ...own, l_state: state, u_span: [across, extent], u_fall: layout.fall, u_place: layout.place, u_row: layout.row })
      gl.pass(survey, map, { ...own, u_field: field, u_lanes: table })
      g.bindBuffer(g.PIXEL_PACK_BUFFER, buffer)
      g.readPixels(0, 0, lanes, rows, g.RGBA, g.UNSIGNED_BYTE, 0)
      g.bindBuffer(g.PIXEL_PACK_BUFFER, null)
    },
    read(): Run[][] {
      g.bindBuffer(g.PIXEL_PACK_BUFFER, buffer)
      g.getBufferSubData(g.PIXEL_PACK_BUFFER, 0, pixels)
      g.bindBuffer(g.PIXEL_PACK_BUFFER, null)
      return readRuns(pixels, layout.lanes, rows, extent)
    },
  }
}

/** disegna i pezzi in un colpo solo. dove due pezzi si toccano vince il più pieno */
function createPainter(gl: Gl) {
  const g = gl.raw
  const program = gl.program(PIECE_FRAG, PIECE_VERT)
  const pieces = gl.target(1024, MAX_PIECES / 256, { bits: 32 })
  const vao = g.createVertexArray()!
  gl.onDispose(() => g.deleteVertexArray(vao))
  return (plate: Target, data: Float32Array, count: number, uniforms: Record<string, number | number[] | Target>) => {
    if (count) {
      g.activeTexture(g.TEXTURE0)
      g.bindTexture(g.TEXTURE_2D, pieces.texture)
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 1024, Math.ceil(count / 256), g.RGBA, g.FLOAT, data)
    }
    gl.clear(plate)
    program.use({ u_size: [plate.width, plate.height], u_px: 1 / Math.min(plate.width, plate.height), u_pieces: pieces, ...uniforms })
    g.enable(g.BLEND)
    g.blendEquation(g.MAX)
    g.bindVertexArray(vao)
    g.drawArrays(g.TRIANGLES, 0, count * 6)
    g.blendEquation(g.FUNC_ADD)
    g.disable(g.BLEND)
  }
}

export const erosione: SystemDef = {
  id: 'erosione',
  shaders: [[PRESS], [SURVEY], [PIECE_FRAG, PIECE_VERT]],
  create(ctx): System {
    const { gl, letters, aspect } = ctx
    const layout = makeLayout(ctx)
    const w = Math.max(1, aspect)
    const h = Math.max(1, 1 / aspect)
    const span = layout.fall ? [h, w] : [w, h]
    const { matter, slots, extent } = layout
    const press = createPress(gl, letters, layout, span[0])
    const paint = createPainter(gl)
    const data = new Float32Array(MAX_PIECES * FLOATS)

    let asked = -1
    let known = -1
    let countdown = 0
    let last: number | null = null
    let hold = 0

    /** dove siamo nella vita di una parola: 0 = appena chiamata, 1 = sta per arrivare la prossima. i tempi sono quelli di letters.ts */
    function phase(f: Frame, dt: number): number {
      if (letters.mix < 1) {
        hold = 0
        return letters.mix * 0.26
      }
      hold += dt * (1 + 0.45 * f.chaos)
      return 0.26 + 0.74 * Math.min(1, hold / 7)
    }

    function listen(): void {
      const { index } = letters
      if (asked !== index) {
        press.ask(index % slots)
        asked = index
        countdown = known < 0 ? 0 : PATIENCE
      }
      if (known === asked || countdown-- > 0) return
      const runs = press.read()
      // all'inizio il campo può essere ancora vuoto: si riprova finché c'è qualcosa
      if (known < 0 && !runs.some((r) => r.length)) asked = -1
      else {
        matter.arrive(asked, runs, known < 0, !letters.hasWords)
        known = asked
      }
    }

    function touch({ pointer: p }: Frame): Touch {
      if (!layout.fall) return { t: p.x * w, s: p.y * h, vt: p.vx, vs: p.vy, force: p.force }
      const back = layout.fall === 1
      return { t: p.y * h, s: (back ? 1 - p.x : p.x) * w, vt: p.vy, vs: back ? -p.vx : p.vx, force: p.force }
    }

    return {
      step(f) {
        const dt = last === null ? 0 : clamp(f.flow - last, 0, 0.1)
        last = f.flow
        listen()
        matter.step(f, dt, phase(f, dt), letters.index, touch(f))
      },
      tear: (count) => matter.tear(count),
      draw(plate) {
        const count = matter.write(data)
        paint(plate, data, count, { u_field: press.field, u_slots: slots, u_extent: [span[0], extent], u_span: span, u_fall: layout.fall, u_floor: layout.floor })
      },
    }
  },
}
