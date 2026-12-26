// crescita: coralli, impronte, labirinti. due colonie di reazione e diffusione: quella enorme decide dove c'è
// pieno e dove vuoto, quella fine è l'unica che si vede e traduce quel tono in strisce, buchi, vermi, spore.
// le lettere sono nutrimento: cambiano la regola dove passano.
import type { Pair, Target } from '../engine/gl'
import { clamp, hash, lerp, smooth, TAU } from '../engine/noise'
import { STEP, type SystemDef } from '../engine/types'
import { DRAW, GROW, LAND, RULE, SEED, WIND } from './crescita-shaders'

const MAREA = 0, ISOLA = 1, IMPRONTA = 2, FAGLIE = 3, CORALLO = 4

/** periodo naturale della trama, in texel, a scala 1 */
const PERIOD = 9
/** quanto pesa la diffusione. l'inibitore corre 8 volte tanto: è lui a decidere quanto può essere lungo un passo */
const REACH = 0.53
const LONGEST = 0.083
/** secondi di flusso che una parola resta ferma: come HOLD in letters.ts */
const HOLD = 7
/** quanto la linfa si asciuga a ogni passo della simulazione: il contrario di quanto arriva lontano */
const DRY = 0.0012

/** la colonia enorme vive su una griglia minuscola, a passi più lunghi e più lenta */
const FAR_DT = 0.02

/** una materia: tono, peso della colonia enorme, scala, pettinatura */
type Matter = [tone: number, mass: number, size: number, comb: number]

export const crescita: SystemDef = {
  id: 'crescita',
  shaders: [[SEED], [GROW], [RULE], [WIND], [LAND], [DRAW]],
  create({ gl, recipe, letters, aspect, random }) {
    const span = (a: number, b: number) => a + (b - a) * random()
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]
    const { scale } = recipe
    const w = Math.max(1, aspect)
    const h = Math.max(1, 1 / aspect)

    const layout = pick([MAREA, ISOLA, IMPRONTA, FAGLIE, CORALLO])
    // periodo delle due colonie, in lati corti
    const { cell, mode, amount } = recipe.pixel
    // un retino fitto sopra una trama fitta fa solo grigio: in quel caso la trama si allarga
    const dots = mode === 'retino' && cell < 32 && amount > 0.12
    const fine = Math.max(lerp(0.0125, 0.044, scale ** 1.4), dots ? 0.02 : 0)
    const huge = lerp(0.22, 0.62, scale) * span(0.85, 1.2)

    const programs = {
      grow: gl.program(GROW), rule: gl.program(RULE), wind: gl.program(WIND), land: gl.program(LAND), draw: gl.program(DRAW),
    }
    const grid = (short: number) => [Math.round(short * w), Math.round(short * h), { bits: 16 }] as const
    const side = Math.round(clamp((PERIOD * 1.12) / fine, 520, 800))
    const farSide = Math.round((PERIOD * 1.8) / huge)
    const near = gl.pair(...grid(side))
    const far = gl.pair(...grid(farSide))
    const rule = gl.target(...grid(side))
    const wind = gl.target(...grid(Math.round(side / 4)))
    const land = gl.target(...grid(farSide))
    const breeze = gl.target(2, 2, { bits: 16 })
    const seeding = gl.program(SEED)
    gl.pass(seeding, near, { u_seed: recipe.seed % 9973, u_level: -0.4 })
    gl.pass(seeding, far, { u_seed: (recipe.seed % 9973) + 1, u_level: 0 })

    // ---- composizione ----

    const unit = (fine * side) / PERIOD
    const out = new Float32Array(24)
    const into = new Float32Array(24)
    const turn = new Float32Array(6)
    const push = new Float32Array(6)
    const zone = (i: number, a: Matter, b: Matter, angle: number, speed: number) => {
      out.set([a[0], a[1], a[2] * unit, a[3]], i * 4)
      into.set([b[0], b[1], b[2] * unit, b[3]], i * 4)
      turn[i] = angle
      push[i] = speed * fine
    }
    const sign = pick([-1, 1])
    const lines = (size = 1): Matter => [span(-0.12, 0.12), 0, size, 0.55]
    const flat = (s: number): Matter => [1.6 * s, 0, 1, 0]
    const wide = () => span(1.3, 1.7)
    // dentro un'asta devono starci parecchie strisce: nelle lettere la trama resta fitta anche a scala enorme
    const combed = (): Matter => lines(Math.min(1, 0.022 / fine))

    let dir = pick([0, 0.25, 0.5, 0.75]) * TAU
    let slope = 0
    let level = 0
    let cap = 1.7 // quanto può essere pieno il cuore dell'isola
    let invert = 0
    let halo = fine * 0.7
    let bulk = 0 // quale lato della colonia enorme conta: -1 solo i vuoti, 1 solo i pieni, 0 tutti e due
    let tilt = 0
    let cuts = [9, 9, 9, 9, 9]

    if (layout === MAREA) {
      // un'unica marea: pieno, buchi, labirinto, vermi, spore, vuoto
      dir += pick([0, 0, 0.12, -0.12]) * TAU
      slope = span(2.6, 5)
      invert = 1
      halo = 0
      zone(0, [0, 0.5, 1, 0.25], [0, 0, 1, 0.5], pick([0, 0.5]) * Math.PI, 1)
    } else if (layout === ISOLA) {
      // un solo organismo enorme in mezzo al vuoto: pieno, oppure tutto circonvoluzioni
      slope = span(3, 6)
      level = span(0.38, 0.52)
      if (random() < 0.45) {
        invert = 1
        halo = 0
        zone(0, [0, 1.3, wide(), 0.2], [0, 0, 1, 0.5], 0, 0.8)
      } else {
        cap = span(-0.05, 0.3)
        zone(0, [0, 0.8, pick([1, wide()]), 0.35], flat(1), 0, 1)
      }
    } else if (layout === IMPRONTA) {
      bulk = -sign * pick([0, 1, 1])
      zone(0, [0, bulk ? 2.6 : 0, pick([1, wide()]), 0.6], flat(sign), 0, 1)
    } else if (layout === FAGLIE) {
      // fasce di materie diverse, che scorrono ognuna per conto suo
      const n = pick([2, 3, 4, 5, 6])
      dir = pick([0, 0.25]) * TAU
      const long = dir ? h : w
      const parts = Array.from({ length: n }, () => 2 ** span(0, 2.6))
      const total = parts.reduce((a, b) => a + b, 0)
      let at = -long / 2
      cuts = cuts.map((far, i) => (i < n - 1 ? (at += (parts[i] / total) * long) : far))
      const first = Math.floor(random() * 4)
      const stride = pick([1, 3])
      for (let i = 0; i < n; i++) {
        const kind = (first + i * stride) % 4
        const angle = pick([0, 0.5, 0.25, -0.25]) * Math.PI
        const speed = pick([-1, 1]) * span(0.6, 1.6)
        if (kind === 0) zone(i, flat(-sign), random() < 0.5 ? flat(sign) : combed(), angle, speed)
        else if (kind === 1) zone(i, lines(pick([1, wide()])), flat(sign), angle, speed)
        else if (kind === 2) zone(i, [0, 2.4, 1, 0.3], combed(), angle, speed)
        else zone(i, [span(0.1, 0.5) * -sign, 0, wide(), 0], flat(sign), angle, speed)
      }
    } else {
      // la colonia enorme in piena vista; le lettere la rovesciano, oppure la pettinano fitta
      tilt = pick([-0.2, 0, 0.2])
      if (random() < 0.4) {
        invert = 1
        halo = 0
        zone(0, [0, span(1.8, 2.6), 1, 0.3], [0, 0, 1, 0.5], 0.4, 1)
      } else zone(0, [0, 3, 1, 0.3], combed(), 0.4, 1)
    }

    // la trama più larga in scena decide la lunghezza del passo, e quindi quanti ne servono
    const widest = Math.max(...[0, 1, 2, 3, 4, 5].map((i) => Math.max(out[i * 4 + 2], into[i * 4 + 2]))) * (layout === MAREA ? 1.6 : 1)
    const delta = Math.min(0.0125, LONGEST / widest ** 2)
    const substeps = delta < 0.011 ? 12 : 8

    // con una frase le lettere sono piene e di un colore solo. nella marea, una volta su due, si rovesciano attraversandola
    const solid = layout === ISOLA ? 1 : layout === MAREA && hash(recipe.seed, 51) < 0.5 ? 0 : sign
    const wordHalo = solid ? clamp(fine * 0.6, 0.012, 0.024) : 0

    const phase = Array.from({ length: 8 }, () => random() * TAU)

    // ---- stato ----

    let last = 0
    let born = false
    let held = 0
    let wordy = 0
    let ripe = 1 // 0 = parola nel pieno della sua vita, 1 = si disfa nella seguente
    let polarity = 1
    let next = 1
    let spores = 0
    let twist = 0
    let twistGoal = 0
    const wave = { x: 0, y: 0, r: -1 }
    const sow = { x: 0, y: 0, force: 0, r: 0.1 }
    let waveUniform = [0, 0, -1, 1]

    const grow = (state: Pair, map: Target, air: Target, dt: number, dry: number) =>
      gl.pass(programs.grow, state, { u_state: state, u_rule: map, u_wind: air, u_dt: dt, u_reach: REACH, u_dry: dry })

    return {
      tear(count) {
        if (wave.r >= 0) polarity = next
        const kind = hash(recipe.seed, count, 31)
        wave.r = 0
        spores = 0
        wave.x = (hash(recipe.seed, count, 32) - 0.5) * w
        wave.y = (hash(recipe.seed, count, 33) - 0.5) * h
        next = polarity
        if (kind < 0.5) next = -polarity
        else if (kind < 0.75) spores = 1
        else twistGoal += Math.PI / 2
      },

      step(f) {
        const dt = clamp(f.flow - last, 0, 0.1)
        last = f.flow
        const t = f.flow
        const { chaos, pointer } = f
        const wander = (speed: number, i: number) => 0.6 * Math.sin((t * speed + phase[i]) % TAU) + 0.4 * Math.sin((t * speed * 0.618 + phase[i] * 3) % TAU)

        // vita della parola
        held = letters.mix < 1 ? 0 : held + (dt * (1 + 0.45 * chaos)) / HOLD
        const goal = letters.mix < 1 ? 1 - smooth(0.12, 0.6, letters.mix) : smooth(0.85, 1, held)
        ripe += (goal - ripe) * 0.07
        wordy += ((letters.hasWords ? 1 : 0) - wordy) * (born ? 0.05 : 1)

        // strappi
        if (wave.r >= 0) {
          wave.r += STEP * 0.95
          if (wave.r > w + h + 0.5) {
            wave.r = -1
            spores = 0
            polarity = next
          }
        }
        twist += (twistGoal - twist) * 0.03
        waveUniform = [wave.x, wave.y, wave.r, next]

        // il mouse: semina subito, guarisce piano
        const px = (pointer.x - 0.5) * w
        const py = (pointer.y - 0.5) * h
        if (sow.force < 0.02) Object.assign(sow, { x: px, y: py, r: 0.07 })
        sow.x += (px - sow.x) * 0.2 * pointer.force
        sow.y += (py - sow.y) * 0.2 * pointer.force
        sow.force += (pointer.force - sow.force) * (pointer.force > sow.force ? 0.2 : 0.012)
        sow.r += (lerp(0.07, 0.2, pointer.force) - sow.r) * 0.02

        const shared = {
          ...letters.uniforms(),
          u_layout: layout,
          u_t: t,
          u_warp: lerp(0.35, 1.5, chaos),
          u_dir: [Math.cos(dir), Math.sin(dir)],
          u_cores: [wander(0.11, 1) * w * 0.3, wander(0.09, 2) * h * 0.3, wander(0.08, 3) * w * 0.5, wander(0.1, 4) * h * 0.5],
          u_sow: [sow.x, sow.y, sow.force, sow.r],
          u_cuts: cuts.map((c, i) => c + 0.05 * wander(0.13 + i * 0.02, i)),
          u_turn: Array.from(turn, (a) => a + twist),
        }
        gl.pass(programs.land, land, { ...shared, u_tilt: tilt + 0.12 * wander(0.12, 5), u_coarse: 1.8 * 1.8, u_comb: 0.35 })
        // vento della colonia enorme: una deriva lenta, che ogni tanto cambia idea
        const gust = (farSide * dt * 0.05) / FAR_DT
        gl.clear(breeze, wander(0.05, 7) * gust, wander(0.04, 5) * gust, lerp(0.95, 0.6, chaos), 0)
        // alla nascita la colonia enorme è già adulta
        for (let i = born ? 1 : 500; i > 0; i--) grow(far, land, breeze, FAR_DT, 0)
        born = true
        // il brivido parte da fuori campo e ci mette una ventina di secondi ad attraversare tutto
        const lap = (w + h) * 1.3
        const shiver = (t * 0.11 + phase[2]) % lap
        gl.pass(programs.rule, rule, {
          ...shared,
          u_out: out,
          u_in: into,
          u_mass: far,
          u_side: bulk,
          u_slope: slope,
          u_level: level + 0.12 * wander(0.14, 6),
          u_cap: cap,
          u_invert: invert,
          u_halo: lerp(halo, wordHalo, wordy),
          u_words: [wordy, solid],
          u_close: (0.024 * side) / PERIOD,
          u_life: [0.015 * ripe, 0.06 * ripe + 0.012 * chaos, smooth(0, 0.85, ripe)],
          u_grain: Math.min(fine, 0.03) * 1.05,
          u_wave: waveUniform,
          u_sign: polarity,
          u_spores: spores,
          u_shiver: [Math.cos(phase[3]) * w * 0.7, Math.sin(phase[3]) * h * 0.7, shiver, invert],
          u_swell: [(t * 0.9) % TAU, (t * 0.7) % TAU],
        })
        gl.pass(programs.wind, wind, {
          ...shared,
          u_push: push,
          u_ready: lerp(1.05, 0.55, chaos),
          u_curl: lerp(0.002, 0.012, chaos),
          u_outflow: lerp(0.008, 0.02, chaos) + 0.03 * ripe,
          u_unit: (side * dt) / (substeps * delta),
          u_pull: [pointer.vx * 0.3, pointer.vy * 0.3],
          u_springs: [
            wander(0.07, 6) * w * 0.45, wander(0.06, 7) * h * 0.45, 0.06, 1,
            wander(0.05, 2) * w * 0.45, wander(0.08, 0) * h * 0.45, 0.035, 1,
          ],
        })
        for (let i = 0; i < substeps; i++) grow(near, rule, wind, delta, DRY / substeps)
      },

      draw(plate, f) {
        gl.pass(programs.draw, plate, { u_state: near, u_wave: waveUniform, u_tear: f.tear.amount })
      },
    }
  },
}
