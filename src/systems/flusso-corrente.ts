// la corrente: due coordinate che seguono l'acqua. psi conta i fili, phi misura la strada lungo il filo.
// attorno alle lettere le due si risolvono insieme come una corrente vera, che scivola lungo i contorni.
import type { Gl, Pair, Target, Uniforms } from '../engine/gl'
import { LETTERS_GLSL } from '../engine/letters'
import { STEP } from '../engine/types'

/** massimo numero di vortici */
export const EYES = 2

const CURRENT_GLSL = `
uniform vec2 u_push; // corrente di fondo
uniform vec4 u_eyes[${EYES}]; // vortici: centro, raggio dell'occhio
uniform vec2 u_turns[${EYES}]; // salto di psi e di phi in un giro attorno al vortice
uniform vec4 u_sway; // fasi delle onde
uniform float u_bend; // ampiezza delle onde

/** l'acqua ondeggia: si spostano le coordinate, così fili e tagli restano d'accordo */
vec2 swayed(vec2 p) {
  return p + u_bend * vec2(
    sin(dot(p, vec2(1.7, 4.1)) + u_sway.x) + .45 * sin(dot(p, vec2(-7.3, 4.9)) + u_sway.y),
    sin(dot(p, vec2(4.3, -1.9)) + u_sway.z) + .45 * sin(dot(p, vec2(3.7, 7.9)) + u_sway.w));
}
/** la parte a un solo valore di (psi, phi) */
vec2 level(vec2 q) {
  vec2 w = vec2(u_push.x * q.y - u_push.y * q.x, dot(u_push, q));
  for (int i = 0; i < ${EYES}; i++) if (u_turns[i] != vec2(0.)) {
    vec2 r = q - u_eyes[i].xy;
    w += vec2(-u_turns[i].y, u_turns[i].x) * log(dot(r, r) + u_eyes[i].z * u_eyes[i].z) / (2. * TAU);
  }
  return w;
}
/** la parte che cresce girando attorno ai vortici: salta di un numero intero */
vec2 turning(vec2 q) {
  vec2 w = vec2(0.);
  for (int i = 0; i < ${EYES}; i++) if (u_turns[i] != vec2(0.)) {
    vec2 r = q - u_eyes[i].xy;
    w += u_turns[i] * atan(r.y, r.x) / TAU;
  }
  return w;
}
/** differenza tra due punti vicini, senza salti */
vec2 between(vec2 a, vec2 b) {
  vec2 w = level(b) - level(a);
  for (int i = 0; i < ${EYES}; i++) if (u_turns[i] != vec2(0.)) {
    vec2 r = a - u_eyes[i].xy, s = b - u_eyes[i].xy;
    w += u_turns[i] * atan(r.x * s.y - r.y * s.x, dot(r, s)) / TAU;
  }
  return w;
}
`

// quanto è facile passare: 1 = acqua libera, sotto 1 = sasso, sopra 1 = canale. si tiene la radice
const EASE = `${LETTERS_GLSL}
uniform vec2 u_extent;
uniform float u_cell, u_rock;
uniform vec4 u_finger;
uniform sampler2D u_wake;
out vec4 o;
void main() {
  vec2 p = (gl_FragCoord.xy - u_size * .5) * u_cell;
  // l'immagine lì sotto è stata trascinata: il dito va cercato dove si trova l'acqua che tocca
  vec2 finger = u_finger.xy + textureLod(u_wake, u_finger.xy / (u_size * u_cell) + .5, 0.).rg;
  // il sasso comincia una cella dentro la lettera: subito fuori dal contorno l'acqua è già pulita
  float s = u_rock * smoothstep(0., 2., scene(p / u_extent + .5) / u_cell);
  s = mix(s, -4., u_finger.w * smoothstep(u_finger.z + u_cell * 2., u_finger.z - u_cell * 2., length(p - finger)));
  // ai bordi del dominio l'acqua è sempre libera
  vec2 edge = min(gl_FragCoord.xy, u_size - gl_FragCoord.xy);
  o = vec4(exp(.5 * s * smoothstep(1., 8., min(edge.x, edge.y))), 0., 0., 1.);
}`

/**
 * le porte tra una cella e le vicine a destra e in alto: per psi (xy) e per phi (zw), una il contrario dell'altra.
 * fuori dal dominio psi vale 0 e phi non passa
 */
const DOORS = `
uniform sampler2D u_ease;
out vec4 o;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy), last = ivec2(u_size) - 1;
  float s = texelFetch(u_ease, i, 0).r;
  vec2 pass = s * vec2(texelFetch(u_ease, min(i + ivec2(1, 0), last), 0).r, texelFetch(u_ease, min(i + ivec2(0, 1), last), 0).r);
  bvec2 wall = equal(i, last);
  o = vec4(mix(1. / pass, vec2(1.), wall), mix(pass, vec2(0.), wall));
}`

// ogni porta larga somma le due strette: la correzione non esagera mai, qualunque sia il contrasto
const WIDER = `
uniform sampler2D u_doors;
uniform float u_stiff;
out vec4 o;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy) * 2;
  vec4 a = texelFetch(u_doors, i + 1, 0);
  o = u_stiff * .5 * vec4(a.x + texelFetch(u_doors, i + ivec2(1, 0), 0).x, a.y + texelFetch(u_doors, i + ivec2(0, 1), 0).y,
    a.z + texelFetch(u_doors, i + ivec2(1, 0), 0).z, a.w + texelFetch(u_doors, i + ivec2(0, 1), 0).w);
}`

const SIDES = `
uniform sampler2D u_doors;
uniform float u_wall;
const ivec2 SIDES[4] = ivec2[4](ivec2(1, 0), ivec2(0, 1), ivec2(-1, 0), ivec2(0, -1));
bool within(ivec2 i, ivec2 size) { return i == clamp(i, ivec2(0), size - 1); }
/** peso della faccia k, per psi e per phi */
vec2 door(ivec2 i, int k, ivec2 size) {
  if (!within(i + SIDES[k], size)) return vec2(u_wall, 0.);
  vec4 d = texelFetch(u_doors, k < 2 ? i : i + SIDES[k], 0);
  return (k & 1) == 0 ? d.xz : d.yw;
}
`

const FORCE = `${SIDES}${CURRENT_GLSL}
uniform float u_cell;
out vec4 o;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy), size = ivec2(u_size);
  vec2 p = (gl_FragCoord.xy - u_size * .5) * u_cell, q = swayed(p), sum = vec2(0.);
  // la faccia sul bordo non forza niente: lì la corrente è quella di fondo
  for (int k = 0; k < 4; k++) if (within(i + SIDES[k], size))
    sum += (1. - door(i, k, size)) * between(q, swayed(p + vec2(SIDES[k]) * u_cell));
  o = vec4(sum, 0., 1.);
}`

const RELAX = `${SIDES}
uniform sampler2D u_state, u_force;
uniform bool u_fresh;
out vec4 o;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy), size = ivec2(u_size);
  vec2 sum = -texelFetch(u_force, i, 0).rg, weight = vec2(1e-6);
  vec2 c = u_fresh ? vec2(0.) : texelFetch(u_state, i, 0).rg;
  for (int k = 0; k < 4; k++) {
    vec2 w = door(i, k, size);
    if (!u_fresh && within(i + SIDES[k], size)) sum += w * texelFetch(u_state, i + SIDES[k], 0).rg;
    weight += w;
  }
  o = vec4(mix(c, sum / weight, .8), 0., 1.);
}`

// ciò che manca ancora, sommato su quattro celle
const REST = `${SIDES}
uniform sampler2D u_state, u_force;
out vec4 o;
void main() {
  ivec2 size = textureSize(u_state, 0);
  vec2 rest = vec2(0.);
  for (int j = 0; j < 4; j++) {
    ivec2 i = ivec2(gl_FragCoord.xy) * 2 + ivec2(j & 1, j >> 1);
    vec2 c = texelFetch(u_state, i, 0).rg;
    rest += texelFetch(u_force, i, 0).rg;
    for (int k = 0; k < 4; k++) {
      vec2 near = within(i + SIDES[k], size) ? texelFetch(u_state, i + SIDES[k], 0).rg : vec2(0.);
      rest -= door(i, k, size) * (near - c);
    }
  }
  o = vec4(rest, 0., 1.);
}`

const CORRECT = `
uniform sampler2D u_state, u_coarse;
out vec4 o;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy);
  o = vec4(texelFetch(u_state, i, 0).rg + texelFetch(u_coarse, i / 2, 0).rg, 0., 1.);
}`

// si parte da dove l'acqua stava andando, non da dove era: converge molto prima
const LEAP = `
uniform sampler2D u_now, u_before;
uniform float u_leap;
out vec4 o;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy);
  vec2 now = texelFetch(u_now, i, 0).rg;
  now += (now - texelFetch(u_before, i, 0).rg) * u_leap;
  // se mai il conto scappasse, quella cella riparte da zero invece di sporcare tutto per sempre
  o = vec4(mix(vec2(0.), now, lessThan(abs(now), vec2(64.))), 0., 1.);
}`

// la scia del dito: di quanto è stata trascinata l'immagine in ogni punto. guarisce piano
const WAKE = `
uniform sampler2D u_wake;
uniform float u_cell, u_radius, u_heal;
uniform vec4 u_drag; // posizione, spostamento in questo passo
out vec4 o;
void main() {
  vec2 p = (gl_FragCoord.xy - u_size * .5) * u_cell;
  vec2 r = p - u_drag.xy;
  vec2 pull = u_drag.zw * exp(-dot(r, r) / (u_radius * u_radius));
  vec2 v = textureLod(u_wake, (p - pull) / (u_size * u_cell) + .5, 0.).rg * u_heal - pull;
  o = vec4(v / max(1., length(v) / .3), 0., 1.);
}`

// dal reticolo alla lastra: spline cubica, e quanto sono fitti fili e tagli in quel punto
const FIELD = `${CURRENT_GLSL}
uniform sampler2D u_state;
uniform vec2 u_extent;
uniform float u_cell;
in vec2 v_uv;
out vec4 o;
void main() {
  vec2 size = vec2(textureSize(u_state, 0));
  vec2 p = (v_uv - .5) * u_extent;
  vec2 at = p / u_cell + size * .5 - .5;
  ivec2 i = ivec2(floor(at)) - 1;
  vec2 f = fract(at), g = 1. - f;
  vec4 wx = vec4(g.x * g.x * g.x, 4. - 3. * f.x * f.x * (2. - f.x), 4. - 3. * g.x * g.x * (2. - g.x), f.x * f.x * f.x) / 6.;
  vec4 wy = vec4(g.y * g.y * g.y, 4. - 3. * f.y * f.y * (2. - f.y), 4. - 3. * g.y * g.y * (2. - g.y), f.y * f.y * f.y) / 6.;
  vec4 dx = vec4(-g.x * g.x, f.x * (3. * f.x - 4.), g.x * (4. - 3. * g.x), f.x * f.x) * .5;
  vec4 dy = vec4(-g.y * g.y, f.y * (3. * f.y - 4.), g.y * (4. - 3. * g.y), f.y * f.y) * .5;
  vec2 c = vec2(0.), cx = vec2(0.), cy = vec2(0.);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 v = texelFetch(u_state, i + ivec2(x, y), 0).rg;
    c += v * wx[x] * wy[y];
    cx += v * dx[x] * wy[y];
    cy += v * wx[x] * dy[y];
  }
  float e = .002;
  vec2 gx = cx / u_cell + between(swayed(p - vec2(e, 0.)), swayed(p + vec2(e, 0.))) / (2. * e);
  vec2 gy = cy / u_cell + between(swayed(p - vec2(0., e)), swayed(p + vec2(0., e))) / (2. * e);
  o = vec4(level(swayed(p)) + c, length(vec2(gx.x, gy.x)), length(vec2(gx.y, gy.y)));
}`

/** per il disegno: come leggere la corrente a piena risoluzione */
export const FIELD_GLSL = `${CURRENT_GLSL}
uniform sampler2D u_field, u_wake;
uniform vec2 u_spread, u_domain;
/** di quanto il dito ha trascinato l'immagine in p */
vec2 dragged(vec2 p) { return textureLod(u_wake, p / u_domain + .5, 0.).rg; }
/** psi, phi, fittezza dei fili, fittezza dei tagli. filtro lineare a mano: la scheda non filtra i 32 bit */
vec4 current(vec2 p) {
  vec2 at = (p / u_spread + .5) * vec2(textureSize(u_field, 0)) - .5;
  ivec2 i = ivec2(floor(at)), last = textureSize(u_field, 0) - 1;
  vec2 f = at - vec2(i);
#define F(x, y) texelFetch(u_field, clamp(i + ivec2(x, y), ivec2(0), last), 0)
  vec4 v = mix(mix(F(0, 0), F(1, 0), f.x), mix(F(0, 1), F(1, 1), f.x), f.y);
  v.xy += turning(swayed(p));
  return v;
}
`

export const CURRENT_SHADERS = [EASE, DOORS, WIDER, FORCE, RELAX, REST, CORRECT, LEAP, WAKE, FIELD]

export interface Finger {
  /** coordinate centrate */
  x: number
  y: number
  vx: number
  vy: number
  force: number
}

export interface Current {
  /** un passo: l'acqua si adatta a lettere, vortici e dito. `shape` sono gli uniform di CURRENT_GLSL */
  step(shape: Uniforms, letters: Uniforms, rock: number, finger: Finger): void
  /** da passare a FIELD_GLSL */
  uniforms(shape: Uniforms): Uniforms
}

const CELLS = 320 // celle nel lato corto
const PAD = 0.15
const DEEP = 5
const FIELD_SIDE = 640
// il campo sborda dal fotogramma: chi trascina l'immagine deve trovare ancora acqua
const SPILL = 0.12

// porte larghe un po' più dure del vero: con i contrasti forti la correzione esagera e il conto esplode
const STIFF = 1.3
const LEAP_BY = 0.82

interface Level {
  doors: Target
  force: Target
  state: Pair
  wall: number
}

export function createCurrent(gl: Gl, aspect: number): Current {
  const extent = [Math.max(1, aspect), Math.max(1, 1 / aspect)]
  const spread = extent.map((side) => side + 2 * SPILL)
  const block = 2 ** DEEP
  const dims = extent.map((side) => Math.ceil(((side + PAD * 2) * CELLS) / block) * block)
  const cell = 1 / CELLS

  const levels: Level[] = Array.from({ length: DEEP + 1 }, (_, i) => {
    const [w, h] = dims.map((n) => n >> i)
    return {
      doors: gl.target(w, h, { bits: 32 }),
      force: gl.target(w, h, { bits: 32, channels: 2 }),
      state: gl.pair(w, h, { bits: 32, channels: 2 }),
      wall: (STIFF ** i * 2 ** (i + 1)) / (2 ** i + 1),
    }
  })
  const ease = gl.target(dims[0], dims[1], { bits: 32, channels: 1 })
  const wake = gl.pair(dims[0] / 2, dims[1] / 2, { bits: 16, channels: 2 })
  const field = gl.target(Math.round(spread[0] * FIELD_SIDE), Math.round(spread[1] * FIELD_SIDE), { bits: 32 })
  const past = gl.pair(dims[0], dims[1], { bits: 32, channels: 2 })
  gl.clear(levels[0].state.read)
  gl.clear(past.read)
  gl.clear(wake.read)

  const [easing, opening, wider, forcing, relax, rest, correct, leap, stir, lay] =
    CURRENT_SHADERS.map((s) => gl.program(s))

  const smoothOut = (level: Level, times: number, fresh = false) => {
    const { state, doors, force, wall } = level
    for (let i = 0; i < times; i++)
      gl.pass(relax, state, { u_doors: doors, u_wall: wall, u_force: force, u_state: state.read, u_fresh: fresh && i === 0 })
  }
  /** un giro dal reticolo fine al più largo e ritorno: le onde lunghe si sistemano in un colpo solo */
  function cycle(i: number): void {
    const here = levels[i]
    if (i === DEEP) return smoothOut(here, 12, true)
    const next = levels[i + 1]
    smoothOut(here, 2, i > 0)
    gl.pass(rest, next.force, { u_doors: here.doors, u_wall: here.wall, u_force: here.force, u_state: here.state.read })
    cycle(i + 1)
    gl.pass(correct, here.state, { u_state: here.state.read, u_coarse: next.state.read })
    smoothOut(here, 2)
  }

  let settled = false
  return {
    step(shape, letters, rock, finger) {
      gl.pass(easing, ease, { ...letters, u_extent: extent, u_cell: cell, u_rock: rock, u_wake: wake.read, u_finger: [finger.x, finger.y, 0.085, finger.force] })
      gl.pass(opening, levels[0].doors, { u_ease: ease })
      for (let i = 0; i < DEEP; i++) gl.pass(wider, levels[i + 1].doors, { u_doors: levels[i].doors, u_stiff: STIFF })
      gl.pass(forcing, levels[0].force, { ...shape, u_doors: levels[0].doors, u_wall: 1, u_cell: cell })
      const pull = finger.force * STEP * 0.9
      gl.pass(stir, wake, { u_wake: wake.read, u_cell: cell * 2, u_radius: 0.13, u_heal: 0.994, u_drag: [finger.x, finger.y, finger.vx * pull, finger.vy * pull] })
      const { state } = levels[0]
      for (let i = settled ? 1 : 24; i > 0; i--) {
        gl.pass(leap, past, { u_now: state.read, u_before: state.read, u_leap: 0 })
        gl.pass(leap, state, { u_now: past.read, u_before: past.write, u_leap: LEAP_BY })
        cycle(0)
      }
      settled = true
    },
    uniforms(shape) {
      gl.pass(lay, field, { ...shape, u_state: levels[0].state.read, u_extent: spread, u_cell: cell })
      return { ...shape, u_field: field, u_spread: spread, u_wake: wake.read, u_domain: dims.map((n) => n * cell) }
    },
  }
}
