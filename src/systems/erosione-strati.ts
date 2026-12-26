// erosione, gli strati: la parola non cade, viene pressata. le precedenti restano sotto l'orizzonte, sempre più sottili.
import { hash, lerp, mod, smooth, TAU } from '../engine/noise'
import { digStep, fallTime, FLOATS, MAX_PIECES, REACH, riseTime, turn, UNIT, type Dig, type Lane, type Matter } from './erosione-materia'

export interface StrataPlan {
  lanes: Lane[]
  width: number
  /** l'orizzonte: sopra la parola, sotto la sua storia */
  floor: number
  /** altezza della parola in piedi */
  tall: number
  /** spessore dell'ultimo strato posato */
  thick: number
  /** roccia piena sotto l'ultimo strato, oppure vuoto */
  bedrock: boolean
}

interface Layer {
  word: number
  h: number
}

interface LaneState extends Lane, Dig {
  mid: number
  /** la parola che la colonna porta adesso */
  word: number
  /** altezza della parola, da pressata a intera */
  h: number
  v: number
  up: boolean
  layers: Layer[]
  /** di quanto la superficie sta ancora sopra l'orizzonte */
  swell: number
  swellV: number
  rest: number
  need: number
  harm: number
}

const GRAVITY = 1.3

export function createStrata(plan: StrataPlan, seed: number, slots: number): Matter {
  const { width, floor, tall, thick } = plan
  const deep = slots - 1
  const lanes: LaneState[] = plan.lanes.map((l) => ({
    ...l, mid: (l.t0 + l.t1) / 2, word: 0, at: 0, hole: 0, h: 0, v: 0, up: false, swell: 0, swellV: 0, rest: 9, need: 0, harm: 0,
    // prima della prima parola c'è già una storia: la stessa parola, negli strati vecchi
    layers: Array.from({ length: deep - 1 }, (_, j) => ({ word: -1 - j, h: 0 })),
  }))
  const n = lanes.length
  let word = -1
  let bare = false
  let chaos = 0
  let flow = 0
  let phase = 0
  let slideClock = 0
  let slideCount = 0

  const order = (i: number, serial: number) => turn(lanes, width, i, seed, serial, chaos)

  /** uno strato ogni sei è una vena in accento, sempre sottile */
  const vein = (at: number) => mod(at + Math.floor(hash(seed, 111) * 6), 6) === 0
  const bulk = (at: number) => thick * (vein(at) ? 0.4 : 0.4 + 1.8 * hash(seed, at, 101) ** 2)

  /** spessore di uno strato: si assottiglia scendendo, e si piega in lente onde */
  function weight(lane: LaneState, at: number, j: number): number {
    if (j >= deep - 1) return 0
    const fold = 0.32 * Math.sin((lane.mid / width) * TAU * (0.7 + hash(seed, 102)) + j * 0.55 + flow * 0.21) + 1.3 * chaos * (hash(seed, lane.group, at + 103) - 0.5)
    return bulk(at) * 0.84 ** j * Math.max(0.15, 1 + fold)
  }

  /** la parola in piedi non è mai ferma: ogni colonna respira in altezza, un'onda che attraversa le lettere */
  function height(lane: LaneState): number {
    const x = lane.mid / width
    const wave = 0.5 + 0.5 * Math.sin(x * TAU * (0.8 + hash(seed, 104)) - flow * 0.5 + hash(seed, 105) * TAU)
    const rough = 0.5 + 0.5 * Math.sin(flow * (0.5 + 0.5 * hash(seed, lane.group, 106)) + (hash(seed, lane.group, 107) + 0.2 * hash(seed, Math.round(lane.t0 / UNIT), 112)) * TAU)
    return tall * (1 - 0.24 * wave * (1 - 0.6 * chaos) - 0.5 * chaos * chaos * rough)
  }

  /** col caos le colonne si sollevano dall'orizzonte ognuna per conto suo, e la parola si affetta */
  const lift = (lane: LaneState) => 0.34 * lane.h * chaos * chaos * Math.max(0, Math.sin(flow * 0.45 + hash(seed, lane.group, 113) * TAU + lane.mid * 6) - 0.1)

  function press(lane: LaneState, need: number, push: number): void {
    lane.up = false
    lane.rest = 0
    lane.need = need
    lane.harm = 0
    lane.v = Math.min(lane.v, -push)
  }

  /** la parola pressata diventa lo strato più alto, e la nuova nasce sopra di lei */
  function bury(lane: LaneState): void {
    lane.layers.unshift({ word: lane.word, h: lane.h })
    lane.layers.length = Math.min(lane.layers.length, deep)
    lane.swell += lane.h
    lane.word = word
    lane.h = 0
    lane.v = 0
    lane.need = 0
  }

  function slide(): void {
    const h = (k: number) => hash(seed, slideCount, k)
    slideCount++
    const from = Math.floor(h(1) * n)
    const reach = UNIT * (4 + 18 * h(2))
    for (let i = from; i < n && lanes[i].t0 - lanes[from].t0 < reach; i++) if (lanes[i].up) press(lanes[i], 0.7 + h(3), 0)
  }

  return {
    arrive(index, _runs, first, forms) {
      word = index
      bare = forms
      if (!first) return
      for (const [i, lane] of lanes.entries()) {
        for (const [j, l] of lane.layers.entries()) l.h = weight(lane, l.word, j)
        lane.word = index
        lane.up = true
        lane.h = tall * smooth(1.1, 0.2, order(i, index))
      }
    },

    tear(count) {
      const share = 0.25 + 0.25 * hash(seed, count, 81)
      const from = hash(seed, count, 82) * (1 - share) * width
      for (const lane of lanes)
        if (lane.mid > from && lane.mid < from + share * width) {
          // la faglia: il tratto intero sprofonda, storia compresa
          lane.swellV -= 0.55 + 0.35 * hash(seed, lane.group, count)
          if (lane.up) press(lane, 1 + hash(seed, lane.group, count), 1.1)
        } else lane.v -= 0.4 * hash(seed, lane.group, count + 84)
    },

    step(f, dt, now, index, touch) {
      flow = f.flow
      // il cursore può scattare, la materia no
      chaos += (f.chaos - chaos) * (1 - Math.exp(-dt * 2.5))
      phase = now
      slideClock += dt * (0.35 + 1.6 * chaos) * (bare ? 2.2 : 1)
      if (slideClock > 1) {
        slideClock -= 0.5 + hash(seed, slideCount, 91)
        if (phase > (bare ? 0.12 : 0.25) && phase < 0.7) slide()
      }
      for (const [i, lane] of lanes.entries()) {
        const ready = word === index
        lane.rest += dt
        const near = touch.force * smooth(0.17, 0.02, Math.abs(lane.mid - touch.t))
        digStep(lane, near, touch.s, dt)
        lane.harm = near > 0.3 && lane.up ? lane.harm + dt * near * (0.3 + 1.2 * Math.hypot(touch.vt, touch.vs)) : lane.harm * (1 - dt * 0.5)
        if (lane.harm > 0.7 + 0.8 * hash(seed, i, 71)) press(lane, 1.2, 0.3)

        const life = index - lane.word + phase
        if (lane.up && life >= fallTime(order(i, lane.word), bare)) press(lane, 1, 0)
        if (!lane.up && lane.rest > lane.need) {
          const old = lane.word !== word
          if (old && ready && phase > riseTime(order(i, word - 1))) bury(lane)
          if (lane.word === word && (old || life < fallTime(order(i, word), bare) - 0.1)) {
            lane.up = true
            lane.v = 0
          }
        }

        const goal = lane.up ? height(lane) : bulk(lane.word)
        const left = goal - lane.h
        if (lane.up && left > 0.12) lane.v += (Math.sqrt(2 * GRAVITY * left) - lane.v) * Math.min(1, dt * 7)
        else if (!lane.up && left < -0.02) lane.v = Math.max(-1.7, lane.v - GRAVITY * dt)
        else lane.v += (lane.up ? 26 * left - 7 * lane.v : 120 * left - 9 * lane.v) * dt
        lane.h = Math.max(0, lane.h + lane.v * dt)

        lane.swellV -= (3.2 * lane.swell + 3.4 * lane.swellV) * dt
        lane.swell += lane.swellV * dt
        for (const [j, l] of lane.layers.entries()) l.h += (weight(lane, l.word, j) - l.h) * (1 - Math.exp(-dt * 1.1))
      }
    },

    write(out) {
      let count = 0
      const put = (lane: LaneState, at: number, low: number, top: number, open: number, accent: number, flip: boolean, wish = 0) => {
        if (count === MAX_PIECES || top - low < UNIT * 0.7) return
        const o = count++ * FLOATS
        // pressata, la parola si riduce a poche righe del suo cuore: aste e vuoti, un codice a barre
        const heart = tall * lerp(0.3, 0.5, hash(seed, at, 108))
        const slim = tall * lerp(0.01, 0.2, hash(seed, at, 109) ** 2)
        const a = lerp(heart - slim, 0, open)
        const b = lerp(heart + slim, tall, open)
        out[o] = lane.t0
        out[o + 1] = lane.t1
        out[o + 2] = low
        out[o + 3] = top
        out[o + 4] = a
        out[o + 5] = b
        out[o + 6] = a
        out[o + 7] = Math.max(0, at) % slots
        out[o + 8] = (top - low) / (b - a)
        out[o + 9] = 0
        out[o + 10] = accent
        out[o + 11] = wish
        out[o + 12] = lane.at
        out[o + 13] = lane.hole
        out[o + 14] = REACH
        out[o + 15] = flip ? 2 : 0
      }
      for (const lane of lanes) {
        let y = floor + lane.swell
        const up = lift(lane)
        put(lane, lane.word, y + up, y + up + lane.h, smooth(0.25, 0.75, lane.h / tall), 0, false)
        for (const l of lane.layers) {
          const gap = Math.min(UNIT * 1.5, l.h * 0.2)
          // più è vecchia, più la memoria si sgrana in pixel
          put(lane, l.word, y - l.h, y - gap, 0, vein(l.word) ? 1 : 0, hash(seed, l.word, 110) < 0.45, 0.35 * smooth(0, plan.floor, floor - y))
          y -= l.h
        }
        if (plan.bedrock) {
          const o = count
          put(lane, 0, -0.1, y - UNIT * 1.5, 0, 0, false)
          if (count > o) out[o * FLOATS + 9] = 5
        }
      }
      return count
    },
  }
}
