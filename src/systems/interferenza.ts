// interferenza: griglie di righe, anelli e raggi a frequenze quasi uguali, che si sommano e battono.
import { hash, lerp, mod, TAU } from '../engine/noise'
import type { SystemDef } from '../engine/types'
import { SHADERS, type LayoutId } from './interferenza-shader'

type Vec = [number, number]

/** la geometria tra uno strappo e l'altro */
interface Anchors {
  s1: Vec
  /** seconda sorgente, rispetto alla prima */
  s2: Vec
  disc: [number, number, number]
  angle: number
  /** confine tra due zone: angolo della normale e distanza dal centro */
  cut: Vec
}

/** ciò che resta uguale per tutta la composizione. il significato dei numeri lo decide ogni impianto, in interferenza-shader.ts */
interface Plan {
  layout: LayoutId
  /** periodi per lato corto */
  freq: [number, number, number, number]
  /** giri al secondo di ogni fase */
  rate: [number, number, number]
  opt: [number, number, number, number]
  /** dentro le lettere: di quanti periodi si sposta la trama, e in quanto spazio */
  bend: Vec
  /** spessore delle righe fuori e dentro le lettere */
  duty: Vec
  /** le lettere pesano sempre più del fondo, invece di rovesciarlo */
  mass: boolean
  /** una riga ogni tante è in accento. anche le fasi ricominciano qui */
  every: number
  /** raggi dei due ventagli */
  turn: Vec
  /** una geometria nuova: all'inizio e a ogni strappo */
  anchors(): Anchors
}

// le più ricche escono il doppio
const IDS: LayoutId[] = ['sorgenti', 'sorgenti', 'rilievo', 'rilievo', 'onda', 'onda', 'ventaglio', 'ventaglio', 'eco', 'cortina']

/** moto lento che non si ripete mai, -1..1 */
const wander = (t: number, k: number, seed: number) =>
  0.6 * Math.sin(t * (0.11 + 0.05 * hash(k, seed)) + TAU * hash(k, seed, 1)) + 0.4 * Math.sin(t * (0.047 + 0.03 * hash(k, seed, 2)) + TAU * hash(k, seed, 3))

/** scale 0 = riga finissima, 1 = enorme. thin = lettere con aste sottili */
function makePlan(random: () => number, scale: number, thin: boolean, hw: number, hh: number): Plan {
  const span = (a: number, b: number) => lerp(a, b, random())
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]
  const side = () => (random() < 0.5 ? -1 : 1)
  const layout = pick(IDS)
  const fine = 1 / lerp(0.0105, 0.045, scale ** 1.4)
  const flat = pick([0, 0, 1])
  const way = random() < 0.75 ? 1 : -1

  const plan: Plan = {
    layout,
    freq: [fine, fine, 1 / lerp(0.12, 0.42, scale), 0],
    // le righe scorrono in fretta, il battimento va alla differenza: piano
    rate: [-0.5 * way, -0.35 * way, -0.11 * way],
    opt: [flat, 0, 0, 0],
    bend: [0.5, 0.008],
    duty: thin ? [0.28, 0.8] : [0.34, 0.68],
    mass: random() < 0.5 || thin || scale > 0.6,
    every: 48,
    turn: [0, 0],
    anchors: () => ({ s1: [0, 0], s2: [0, 0], disc: [0, 0, 0], angle: 0, cut: [0, 0] }),
  }

  if (layout === 'sorgenti') {
    const eps = side() * span(1.5, 3) / fine
    plan.freq[1] = fine * (1 + eps * 0.6)
    const big = random() < 0.5
    plan.anchors = () => {
      const a = random() * TAU
      const gap = span(2, 4) / fine
      const s1: Vec = [side() * hw * span(0.1, 0.8), side() * hh * span(0.1, 0.7)]
      const r = big ? span(0.36, 0.5) : span(0.1, 0.2)
      const disc: [number, number, number] = big ? [-Math.sign(s1[0]) * hw * span(0.5, 1), -Math.sign(s1[1]) * hh * span(0.3, 0.8), r] : [s1[0], s1[1], r]
      return { s1, s2: [Math.cos(a) * gap, Math.sin(a) * gap], disc, angle: 0, cut: [pick([0, 1, 2, 3]) * (Math.PI / 2), span(-0.1, 0.25) * hw] }
    }
  }
  if (layout === 'rilievo') {
    // le lettere fatte di tasselli hanno aste sottili: ci vogliono righe fitte per disegnarle
    const f = 1 / lerp(0.016, thin ? 0.024 : 0.055, scale)
    plan.freq = [f, f * span(1.03, 1.08), 0, 0]
    plan.opt = [pick([0, 1]), side() * span(0.03, 0.08), pick([0, 1]), 0]
    // il rilievo è alto circa 0.035: più la riga è fitta, più periodi scavalca
    const steps = thin ? 0 : Math.min(2, Math.round(0.035 * f - 0.5))
    plan.bend = [steps + 0.5, thin ? 0.01 : lerp(0.024, 0.03, scale)]
    plan.duty = pick<Vec>(thin ? [[0.28, 0.82], [0.8, 0.22]] : [[0.3, 0.72], [0.72, 0.3]])
    plan.anchors = () => ({
      s1: [0, 0], s2: [0, 0],
      disc: [side() * hw * span(0.1, 0.9), side() * hh * span(0.1, 0.8), span(0.22, 0.45)],
      angle: pick([0, 0.25, 0.5, 0.5, 0.75]) * Math.PI,
      cut: [pick([0, 1, 2, 3]) * (Math.PI / 2), span(0.1, 0.4) * hw],
    })
  }
  if (layout === 'onda') {
    plan.freq = [1 / lerp(0.014, 0.03, scale), 1 / lerp(0.014, 0.03, scale) / 1.04, 1 / lerp(0.2, 0.6, scale), 0]
    plan.bend = [0.5, 0.0035]
    plan.mass = true
    plan.anchors = () => ({
      s1: [side() * hw * span(0, 1.2), side() * hh * span(0, 1.1)],
      s2: [span(-0.05, 0.05), span(-0.05, 0.05)],
      disc: [0, 0, 0],
      angle: pick([0, 0.25, 0.5, 0.75]) * Math.PI,
      cut: [pick([0, 1, 2, 3]) * (Math.PI / 2), span(-0.3, 0.2) * hw],
    })
  }
  if (layout === 'ventaglio') {
    const n = Math.round(lerp(55, 7, scale ** 0.6)) * 4
    // un divisore del giro intero, o il raggio in accento sparirebbe passando da un giro all'altro
    plan.every = n > 100 ? n / 4 : n
    plan.turn = [n, n + pick([2, 3, 4, 5])]
    plan.rate = [-0.22 * way, -0.35 * way, -0.11 * way]
    plan.freq[2] = 1 / lerp(0.05, 0.3, scale)
    plan.anchors = () => {
      const s1: Vec = [side() * hw * span(0, 0.9), side() * hh * span(0, 0.8)]
      const gap = 0.02
      const a = random() * TAU
      return { s1, s2: [Math.cos(a) * gap, Math.sin(a) * gap], disc: [0, 0, Math.max(0.07, (0.012 * n) / TAU)], angle: 0, cut: [pick([0, 1, 2, 3]) * (Math.PI / 2), span(-0.2, 0.2) * hw] }
    }
  }
  if (layout === 'eco') {
    const near = lerp(0.014, 0.05, scale)
    const spread = lerp(0.12, 0.3, random())
    plan.opt = [flat, spread, 0, 0]
    plan.freq = [1 / lerp(0.014, 0.04, scale), spread / near, 0, 0]
    plan.anchors = () => ({
      s1: [0, 0], s2: [0, 0],
      disc: [side() * hw * span(0.3, 1), side() * hh * span(0.1, 0.8), span(0.28, 0.5)],
      angle: pick([0, 0.25, 0.5, 0.75]) * Math.PI,
      cut: [pick([0, 1, 2, 3]) * (Math.PI / 2), span(0, 0.4) * hw],
    })
  }
  if (layout === 'cortina') {
    const tight = lerp(0.012, 0.03, scale)
    const spread = span(0.05, 0.12)
    plan.opt = [pick([0, 1]), spread, 0, 0]
    plan.freq = [0, spread / tight, 0, 0]
    plan.mass = true
    plan.duty[1] = 0.78
    plan.rate = [0, -0.16 * way, 0.09 * way]
    plan.anchors = () => {
      const turned = random() < 0.5
      return {
        s1: [side() * (turned ? hh : hw) * span(0.1, 0.8), side() * 0.3], s2: [side() * 0.3, 0],
        disc: [side() * hw * span(0.3, 1), side() * hh * span(0.1, 0.8), span(0.15, 0.3)],
        angle: turned ? Math.PI / 2 : 0,
        cut: [0, side() * (turned ? hw : hh) * span(0.1, 0.5)],
      }
    }
  }
  return plan
}

export const interferenza: SystemDef = {
  id: 'interferenza',
  shaders: Object.values(SHADERS).map((frag) => [frag]),
  create({ gl, recipe, letters, aspect, random }) {
    const hw = Math.max(1, aspect) / 2
    const hh = Math.max(1, 1 / aspect) / 2
    const plan = makePlan(random, recipe.scale, recipe.type.font === 'handjet', hw, hh)
    const program = gl.program(SHADERS[plan.layout])
    const seed = recipe.seed & 0xffffff

    const phase = [random() * plan.every, random() * plan.every, random() * plan.every]
    const wave = [0, 0]
    let before = plan.anchors()
    let now = before
    let last = 0
    let chaos = -1
    let since = 1e3 // secondi dall'ultimo strappo
    let origin: Vec = [0, 0]
    const touch = { x: 0, y: 0, dx: 0, dy: 0, force: 0 }

    /** ancore più deriva: tre vec4 per lo shader */
    function place(a: Anchors, t: number, shake = 0): number[] {
      const roam = 0.03 + 0.17 * chaos
      const w = (k: number) => wander(t, k, seed)
      const x = a.s1[0] + roam * w(0)
      const y = a.s1[1] + roam * w(1)
      const turn = 0.5 * w(2)
      const c = Math.cos(turn)
      const s = Math.sin(turn)
      const grow = 1 + (0.15 + 0.8 * chaos) * w(3) + shake
      const [ox, oy] = [a.s2[0] * grow, a.s2[1] * grow]
      const cutAt = a.cut[1] + (0.04 + 0.1 * chaos) * w(6)
      return [
        x, y, x + c * ox - s * oy, y + s * ox + c * oy,
        a.disc[0] + roam * w(4), a.disc[1] + roam * w(5), a.disc[2] * (1 + 0.08 * w(7)), a.angle + (0.03 + 0.2 * chaos) * w(8),
        Math.cos(a.cut[0]), Math.sin(a.cut[0]), cutAt, 0,
      ]
    }

    return {
      step(f) {
        const dt = f.flow - last
        last = f.flow
        chaos = chaos < 0 ? f.chaos : chaos + (f.chaos - chaos) * 0.02
        since += 1 / 60
        // dopo lo strappo le onde corrono e poi si calmano
        const rush = 1 + 2.5 * Math.exp(-since * 2.5)
        plan.rate.forEach((r, i) => (phase[i] = mod(phase[i] + r * dt * rush, plan.every)))
        wave[0] = (wave[0] + dt * 0.31) % TAU
        wave[1] = (wave[1] + dt * 0.23) % TAU

        const { pointer } = f
        const px = (pointer.x - 0.5) * 2 * hw
        const py = (pointer.y - 0.5) * 2 * hh
        if (touch.force < 0.01) Object.assign(touch, { x: px, y: py, dx: 0, dy: 0 })
        touch.x += (px - touch.x) * 0.2
        touch.y += (py - touch.y) * 0.2
        touch.dx += (pointer.vx * 0.1 - touch.dx) * 0.08
        touch.dy += (pointer.vy * 0.1 - touch.dy) * 0.08
        touch.force += (pointer.force - touch.force) * (pointer.force > touch.force ? 0.1 : 0.02)
      },
      tear() {
        before = now
        now = plan.anchors()
        since = 0
        const [x, y] = place(now, last)
        origin = [x, y]
      },
      draw(plate, f) {
        const t = f.flow
        const front = since < 1.5 ? 2.4 * since : 1e3
        const shake = 1.6 * Math.exp(-since * 3.5) * Math.cos(since * 9)
        const limit = (v: number) => Math.max(-0.14, Math.min(0.14, v))
        gl.pass(program, plate, {
          ...letters.uniforms(),
          u_set: [...place(before, t), ...place(now, t, shake)],
          u_phase: [...phase, 0],
          u_freq: plan.freq,
          u_opt: plan.opt,
          u_bend: plan.bend,
          u_duty: plan.duty,
          u_mass: plan.mass,
          u_every: plan.every,
          u_turn: [...plan.turn, 0, 0],
          u_wave: [0.045 * chaos ** 1.5, 5, wave[0], wave[1]],
          u_touch: [touch.x, touch.y, touch.force, 0.22],
          u_drag: [limit(touch.dx), limit(touch.dy)],
          u_front: [...origin, front, since < 1.5 ? 0.006 : 0],
        })
      },
    }
  },
}
