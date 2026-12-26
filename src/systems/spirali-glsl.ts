// gli shader dell'automa: nascita, regola, traccia del mouse, disegno.
import { LETTERS_GLSL } from '../engine/letters'

export const BIRTHS = 4
export const SCORE = 128

/**
 * una casella = 4 byte. r stato, g da dove è arrivato chi l'ha mangiata, b stato di prima,
 * a: bit 0 dentro le lettere, bit 1..7 calore (quanto è fresca la nascita)
 */
const CELL = `
uniform ivec2 u_range[2]; // passo orizzontale e verticale dell'onda, fuori e dentro le lettere
uniform float u_square; // 0 = fronti a rombo, 1 = quadrati, in mezzo ottagoni; oltre 1 tondi
uniform int u_n;
ivec4 unpack(vec4 t) { return ivec4(t * 255. + .5); }
vec4 pack(int s, int from, int old, int flags) { return vec4(s, from, old, flags) / 255.; }
int wrap(int v) { v %= u_n; return v < 0 ? v + u_n : v; }
/** quanti passi impiega l'onda ad arrivare fin qui */
float reach(vec2 d, vec2 range) {
  vec2 a = abs(d) / range;
  if (u_square > 1.) return length(a);
  return max(max(a.x, a.y), (a.x + a.y) / (1. + u_square));
}
/** lo stato di una spirale già formata: la fase gira attorno al nucleo e resta indietro con la distanza */
int vortex(vec2 d, vec2 range, float arms, float age) {
  vec2 e = d / range;
  float turn = dot(e, e) > 0. ? atan(e.y, e.x) / TAU : 0.;
  return wrap(int(floor(age - reach(d, range) + turn * arms * float(u_n))));
}
`

export const START = `${CELL}
uniform vec4 u_birth[${BIRTHS}]; // centro in caselle, bracci, vantaggio
uniform int u_births, u_salt;
uniform bool u_random;
out vec4 color;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec2 range = vec2(u_range[0]);
  int s = int(hash1(ivec3(c, u_salt)) * float(u_n) * .9999);
  if (!u_random) {
    float best = 1e9;
    for (int i = 0; i < u_births; i++) {
      vec2 d = vec2(c) + .5 - u_birth[i].xy;
      float r = reach(d, range) - u_birth[i].w;
      if (r < best) { best = r; s = vortex(d, range, u_birth[i].z, float(u_n) * 64. + u_birth[i].w); }
    }
  }
  color = pack(s, 0, s, 0);
}`

export const RULE = `${LETTERS_GLSL}${CELL}
uniform sampler2D u_state;
uniform vec4 u_birth[${BIRTHS}]; // centro in caselle, bracci, età in passi (negativa = libera)
uniform vec4 u_touch; // centro e raggio in caselle, forza
uniform int u_need, u_beat, u_tick, u_salt, u_edge;
uniform int u_glow; // per quanti passi resta fresco chi è appena nato
uniform int u_grip; // di quanti stati può essere avanti chi mangia
uniform bool u_diagonal;
uniform ivec2 u_block; // blocchi che il disordine sposta tutti interi, in caselle
uniform float u_drag, u_fault, u_spark; // quota di blocchi lenti e di blocchi fagliati
uniform float u_young, u_ring; // fin dove il fronte di una nascita è in accento, e quanto è spesso, in passi
out vec4 color;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), last = ivec2(u_size) - 1;
  ivec4 me = unpack(texelFetch(u_state, c, 0));
  int s = me.r;
  float d = scene((vec2(c) + .5) / u_size);
  int inside = d > 0. ? 1 : 0;
  int heat = max((me.a >> 1) - 1, 0);
  ivec2 range = u_range[inside];

  for (int i = 0; i < ${BIRTHS}; i++) {
    float age = u_birth[i].w;
    if (age < 0.) continue;
    vec2 e = vec2(c) + .5 - u_birth[i].xy;
    float r = reach(e, vec2(range));
    if (r <= age && r > age - 1.) {
      // chi nasce conquista un anello per passo: il fronte arriva dal centro
      int from = abs(e.x) / float(range.x) > abs(e.y) / float(range.y) ? (e.x > 0. ? 1 : 2) : (e.y > 0. ? 4 : 8);
      // il fronte è in accento solo finché è giovane, e sottile anche quando il passo è lungo
      bool fresh = r < u_young && age - r < u_ring;
      color = pack(vortex(e, vec2(range), u_birth[i].z, age), from, s, inside | (fresh ? u_glow << 1 : 0));
      return;
    }
  }
  vec3 luck = hash3(ivec3(c, u_tick + u_salt * 7919));
  float near = length(vec2(c) + .5 - u_touch.xy) / u_touch.z;
  vec3 patch_ = hash3(ivec3(c / 3, u_tick + u_salt));
  if (near < u_touch.w && patch_.y < .4) {
    // sotto il mouse le caselle si riaccendono, a gruppi di tre per tre
    color = pack(int(patch_.x * float(u_n) * .9999), 0, s, inside | (heat << 1));
    return;
  }
  if (luck.z < u_spark) {
    int t = int(luck.y * float(u_n) * .9999);
    color = pack(t, 0, s, inside | (heat << 1));
    return;
  }
  // il bordo delle lettere batte il tempo: da lì partono le onde
  float width = u_size.x / min(u_size.x, u_size.y);
  if (u_edge == 2 && abs(d) * u_size.x / width < 1.) {
    color = pack(u_beat, s == u_beat ? 0 : 15, s, inside | (heat << 1));
    return;
  }

  // il disordine non tocca le singole caselle, che farebbero polvere: rallenta o sposta blocchi interi.
  // il fronte che li attraversa si piega e si spezza, ma resta netto
  int row = c.y / u_block.y, span = max(u_n, 16);
  ivec2 at_ = ivec2((c.x + int(hash1(ivec3(row, 5, u_salt)) * float(u_block.x))) / u_block.x, row);
  int clock = u_tick + int(hash1(ivec3(at_, u_salt)) * float(span));
  vec3 fate = hash3(ivec3(at_, clock / span + u_salt * 977));
  if (clock % span == 0 && fate.y < u_fault) {
    color = pack(wrap(s + u_n / 4 + int(fate.z * float(u_n) * .5)), 0, s, inside | (heat << 1));
    return;
  }
  bool still = fate.x < u_drag && hash1(ivec3(at_, u_tick)) < .4;

  int count = 0, from = 0, step_ = 9, late = 0, catch_ = u_n;
  for (int y = -range.y; y <= range.y; y++) for (int x = -range.x; x <= range.x; x++) {
    if (x == 0 && y == 0) continue;
    vec2 a = abs(vec2(x, y)) / vec2(range);
    if (!u_diagonal && a.x + a.y > 1.001) continue;
    ivec2 at = c + ivec2(x, y);
    if (at != clamp(at, ivec2(0), last)) continue;
    ivec4 other = unpack(texelFetch(u_state, at, 0));
    if (u_edge == 1 && (other.a & 1) != (me.a & 1)) continue;
    int ahead = wrap(other.r - s);
    if (abs(x) + abs(y) == 1 && ahead > 1 && ahead < u_n / 2) { late++; catch_ = min(catch_, ahead); }
    if (ahead < 1 || ahead > u_grip) continue;
    count++;
    int far = max(abs(x), abs(y));
    int side = x == 0 || y == 0 ? (x < 0 ? 1 : x > 0 ? 2 : y < 0 ? 4 : 8) : 64 | (x < 0 ? 1 : 2) | (y < 0 ? 4 : 8);
    // vince chi è più vicino; a pari distanza si entra da tutti i lati, e i lati battono gli angoli
    if (far < step_) { step_ = far; from = side; }
    else if (far == step_ && side < 64) from = from < 64 ? from | side : side;
  }
  // chi resta indietro da solo viene riassorbito, altrimenti il campo si riempie di buchi
  if (u_need < 2 && late > 2) color = pack(wrap(s + catch_), 15, s, inside | (heat << 1));
  // il disordine trattiene la casella a listelli, non a grani: i fronti si sfrangiano ma restano compatti
  else if (count >= u_need && !still) color = pack(wrap(s + 1), from | (min(step_ - 1, 3) << 4), s, inside | (heat << 1));
  else color = pack(s, 0, s, inside | (heat << 1));
}`

/** dove passa il mouse la fase avanza, e poi torna indietro piano */
export const TRACE = `
uniform sampler2D u_trace;
uniform vec4 u_touch; // posizione e raggio in lati corti, forza
uniform float u_turns; // giri di fase al centro
in vec2 v_uv;
out vec4 color;
void main() {
  float v = texelFetch(u_trace, ivec2(gl_FragCoord.xy), 0).r;
  vec2 e = centered(v_uv) - u_touch.xy;
  float k = max(1. - length(e) / u_touch.z, 0.);
  v += (u_turns * k - v) * step(v, u_turns * k) * u_touch.w * .12;
  color = vec4(v * .9955, 0., 0., 1.);
}`

export const MASK = `${LETTERS_GLSL}
in vec2 v_uv;
out vec4 color;
void main() {
  color = vec4(scene(v_uv) > 0. ? 1. : 0., 0., 0., 1.);
}`

export const DRAW = `
in vec2 v_uv;
uniform sampler2D u_macro, u_micro, u_mask, u_score, u_trace;
uniform ivec2 u_macroRange[2], u_microRange[2];
uniform int u_macroN, u_microN;
uniform float u_macroPhase, u_microPhase;
uniform vec4 u_wave; // centro, raggio, spessore: davanti al fronte la partitura vecchia, dietro la nuova
uniform vec4 u_zone, u_zoneMore; // la zona con un'altra partitura
out vec4 color;

vec2 px; // pixel per casella, della griglia che si sta leggendo
float ramp(float v, float unit) { return clamp(v * unit + .5, 0., 1.); }
float box(vec2 p, vec2 h) { vec2 q = h - abs(p - .5); return min(ramp(q.x, px.x), ramp(q.y, px.y)); }

/** segni dentro la casella. 2 = finestra sulla trama fine */
float glyph(int g, vec2 p, float lace) {
  switch (g) {
    case 0: return 0.;
    case 1: return 1.;
    case 2: return lace;
    case 3: return box(p, vec2(.375));
    case 4: return box(p, vec2(.25));
    case 5: return box(p, vec2(.125));
    case 6: return box(p, vec2(.375)) - box(p, vec2(.125));
    case 7: return max(box(p, vec2(.5, .125)), box(p, vec2(.125, .5)));
    case 8: return box(p, vec2(.6, .25));
    case 9: return box(p, vec2(.25, .6));
    case 10: return ramp((p.x - p.y) * .7071, px.x);
    case 11: return 1. - box(p, vec2(.25));
    case 12: return 1. - box(p, vec2(.125));
    default: return p.x < .5 == p.y < .5 ? 1. : 0.;
  }
}

/** quanto della casella è già stato mangiato: il fronte scorre anche tra un passo e l'altro */
float eaten(int from, vec2 p, float phase, vec2 range) {
  int sides = from & 15;
  if (sides == 0) return 1.;
  vec2 t = clamp(phase * range - float((from >> 4) & 3), 0., 1.);
  vec4 k = clamp((vec4(t, t) - vec4(p, 1. - p)) * px.xyxy + .5, 0., 1.);
  float x = max((sides & 1) != 0 ? k.x : 0., (sides & 2) != 0 ? k.z : 0.);
  float y = max((sides & 4) != 0 ? k.y : 0., (sides & 8) != 0 ? k.w : 0.);
  return (from & 64) != 0 ? min(x, y) : max(x, y);
}

int score(int row, int s, int n) { return int(texelFetch(u_score, ivec2(s % n, row), 0).r * 255. + .5); }

float zone(vec2 p) {
  if (u_zoneMore.x < .5) return -1.;
  vec2 q = p - u_zone.xy;
  if (u_zoneMore.x < 1.5) { vec2 e = u_zone.zw - abs(q); return min(e.x, e.y); }
  if (u_zoneMore.x < 2.5) return u_zone.z - length(q);
  return dot(q, u_zone.zw);
}

void main() {

  // trama fine
  vec2 grid = vec2(textureSize(u_micro, 0));
  px = u_size / grid;
  vec2 q = v_uv * grid, p = fract(q);
  ivec4 t = ivec4(texelFetch(u_micro, ivec2(q), 0) * 255. + .5);
  float shift = texture(u_trace, (floor(q) + .5) / grid).r;
  int row = 8 + (t.a & 1), more = int(shift * float(u_microN));
  int now = score(row, t.r + more, u_microN), was = score(row, t.b + more, u_microN);
  float lace = glyph(now, p, 0.);
  if (now != was) lace = mix(glyph(was, p, 0.), lace, eaten(t.g, p, u_microPhase, vec2(u_microRange[t.a & 1])));

  // onde grandi
  grid = vec2(textureSize(u_macro, 0));
  px = u_size / grid;
  q = v_uv * grid;
  p = fract(q);
  t = ivec4(texelFetch(u_macro, ivec2(q), 0) * 255. + .5);
  vec2 centre = centered((floor(q) + .5) / grid);
  vec2 e = abs(centre - u_wave.xy);
  float ahead = u_wave.z - max(max(e.x, e.y), (e.x + e.y) * .7);
  int inside = texelFetch(u_mask, ivec2(v_uv * vec2(textureSize(u_mask, 0))), 0).r > .5 ? 1 : 0;
  row = inside + (zone(centre) > 0. ? 2 : 0) + (ahead > 0. ? 4 : 0);
  shift = texture(u_trace, (floor(q) + .5) / grid).r;
  more = int(shift * float(u_macroN));
  now = score(row, t.r + more, u_macroN);
  was = score(row, t.b + more, u_macroN);
  float ink = glyph(now, p, lace);
  if (now != was) ink = mix(glyph(was, p, lace), ink, eaten(t.g, p, u_macroPhase, vec2(u_macroRange[t.a & 1])));

  bool front = ahead > 0. && ahead < u_wave.w;
  color = vec4(ink, front || t.a > 1 ? ink : 0., 0., 1.);
}`
