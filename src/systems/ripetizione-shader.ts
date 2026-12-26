// il disegno delle righe: ogni punto trova la sua riga, e lì legge la parola stirata a misura.
import { LETTERS_GLSL } from '../engine/letters'

/** righe al massimo, compresa quella che entra */
export const ROWS = 56
/** parole di larghezza diversa dentro una riga */
export const WORDS = 8

export const FRAG = `${LETTERS_GLSL}
in vec2 v_uv;
uniform sampler2D u_edges;  // una riga di texture per fetta: dove comincia ogni riga di testo, 0..1
uniform sampler2D u_rows;   // 0: scorrimento, quante parole, tipo, scatto tra le fette. 1: finestra di accento, fette, lato fermo. 2: lente
uniform sampler2D u_widths; // per ogni riga, dove comincia ogni parola
uniform int u_count, u_strips, u_words;
uniform vec2 u_half;        // mezza area utile, in lati corti
uniform vec4 u_arc;         // centro, raggio interno, raggio esterno
uniform vec3 u_arcAim;      // direzione, apertura, verso
uniform bool u_polar, u_turn, u_mirror, u_down, u_masked, u_maskFlip, u_checker, u_disc;
uniform float u_fold;
uniform vec2 u_gap;         // vuoto tra una riga e l'altra: quota della riga, e massimo
uniform vec2 u_lens;        // dove allarga le lettere il mouse, e quanto lontano arriva
out vec4 color;

float unit; // un pixel, in lati corti

/** dove sta il punto rispetto alle righe */
struct Place {
  float a;    // lungo la riga, 0..1
  float c;    // attraverso le righe, 0..1
  float run;  // lunghezza della riga in lati corti
  float tall; // spessore di tutta la pila in lati corti
  float side; // 1 = lettere da raddrizzare
  int half_;  // da che parte dell'orizzonte
};

Place locate(vec2 p) {
  Place o;
  o.side = 0.;
  o.half_ = 0;
  if (u_polar) {
    vec2 d = p - u_arc.xy;
    float r = length(d);
    float turn = atan(d.y, d.x) - u_arcAim.x;
    turn -= TAU * floor(turn / TAU + .5);
    o.a = .5 - u_arcAim.z * turn / u_arcAim.y;
    o.c = (r - u_arc.z) / (u_arc.w - u_arc.z);
    if (u_arcAim.z < 0.) o.c = 1. - o.c;
    o.run = max(r, .01) * u_arcAim.y;
    o.tall = u_arc.w - u_arc.z;
  } else {
    vec2 q = p / u_half * .5 + .5;
    if (u_turn) { o.a = u_mirror ? 1. - q.y : q.y; o.c = u_mirror ? q.x : 1. - q.x; o.run = 2. * u_half.y; o.tall = 2. * u_half.x; }
    else { o.a = q.x; o.c = q.y; o.run = 2. * u_half.x; o.tall = 2. * u_half.y; }
  }
  if (u_down) { o.c = 1. - o.c; o.side = 1.; }
  if (u_fold > 0.) {
    float up = step(u_fold, o.c);
    float len = up > .5 ? 1. - u_fold : u_fold;
    o.c = abs(o.c - u_fold) / len;
    o.tall *= len;
    o.side = abs(o.side - 1. + up);
    o.half_ = 1 - int(up);
  }
  return o;
}

/** x = inchiostro, y = accento */
vec2 shade(Place o, int strip, bool flip) {
  float c = clamp(o.c, 0., .99999);
  int lo = 0, hi = u_count;
  for (int n = 0; n < 6; n++) {
    int mid = (lo + hi) >> 1;
    if (texelFetch(u_edges, ivec2(mid, strip), 0).r <= c) lo = mid; else hi = mid;
  }
  float from = texelFetch(u_edges, ivec2(lo, strip), 0).r;
  float to = texelFetch(u_edges, ivec2(lo + 1, strip), 0).r;
  vec4 row = texelFetch(u_rows, ivec2(lo, 0), 0);
  vec4 more = texelFetch(u_rows, ivec2(lo, 1), 0);

  float tall = max((to - from) * o.tall, 1e-5);
  float y = (o.c - from) * o.tall;

  // fondo della riga: il bordo con la vicina si sfuma su un pixel
  bool odd = flip != (u_checker && (strip & 1) == 1);
  float ground = float((int(row.z) & 1) == 1);
  bool under = y < tall * .5;
  int next = clamp(lo + (under ? -1 : 1), 0, u_count - 1);
  float other = float((int(texelFetch(u_rows, ivec2(next, 0), 0).z) & 1) == 1);
  // la prima e l'ultima confinano con il disco al centro degli archi
  if (under ? from <= 0. : to >= 1.) other = u_polar ? float(u_disc) : ground;
  float back = mix(other, ground, clamp((under ? y : tall - y) / unit + .5, 0., 1.));
  if (odd) back = 1. - back;
  if (row.z >= 2.) return vec2(back, 0.);

  float gap = clamp(tall * u_gap.x, .0032, u_gap.y);
  float inner = max(tall - gap, unit);
  float v = (y - gap * .5) / inner;
  float box = clamp(min(v, 1. - v) * inner / unit + .5, 0., 1.);
  if (box <= 0.) return vec2(back, 0.);
  if (o.side > .5) v = 1. - v;

  // sotto una certa altezza la lettera diventa la sua sezione: aste nette invece di grigio
  float thin = smoothstep(.02, .008, tall);
  float at = mix(v, .4, thin);

  // la lente del mouse allarga le lettere vicine
  float a = o.a;
  float away = (a - u_lens.x) / u_lens.y;
  float swell = texelFetch(u_rows, ivec2(lo, 2), 0).r * exp(-away * away);
  a = u_lens.x + (a - u_lens.x) * (1. - swell);
  float rate = 1. - swell * (1. - 2. * away * away);

  float slice = floor(clamp(v, 0., .9999) * more.z) - (more.z - 1.) * .5;
  float shift = row.x + slice * row.w;
  float x, wide;
  if (u_words > 0) {
    // parole di larghezza diversa: il giro intero vale 1
    float u = fract(a - shift);
    float w0 = 0., w1 = 1.;
    for (int k = 0; k < u_words; k++) {
      float e = texelFetch(u_widths, ivec2(k + 1, lo), 0).r;
      if (u < e || k == u_words - 1) { w1 = e; break; }
      w0 = e;
    }
    wide = max(w1 - w0, 1e-4);
    x = (u - w0) / wide;
  } else {
    float u = (more.w > .5 ? (a - 1.) * row.y : a * row.y) - shift;
    x = fract(u);
    wide = 1. / row.y;
  }
  float ratio = lineAspect();
  float space = clamp(.2 / ratio, .025, .14);
  vec2 q = vec2(x * (1. + space) - space * .5, at);
  vec2 dq = vec2((1. + space) / (wide * o.run) * rate, (1. - thin) / inner) * unit;

  // schiacciate molto, le parti sottili si ingrossano: sotto i sei pixel in video sfarfallano
  float fat = .00075 / inner * smoothstep(.05, .02, inner);
  float d = line(q) + fat;
  float reach = length(vec2(dq.x * ratio, dq.y));
  float ink;
  if (abs(d) > reach) ink = step(0., d);
  else {
    // la riga è stirata in modo diverso nei due versi: la pendenza si misura, non si indovina
    vec2 s = vec2(q.x > .5 ? -1. : 1., q.y > .5 ? -1. : 1.);
    vec2 g = vec2(line(q + vec2(dq.x * s.x, 0.)), line(q + vec2(0., dq.y * s.y))) + fat - d;
    ink = clamp(d / max(length(g), 1e-5) + .5, 0., 1.);
  }
  ink *= box;
  float mark = step(more.x, o.a) * step(o.a, more.y) * ink;
  return vec2(mix(back, 1. - back, ink), mark);
}

void main() {
  unit = 1. / min(u_size.x, u_size.y);
  vec2 p = centered(v_uv);
  vec2 out_ = abs(p) - u_half;
  if (max(out_.x, out_.y) > 0.) { color = vec4(0., 0., 0., 1.); return; }

  Place o = locate(p);
  if (u_polar && max(-o.c, o.c - 1.) * o.tall > unit * .5) {
    color = vec4(u_disc ? 1. : 0., 0., 0., 1.);
    return;
  }

  vec2 v;
  if (u_masked) {
    // la parola gigante non è disegnata: è solo il punto in cui una pila di righe cambia passo
    float inside = clamp(scene(v_uv) / unit + .5, 0., 1.);
    v = shade(o, inside > .5 ? 1 : 0, u_maskFlip && inside > .5);
    if (inside > 0. && inside < 1.) {
      vec2 w = shade(o, inside > .5 ? 0 : 1, u_maskFlip && inside <= .5);
      v = mix(w, v, abs(inside - .5) + .5);
    }
  } else v = shade(o, o.half_ + clamp(int(o.a * float(u_strips)), 0, u_strips - 1), false);
  color = vec4(v, 0., 1.);
}`
