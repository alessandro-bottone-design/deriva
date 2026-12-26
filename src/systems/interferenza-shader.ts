// gli shader di interferenza: uno per impianto. ogni impianto calcola pochi campi continui (fasi e distanze)
// e una regola netta, acceso o spento, che li combina.
import { LETTERS_GLSL } from '../engine/letters'

export type LayoutId = 'sorgenti' | 'rilievo' | 'onda' | 'ventaglio' | 'eco' | 'cortina'

const HEAD = `${LETTERS_GLSL}
in vec2 v_uv;
out vec4 color;
// geometria in due copie, prima e dopo lo strappo: sorgenti; disco e angolo; confine (normale, distanza)
uniform vec4 u_set[6];
uniform vec4 u_phase;
uniform vec4 u_freq;
uniform vec4 u_opt;
uniform vec2 u_bend; // di quanti periodi si sposta la trama dentro le lettere, e in quanto spazio
uniform vec2 u_duty; // spessore delle righe fuori e dentro le lettere
uniform bool u_mass; // falso: due griglie si rovesciano a vicenda. vero: fuori resta solo l'incrocio, dentro la somma
uniform float u_every; // una riga ogni tante è in accento
uniform vec4 u_wave; // onda lenta che piega tutto: ampiezza, frequenza, due fasi
uniform vec4 u_touch; // puntatore: posizione, forza, raggio
uniform vec2 u_drag;
uniform vec4 u_front; // fronte dello strappo: centro, raggio, spessore
uniform vec4 u_turn; // campi che ricominciano dopo un giro intero (ventagli)

bool on(float phase, float duty) { return fract(phase + duty * .5) < duty; }
bool on(float phase) { return on(phase, .5); }
/** due griglie di direzioni diverse */
bool cross_(float a, float b, bool inside, float duty) {
  return u_mass ? (inside ? on(a, duty) || on(b, duty) : on(a, duty) && on(b, duty)) : on(a) != on(b);
}
// la riga più sottile ammessa, in periodi di ciascun campo
vec4 slimA, slimB;
/** la riga scelta per l'accento: anche dove la trama si allarga resta un filo */
bool chosen(float phase, float duty, float slim) {
  return mod(floor(phase + duty * .5), u_every) < .5 && abs(fract(phase + .5) - .5) < slim * 6.;
}
/** due griglie quasi uguali che battono. le righe non finiscono in un pelo: sotto la misura minima si troncano */
bool beat(float a, float b, bool inside, float duty) {
  float slim = slimA.x;
  float apart = abs(fract(a - b + .5) - .5);
  duty = mix(.5, duty, .6);
  if (u_mass) return inside ? 1. - duty - apart < slim || on(a, duty) || on(b, duty) : duty - apart > slim && on(a, duty) && on(b, duty);
  return apart > slim && (.5 - apart < slim || on(a) != on(b));
}
float lines(vec2 p, float angle) { return dot(p, vec2(cos(angle), sin(angle))); }
float fan(vec2 p) { return atan(p.y, p.x) / TAU; }
`

const TAIL = `
void main() {
  vec2 p = centered(v_uv);
  float reach = u_front.z - length(p - u_front.xy);
  int k = reach > 0. ? 3 : 0;

  // il puntatore è una lente: sotto le righe si aprono, attorno si stringono
  vec2 m = p - u_touch.xy;
  float touch = u_touch.z * exp(-dot(m, m) / (u_touch.w * u_touch.w));
  vec2 q = p - m * .72 * touch - u_drag * touch;
  q += u_wave.x * vec2(sin(q.y * u_wave.y + u_wave.z), sin(q.x * u_wave.y * .83 + u_wave.w));

  float d = scene(q * min(u_size.x, u_size.y) / u_size + .5);
  float lift = smoothstep(-u_bend.y, u_bend.y, d);
  vec4 a, b;
  fields(q, d, lift, touch, u_set[k], u_set[k + 1], u_set[k + 2], a, b);

  // dentro un pixel i campi sono piani inclinati: si leggono in 16 punti e si contano gli accesi.
  // così ogni combinazione, anche tra griglie diverse, ha il bordo giusto e nessun mezzo tono
  vec4 ax = dFdx(a), ay = dFdy(a), bx = dFdx(b), by = dFdy(b);
  vec4 turn = max(u_turn, 1.);
  ax -= u_turn * round(ax / turn);
  ay -= u_turn * round(ay / turn);
  float least = .0021 * min(u_size.x, u_size.y);
  slimA = least * sqrt(ax * ax + ay * ay);
  slimB = least * sqrt(bx * bx + by * by);
  #define AT(o) vec2(logic(a + ax * (o).x + ay * (o).y, b + bx * (o).x + by * (o).y))
  vec2 sum = AT(vec2(-.47, -.47)) + AT(vec2(.47, -.47)) + AT(vec2(-.47, .47)) + AT(vec2(.47, .47));
  // angoli tutti uguali: nessun bordo passa di qui, inutile contare
  if (sum == floor(sum / 4.) * 4.) sum *= 4.;
  else {
    sum = vec2(0.);
    for (int i = 0; i < 16; i++) sum += AT(fract(vec2(i, i * 7) / 16. + 1. / 32.) - .5);
  }
  // il fronte dello strappo è un anello d'accento
  float ring = cut(u_front.w - abs(reach));
  color = vec4(sum / 16., 0., 1.);
  color.g = max(color.g, ring);
}`

const make = (body: string) => HEAD + body + TAIL

export const SHADERS: Record<LayoutId, string> = {
  // due sorgenti vicine: i loro anelli finissimi battono in grandi ventagli. le lettere spostano di mezzo
  // periodo una sola delle due, e il battimento si rovescia
  sorgenti: make(`
void fields(vec2 p, float d, float lift, float touch, vec4 s, vec4 c, vec4 z, out vec4 a, out vec4 b) {
  a.x = length(p - s.xy) * u_freq.x + u_phase.x;
  a.y = length(p - s.zw) * u_freq.y + u_phase.y + u_bend.x * lift + 2. * touch;
  a.z = d;
  a.w = c.z - length(p - c.xy);
  b.x = dot(p, z.xy) - z.z;
  b.y = length(p - s.xy) * u_freq.z + u_phase.z + .5 * lift + touch;
  b.zw = vec2(mix(u_duty.x, u_duty.y, lift), 0.);
}
bvec2 logic(vec4 a, vec4 b) {
  bool ink = beat(a.x, a.y, a.z > 0., b.z);
  if (u_opt.x > .5 && b.x > 0.) ink = on(b.y, b.z);
  if (a.w > 0.) ink = a.z > 0. ? on(a.x) : true;
  return bvec2(ink, ink && chosen(a.x, .5, slimA.x));
}`),

  // righe parallele che scavalcano le lettere come un rilievo e dentro si ingrossano; un disco ne batte una seconda
  rilievo: make(`
void fields(vec2 p, float d, float lift, float touch, vec4 s, vec4 c, vec4 z, out vec4 a, out vec4 b) {
  a.x = lines(p, c.w) * u_freq.x + u_phase.x + u_bend.x * lift + touch;
  a.y = lines(p, c.w + u_opt.y) * u_freq.y + u_phase.y;
  a.z = mix(u_duty.x, u_duty.y, lift);
  a.w = c.z - length(p - c.xy);
  b.x = dot(p, z.xy) - z.z;
  b.y = 0.;
  b.zw = vec2(d, 0.);
}
bvec2 logic(vec4 a, vec4 b) {
  bool ink = on(a.x, a.z);
  if (a.w > 0.) ink = u_opt.x > .5 ? beat(a.x, a.y, b.z > 0., a.z) : b.z < 0. || !ink;
  else if (u_opt.z > .5 && b.x > 0.) ink = b.z > 0. && !ink;
  return bvec2(ink, ink && chosen(a.x, a.z, slimA.x));
}`),

  // anelli enormi e pieni, e nei vuoti una riga finissima
  onda: make(`
void fields(vec2 p, float d, float lift, float touch, vec4 s, vec4 c, vec4 z, out vec4 a, out vec4 b) {
  a.x = lines(p, c.w) * u_freq.x + u_phase.x;
  a.y = length(p - s.xy) * u_freq.z + u_phase.z + u_bend.x * lift + touch * .5;
  a.z = d;
  a.w = dot(p, z.xy) - z.z;
  b.x = length(p - s.zw) * u_freq.y + u_phase.y;
  b.yzw = vec3(mix(u_duty.x, u_duty.y, lift), 0., 0.);
}
bvec2 logic(vec4 a, vec4 b) {
  bool big = on(a.y, b.y), fine = on(a.x);
  if (u_opt.x > .5) fine = cross_(a.x, b.x, a.z > 0., b.y);
  bool ink = big || (a.w > 0. && fine);
  return bvec2(ink, !big && ink && chosen(a.x, .5, slimA.x));
}`),

  // raggi contro raggi, o contro anelli: un bersaglio che si rovescia dentro le lettere
  ventaglio: make(`
void fields(vec2 p, float d, float lift, float touch, vec4 s, vec4 c, vec4 z, out vec4 a, out vec4 b) {
  vec2 v = p - s.xy, w = p - s.zw;
  a.x = fan(v) * u_turn.x + u_phase.x;
  a.y = fan(w) * u_turn.y + u_phase.y + u_bend.x * lift + touch * 2.;
  a.z = d;
  a.w = c.z - length(v);
  b.x = length(v) * u_freq.z + u_phase.z + .5 * lift + touch;
  b.y = dot(p, z.xy) - z.z;
  b.zw = vec2(mix(u_duty.x, u_duty.y, lift), 0.);
}
bvec2 logic(vec4 a, vec4 b) {
  bool ink;
  if (u_opt.x < .5) ink = beat(a.x, a.y, a.z > 0., b.z);
  else ink = b.y > 0. ? cross_(a.x, b.x, a.z > 0., b.z) : on(b.x, b.z);
  if (a.w > 0.) ink = a.z < 0.;
  return bvec2(ink, ink && a.w < 0. && chosen(a.x, .5, slimA.x));
}`),

  // le lettere sono la sorgente: ne escono curve di livello, fitte vicino e sempre più larghe
  eco: make(`
void fields(vec2 p, float d, float lift, float touch, vec4 s, vec4 c, vec4 z, out vec4 a, out vec4 b) {
  a.x = u_freq.y * log(1. + max(-d, 0.) / u_opt.y) + u_phase.y + touch;
  a.y = 0.;
  a.z = d;
  a.w = c.z - length(p - c.xy);
  b.x = dot(p, z.xy) - z.z;
  b.y = lines(p, c.w) * u_freq.x + u_phase.x;
  b.zw = vec2(0.);
}
bvec2 logic(vec4 a, vec4 b) {
  bool ink = a.z > 0. || (u_opt.x > .5 && b.x > 0. ? on(b.y) : on(a.x));
  if (a.w > 0.) ink = !ink;
  return bvec2(ink, a.z < 0. && ink && chosen(a.x, .5, slimA.x));
}`),

  // sipario: righe larghe che si stringono fino a una piega, e dopo la piega si riaprono.
  // dentro le lettere il sipario è un altro, girato di un quarto
  cortina: make(`
float fold(float x, float at) { return asinh((x - at) / u_opt.y) * u_freq.y; }
void fields(vec2 p, float d, float lift, float touch, vec4 s, vec4 c, vec4 z, out vec4 a, out vec4 b) {
  float u = lines(p, c.w), v = lines(p, c.w + PI * .5);
  a.x = fold(u, s.x) + u_phase.y + touch;
  a.y = fold(v, s.y) + u_phase.z + touch;
  a.z = d;
  a.w = c.z - length(p - c.xy);
  b.x = v - z.z;
  b.y = fold(u, s.z) - u_phase.y + touch;
  b.zw = vec2(0.);
}
bvec2 logic(vec4 a, vec4 b) {
  bool inside = a.z > 0.;
  float along = b.x > 0. ? b.y : a.x;
  bool ink = inside ? on(a.y, u_duty.y) : on(along, u_duty.x);
  if (u_opt.x > .5 && b.x > 0.) ink = cross_(a.x, a.y, inside, inside ? u_duty.y : u_duty.x);
  if (a.w > 0.) ink = !ink;
  return bvec2(ink, ink && !inside && chosen(along, u_duty.x, b.x > 0. ? slimB.y : slimA.x));
}`),
}
