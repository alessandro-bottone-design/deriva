// gli shader di moduli. la griglia più fine è la memoria: ogni suo quadretto ricorda la tessera che lo contiene,
// e tutti i quadretti di una stessa tessera portano gli stessi valori.
import { LETTERS_GLSL } from '../engine/letters'

/** ondate tenute in memoria, e vec4 per ondata */
export const WAVES = 8
export const WAVE_SIZE = 5
/** moduli enormi, sopra a tutto */
export const GIANTS = 2

/**
 * cosa vorrebbe essere ogni tessera adesso. dipende solo da posto, lettere e ondate: nessuna memoria.
 * esce: livello + 16 * colore di chiusura, forma + 16 * ondata, quarti di giro, pienezza
 */
export const WISH = `${LETTERS_GLSL}
uniform vec4 u_wave[${WAVES * WAVE_SIZE}];
uniform vec4 u_zone[4]; // tre zone fuori e una dentro: livello (la frazione è la quota che si divide), forma, pienezza, quota di tinte unite
uniform vec4 u_at; // uv del primo quadretto e passo
uniform vec4 u_area; // mezzi lati del foglio, direzione delle zone
uniform vec4 u_window;
uniform float u_unit, u_chaos, u_time, u_round, u_quiet;
uniform int u_top, u_mask, u_edge, u_border, u_newest, u_plan, u_seed;
out vec4 o;

#define WAVE(i, k) u_wave[(i) * ${WAVE_SIZE} + (k)]

/** l'ondata più recente che è già passata di qui */
int waveAt(vec2 c, ivec2 id, float d) {
  float rough = hash1(ivec3(id, 7 + u_seed)) - .5;
  for (int k = 0; k < ${WAVES - 1}; k++) {
    int i = (u_newest - k) & ${WAVES - 1};
    vec4 a = WAVE(i, 0), b = WAVE(i, 1);
    vec2 v = c - a.zw;
    int type = int(a.y);
    float late = type == 0 ? dot(v, b.xy)
      : type == 1 ? length(v)
      : type == 2 ? max(abs(v.x), abs(v.y))
      : type == 3 ? abs(d) * 2.5
      : abs(v.x) + abs(v.y);
    if (a.x >= late + rough * b.z) return i;
  }
  return (u_newest + 1) & ${WAVES - 1};
}

/** 0, 1, 2 = quale zona. cap = livello massimo */
int zoneAt(vec2 c, ivec2 id, vec4 m, out float cap) {
  float v = dot(c, u_area.zw) / dot(u_area.xy, abs(u_area.zw)); // -1..1 lungo la direzione
  int z = 0;
  if (u_plan == 0) z = v < m.x ? 0 : v < m.y ? 1 : 2;
  else if (u_plan == 1) {
    vec2 q = abs(c - m.xy * u_area.xy) - u_window.xy;
    z = max(q.x, q.y) < 0. ? 1 : 0;
    if (abs(v - u_window.z) < u_window.w) z = 2;
  } else if (u_plan == 2) {
    float h = hash1(ivec3(id >> u_top, int(m.w) + u_seed));
    z = h < u_window.x ? 0 : h < u_window.y ? 1 : 2;
  }
  if (u_plan < 2) z = (z + int(m.z)) % 3;
  cap = u_zone[z].x;
  // cascata: i moduli si dimezzano verso un bordo
  if (u_plan == 3) {
    float far = clamp(v * .5 + .5, 1e-3, 1.);
    float fall = floor(-log2(far) * u_window.x);
    z = int(fall) % 3;
    cap = float(u_top) - fall;
  }
  return z;
}

/** come sono girate le tessere: 0..3 = verso quale angolo guarda il pieno */
float turnOf(int pattern, ivec2 n, vec2 c, vec2 grad, int seed) {
  ivec2 b = n & 1;
  int ring = b.y == 0 ? b.x : 3 - b.x; // le quattro guardano il centro del gruppo
  int base = seed & 3;
  if (pattern == 0) return float(base);
  if (pattern == 1) return float(ring);
  if (pattern == 2) return float(ring + 2);
  if (pattern == 3) return float((b.x == 0 ? 0 : 1) + (base & 2));
  if (pattern == 4) return float((b.y == 0 ? 0 : 3) + (base & 2));
  if (pattern == 5) return float(ring + 1);
  if (pattern == 6 || pattern == 7) {
    // tutte verso un punto: rombi e frecce grandi quanto il foglio
    vec2 v = c - vec2(float(base & 1) - .5, float(base >> 1) - .5) * u_area.xy * .5;
    int k = v.y < 0. ? (v.x < 0. ? 0 : 1) : (v.x < 0. ? 3 : 2);
    return float(k + (pattern == 7 ? 2 * ((n.x + n.y) & 1) : 0));
  }
  if (pattern == 8) return floor(atan(grad.y, grad.x) / (PI * .5) + 4.); // verso la lettera più vicina
  if (pattern == 9) return float(ring + 2 * int(hash1(ivec3(n >> 1, seed)) < .5));
  return floor(hash1(ivec3(n, seed)) * 4.);
}

void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  for (int e = u_top; e >= 0; e--) {
    if (e > 0 && ((u_mask >> e) & 1) == 0) continue;
    ivec2 n = ij >> e;
    float cells = float(1 << e), size = u_unit * cells;
    vec2 uv = u_at.xy + (vec2(n << e) + .5 * cells) * u_at.zw;
    vec2 c = centered(uv);
    float d = scene(uv);
    // il contorno chiede tessere piccole
    if (e > u_edge && abs(d) < size * .6) continue;
    int w = waveAt(c, n << e, d);
    vec4 plan = WAVE(w, 2), turn = WAVE(w, 3), mood = WAVE(w, 4);
    ivec2 id = n + ivec2(e * 977);
    vec3 h = hash3(ivec3(id, int(plan.w) + u_seed));
    float cap;
    int z = zoneAt(c, n << e, plan, cap);
    bool inside = d > 0.;
    if (inside) { z = 3; cap = u_zone[3].x; }
    if (e > int(cap) && e > 0) continue;
    if (e == int(cap) && e > 1 && h.z < fract(cap) + u_chaos * u_chaos * .45) continue;

    vec4 zone = u_zone[z];
    float kind = zone.y, a = zone.z;
    vec4 near = vec4(u_at.z, 0., 0., u_at.w) * cells * .5;
    vec2 grad = vec2(scene(uv + near.xy) - scene(uv - near.xy), scene(uv + near.zw) - scene(uv - near.zw));
    float q = turnOf(int(turn[z]), n, c, grad, int(plan.w));
    if (kind == 0.) q += mood.z;
    // tinte unite a passo di cavallo: regolari, mai a caso
    int every = zone.w > 0. ? int(1. / zone.w + .5) : 0;
    if (every > 0 && (n.x + n.y * (every > 5 ? 3 : 2)) % every == 0) a = float(int(plan.w) & 1);

    // attorno alle lettere il fondo tace, e a momenti tace anche una parte del foglio
    float x = d / size;
    if (!inside && (d > -mood.y || hash1(ivec3((n << e) >> u_top, int(plan.w) + 5 + u_seed)) < mood.w)) a = 0.;
    // sul contorno ogni tessera sceglie forma e verso che continuano il bordo: lettere costruite a moduli
    if (u_border < 2 && abs(x) < .5 && e <= u_edge) {
      if (mood.x > .5) {
        vec2 way = abs(grad.x) > abs(grad.y) ? vec2(sign(grad.x), 0.) : vec2(0., sign(grad.y));
        bool corner = min(abs(grad.x), abs(grad.y)) > .45 * max(abs(grad.x), abs(grad.y));
        if (corner) {
          way = sign(grad);
          a = abs(x) < .4 ? .5 : step(0., x);
          kind = u_round < .5 ? 0. : x > 0. ? 1. : 2.;
        } else {
          // bordo dritto: netto, oppure con un dente per tessera. quelli tondi vanno a coppie, a merletto
          a = u_border == 1 && x < 0. ? .5 : step(0., x);
          kind = u_round;
          if (u_border == 1) way += vec2(-way.y, way.x) * (u_round > .5 && ((n.x + n.y) & 1) == 0 ? -1. : 1.);
        }
        q = floor(atan(way.y, way.x) / (PI * .25) + 8.5) * .5 - .5;
      } else a = .5;
    }
    // il caos stona: qualche tessera gira per conto suo, e cambia idea nel tempo
    float beat = floor(u_time * .22 + h.y * 9.);
    vec3 s = hash3(ivec3(id, int(beat) + u_seed));
    if (s.x < u_chaos * u_chaos * .4) q += 1. + floor(s.y * 2.);

    float close = inside ? 1. : step(h.y, u_quiet);
    o = vec4(float(e) + 16. * close, kind + 16. * float(w), mod(q, 4.), a);
    return;
  }
  o = vec4(0.);
}`

/**
 * la memoria, tre riquadri affiancati:
 * a = quarti di giro da e a, pienezza da e a · b = avanzamento, livello, forma, accento · c = vento, sua velocità, ultima ondata
 */
export const STATE = `
uniform sampler2D u_state, u_wish;
uniform ivec2 u_cells;
uniform vec4 u_at, u_wave[${WAVES * WAVE_SIZE}];
uniform vec4 u_pointer, u_push; // posizione, raggio, forza · velocità, fase del mulinello
uniform float u_dt, u_pace, u_accents;
uniform bool u_first;
uniform int u_seed;
out vec4 o;

vec4 old(int part, ivec2 ij) { return texelFetch(u_state, ivec2(ij.x + part * u_cells.x, ij.y), 0); }
bool solid(float a) { return a == 0. || a == 1.; }
float period(float kind) { return kind == 3. || kind == 4. || kind == 6. ? 2. : kind == 7. ? 1. : 4.; }

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  int part = at.x / u_cells.x;
  ivec2 ij = ivec2(at.x % u_cells.x, at.y);
  vec4 wish = texelFetch(u_wish, ij, 0);
  float goal = mod(wish.x, 16.), close = floor(wish.x / 16.);
  float kind = mod(wish.y, 16.), wave = floor(wish.y / 16.);

  if (u_first) {
    o = part == 0 ? vec4(wish.z, wish.z, wish.w, wish.w) : part == 1 ? vec4(1., goal, kind, 0.) : vec4(0., 0., wave, 0.);
    return;
  }
  vec4 a = old(0, ij), b = old(1, ij), c = old(2, ij);
  int e = int(b.y);
  ivec2 corner = (ij >> e) << e;
  float cells = float(1 << e);
  float chance = hash1(ivec3(corner, e + u_seed));

  // vento: chi sta attorno al puntatore si solleva, più lontano meno, poi ricade piano
  vec2 p = centered(u_at.xy + (vec2(corner) + .5 * cells) * u_at.zw);
  vec2 v = p - u_pointer.xy;
  float near = exp(-dot(v, v) / (u_pointer.z * u_pointer.z));
  float side = (v.x * u_push.y - v.y * u_push.x) / (length(v) + .05);
  float gust = near * u_pointer.w * (side * 26. + 7. * sin(length(v) * 14. - u_push.z)) * (1. + .15 * float(e));
  c.y += (gust - c.x * 9. - c.y * 3.2) * ${(1 / 60).toFixed(8)};
  // lo strappo: al passaggio del fronte ogni tessera prende un colpo, tutte nello stesso verso
  float force = u_wave[int(wave) * ${WAVE_SIZE} + 1].w, way = sign(force); // 1 = ondata, 2 = strappo
  if (abs(force) > 1.5 && wave != c.z) {
    c.y += way * (3. + 3. * chance);
    c.z = wave;
  }
  c.x += c.y * ${(1 / 60).toFixed(8)};
  if (abs(c.x) + abs(c.y) < 1e-4) c.xy = vec2(0.);

  if (b.x < 1.) {
    float turns = abs(a.y - a.x);
    b.x = min(1., b.x + u_dt * u_pace / ((.75 + .16 * float(e)) * (1. + .3 * max(0., turns - 1.)) * (.85 + .3 * chance)));
  }
  if (b.x >= 1.) {
    a.x = a.y = mod(a.y, 4.);
    a.z = a.w;
    bool full = solid(a.w);
    bool same = float(e) == goal && b.z == kind;
    float to = -1., q = a.y;

    if (!same) {
      if (!full) {
        // per cambiare misura o forma prima ci si chiude in una tinta unita: lì tutte le tessere coincidono
        to = b.w > .5 ? 0. : float(e) < goal ? close : wish.w == 0. || wish.w == 1. ? wish.w : close;
        q += way;
      } else if (float(e) >= goal) {
        b.y = goal;
        b.z = kind;
      } else if (b.w > .5 && a.w == 1.) to = 0.;
      else if (a.w != close && b.w < .5) to = close;
      else {
        // quattro sorelle ferme e dello stesso colore diventano una
        ivec2 base = (ij >> (e + 1)) << (e + 1);
        bool ready = true;
        for (int i = 0; i < 4; i++) {
          ivec2 s = base + (ivec2(i & 1, i >> 1) << e);
          vec4 sa = old(0, s), sb = old(1, s), sc = old(2, s);
          ready = ready && int(sb.y) == e && sb.x >= 1. && sa.w == a.w && mod(texelFetch(u_wish, s, 0).x, 16.) > float(e) && abs(sc.x) < .02;
        }
        if (ready) {
          b = vec4(1., float(e + 1), kind, 0.);
          a = vec4(0., 0., a.w, a.w);
          c = vec4(0., 0., wave, 0.);
          q = 0.;
        }
      }
    } else {
      float turn = mod(wish.z - a.y + 8., period(kind));
      // chi si apre da una tinta unita arriva girando
      if (full && wish.w != a.w) {
        if (a.w == 0.) b.w = step(hash1(ivec3(corner, e * 31 + int(wave) + u_seed)), u_accents * step(2., float(e)));
        a.x = a.y = wish.z - way;
        q = wish.z;
        to = wish.w;
      } else if (full) {
        a.x = a.y = q = wish.z;
      } else if (turn != 0. || wish.w != a.w) {
        q += turn * 2. == period(kind) ? turn * way : turn * 2. > period(kind) ? turn - period(kind) : turn;
        to = b.w > .5 && wish.w == 1. ? 0. : wish.w;
      } else if (wave != c.z && chance < .5) {
        // l'ondata si vede anche dove il disegno non cambia: un giro intero
        q += way * period(kind);
        to = a.w;
      }
    }
    if (to >= 0. && (abs(c.x) < .1 || full)) {
      a.y = q;
      a.w = to;
      b.x = 0.;
      c.z = wave;
    } else if (to < 0.) c.z = wave;
  }
  o = part == 0 ? a : part == 1 ? b : c;
}`

export const DRAW = `
uniform sampler2D u_state;
uniform ivec2 u_cells;
uniform vec4 u_grid; // in pixel: origine e passo
uniform float u_flip;
uniform vec4 u_giant[${GIANTS}]; // posto e lato in quadretti, forma
uniform vec2 u_pose[${GIANTS}]; // quarti di giro, pienezza
out vec4 color;
// mezzo spessore di archi e croci, in lati di tessera
const float THICK = .17;

vec2 line(ivec2 i) { return floor(u_grid.xy + vec2(i) * u_grid.zw + .5); }
/** partenza e arrivo pesanti */
float ease(float t) { float r = 1. - t; return t < .5 ? 16. * t * t * t * t * t : 1. - 16. * r * r * r * r * r; }
#define EDGE(d) clamp((d) * side + .5, 0., 1.)

/**
 * quanto è coperto il punto p (-.5 .. .5) da una forma che guarda verso dir, con pienezza t: 0 vuota, .5 normale, 1 piena.
 * side = lato della tessera in pixel. ogni forma è intera ed è la tessera a ritagliarla: a metà giro non si aprono fessure
 */
float flat_(int kind, vec2 p, vec2 dir, float t, float side) {
  float low = min(1., t * 2.), up = max(0., t * 2. - 1.);
  if (kind == 0) return EDGE(dot(p, dir) + (t - .5) * 1.43);
  if (kind == 1) return EDGE((t < .5 ? low * 1.01 - .01 : 1. + up * .43) - length(p - dir * .70711));
  if (kind == 2) return EDGE(length(p + dir * .70711) - (t < .5 ? 1. + (1. - low) * .43 : (1. - up) * 1.01 - .01));
  return EDGE((t < .5 ? mix(.7, 1., low) : 1. + up * .43) - max(length(p - dir * .70711), length(p + dir * .70711)));
}
/** arco attorno all'angolo in fondo a dir: si traccia da un capo all'altro, poi ingrassa */
float arc_(vec2 p, vec2 dir, float t, float side) {
  vec2 v = p - dir * .70711;
  float along = atan(dir.x * v.y - dir.y * v.x, -dot(v, dir)) / (PI * .5) + .5;
  float w = mix(THICK, .52, max(0., t * 2. - 1.));
  return EDGE(w - abs(length(v) - .5)) * EDGE((t * 2.04 - .01 - along) * .78);
}
/** forme fatte di linee. count = righe per tessera: cresce con la misura, così il passo è lo stesso ovunque e le righe si incontrano */
float line_(int kind, vec2 p, vec2 dir, float t, float side, float count) {
  if (kind == 4) return max(arc_(p, dir, t, side), arc_(p, -dir, t, side));
  if (kind == 7) {
    // la croce allunga i bracci, poi li ingrassa
    vec2 q = abs(vec2(dot(p, vec2(dir.x + dir.y, dir.y - dir.x)), dot(p, vec2(dir.x - dir.y, dir.x + dir.y)))) * .70711;
    return EDGE(min(mix(THICK, .72, max(0., t * 2. - 1.)) - min(q.x, q.y), t * 1.46 - .01 - max(q.x, q.y)));
  }
  // righe: si scoprono una dopo l'altra, sempre a spessore pieno. solo tra .25 e .75 cambia il loro peso
  float w = clamp(t, .25, .75), show = min(1., t * 4.) * 1.5 - .02, fill = min(1., 4. - t * 4.) * 1.5 - .02;
#define STRIPES(v) EDGE((w * .5 - abs(fract((v) * count) - .5)) / count)
  float along, ink;
  if (kind == 6) {
    along = dot(p, vec2(dir.x + dir.y, dir.y - dir.x)) * .70711;
    ink = STRIPES(along + .5);
    along = abs(along) * 2.;
  } else {
    along = length(p - dir * .70711);
    ink = mix(STRIPES(length(p + dir * .70711)), STRIPES(along), EDGE(1. - along));
  }
  return mix(1., ink * EDGE(show - along), EDGE(fill - along));
}

void main() {
  vec2 px = gl_FragCoord.xy;
  ivec2 ij = ivec2(floor((px - u_grid.xy) / u_grid.zw));
  // i confini stanno su pixel interi: chi è a cavallo si riassegna
  ij += ivec2(greaterThanEqual(px, line(ij + 1))) - ivec2(lessThan(px, line(ij)));
  ij = clamp(ij, ivec2(0), u_cells - 1);
  vec4 a = texelFetch(u_state, ij, 0);
  vec4 b = texelFetch(u_state, ij + ivec2(u_cells.x, 0), 0);
  vec4 c = texelFetch(u_state, ij + ivec2(u_cells.x * 2, 0), 0);
  int e = int(b.y), kind = int(b.z);
  ivec2 n = ij >> e;
  vec2 lo = line(n << e), hi = line((n + 1) << e);
  vec2 p = (px - lo) / (hi - lo) - .5;
  float side = min(hi.x - lo.x, hi.y - lo.y);

  float k = ease(clamp(b.x, 0., 1.));
  float angle = (mix(a.x, a.y, k) + c.x + .5) * PI * .5;
  vec2 dir = vec2(cos(angle), sin(angle));
  // chi si apre da una tinta unita scatta e si posa, chi si chiude fa il contrario
  bool opens = a.z == 0. || a.z == 1., closes = a.w == 0. || a.w == 1.;
  float r = 1. - b.x;
  float ka = opens == closes ? k : opens ? 1. - r * r * r * r : b.x * b.x * b.x * b.x;
  // il vento solleva anche le tinte unite
  float t = mix(mix(a.z, a.w, ka), .5, smoothstep(.03, .35, abs(c.x)));

  float ink = t <= 0. ? 0. : t >= 1. ? 1. : kind < 4 ? flat_(kind, p, dir, t, side) : line_(kind, p, dir, t, side, float(1 << e));
  float accent = b.w * ink;

  // i giganti rovesciano ciò che hanno sotto
  for (int i = 0; i < ${GIANTS}; i++) {
    if (u_pose[i].y <= 0.) continue;
    ivec2 g = ivec2(u_giant[i].xy);
    vec2 from = line(g), to = line(g + int(u_giant[i].z));
    if (any(lessThan(px, from)) || any(greaterThan(px, to))) continue;
    float turn = (u_pose[i].x + .5) * PI * .5;
    vec2 look = vec2(cos(turn), sin(turn));
    float over = flat_(int(u_giant[i].w), (px - from) / (to - from) - .5, look, u_pose[i].y, to.x - from.x);
    // due bordi che combaciano si annullano per intero: niente filo tra uno e l'altro
    float same = int(u_giant[i].w) == kind ? dot(look, dir) : 0.;
    ink = same > .999 ? abs(ink - over) : same < -.999 && kind == 0 ? 1. - abs(1. - ink - over) : mix(ink, 1. - ink, over);
  }
  color = vec4(mix(ink, 1. - ink, u_flip), accent, 0., 1.);
}`
