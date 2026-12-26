// gli shader di crescita: due colonie (una enorme, una fine) e le mappe che dicono loro come crescere.
import { LETTERS_GLSL } from '../engine/letters'

/** spline cubica: i contorni restano curve anche ingrandendo la griglia molte volte */
const SPLINE = `
vec4 spline(sampler2D t, vec2 uv) {
  vec2 size = vec2(textureSize(t, 0));
  vec2 p = uv * size - .5, i = floor(p), f = p - i;
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w3 = f * f * f / 6.;
  vec2 w1 = 2. / 3. - f * f * (1. - f * .5), w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 a = (i - .5 + w1 / g0) / size, b = (i + 1.5 + w3 / g1) / size;
  return g0.y * (g0.x * textureLod(t, a, 0.) + g1.x * textureLod(t, vec2(b.x, a.y), 0.))
    + g1.y * (g0.x * textureLod(t, vec2(a.x, b.y), 0.) + g1.x * textureLod(t, b, 0.));
}`

export const SEED = `
uniform float u_seed, u_level;
out vec4 color;
void main() {
  color = vec4((hash1(ivec3(gl_FragCoord.xy, int(u_seed))) - .5) * .4 + u_level, u_level * .5, 0., 1.);
}`

/**
 * un passo di reazione e diffusione (fitzhugh-nagumo). u_state: r = attivatore, -1 vuoto e +1 pieno;
 * g = inibitore; b = linfa, l'accento.
 * u_rule: r = nutrimento, g = scala al quadrato, ba = direzione (angolo doppio) per quanto conta.
 * u_wind: rg = vento in texel per unità di tempo, b = prontezza dell'inibitore, a = sorgente di linfa
 */
export const GROW = `
uniform sampler2D u_state, u_rule, u_wind;
uniform float u_dt, u_reach, u_dry;
in vec2 v_uv;
out vec4 color;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), last = textureSize(u_state, 0) - 1;
#define AT(x, y) texelFetch(u_state, clamp(p + ivec2(x, y), ivec2(0), last), 0).rgb
  vec3 c = AT(0, 0), e = AT(1, 0), w = AT(-1, 0), n = AT(0, 1), s = AT(0, -1);
  vec3 ne = AT(1, 1), nw = AT(-1, 1), se = AT(1, -1), sw = AT(-1, -1);
  vec4 rule = texelFetch(u_rule, p, 0);
  vec4 wind = textureLod(u_wind, v_uv, 0.);

  vec2 lap = (4. * (e + w + n + s) + ne + nw + se + sw - 20. * c).rg / 6.;
  // l'attivatore corre lungo una direzione: i labirinti si pettinano in strisce
  float along = rule.b * (e + w - n - s).r + rule.a * .5 * (ne + sw - nw - se).r;
  vec2 drift = wind.x * (e - w).rg * .5 + wind.y * (n - s).rg * .5;

  float u = c.r, v = c.g;
  vec2 react = vec2(u - u * u * u - 1.15 * v + rule.r, wind.b * (u - v));
  vec2 next = vec2(u, v) + u_dt * (react + rule.g * u_reach * vec2(lap.r + along, 8. * lap.g) - drift);

  // la linfa scorre solo dentro l'inchiostro, entra dove c'è trama e si asciuga da sola
  vec4 open = step(-.1, vec4(e.r, w.r, n.r, s.r)) * step(-.1, u);
  vec4 flow = open * (vec4(e.b, w.b, n.b, s.b) - c.b);
  float sap = c.b + .22 * dot(flow, vec4(1.)) - u_dry * c.b;
  sap -= u_dt * .5 * (wind.x * (flow.x - flow.y) + wind.y * (flow.z - flow.w));
  sap += wind.a * step(abs(rule.r), .14) * u_dry * 8. * (1. - c.b);
  if (u < -.1) sap = c.b * .8;
  color = vec4(clamp(next, -1.6, 1.6), clamp(sap, 0., 1.), 1.);
}`

/** ciò che tutte le mappe devono sapere allo stesso modo */
const PLACE = `
uniform int u_layout;
uniform float u_t, u_warp;
uniform vec2 u_dir; // verso della marea, asse delle faglie
uniform vec4 u_cores; // due centri che vagano
uniform vec4 u_sow; // dove semina il mouse, quanto, raggio
uniform float u_cuts[5]; // confini tra le faglie
uniform float u_turn[6];

int zoneAt(vec2 p) {
  int k = 0;
  if (u_layout != 3) return k;
  float x = dot(p, u_dir);
  for (int i = 0; i < 5; i++) if (x > u_cuts[i]) k = i + 1;
  return k;
}
vec2 away(vec2 p, vec2 c) { vec2 d = p - c; return d / (dot(d, d) + .004); }
float sown(vec2 p) { return u_sow.z * smoothstep(u_sow.w, u_sow.w * .8, length(p - u_sow.xy)); }
/** verso in cui le strisce si susseguono: loro corrono di traverso */
vec2 across(vec2 p, int k) {
  vec2 g = u_layout == 2 ? away(p, u_cores.xy) + .6 * away(p, u_cores.zw) : u_dir;
  g = rot(u_turn[k] + noise(vec3(p * 1.1, u_t * .05 + 3.)) * u_warp) * g;
  g /= max(length(g), 1e-4);
  // attorno al mouse, anelli
  return mix(g, normalize(p - u_sow.xy + 1e-4), step(.3, sown(p)));
}
vec2 doubled(vec2 g) { return vec2(g.y * g.y - g.x * g.x, -2. * g.x * g.y); }
`

/** come cresce la colonia fine, punto per punto */
export const RULE = `${LETTERS_GLSL}${SPLINE}${PLACE}
uniform vec4 u_out[6]; // per ogni zona: tono, peso della colonia enorme, scala, quanto conta la direzione
uniform vec4 u_in[6]; // lo stesso, dentro le lettere
uniform sampler2D u_mass;
uniform float u_side, u_slope, u_level, u_cap, u_invert, u_halo;
uniform vec3 u_life; // quanto la parola è gonfia, trabocca, si scioglie
uniform vec4 u_wave; // centro, raggio, segno dentro il fronte
uniform float u_sign, u_spores, u_grain, u_close;
uniform vec2 u_words; // c'è una frase: 0..1; colore pieno delle lettere: -1, 1, o 0 = rovesciano ciò che attraversano
uniform vec2 u_swell;
uniform vec4 u_shiver; // centro, raggio, forza
in vec2 v_uv;
out vec4 color;
void main() {
  vec2 p = centered(v_uv);
  float mass = spline(u_mass, v_uv).r;
  // la parola a fine vita segue la forma della colonia enorme: si gonfia, trabocca, si lascia mangiare
  float d = scene(v_uv) + u_life.x + u_life.y * mass + .005 * noise(vec3(p * 7., u_t * .4));
  float inside = smoothstep(-.002, .002, d);

  int k = zoneAt(p);
  vec4 o = u_out[k], i = u_in[k];
  float bulk = u_side < 0. ? min(mass + .3, 0.) * 2. : u_side > 0. ? max(mass - .3, 0.) * 2. : mass;
  float tide = 0.;
  // la riva non sta ferma: due onde la percorrono in versi opposti
  float along = dot(p, vec2(-u_dir.y, u_dir.x));
  float swell = .055 * sin(along * 7. - u_swell.x) + .03 * sin(along * 13. + u_swell.y);
  if (u_layout == 0) tide = (dot(p, u_dir) - u_level + swell) * u_slope;
  if (u_layout == 1) tide = (u_level + swell - length((p - u_cores.xy) * vec2(1., .8))) * u_slope;
  float outer = clamp(o.x + o.y * bulk + tide, -1.7, u_cap);
  // rovesciata: dove fuori c'è trama, dentro è già vuoto. così il profilo non si perde mai
  float inner = mix(i.x + i.y * mass, clamp(-(outer + .3) * 4., -1.7, 1.7), u_invert);
  // con una frase, solo le lettere possono essere piene del loro colore: fuori al massimo c'è trama
  float plain = u_words.x * abs(u_words.y);
  float most = mix(-.4, .1, smoothstep(.02, .14, -d));
  outer = mix(outer, u_words.y > 0. ? min(outer, most) : max(outer, -most), plain);
  inner = mix(inner, u_words.y * 1.6, plain);
  // un brivido lento attraversa i pieni e i vuoti, e li apre in trama al passaggio
  float shiver = length(p - u_shiver.xy) - u_shiver.z + .05 * noise(vec3(p * 3., u_t * .2 + 7.));
  float opened = u_shiver.w * smoothstep(1., .5, abs(shiver) / (u_grain * 2.2));
  outer *= 1. - opened;
  inner *= 1. - opened * (1. - u_words.x);
  // attorno alle lettere un filo del colore opposto: è ciò che le stacca
  float edge = abs(inner) > .6 ? -sign(inner) * 1.6 : -1.6;
  outer = mix(outer, edge, step(-u_halo, d) * step(1e-5, u_halo));
  // il pieno non si spegne tutto insieme: la trama lo mangia zona per zona, partendo da tanti nuclei
  float eaten = smoothstep(0., .8, u_life.z * 1.8 - .5 - .5 * clamp(mass * 1.3, -1., 1.));
  inner = mix(inner, noise(vec3(p / u_grain, u_t * .2)) * 1.6, eaten);

  float tone = mix(outer, inner, inside);
  vec2 g = across(p, k);
  if (inside > .5) g = vec2(-g.y, g.x);
  float size = mix(o.z, i.z, inside), comb = mix(o.w, i.w, inside);
  // vicino a una parola la trama è fitta, lontano torna enorme: mai spessa quanto le aste
  size = mix(size, mix(min(size, u_close), size, smoothstep(.03, .2, -d)), u_words.x);
  // verso il pieno la trama si allarga, verso il vuoto si sfina
  if (u_layout == 0) size *= mix(1.6, .9, clamp(.5 - tide * .4, 0., 1.));

  float front = length(p - u_wave.xy) - u_wave.z;
  tone *= front < 0. ? u_wave.w : u_sign;
  // l'altro strappo: una fascia che passa e sbriciola tutto in spore
  float crumble = u_spores * step(front, 0.) * step(-.5, front);
  tone = mix(tone, noise(vec3(p / u_grain * .7, 3.)) * 2. - .25, crumble);
  comb *= 1. - crumble;

  // il mouse semina: un nucleo pieno e anelli che si allargano
  float touch = sown(p);
  float r = length(p - u_sow.xy);
  tone = mix(tone, r < .02 ? 3. : 1.4 * cos(r * TAU / (u_grain * 1.2) - 3. * u_swell.x), touch);
  comb = mix(comb, .5, touch);
  color = vec4(tone * .25, size * size, doubled(g) * comb);
}`

/** il vento: spinge le strisce di traverso, fuori dalle lettere, via dal mouse */
export const WIND = `${LETTERS_GLSL}${PLACE}
uniform float u_push[6];
uniform float u_ready, u_curl, u_outflow, u_unit;
uniform vec2 u_pull;
uniform vec4 u_springs[2]; // sorgenti di linfa: centro, raggio, forza
in vec2 v_uv;
out vec4 color;
float eddy(vec2 p) { return noise(vec3(p * 1.7, u_t * .07 + 40.)); }
void main() {
  vec2 p = centered(v_uv);
  int k = zoneAt(p);
  float touch = sown(p);
  vec2 v = across(p, k) * mix(u_push[k], .05, touch);
  const float E = .02;
  v += vec2(eddy(p + vec2(0., E)) - eddy(p - vec2(0., E)), eddy(p - vec2(E, 0.)) - eddy(p + vec2(E, 0.))) / (2. * E) * u_curl;
  vec2 px = .01 * min(u_size.x, u_size.y) / u_size;
  float d = scene(v_uv);
  vec2 slope = vec2(scene(v_uv + vec2(px.x, 0.)) - d, scene(v_uv + vec2(0., px.y)) - d) / .01;
  v -= slope * u_outflow * exp(-abs(d) / .1);
  v += u_pull * u_sow.z * exp(-dot(p - u_sow.xy, p - u_sow.xy) / .03);
  float source = touch * step(length(p - u_sow.xy), .05);
  for (int i = 0; i < 2; i++) source = max(source, step(length(p - u_springs[i].xy), u_springs[i].z) * u_springs[i].w);
  v *= u_unit;
  color = vec4(v * min(1., 8. / max(length(v), 1e-4)), u_ready, source);
}`

/** come cresce la colonia enorme */
export const LAND = `${PLACE}
uniform float u_tilt, u_coarse, u_comb;
in vec2 v_uv;
out vec4 color;
void main() {
  vec2 p = centered(v_uv);
  float tone = u_tilt + .35 * noise(vec3(p * 1.3, u_t * .08 + 9.));
  tone += 3. * sown(p);
  color = vec4(tone * .25, u_coarse, doubled(across(p, 0)) * u_comb);
}`

export const DRAW = `${SPLINE}
uniform sampler2D u_state;
uniform vec4 u_wave;
uniform float u_tear;
in vec2 v_uv;
out vec4 color;
void main() {
  vec4 s = spline(u_state, v_uv);
  float ink = cut(s.r);
  float front = abs(length(centered(v_uv) - u_wave.xy) - u_wave.z);
  color = vec4(ink, ink * cut(s.b - .3), u_tear * step(front, .1), 1.);
}`
