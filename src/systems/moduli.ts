// tessere semplici su una griglia di misure diverse: girano a quarti, a ondate, e ogni tanto si allineano in una parola.
import { clamp, frac } from '../engine/noise'
import type { Recipe, SystemDef } from '../engine/types'
import { DRAW, GIANTS, STATE, WAVE_SIZE, WAVES, WISH } from './moduli-glsl'

/** le forme, con lo stesso numero che hanno negli shader (2 = il negativo del quarto di disco, solo per gli angoli delle lettere) */
const HALF = 0, QUARTER = 1, LEAF = 3, ARCS = 4, RINGS = 5, BARS = 6, PLUS = 7

/** livello (0 = la tessera più grande, 1 = la metà...), quota che si divide ancora, forma, pienezza, quota di tinte unite */
type Zone = [level: number, split: number, kind: number, tone: number, solids: number]

interface Layout {
  /** tre zone di fondo */
  zones: [Zone, Zone, Zone]
  /** dentro le lettere, e dentro le forme quando non ci sono parole */
  word: Zone
  form: Zone
  /** disposizioni (turnOf negli shader) che stanno bene con queste forme, fuori e dentro le lettere */
  turns: number[]
  aligned?: number[]
  /** 0 fasce, 1 finestra e striscia, 2 sparse, 3 cascata verso un bordo */
  plan: number
  /** bordi delle lettere: 0 netti, 1 a merletto, 2 nessuno: parla solo la trama */
  border: number
  /** angoli tondi o a spigolo */
  round: boolean
  /** le tessere possono anche stare dritte, a mezzi quadrati */
  square?: boolean
  /** misure ammesse, dalla più grande: 0 1 2 ... se manca, tutte */
  sizes?: number[]
  /** forma dei moduli enormi */
  giant: number
}

type Random = () => number

/** quanto è piena una forma: spesso a metà, a volte ridotta a un angolo o quasi chiusa */
const tone = (random: Random) => [0.25, 0.5, 0.5, 0.5, 0.68][Math.floor(random() * 5)]

const LAYOUTS: ((random: Random) => Layout)[] = [
  // quarti di disco e foglie, moduli enormi
  (random) => ({
    zones: [
      [0, 0.12, QUARTER, 0.5, 0.15],
      [2, 0, random() < 0.5 ? LEAF : QUARTER, tone(random), 0],
      [0, 0, QUARTER, 0, 0],
    ],
    word: [3, 0, QUARTER, 1, 0],
    form: [1, 0.2, random() < 0.5 ? LEAF : QUARTER, tone(random), 0.12],
    turns: [1, 2, 5, 9, 0, 3, 8],
    plan: Math.floor(random() * 4),
    giant: random() < 0.6 ? QUARTER : LEAF,
    border: random() < 0.35 ? 1 : 0,
    round: true,
    sizes: random() < 0.5 ? undefined : [0, 2, 4],
  }),
  // triangoli e mezzi quadrati
  (random) => ({
    zones: [
      [0, 0, HALF, 0.5, 0],
      [2, 0, HALF, tone(random), 0],
      [1, 0, HALF, 0, 0],
    ],
    word: [3, 0, HALF, 1, 0],
    form: [1, 0, HALF, tone(random), 0],
    turns: [6, 6, 1, 2, 3, 4, 7, 0, 8],
    plan: [0, 0, 1, 3][Math.floor(random() * 4)],
    giant: HALF,
    border: random() < 0.35 ? 1 : 0,
    round: false,
    square: true,
  }),
  // nastri: righe che proseguono da una tessera all'altra, a qualunque misura
  (random) => {
    // lettere piene, oppure righe grosse contro righe sottili
    const solid = random() < 0.5
    const thin = solid ? 0.5 : 0.32
    return {
      zones: [
        [0, 0.1, RINGS, thin, 0],
        [2, 0.3, RINGS, thin, 0],
        [0, 0, RINGS, 0, 0],
      ],
      word: [3, 0, RINGS, solid ? 1 : 0.75, 0],
      form: [1, 0.2, RINGS, random() < 0.88 ? 0.7 : 1, 0],
      turns: [1, 2, 3, 4, 5, 9, 10],
      plan: Math.floor(random() * 4),
      giant: QUARTER,
      border: random() < 0.3 ? 1 : 0,
      round: true,
    }
  },
  // trama: barre in piedi e sdraiate
  (random) => ({
    zones: [
      [0, 0.2, BARS, 0.35, 0],
      [1, 0, BARS, 0.35, 0.3],
      [0, 0, BARS, 0, 0],
    ],
    word: [2, 0, BARS, 0.72, 0],
    form: [1, 0, BARS, 0.72, 0.2],
    turns: [0, 0, 1, 9, 6],
    aligned: [0, 0, 1],
    plan: Math.floor(random() * 4),
    giant: random() < 0.5 ? HALF : QUARTER,
    border: random() < 0.6 ? 2 : 0,
    round: false,
  }),
  // archi di truchet: anelli e serpenti
  (random) => ({
    zones: [
      [0, 0.35, ARCS, 0.5, 0],
      [2, 0.4, ARCS, 0.5, 0.05],
      [1, 0, PLUS, 0.5, 0],
    ],
    word: [3, 0, ARCS, 1, 0],
    form: [1, 0.3, ARCS, random() < 0.88 ? 0.6 : 1, 0],
    turns: [10, 1, 3, 4, 9, 10],
    plan: Math.floor(random() * 4),
    giant: random() < 0.5 ? LEAF : QUARTER,
    border: random() < 0.5 ? 1 : 0,
    round: true,
  }),
]

interface Place {
  /** in pixel: origine e passo */
  x: number
  y: number
  dx: number
  dy: number
}

/** la griglia sta dentro il margine della finitura, con lo stesso arrotondamento */
function createGrid(recipe: Recipe, aspect: number, roots: number, top: number, anchor: number) {
  const step = 2 ** top
  const inner = (w: number, h: number) => {
    const cell = Math.max(2, Math.round((recipe.pixel.cell * Math.min(w, h)) / 2160))
    const margin = Math.round((recipe.margin * Math.min(w, h)) / (cell / 2)) * (cell / 2)
    return { margin, short: Math.min(w, h) - margin * 2, long: Math.max(w, h) - margin * 2 }
  }
  const tall = aspect < 1
  const nominal = inner(...((tall ? [2160, 2160 / aspect] : [2160 * aspect, 2160]) as [number, number]))
  const exact = (nominal.long / nominal.short) * roots
  // se manca poco a un numero intero di tessere si stirano appena, altrimenti il foglio le taglia
  const fits = Math.abs(Math.round(exact) - exact) / exact < 0.035
  const count = fits ? Math.round(exact) : Math.ceil(exact)

  return {
    cells: (tall ? [roots * step, count * step] : [count * step, roots * step]) as [number, number],
    /** lato di un quadretto in lati corti */
    unit: nominal.short / 2160 / roots / step,
    place(w: number, h: number): Place {
      const { margin, short, long } = inner(w, h)
      const g = short / roots / step
      const along = fits ? long / count / step : g
      const start = margin + (long - along * count * step) * anchor
      return tall ? { x: margin, y: start, dx: g, dy: along } : { x: start, y: margin, dx: along, dy: g }
    },
  }
}

export const moduli: SystemDef = {
  id: 'moduli',
  shaders: [[WISH], [STATE], [DRAW]],
  create({ gl, recipe, letters, aspect, random }) {
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]
    const span = (a: number, b: number) => a + (b - a) * random()
    const sign = () => (random() < 0.5 ? -1 : 1)

    const layout = pick(LAYOUTS)(random)
    const { scale } = recipe
    // quante tessere grandi sul lato corto, e quante volte si possono dimezzare
    const [roots, top] = scale > 0.8 ? pick([[1, 6], [2, 5]]) : scale > 0.5 ? pick([[2, 5], [3, 4]]) : scale > 0.2 ? pick([[3, 4], [4, 4]]) : pick([[4, 4], [5, 4], [6, 4]])
    const grid = createGrid(recipe, aspect, roots, top, pick([0, 1]))
    const [W, H] = grid.cells
    const nominal = grid.place(2160 * Math.max(1, aspect), 2160 * Math.max(1, 1 / aspect))
    const size = [Math.max(1, aspect), Math.max(1, 1 / aspect)]
    const at = [nominal.x / 2160 / size[0], nominal.y / 2160 / size[1], nominal.dx / 2160 / size[0], nominal.dy / 2160 / size[1]]

    const levels = layout.sizes ?? Array.from({ length: top + 1 }, (_, i) => i)
    const mask = levels.reduce((bits, i) => bits | (1 << Math.max(0, top - i)), 1)
    const zones = new Float32Array(16)
    const setZone = ([level, split, shape, tone, solids]: Zone, i: number) => zones.set([Math.max(0, top - level) + split, shape, tone, solids], i * 4)
    layout.zones.forEach(setZone)
    const plans = [
      () => [0, 0, 0, 0],
      () => [span(0.2, 0.45), span(0.2, 0.45), span(-0.8, 0.8), span(0.03, 0.12)],
      () => [span(0.3, 0.6), span(0.65, 0.9), 0, 0],
      () => [span(1, 1.6), 0, 0, 0],
    ]
    const room = plans[layout.plan]()
    const across = random() < 0.25
    const lean = aspect < 1 !== across ? [0, sign()] : [sign(), 0]
    const flip = random() < 0.35 ? 1 : 0
    const quiet = random() < 0.7 ? 0.15 : 0.6

    // senza parole: quanto sono grosse le tessere sui bordi delle forme, e se li ricalcano o ne prendono solo la zona
    const coarse = Math.max(0, top - pick([1, 2, 2, 3]))
    const outline = layout.round && random() < 0.35 ? layout.border : 2

    const wish = gl.program(WISH)
    const advance = gl.program(STATE)
    const paint = gl.program(DRAW)
    const wanted = gl.target(W, H, { bits: 32, filter: 'nearest' })
    const state = gl.pair(W * 3, H, { bits: 32, filter: 'nearest' })

    // ---- ondate ----
    const waves = new Float32Array(WAVES * WAVE_SIZE * 4)
    const speeds = new Float32Array(WAVES)
    let newest = WAVES - 1
    let first = true
    let last = 0
    let wait = 0
    let made = 0
    let word = -1
    let settled = false
    let plan = [0, 0, 0, 0]

    /** un'ondata cambia le regole man mano che attraversa il foglio */
    function launch(speed: number, crisp: boolean, reshape: boolean, force = 1): void {
      newest = (newest + 1) % WAVES
      const hx = size[0] / 2
      const hy = size[1] / 2
      const type = pick([0, 0, 1, 2, 2, 3, 4])
      const from = type === 0 ? [0, 0] : pick([[-hx, -hy], [hx, -hy], [-hx, hy], [hx, hy], [span(-hx, hx), span(-hy, hy)]])
      const angle = pick([0, 1, 2, 3, 4, 5, 6, 7]) * (Math.PI / 4)
      if (reshape) {
        const cut = span(-0.75, 0.2)
        plan = layout.plan === 1 ? [span(-0.6, 0.6), span(-0.6, 0.6), 0, made] : [cut, cut + span(0.3, 0.7), Math.floor(random() * 3), made]
      }
      // a volte le zone si accordano: stesso disegno a misure diverse
      const chorus = random() < 0.4 ? pick(layout.turns) : null
      const turns = [0, 1, 2].map(() => chorus ?? pick(layout.turns))
      turns.push(letters.hasWords ? pick(layout.aligned ?? layout.turns) : (chorus ?? pick(layout.turns)))
      const start = type === 0 ? -(hx * Math.abs(Math.cos(angle)) + hy * Math.abs(Math.sin(angle))) : 0
      waves.set(
        [
          start, type, from[0], from[1],
          Math.cos(angle), Math.sin(angle), 0, sign() * force,
          plan[0], plan[1], plan[2], plan[3],
          ...turns,
          crisp ? 1 : 0, span(0.015, 0.05), layout.square && random() < 0.3 ? 0.5 : 0, pick([0, 0, 0.3, 0.5]),
        ],
        newest * WAVE_SIZE * 4,
      )
      speeds[newest] = speed
      made++
    }

    // ---- giganti: uno o due moduli grandi quanto mezzo foglio, sulla stessa griglia, che rovesciano ciò che hanno sotto ----
    const cell = 2 ** top
    // lato in tessere grandi: tra mezzo foglio e il foglio intero
    const wide = Math.max(1, Math.round(roots * pick([0.5, 0.67, 1])))
    const giantPlace = new Float32Array(GIANTS * 4)
    const giantPose = new Float32Array(GIANTS * 2)
    const somewhere = () => ({ x: Math.floor(random() * (W / cell - wide + 1)), y: Math.floor(random() * (H / cell - wide + 1)) })
    /** from, to = quarti di giro · open, goal = 0 chiuso, 1 aperto · p = avanzamento · seen = ultima ondata sentita */
    const giants = Array.from({ length: random() < 0.35 + 0.3 * scale ? (random() < 0.7 ? 1 : 2) : 0 }, () => {
      const turn = Math.floor(random() * 4)
      return { ...somewhere(), from: turn, to: turn, open: 1, goal: 1, p: 1, seen: 1 }
    })

    function moveGiants(dt: number): void {
      const w = newest * WAVE_SIZE * 4
      giants.forEach((g, i) => {
        g.p = Math.min(1, g.p + dt / 3.6)
        if (g.p === 1) {
          g.from = g.to = (g.to + 4) % 4
          g.open = g.goal
          const x = (at[0] + (g.x + wide / 2) * cell * at[2] - 0.5) * size[0] - waves[w + 2]
          const y = (at[1] + (g.y + wide / 2) * cell * at[3] - 0.5) * size[1] - waves[w + 3]
          const late = waves[w + 1] === 0 ? x * waves[w + 4] + y * waves[w + 5] : Math.hypot(x, y)
          const called = made !== g.seen && waves[w] >= late
          // ogni tanto si chiude, e da chiuso riappare altrove
          if (!g.open) Object.assign(g, somewhere(), { goal: 1 })
          else if (called && random() < 0.3) g.goal = 0
          if (called || !g.open) {
            g.seen = made
            g.p = 0
            g.to = g.from + Math.sign(waves[w + 7])
          }
        }
        const k = g.p < 0.5 ? 8 * g.p ** 4 : 1 - 8 * (1 - g.p) ** 4
        giantPlace.set([g.x * cell, g.y * cell, wide * cell, layout.giant], i * 4)
        giantPose.set([g.from + (g.to - g.from) * k, (g.open + (g.goal - g.open) * k) / 2], i * 2)
      })
    }

    launch(1, true, true)
    // la prima è già passata ovunque
    for (let i = 0; i < WAVES; i++) waves.copyWithin(i * WAVE_SIZE * 4, newest * WAVE_SIZE * 4, (newest + 1) * WAVE_SIZE * 4)
    for (let i = 0; i < WAVES; i++) waves[i * WAVE_SIZE * 4] = 1e6

    return {
      step(f) {
        const dt = clamp(f.flow - last, 0, 0.1)
        last = f.flow
        for (let i = 0; i < WAVES; i++) if (waves[i * WAVE_SIZE * 4] < 1e5) waves[i * WAVE_SIZE * 4] += speeds[i] * dt
        // il caos sfrangia il fronte
        waves[(newest * WAVE_SIZE + 1) * 4 + 2] = 0.02 + 0.7 * f.chaos * f.chaos

        const ready = letters.mix === 1
        if (word !== letters.index || ready !== settled) {
          // la parola si scioglie: disegno puro. è arrivata: le tessere si mettono in riga
          word = letters.index
          settled = ready
          launch(ready ? 0.9 : 0.6, ready || !letters.hasWords, !ready)
          wait = span(2.4, 3.4)
        }
        wait -= dt * (0.7 + 1.2 * f.chaos)
        if (wait <= 0) {
          launch(span(0.35, 0.6), ready || !letters.hasWords, made % 3 === 0)
          wait = span(3, 5)
        }
        moveGiants(dt)
        setZone(letters.hasWords ? layout.word : layout.form, 3)

        const common = { u_size: size, u_cells: [W, H], u_at: at, u_wave: waves, u_seed: recipe.seed & 0xffff }
        gl.pass(wish, wanted, {
          ...common,
          ...letters.uniforms(),
          u_zone: zones,
          u_area: [size[0] / 2, size[1] / 2, lean[0], lean[1]],
          u_window: room,
          u_unit: grid.unit,
          u_chaos: f.chaos,
          u_time: f.flow % 40000,
          u_round: layout.round ? 1 : 0,
          u_quiet: quiet,
          u_top: top,
          u_mask: mask,
          // senza parole le forme si costruiscono con moduli più grossi
          u_edge: letters.hasWords ? 0 : coarse,
          u_border: letters.hasWords ? layout.border : outline,
          u_newest: newest,
          u_plan: layout.plan,
        })
        const { pointer: p } = f
        gl.pass(advance, state, {
          ...common,
          u_state: state.read,
          u_wish: wanted,
          u_pointer: [(p.x - 0.5) * size[0], (p.y - 0.5) * size[1], 0.24, p.force],
          u_push: [p.vx, p.vy, frac(f.time / 7) * Math.PI * 2, 0],
          u_dt: dt,
          u_pace: 0.75 + 0.35 * f.chaos,
          u_accents: 0.05,
          u_first: first,
        })
        first = false
      },
      tear() {
        launch(2.6, letters.mix === 1 || !letters.hasWords, true, 2)
        wait = span(1.6, 2.4)
      },
      draw(plate) {
        const g = grid.place(plate.width, plate.height)
        gl.pass(paint, plate, {
          u_state: state.read,
          u_cells: [W, H],
          u_grid: [g.x, g.y, g.dx, g.dy],
          u_giant: giantPlace,
          u_pose: giantPose,
          u_flip: flip,
        })
      },
    }
  },
}
