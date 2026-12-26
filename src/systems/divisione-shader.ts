// divisione: gli shader. un rettangolo per cella, ognuno con il suo modo di guardare la parola.
import { LETTERS_GLSL } from '../engine/letters'

/** cosa si vede dentro una cella. i numeri sono gli stessi nello shader */
export const SOLID = 0
/** finestra sulla parola gigante */
export const SCENE = 1
/** la parola gigante tirata: una sua riga sola, estrusa per tutta la cella */
export const SMEAR = 2
/** la parola stirata fino a riempire la cella, in una o più copie */
export const FILL = 3
/** la parola enorme che attraversa la cella */
export const MARCH = 4
/** righe fitte di misura fissa: la cella le scopre, non le stira */
export const ROWS = 5
/** un taglio della parola su una riga, estruso: codice a barre */
export const CODE = 6
/** righe o quadretti piatti */
export const PATTERN = 7
/** la parola divisa all'infinito: ogni riga è una frazione della precedente, e tutte crescono */
export const FUGUE = 8

/** texel per cella: ritaglio, riquadro, aspetto, mappa, extra, fughe sui quattro lati */
export const TEXELS = 6

export const VERT = `
uniform sampler2D u_cells;
flat out vec4 v_clip, v_frame, v_look, v_map, v_more, v_gap;
void main() {
  v_clip = texelFetch(u_cells, ivec2(0, gl_InstanceID), 0);
  v_frame = texelFetch(u_cells, ivec2(1, gl_InstanceID), 0);
  v_look = texelFetch(u_cells, ivec2(2, gl_InstanceID), 0);
  v_map = texelFetch(u_cells, ivec2(3, gl_InstanceID), 0);
  v_more = texelFetch(u_cells, ivec2(4, gl_InstanceID), 0);
  v_gap = texelFetch(u_cells, ivec2(5, gl_InstanceID), 0);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  // tutti i pixel toccati anche solo in parte
  vec2 px = mix(floor(v_clip.xy * u_size), ceil(v_clip.zw * u_size), corner);
  gl_Position = vec4(px / u_size * 2. - 1., 0., 1.);
}`

export const FRAG = `${LETTERS_GLSL}
uniform float u_base;
flat in vec4 v_clip, v_frame, v_look, v_map, v_more, v_gap;
out vec4 color;

/** quanta parte del pixel sta nel rettangolo: la somma tra celle vicine fa sempre 1 */
float covered(vec2 px, vec2 lo, vec2 hi) {
  vec2 o = clamp(min(px + .5, hi) - max(px - .5, lo), 0., 1.);
  return o.x * o.y;
}
/** bordo di un pixel. il limite serve dove il campo salta da una copia all'altra */
float edge(float d, float most) { return clamp(d / clamp(fwidth(d), 1e-6, most) + .5, 0., 1.); }

/**
 * line() con il riquadro ritagliato qui: lì dentro il compilatore fonde prodotto e differenza e lascia un resto
 * minuscolo, che basta a far sembrare "fuori" tutto il riquadro
 */
float word(vec2 q) {
  float d = line(clamp(q, 0., 1.));
  vec2 o = abs(q - .5) - .5;
  return max(o.x, o.y) > 1e-4 ? min(d, 0.) - length(max(o, 0.) * vec2(lineAspect(), 1.)) : d;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  float unit = min(u_size.x, u_size.y);
  int kind = int(v_look.x + .5);
  vec2 mid = (v_frame.xy + v_frame.zw) * .5;
  vec2 size = (v_frame.zw - v_frame.xy) * u_size / unit;
  vec2 from = px / u_size - mid; // dal centro della cella, in frazioni di fotogramma
  vec2 p = from * u_size / unit; // lo stesso in lati corti
  float c = 1.;

  if (kind == ${SCENE}) {
    c = edge(scene(v_map.xy + from * v_map.zw), 2. * max(v_map.z, v_map.w) / unit);
  } else if (kind == ${SMEAR}) {
    vec2 at = v_map.xy + from * v_map.zw;
    // il taglio è un po' inclinato: sul bordo piatto di una lettera la barra si apre da un lato, non di colpo
    if (v_more.y > .5) at.x = v_more.x + .3 * (at.y - v_map.y); else at.y = v_more.x + .3 * (at.x - v_map.x);
    c = edge(scene(at), 2. * max(v_map.z, v_map.w) / unit);
  } else if (kind == ${PATTERN}) {
    // distanze esatte: qui non serve stimare niente
    vec2 f = fract(p / v_map.x + v_more.xy) - .5;
    float d = v_more.z < .5 ? v_map.y * .5 - abs(f.x) : v_more.z < 1.5 ? v_map.y * .5 - abs(f.y) : v_map.y * .5 - max(abs(f.x), abs(f.y));
    c = clamp(d * v_map.x * unit + .5, 0., 1.);
  } else if (kind != ${SOLID}) {
    // si legge sempre in orizzontale: le celle girate ruotano prima
    float turn = v_more.w;
    if (turn != 0.) {
      p = vec2(p.y, -p.x) * turn;
      size = size.yx;
    }
    float ratio = lineAspect();
    if (kind == ${FILL}) {
      // sotto una certa misura non si comprime più, si ritaglia: le aste restano visibili
      vec2 n = v_map.xy;
      vec2 full = max(size, vec2(.03 * ratio, .05) * n) * v_more.xy;
      vec2 q = (p / full + .5) * n;
      // tra le copie c'è aria; una copia sola invece sborda appena, così le lettere toccano davvero il bordo
      q = (fract(q) - .5) * mix(vec2(.985), 1. / (1. - vec2(.25 / ratio, .12)), step(1.5, n)) + .5;
      c = edge(word(q), (ratio * n.x / abs(full.x) + n.y / abs(full.y)) / unit);
    } else if (kind == ${MARCH}) {
      float tall = max(size.y, .05) * v_map.x;
      float x = p.x / (tall * ratio * v_map.y) + v_more.x;
      float w = 1. + .3 / ratio;
      c = edge(word(vec2(fract(x) * w, p.y / tall + .5 + v_map.z)), 2. * max(1., 1. / v_map.y) / (tall * unit));
    } else if (kind == ${ROWS}) {
      float y = p.y / v_map.x + v_more.y;
      float row = floor(y);
      float x = p.x / (v_map.x * ratio * v_map.y) + row * v_map.z + v_more.x * (mod(row, 2.) * 2. - 1.);
      vec2 q = vec2(fract(x) * (1. + .4 / ratio), (fract(y) - .5) * 1.14 + .5);
      c = edge(word(q), 2.2 * max(1., 1. / v_map.y) / (v_map.x * unit));
    } else if (kind == ${FUGUE}) {
      float t = p.y / size.y + .5;
      t = v_more.y > 0. ? t : 1. - t;
      // righe troppo sottili per essere lettere: restano una fascia piena
      float least = min(.05 / size.y, .5);
      float y = log(max(t, 1e-4)) / log(v_map.x) - v_more.x;
      float row = floor(y);
      float top = pow(v_map.x, row + v_more.x), tall = top * (1. - v_map.x);
      float full = max(size.x, .03 * ratio);
      float q = (t - top) / tall + 1.;
      c = edge(word(vec2(p.x / full * .985 + .5, (q - .5) * 1.1 + .5)), (ratio / full + 1.1 / (tall * size.y)) / unit);
      c = mix(1., c, clamp((t - least) * size.y * unit + .5, 0., 1.));
    } else {
      float n = v_map.x;
      float full = max(size.x, .035 * ratio * n);
      float x = fract((p.x / full + .5) * n + v_more.x) * (1. + .3 / ratio);
      c = edge(word(vec2(x, v_more.y + .3 * (x - .5))), 1.1 * ratio * n / (full * unit));
    }
  }
  c = v_look.y > .5 ? 1. - c : c;

  vec2 lo = v_clip.xy * u_size, hi = v_clip.zw * u_size;
  float all = covered(px, lo, hi);
  // la fuga: il bordo della cella prende il colore di base
  float inner = min(covered(px, lo + v_gap.xy * unit, hi - v_gap.zw * unit) / max(all, 1e-4), 1.);
  vec2 paint = mix(vec2(u_base, 0.), c * vec2(1. - v_look.z, v_look.z), inner);
  color = vec4(paint, v_look.w * step(.001, inner), 1.) * all;
}`
