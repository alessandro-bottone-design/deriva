// ripetizione: una parola sola, ripetuta in righe che si comprimono e si gonfiano a onda.
// la somma delle altezze riempie sempre il fotogramma: se una riga respira, tutte le altre si stringono.
import { clamp, frac, hash, lerp, mod, smooth, TAU } from '../engine/noise'
import type { SystemDef } from '../engine/types'
import { FRAG, ROWS, WORDS } from './ripetizione-shader'

type LayoutId = 'mantice' | 'gradini' | 'sagoma' | 'fuga' | 'arco' | 'incrocio'

interface Plan {
  id: LayoutId
  /** righe in scena, e quante onde ci stanno */
  rows: number
  waves: number
  /** profilo dell'onda, in righe: salita, sosta, e quanto in fretta si spegne */
  rise: number
  stay: number
  fade: number
  /** quota di fotogramma che resta alle righe a riposo */
  quiet: number
  /** righe che entrano al secondo, e righe che la cresta attraversa al secondo */
  travel: number
  pace: number
  turn: boolean
  mirror: boolean
  /** le righe entrano dall'alto invece che dal basso */
  down: boolean
  strips: number
  /** quanto l'onda arriva in ritardo tra la prima e l'ultima fetta, in righe */
  delay: number
  /** la pila si ribalta attorno a un orizzonte */
  folded: boolean
  /** crescita da una riga alla seguente: 1 = solo onda */
  growth: number
  /** quanto le righe piccole contengono più parole: 0 = tutte larghe uguali */
  zoom: number
  words: number
  /** scorrimento comune e ritardo da una riga all'altra, in parole */
  slide: number
  lag: number
  /** strati in cui una riga si taglia, e quanto scivolano già a caos 0 */
  slices: number
  cut: number
  checker: boolean
  disc: boolean
}

const MASKED: LayoutId = 'sagoma'

/** oscillazione lenta che non si ripete, -1..1 */
const wander = (t: number, seed: number) => 0.6 * Math.sin(t + seed * TAU) + 0.4 * Math.sin(t * 0.618 + seed * 17)

/** corre da un intero al successivo e lì si ferma */
const settle = (u: number, rest: number) => {
  const f = frac(u)
  const a = f ** 2.6
  const b = (1 - f) ** 2.6
  return Math.floor(u) + lerp(f, a / (a + b), rest)
}

/** profilo dell'onda, in righe: sale di scatto, sosta, si spegne lunga. `period` = righe tra una cresta e l'altra */
function hill(at: number, period: number, rise: number, stay: number, fade: number): number {
  const u = frac(at) * period
  if (u < rise) return lerp(Math.exp(-fade * Math.max(0, period - rise - stay)), 1, smooth(0, rise, u))
  return Math.exp(-fade * Math.max(0, u - rise - stay))
}

/** impulso isolato 0..1: riposa quasi sempre */
function pulse(at: number, long: number): number {
  const u = frac(at) / long
  return u < 1 ? smooth(0, 0.3, u) * (1 - smooth(0.6, 1, u)) : 0
}

/** apertura dello strappo: scatto, sosta, ritorno lungo */
function burst(age: number): number {
  if (age <= 0) return 0
  if (age < 0.35) return smooth(0, 0.35, age)
  if (age < 0.55) return 1
  return (1 - smooth(0.55, 2.3, age)) ** 2
}
const BURST = 2.4

export const ripetizione: SystemDef = {
  id: 'ripetizione',
  shaders: [[FRAG]],
  create({ gl, recipe, letters, aspect, random }) {
    const span = (a: number, b: number) => a + (b - a) * random()
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]
    const program = gl.program(FRAG)
    const { scale, margin } = recipe
    const tallFrame = aspect < 1

    const id = pick<LayoutId>(['mantice', 'gradini', 'sagoma', 'fuga', 'arco', 'incrocio'])
    const plan: Plan = {
      id,
      rows: lerp(34, 5, scale ** 0.7),
      waves: 1,
      rise: span(0.5, 1.1),
      stay: span(0.25, 0.6),
      fade: span(0.9, 1.9),
      quiet: span(0.12, 0.38),
      travel: span(0.03, 0.12),
      pace: span(0.2, 0.36) / (0.5 + 0.5 * recipe.speed),
      turn: random() < (tallFrame ? 0.35 : 0.15),
      mirror: random() < 0.5,
      down: random() < 0.5,
      strips: 1,
      delay: 0,
      folded: false,
      growth: 1,
      zoom: 0,
      words: 0,
      slide: span(0.03, 0.075) * pick([-1, 1]),
      lag: span(0.02, 0.08) * pick([-1, 1]),
      slices: pick([2, 2, 3, 4, 5]),
      cut: random() < 0.4 ? 0.5 : 0,
      checker: false,
      disc: false,
    }
    if (id === 'gradini') {
      // tante fette sottili che ondeggiano, oppure pochi pannelli che si scambiano pieno e vuoto
      plan.checker = random() < 0.35
      plan.strips = plan.checker ? pick([2, 3, 4]) : Math.round(lerp(24, 8, scale))
      plan.rows = lerp(5.5, 2.7, scale)
      plan.turn = false
      plan.delay = (plan.checker ? span(1, 2) : span(0.5, 1.2)) * pick([-1, 1])
      plan.quiet = span(0.08, 0.2)
      plan.fade = span(1.2, 2.2)
    } else if (id === MASKED) {
      plan.rows = lerp(52, 22, scale)
      plan.turn = false
      plan.quiet = span(0.55, 0.75)
    } else if (id === 'fuga') {
      plan.rows = lerp(20, 7, scale)
      plan.growth = lerp(1.5, 2.4, scale)
      plan.folded = random() < 0.75
      plan.zoom = pick([0, 0.5, 1])
      plan.travel = span(0.2, 0.4)
    } else if (id === 'arco') {
      plan.rows = lerp(22, 5, scale)
      plan.turn = false
      plan.disc = random() < 0.5
    } else if (id === 'incrocio') {
      plan.rows = lerp(26, 6, scale)
      plan.words = Math.round(lerp(tallFrame && !plan.turn ? 4 : 6, 2, scale))
    }

    // come si alternano pieno e vuoto lungo la pila
    const dress = id === MASKED ? 'chiaro' : pick(id === 'fuga' ? (['alterno', 'alterno', 'fasce'] as const) : (['chiaro', 'alterno', 'fasce', 'raro'] as const))
    const band = pick([2, 3, 4])
    const seed = recipe.seed & 0xffffff
    const kind = (k: number): number => {
      const blank = hash(k, seed, 1)
      const dark = dress === 'alterno' ? k & 1 : dress === 'fasce' ? Math.floor(k / band) & 1 : dress === 'raro' ? +(mod(k, 5) === 2) : 0
      // qualche riga muta fa respirare la pila. con poche righe sarebbe solo un buco
      return dark + (blank < 0.07 && id !== MASKED && plan.rows > 8 ? 2 : 0)
    }

    // misure in lati corti
    const half = [Math.max(1, aspect) / 2 - margin, Math.max(1, 1 / aspect) / 2 - margin]
    const run = (plan.turn ? half[1] : half[0]) * 2
    const tall = (plan.turn ? half[0] : half[1]) * 2
    const thinnest = 0.0062 // 13 px al 4k

    // arco: il centro sta su un angolo o su un lato, e le bande arrivano fino all'angolo opposto
    const arc = { x: pick([-1, 0, 1]) * half[0], y: pick([-1, 1]) * (half[1] + span(0, 0.12)), in: span(0.1, 0.3), out: 0, aim: 0, span: 0, way: 1 }
    {
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * half[0] - arc.x, y * half[1] - arc.y])
      arc.out = Math.max(...corners.map(([x, y]) => Math.hypot(x, y)))
      arc.aim = Math.atan2(-arc.y, -arc.x || 1e-6)
      arc.span = Math.max(...corners.map(([x, y]) => Math.abs(mod(Math.atan2(y, x) - arc.aim + Math.PI, TAU) - Math.PI))) * 2
      arc.way = arc.y < 0 ? 1 : -1
    }

    // stato di ogni riga. la riga r ha identità base + r: quando una esce, tutte scalano di un posto
    const { strips } = plan
    const layers = id === MASKED || plan.folded ? 2 : strips
    const weight = new Float64Array(layers * ROWS)
    const speed = new Float64Array(layers * ROWS)
    const press = new Float64Array(layers * ROWS)
    const own = new Float64Array(ROWS)
    const push = new Float64Array(ROWS)
    const heights = new Float64Array(ROWS)
    const born = new Float64Array(ROWS)

    const edges = new Float32Array((ROWS + 1) * layers)
    const rows = new Float32Array(ROWS * 3 * 4)
    const widths = new Float32Array((WORDS + 1) * ROWS)
    const edgeMap = gl.target(ROWS + 1, layers, { bits: 32, channels: 1 })
    const rowMap = gl.target(ROWS, 3, { bits: 32, channels: 4 })
    const widthMap = gl.target(WORDS + 1, ROWS, { bits: 32, channels: 1 })

    let last = 0
    let base = 0 // identità della prima riga
    let travel = 0 // quanto è già uscita, 0..1
    let wave = random()
    let cross = random()
    let glide = random()
    let beat = random()
    let fit = 0 // giro lento: per un terzo del tempo le righe contengono una parola in più
    let count = 1
    let words = plan.words
    let lensAt = 0.5 // dove il mouse allarga le lettere, lungo la riga
    let tear = { row: -1, age: BURST }
    let started = false
    let fold = plan.folded ? 0.3 : 0 // dove sta l'orizzonte

    /** dove cade il mouse rispetto alle righe: come locate() nello shader */
    function locate(x: number, y: number) {
      const p = [(x - 0.5) * Math.max(1, aspect), (y - 0.5) * Math.max(1, 1 / aspect)]
      let a: number
      let c: number
      if (id === 'arco') {
        const d = [p[0] - arc.x, p[1] - arc.y]
        const turn = mod(Math.atan2(d[1], d[0]) - arc.aim + Math.PI, TAU) - Math.PI
        a = 0.5 - (arc.way * turn) / arc.span
        c = (Math.hypot(d[0], d[1]) - arc.in) / (arc.out - arc.in)
        if (arc.way < 0) c = 1 - c
      } else {
        const q = [(p[0] / half[0]) * 0.5 + 0.5, (p[1] / half[1]) * 0.5 + 0.5]
        a = plan.turn ? (plan.mirror ? 1 - q[1] : q[1]) : q[0]
        c = plan.turn ? (plan.mirror ? q[0] : 1 - q[0]) : q[1]
      }
      if (plan.down) c = 1 - c
      const under = c < fold
      if (fold) c = c > fold ? (c - fold) / (1 - fold) : (fold - c) / fold
      return { a, c, side: fold && under ? 1 : 0 }
    }

    function shiftRows(): void {
      for (const list of [weight, speed, press])
        for (let s = 0; s < layers; s++) {
          const at = s * ROWS
          list.copyWithin(at, at + 1, at + ROWS)
          list[at + ROWS - 1] = 0
        }
      for (const list of [own, push]) {
        list.copyWithin(0, 1)
        list[ROWS - 1] = 0
      }
    }

    /** righe vive adesso: il numero non è intero, l'ultima nasce o muore schiacciata sul bordo */
    let alive = plan.rows

    return {
      tear() {
        // si apre una riga sottile che sta verso il centro: così il salto di scala è il più grande possibile
        let best = 1
        let found = -1
        for (let r = 1; r < alive - 1; r++) {
          const mid = (edges[r] + edges[r + 1]) / 2
          const thin = edges[r + 1] - edges[r]
          const score = thin * 3 + Math.abs(mid - 0.5) + hash(base + r, seed, 5) * 0.4 + (kind(base + r) > 1 ? 9 : 0)
          if (found < 0 || score < best) {
            best = score
            found = r
          }
        }
        tear = { row: base + Math.max(found, 0), age: 0 }
      },

      step(f) {
        const { chaos, pointer } = f
        // più caos vuol dire righe più disuguali: se corressero anche, le aste lampeggerebbero
        const dt = Math.min(0.1, f.flow - last) * lerp(1, 0.55, chaos)
        last = f.flow
        tear.age += 1 / 60
        const ratio = letters.uniforms().l_ratio as number

        // il passo dell'onda accelera e si riposa, senza mai fermarsi del tutto
        beat = frac(beat + dt * 0.21)
        const gait = lerp(0.25 + 0.75 * (1 - Math.cos(beat * TAU)), 1, chaos * 0.4)
        glide = frac(glide + dt * plan.slide * (1 + chaos * 0.3))
        travel += dt * plan.travel * gait
        while (travel >= 1) {
          travel -= 1
          base++
          shiftRows()
        }

        alive = Math.min(ROWS - 2, plan.rows * 2 ** (0.4 * wander(f.flow * 0.045, hash(seed, 2))))
        const shape = wander(f.flow * 0.06, hash(seed, 3))
        const rise = plan.rise * (1 + 0.5 * shape)
        const stay = plan.stay * (1 + 0.5 * wander(f.flow * 0.05, hash(seed, 4)))
        const fade = plan.fade * 2 ** (-0.7 * shape)
        const period = (alive / plan.waves) * (1 + 0.15 * wander(f.flow * 0.037, hash(seed, 6)))
        // quanto pesa una riga a riposo, perché tutte insieme occupino la loro quota
        const crest = plan.waves * (rise * 0.5 + stay + 1 / fade)
        const idle = (plan.quiet / (1 - plan.quiet)) * (crest / alive)

        // con righe chiare e scure la cresta non corre: i pieni grandi non devono lampeggiare
        const march = Math.min(dt * plan.pace * gait * (1 + 0.6 * chaos), (dress === 'chiaro' ? 1.1 : 0.65) / 60)
        wave = frac(wave - march / period)
        cross = frac(cross + (march * 1.4) / period)

        const growth = plan.growth ** (1 + 0.4 * wander(f.flow * 0.043, hash(seed, 13)))
        if (plan.folded) {
          // l'orizzonte sta quasi sempre da una parte: a metà la pagina diventa uno specchio
          const lean = wander(f.flow * 0.05, hash(seed, 14))
          fold = 0.5 + (0.44 * lean) / (0.22 + Math.abs(lean))
        }

        const touch = locate(pointer.x, pointer.y)
        const lively = 6.5
        const damp = 2 * lively * lerp(0.85, 0.5, chaos)
        for (let s = 0; s < layers; s++) {
          const at = s * ROWS
          const along = strips > 1 ? (s + 0.5) / strips : 0.5
          // le fette leggono la stessa onda in momenti diversi, e il ritardo cambia forma col tempo
          const bow = wander(f.flow * 0.08, hash(seed, 7))
          const late =
            id === MASKED
              ? s * 0.5
              : plan.folded
                ? s * 0.37
                : (plan.delay / period) * lerp(along - 0.5, 2 * (along - 0.5) ** 2, 0.5 + 0.5 * bow) + chaos * chaos * 0.12 * Math.sin(f.flow * 0.7 + s * 0.9)
          const near = strips > 1 ? Math.exp(-(((along - touch.a) / 0.16) ** 2)) : plan.folded ? +(s === touch.side) : 1

          let sum = 0
          let live = 0
          let whole = 0
          for (let r = 0; r < ROWS; r++) {
            const j = r - travel
            // la prima riga esce e l'ultima entra schiacciandosi sul bordo
            born[r] = r === 0 ? 1 - travel : clamp(alive - j)
            whole += born[r]
            if (!born[r]) {
              heights[r] = 0
              continue
            }
            live = r + 1
            const i = at + r
            let goal = idle + hill(j / period + wave + late, period, rise, stay, fade)
            // col caos una seconda onda attraversa la prima in senso contrario
            goal = Math.max(goal, idle + chaos * 0.75 * hill(-j / (period * 0.7) + cross - late, period * 0.7, rise, stay, fade * 1.6))
            if (plan.growth > 1) goal = growth ** (j - alive) * (0.5 + 0.8 * goal)
            if (kind(base + r) > 1) goal *= 0.4
            // piano, come lo scorrere delle parole: più in fretta le aste lampeggiano su mezzo fotogramma
            goal *= 2 ** (1.6 * chaos * wander(f.flow * 0.25, hash(base + r, seed, 16)))
            speed[i] += ((goal - weight[i]) * lively * lively - speed[i] * damp) / 60
            weight[i] += speed[i] / 60
            if (!started) weight[i] = goal
            heights[r] = Math.max(0, weight[i]) * born[r]
            sum += heights[r]
          }

          // il mouse preme sulla riga che avrebbe sotto se non premesse: senza questo la riga gonfia
          // sposta le altre, il mouse finisce su una nuova e si aprono tutte a catena
          let under = 0
          for (let y = touch.c * sum; under < live - 1 && y > heights[under]; under++) y -= heights[under]
          let presses = 0
          for (let r = 0; r < live; r++) {
            const hit = pointer.force * near * Math.exp(-(((r - under) / 0.8) ** 2))
            press[at + r] += (hit - press[at + r]) * (hit > press[at + r] ? 0.12 : lerp(0.012, 0.03, pointer.force))
            presses += press[at + r]
          }

          const open = burst(tear.age - (strips > 1 ? Math.abs(along - 0.5) * 0.35 : 0))
          let total = 0
          for (let r = 0; r < live; r++) {
            heights[r] += (born[r] * sum * 1.5 * press[at + r]) / Math.max(1, presses)
            if (base + r === tear.row) heights[r] += born[r] * sum * 14 * open * open
            total += heights[r]
          }
          // le righe a riposo non scendono mai sotto una misura che il video sa mostrare
          const deep = tall * (plan.folded ? (s ? fold : 1 - fold) : 1)
          const least = Math.min(thinnest / deep, 0.6 / live)
          const free = 1 - least * whole
          const line = s * (ROWS + 1)
          let y = 0
          for (let r = 0; r <= ROWS; r++) {
            edges[line + r] = r < live ? y : 1
            if (r < live) y += least * born[r] + (free * heights[r]) / total
          }
        }
        started = true

        // quante parole stanno in una riga: quelle che lasciano la lettera leggibile, e ogni tanto il doppio
        const target = Math.max(1, Math.round(run / (ratio * 0.55)))
        fit = (fit + dt * 0.07) % 3
        count += (target + (fit > 1 && fit < 2 ? 1 : 0) - count) * 0.012
        words += (clamp(run / (0.14 * ratio), 2, plan.words) - words) * 0.03
        const rest = lerp(0.92, 0.5, chaos)
        for (let r = 0; r < ROWS; r++) {
          const k = base + r
          const j = r - travel
          let size = 0
          let hit = 0
          for (let s = 0; s < layers; s++) {
            size = Math.max(size, edges[s * (ROWS + 1) + r + 1] - edges[s * (ROWS + 1) + r])
            hit = Math.max(hit, press[s * ROWS + r])
          }
          push[r] += pointer.vx * hit * pointer.force * 0.02
          push[r] *= 0.985
          own[r] = frac(own[r] + push[r] / 60 + dt * chaos * (hash(k, seed, 8) - 0.5) * 0.12)
          const p = glide + plan.lag * j + own[r]
          const zoom = plan.growth > 1 ? growth ** (Math.max(0, alive - 1 - j) * plan.zoom) : 1
          // oltre questa misura le aste diventerebbero un grigio che sfarfalla.
          // la riga che si apre, per lo strappo o per il mouse, torna a contenere poche parole
          const packed = Math.max(count, Math.min(count * zoom, run / (0.035 * ratio)))
          const open = k === tear.row ? burst(tear.age) : 0
          const many = packed * (count / packed) ** Math.max(open, 0.8 * hit)
          const o = r * 4
          rows[o] = frac(settle(p, rest))
          rows[o + 1] = many
          rows[o + 2] = kind(k)
          rows[o + 3] = (0.3 / plan.slices) * (plan.cut + 1.6 * chaos * chaos) * pulse(f.flow * 0.07 + hash(k, seed, 10), 0.6) * (hash(k, seed, 15) < 0.5 ? -1 : 1)
          const m = (ROWS + r) * 4
          const lit = k === tear.row && tear.age < BURST
          // l'accento dello strappo si richiude come un otturatore mentre la riga torna piccola
          const shut = 0.5 * smooth(1.2, BURST, tear.age)
          const few = mod(k, 7) === 3
          const len = lit ? 1 : few ? Math.min(1, 0.012 / Math.max(size * tall, 0.004)) : 0
          rows[m] = lit ? shut : 0.1 + 0.5 * hash(k, seed, 11)
          rows[m + 1] = lit ? 1 - shut : len ? rows[m] + len : -1
          rows[m + 2] = plan.slices
          rows[m + 3] = hash(k, seed, 12) < 0.5 ? 1 : 0
          rows[(ROWS * 2 + r) * 4] = 0.55 * hit

          if (plan.words) {
            let total = 0
            const lineAt = r * (WORDS + 1)
            for (let w = 0; w < plan.words; w++) {
              const g = 0.22 + hill(w / plan.words + cross + j * 0.06, plan.words, 0.8, 0.3, 0.9)
              total += g * clamp(words - w)
              widths[lineAt + w + 1] = total
            }
            for (let w = 1; w <= plan.words; w++) widths[lineAt + w] /= total
          }
        }

        if (pointer.force > 0.02) lensAt += (touch.a - lensAt) * 0.2
      },

      draw(plate) {
        const g = gl.raw
        const send = (map: typeof edgeMap, format: number, data: Float32Array) => {
          g.activeTexture(g.TEXTURE0)
          g.bindTexture(g.TEXTURE_2D, map.texture)
          g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, map.width, map.height, format, g.FLOAT, data)
        }
        send(edgeMap, g.RED, edges)
        send(rowMap, g.RGBA, rows)
        if (plan.words) send(widthMap, g.RED, widths)
        gl.pass(program, plate, {
          ...letters.uniforms(),
          u_edges: edgeMap,
          u_rows: rowMap,
          u_widths: widthMap,
          u_count: ROWS,
          u_strips: strips,
          u_words: plan.words,
          u_half: half,
          u_arc: [arc.x, arc.y, arc.in, arc.out],
          u_arcAim: [arc.aim, arc.span, arc.way],
          u_polar: id === 'arco',
          u_turn: plan.turn,
          u_mirror: plan.mirror,
          u_down: plan.down,
          u_masked: id === MASKED,
          u_maskFlip: true,
          u_checker: plan.checker,
          u_disc: plan.disc,
          u_fold: fold,
          // nella sagoma le righe sono magre: così il pieno rovesciato dentro le lettere pesa il triplo
          u_gap: id === MASKED ? [recipe.type.weight > 760 ? 0.68 : 0.55, 0.035] : [0.1, 0.022],
          u_lens: [lensAt, 0.16],
        })
      },
    }
  },
}
