// flusso: migliaia di fili in una corrente. le lettere sono sassi che l'acqua aggira, o canali dove corre.
import { LETTERS_GLSL } from '../engine/letters'
import { TAU } from '../engine/noise'
import type { SystemDef } from '../engine/types'
import { createCurrent, CURRENT_SHADERS, EYES, FIELD_GLSL } from './flusso-corrente'

const FRAG = `${LETTERS_GLSL}${FIELD_GLSL}
in vec2 v_uv;
uniform float u_lanes; // corsie nel lato corto
uniform float u_fine; // passo minimo tra due fili
uniform float u_seed, u_chaos;
uniform vec3 u_run; // strada comune, strada in più di ogni corsia, deriva di lato
uniform vec3 u_lean; // strada in più secondo la posizione: è ciò che resta di uno strappo
uniform vec4 u_front; // onda dello strappo: direzione, posizione, strada fatta dall'acqua mentre attraversa il quadro
uniform float u_turned; // quanta ne ha già fatta, con il verso nuovo
uniform vec4 u_split; // finezze possibili di un tratto: 2^n fili
uniform vec4 u_wide, u_thick; // larghezze possibili dei nastri interi e dei fili
uniform vec4 u_dash; // quota di tratteggi, di grani, di tratti interrotti; pendenza dei tagli
uniform vec4 u_river; // centro, mezza larghezza, riva, quota di tratti fuori dal fiume
uniform vec4 u_zone[2]; // faglie: rettangoli centrati
uniform vec2 u_shift[2]; // cosa cambia dentro: finezza, rovescio
uniform ivec2 u_wrap; // ogni quanto si ripetono corsie e tratti
uniform int u_letter; // 0 sassi pieni, 1 sassi vuoti, 2 canali
uniform float u_ribbon; // quota di nastri fuori dai canali
uniform float u_fray; // quanto il caos accorcia i singoli fili
uniform float u_spark; // quota di corsie accese
out vec4 color;

int wrap(int a, int n) { return a - n * int(floor(float(a) / float(n))); }
float edge(float v, float px) { return clamp(v / px + .5, 0., 1.); }

void main() {
  vec2 p = centered(v_uv);
  float px = 1. / min(u_size.x, u_size.y);
  // l'onda dello strappo solleva tutto, lettere comprese; poi c'è ciò che il dito ha trascinato
  float reach = dot(vec3(p, 1.), vec3(u_front.xy, .5)), size = 1. / length(u_front.xy);
  float crest = max(0., 1. - pow((reach - u_front.z) * size / .2, 2.));
  p += u_front.xy * size * crest * crest * .085;
  p += dragged(p);
  // con il caos l'acqua muove anche i sassi
  p += u_chaos * u_chaos * .022 * sin(p.yx * vec2(6.5, 5.) + 2. * u_sway.xz);
  vec4 m = current(p);
  vec2 w = m.xy;
  float d = scene(p / (u_size * px) + .5);

  float finer = 0., flip = 0.;
  for (int i = 0; i < 2; i++) {
    vec2 e = u_zone[i].zw - abs(p - u_zone[i].xy);
    float in_ = edge(min(e.x, e.y), px);
    finer += in_ > .5 ? u_shift[i].x : 0.;
    flip = mix(flip, 1. - flip, in_ * u_shift[i].y);
  }
  // davanti all'onda l'acqua va ancora come prima, dietro già al contrario. sulla cresta i fili si saldano in nastri
  if (crest > .5) finer -= 4.;
  float run = u_run.x + dot(vec3(p, 1.), u_lean) - 2. * sign(u_turned) * min(abs(u_turned), max(0., (reach + .15) / 1.3 * u_front.w));

  // corsia: dove l'acqua corre troppo stretta le corsie si fondono a due a due
  float fuse = max(0., ceil(log2(u_lanes * m.z * u_fine)));
  float K = u_lanes * exp2(-fuse);
  float across = w.x + u_run.z;
  int I = wrap(int(floor(across * K)), int(K * float(u_wrap.x)));
  int seed = int(u_seed) + int(fuse) * 101;
  vec3 h = hash3(ivec3(I, seed, 1)), e = hash3(ivec3(I, seed, 2));
  float mid = (floor(across * K) + .5) / K - u_run.z;
  float dens = 1. - smoothstep(-.5, .5, (abs(mid - u_river.x) - u_river.y) / u_river.z + (h.z - .5) * .6);

  // tratto: un pezzo di corsia che viaggia tutto insieme
  float n = 1. + floor(h.x * 2.999);
  float v = (w.y - run * (2. + floor(h.y * 3.999)) - u_run.y * (floor(e.x * 4.999) - 2.)) * n + h.z;
  int J = wrap(int(floor(v)), int(n) * u_wrap.y);
  float g = fract(v);
  vec3 b = hash3(ivec3(I, J, seed + 7)), c = hash3(ivec3(I, J, seed + 13));
  float want = u_split[int(b.x * 3.999)] + finer;
  float split = clamp(floor(-log2(u_fine * K * m.z)), 0., max(want, 0.));
  float S = exp2(split);
  float lane = across * K * S;
  float sub = (floor(fract(across * K) * S) + .5) / S;
  float own = hash1(ivec3(wrap(int(floor(lane)), int(K * S) * u_wrap.x), J, seed + 31));

  float width = (split < .5 ? u_wide : u_thick)[int(c.x * 3.999)];
  float side = (width * .5 - abs(fract(lane) - .5)) / (K * S * m.z * px);

  // quanto del tratto è pieno: nel fiume quasi tutto, fuori poco
  float full = clamp((mix(u_river.w, 1., dens) * 1.3 - b.z) / .3, 0., 1.) * (c.y < u_dash.z ? .55 + .35 * c.x : 1.);
  // con il caos ogni filo si accorcia per conto suo e il fascio si sfrangia
  if (split > .5) full *= 1. - u_fray * u_chaos * own;
  float gap = 1. - full;
  float slope = (b.y - .5) * u_dash.w * (sub - .5) + (own - .5) * u_chaos * min(gap * 2., .5);
  float ends = gap > 0. ? min(g - gap * .5 - slope, 1. - gap * .5 + slope - g) / (n * m.w * px) : 1e3;

  // tratteggio e grani: tagli più fitti che viaggiano con il filo
  // i tagli si aprono poco alla volta con il caos: a zero i fili sono interi
  bool dashed = c.z < .6;
  float open = clamp((dashed ? u_dash.x * 3. * u_chaos - c.z : u_dash.y * 3. * u_chaos - 1. + c.z) / .12, 0., 1.);
  if (open > 0. && split > .5) {
    float beat = dashed ? 3. + floor(h.x * 6.) : max(4., floor(K * S / n * .5));
    beat = max(1., floor(beat * exp2(-max(0., ceil(log2(beat * n * m.w * u_fine * 1.6))))));
    float x = fract(g * beat + (dashed ? own : mod(floor(lane), 2.) * .5));
    ends = min(ends, (mix(.5, dashed ? .36 : .25, open) - abs(x - .5)) / (beat * n * m.w * px));
  }
  float ink = full > 0. ? clamp(min(side, ends) + .5, 0., 1.) : 0.;

  // il sasso ha una tinta sola; l'acqua ferma lì accanto ha l'altra, così il contorno si legge sempre
  float dark = u_letter == 0 ? 1. : 0.;
  if (u_lanes * m.z < .3) ink = 1. - dark;
  // con corsie enormi si accende solo una parte del fascio
  float spark = e.y < u_spark && split > .5 && sub < u_lanes / 14. ? 1. : 0.;

  for (int i = 0; i < ${EYES}; i++) if (u_eyes[i].w > 0.) {
    float r = length(swayed(p) - u_eyes[i].xy);
    ink = mix(ink, 0., edge(u_eyes[i].z * 1.5 - r, px));
    float pupil = edge(u_eyes[i].z - r, px);
    ink = mix(ink, 1., pupil);
    spark = pupil > 0. ? u_eyes[i].w - 1. : spark;
  }

  if (u_letter == 0) {
    // attorno al sasso pieno resta una pelle vuota
    ink = max(ink * edge(-d - .007, px), edge(d, px));
    if (d > -.003) spark = 0.;
  } else if (u_letter == 1) {
    // attorno a quello vuoto c'è sempre un filo: si legge anche dove l'acqua manca
    ink = max(ink, edge(d + .006, px)) * edge(-d, px);
    if (d > -.006) spark = 0.;
  } else {
    // fuori dai canali solo pochi nastri enormi
    float big = across * max(1., floor(u_lanes * .3));
    vec3 r = hash3(ivec3(wrap(int(floor(big)), int(max(1., floor(u_lanes * .3))) * u_wrap.x), seed, 5));
    float along = fract((w.y - run * 3.) * .5 + r.y);
    float ribbon = r.x < u_ribbon ? min((.42 - abs(fract(big) - .5)) / (floor(u_lanes * .3) * m.z), (.3 + .15 * r.z - abs(along - .5)) / (.5 * m.w)) : -1.;
    // la riva: un filo che segue il contorno
    ink = max(ink, edge(.005 - d, px));
    ink = mix(edge(min(ribbon, -d - .007), px), ink, edge(d, px));
    if (d < 0.) spark = 0.;
  }
  ink = mix(ink, 1. - ink, flip);
  color = vec4(ink, ink * spark * (1. - flip), 0., 1.);
}`

/** tutto ciò che distingue una composizione dall'altra */
interface Plan {
  angle: number
  push: number
  /** logaritmo di quanto l'acqua passa nelle lettere: sotto zero sassi, sopra canali */
  rock: number
  lanes: number
  fine: number
  split: number[]
  wide: number[]
  thick: number[]
  dash: number[]
  river: number[]
  wrap: number[]
  letter: number
  ribbon: number
  fray: number
  spark: number
  bend: number
  /** vortici: centro, raggio, colore dell'occhio (1 inchiostro, 2 accento) */
  eyes: number[][]
  /** quante corsie e quanti tratti si contano in un giro */
  turns: number[][]
  zones: number[][]
  shifts: number[][]
}

export const flusso: SystemDef = {
  id: 'flusso',
  shaders: [[FRAG], ...CURRENT_SHADERS.map((frag) => [frag] as const)],
  create({ gl, recipe, letters, aspect, random }) {
    const program = gl.program(FRAG)
    const current = createCurrent(gl, aspect)
    const [w, h] = [Math.max(1, aspect), Math.max(1, 1 / aspect)]
    const { scale } = recipe
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]
    const span = (a: number, b: number) => a + (b - a) * random()
    const sized = (fine: number, large: number) => Math.round(fine + (large - fine) * scale)
    const quarter = Math.PI / 2

    const plan: Plan = {
      angle: pick([0, 2]) * quarter + span(-0.6, 0.6),
      push: 1,
      rock: -4,
      lanes: sized(10, 4),
      fine: 0.0075 + 0.01 * scale,
      split: [2, 3, 4, 3],
      wide: [0.84, 0.84, 0.84, 0.6],
      thick: [0.3, 0.45, 0.5, 0.5],
      dash: [0.15, 0.1, 0.1, 0.6],
      river: [0, 9, 0.5, 0],
      wrap: [64, 4],
      letter: 0,
      ribbon: 0,
      fray: 0.75,
      spark: 0.02,
      bend: 1,
      eyes: [],
      turns: [],
      zones: [],
      shifts: [],
    }
    /** taglia il quadro sul lato lungo: da a in poi, oppure una fascia */
    const slab = (at: number, half: number) => (h > w ? [0, at * h, w, half * h] : [at * w, 0, half * w, h])

    /** lettere vuote: attorno serve molto inchiostro, altrimenti spariscono */
    const hollow = () => {
      plan.letter = 1
      plan.thick = [0.5, 0.66, 0.72, 0.72]
      plan.wide = [0.7, 0.88, 0.88, 0.94]
      plan.fine *= 1.4
      plan.fray = 0.3
      plan.dash = [0.1, 0.06, 0.04, 0.6]
    }

    const layouts = [
      // fiume: una fascia fitta attraversa il vuoto
      () => {
        plan.river = [span(-0.2, 0.2), span(0.12, 0.26), 0.25, 0.16]
        plan.split = [3, 4, 4, 5]
      },
      // nastri: poche fasce enormi, e ogni tanto un fascio di fili
      () => {
        plan.lanes = 3 + Math.round(2 * (1 - scale))
        plan.split = [0, 0, 0, 4]
        plan.angle = random() * TAU
        if (random() < 0.5) hollow()
        else {
          plan.dash = [0, 0, 0.35, 0.8]
          plan.wide = [0.2, 0.35, 0.5, 0.75]
        }
      },
      // gorgo: tutto gira attorno a un occhio
      () => {
        const x = span(-0.25, 0.25) * w
        const y = span(-0.25, 0.25) * h
        const color = pick([1, 2])
        const spin = pick([-1, 1]) * pick([1, 2])
        const sink = pick([-2, -1, 1, 2])
        plan.eyes = [[x, y, span(0.05, 0.11), color]]
        plan.turns = [[sink, spin]]
        // a volte due vortici: ciò che uno beve l'altro lo restituisce
        if (random() < 0.4) {
          const far = pick([-1, 1])
          plan.eyes.push(h > w ? [-x, y > 0 ? y - 0.8 : y + 0.8, 0.045, 1] : [x > 0 ? x - 0.8 : x + 0.8, -y, 0.045, 1])
          plan.turns.push([-sink, far * spin])
        }
        plan.push = 0.2
        plan.spark = 0
        plan.rock = -2.5
        plan.wrap = [1, 4]
        hollow()
        plan.split = [0, 2, 3, 4]
        plan.lanes = sized(12, 6)
      },
      // canali: i fili corrono solo dentro le lettere
      () => {
        plan.rock = 3
        plan.letter = 2
        plan.lanes = sized(16, 9)
        plan.split = [2, 2, 3, 3]
        plan.thick = [0.4, 0.5, 0.6, 0.6]
        plan.dash = [0.2, 0.2, 0, 0.4]
        plan.angle = random() * TAU
        if (random() < 0.5) plan.ribbon = 0.4
        else {
          plan.zones = [slab(pick([-1, 1]) * (0.5 + span(-0.15, 0.15)), 0.5)]
          plan.shifts = [[0, 1]]
        }
      },
      // faglia: la stessa acqua, al rovescio e in un'altra scala
      () => {
        if (random() < 0.6) plan.zones = [slab(pick([-1, 1]) * (0.5 + span(-0.2, 0.2)), 0.5)]
        else plan.zones = [slab(span(-0.25, 0.25), span(0.14, 0.22))]
        hollow()
        plan.shifts = [[-3, 1]]
        plan.split = [1, 3, 4, 5]
        plan.angle = random() * TAU
      },
      // pioggia: dritta, sfrangiata, da fitta a rada
      () => {
        plan.angle = pick([0, 1, 2, 3]) * quarter
        plan.bend = 0.35
        plan.rock = -1.5
        plan.lanes = sized(16, 7)
        plan.split = [1, 2, 3, 3]
        plan.river = [pick([-0.4, 0.4]) * span(0.3, 1), 0.2, 0.8, 0.14]
        plan.dash = [0.1, 0, 0.6, 1.4]
      },
    ]
    layouts[Math.floor(random() * layouts.length)]()

    const eyes = new Float32Array(EYES * 4)
    const turns = new Float32Array(EYES * 2)
    plan.turns.forEach((v, i) => turns.set(v, i * 2))
    const zones = new Float32Array(8)
    const shifts = new Float32Array(4)
    plan.shifts.forEach((v, i) => shifts.set(v, i * 2))
    const shape = { u_push: [0, 0], u_eyes: eyes, u_turns: turns, u_sway: [0, 0, 0, 0], u_bend: 0 }

    // fasi: ognuna torna da capo al suo periodo, così non perdono precisione
    const sway = [0, 1, 2, 3].map(() => random() * TAU)
    const slow = [0, 1, 2, 3].map(() => random() * TAU)
    const river = [...plan.river]
    let run = 0
    let apart = 0
    let aside = 0
    let last = 0
    // strappo
    let sense = 1
    const crossing = 0.085 * recipe.speed
    let front = { x: 1, y: 0, turned: 0, on: false }
    let lean = [0, 0, 0]
    let veer = 0
    let goal = 0

    /** l'onda è passata: la strada in più che ha lasciato diventa inclinazione, e guarisce piano */
    function settle(): void {
      if (!front.on) return
      const left = (-2 * sense * crossing) / 1.3
      lean = [lean[0] + left * front.x, lean[1] + left * front.y, lean[2] + left * 0.65]
      front = { ...front, turned: 0, on: false }
    }

    return {
      tear() {
        settle()
        sense = -sense
        const a = random() * TAU
        const size = Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h
        front = { x: Math.cos(a) / size, y: Math.sin(a) / size, turned: 0, on: true }
        goal = (random() - 0.5) * 0.9
      },
      step(f) {
        const dt = f.flow - last
        last = f.flow
        const pace = dt * 0.036 * (1 + 0.6 * f.tear.amount)
        run = (run + sense * pace) % plan.wrap[1]
        apart = (apart + dt * 0.036 * f.chaos) % plan.wrap[1]
        aside = (aside + dt * 0.004) % plan.wrap[0]
        if (front.on) front.turned += sense * pace
        if (Math.abs(front.turned) >= crossing) settle()
        lean = lean.map((v) => v * 0.997)
        ;[0.21, 0.17, 0.13, 0.19].forEach((s, i) => (sway[i] = (sway[i] + dt * s) % TAU))
        ;[0.031, 0.043, 0.071, 0.053].forEach((s, i) => (slow[i] = (slow[i] + dt * s) % TAU))

        veer += (goal * plan.bend - veer) * 0.006
        const angle = plan.angle + veer + 0.1 * plan.bend * Math.sin(slow[0])
        shape.u_push = [Math.cos(angle) * plan.push, Math.sin(angle) * plan.push]
        shape.u_sway = sway
        shape.u_bend = plan.bend * (0.004 + 0.125 * f.chaos)
        plan.eyes.forEach(([x, y, size, color], i) =>
          eyes.set([x + 0.1 * w * Math.sin(slow[1] + i * 2), y + 0.1 * h * Math.sin(slow[2] + i * 2), size * (1 + 0.15 * Math.sin(slow[3] * 3 + i)), color], i * 4),
        )
        plan.zones.forEach((zone, i) => {
          const move = 0.06 * Math.sin(slow[1] + i * 2)
          zones.set(h > w ? [zone[0], zone[1] + move * h, zone[2], zone[3]] : [zone[0] + move * w, zone[1], zone[2], zone[3]], i * 4)
        })
        river[0] = plan.river[0] + 0.1 * Math.sin(slow[2])
        river[1] = plan.river[1] * (1 + 0.25 * Math.sin(slow[3]))

        const { pointer: q } = f
        current.step(shape, letters.uniforms(), plan.rock, { x: (q.x - 0.5) * w, y: (q.y - 0.5) * h, vx: q.vx, vy: q.vy, force: q.force })
      },
      draw(plate, f) {
        gl.pass(program, plate, {
          ...letters.uniforms(),
          ...current.uniforms(shape),
          u_lanes: plan.lanes,
          u_fine: plan.fine,
          u_run: [run, apart, aside],
          u_lean: lean,
          u_front: [front.x, front.y, front.on ? (Math.abs(front.turned) / crossing) * 1.3 - 0.15 : 9, crossing],
          u_turned: front.turned,
          u_seed: recipe.seed % 100000,
          u_chaos: f.chaos,
          u_split: plan.split,
          u_wide: plan.wide,
          u_thick: plan.thick,
          u_dash: plan.dash,
          u_river: river,
          u_zone: zones,
          u_shift: shifts,
          u_wrap: plan.wrap,
          u_letter: plan.letter,
          u_ribbon: plan.ribbon,
          u_fray: plan.fray,
          u_spark: plan.spark,
        })
      },
    }
  },
}
