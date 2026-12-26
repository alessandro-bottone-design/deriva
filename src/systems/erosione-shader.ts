// erosione, glsl: la parola impressa in un campo proprio, la sua mappa per colonne, i pezzi di materia.
import { LETTERS_GLSL } from '../engine/letters'

/**
 * spazio della materia, comune a tutti i file di erosione: t = di traverso, s = contro la caduta, in lati corti.
 * "giù" è verso s = 0, qualunque sia il lato del fotogramma in cui si cade.
 */
const FALL = `
uniform vec2 u_span; // misura del fotogramma in t e s
uniform int u_fall; // 0 in basso, 1 verso destra, 2 verso sinistra
vec2 toFrame(vec2 q) {
  q /= u_span;
  return u_fall == 0 ? q : u_fall == 1 ? vec2(1. - q.y, q.x) : vec2(q.y, q.x);
}`

/** scrive la parola in una fascia dell'atlante, già al suo posto nello spazio della materia */
export const PRESS = `${LETTERS_GLSL}${FALL}
uniform vec4 u_place; // riquadro della parola: t0 t1 s0 s1
uniform float u_row; // 1 = la parola su una riga sola
uniform float u_slot, u_slots;
out vec4 color;
void main() {
  float high = u_size.y / u_slots;
  float y = gl_FragCoord.y - u_slot * high;
  if (y < 0. || y > high) discard;
  vec2 at = vec2(gl_FragCoord.x / u_size.x, y / high) * u_span;
  vec2 q = (at - u_place.xz) / (u_place.yw - u_place.xz);
  float d = u_row > .5 ? line(q) * (u_place.w - u_place.z) : scene(toFrame(q * u_span));
  color = vec4(d, 0., 0., 1.);
}`

const FIELD = `
uniform sampler2D u_field; // atlante: una parola per fascia
uniform float u_slots;
uniform vec2 u_extent; // misura di una fascia in t e s
float field(vec2 p, float slot) {
  // mezzo texel di guardia: il filtro non deve leggere la parola accanto
  float guard = .5 * u_slots / float(textureSize(u_field, 0).y);
  vec2 q = p / u_extent;
  return textureLod(u_field, vec2(q.x, (clamp(q.y, guard, 1. - guard) + slot) / u_slots), 0.).r;
}`

/** quanto inchiostro c'è in ogni colonna, riga per riga: è ciò che la simulazione sa delle lettere */
export const SURVEY = `${FIELD}
uniform sampler2D u_lanes;
uniform float u_slot;
out vec4 color;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy);
  vec2 lane = texelFetch(u_lanes, ivec2(i.x, 0), 0).rg;
  float s = (float(i.y) + .5) / u_size.y * u_extent.y;
  float sum = 0.;
  for (int k = 0; k < 16; k++) sum += step(0., field(vec2(mix(lane.x, lane.y, (float(k) + .5) / 16.), s), u_slot));
  color = vec4(sum / 16., 0., 0., 1.);
}`

/** ogni pezzo è un rettangolo: quattro texel nella tabella, sei vertici */
export const PIECE_VERT = `${FALL}
uniform sampler2D u_pieces;
flat out vec4 v_place, v_source, v_look, v_dig;
out vec2 v_at;
void main() {
  int id = gl_VertexID / 6, corner = int[6](0, 1, 2, 2, 1, 3)[gl_VertexID % 6];
  ivec2 at = ivec2(id % 256 * 4, id / 256);
  v_place = texelFetch(u_pieces, at, 0);
  v_source = texelFetch(u_pieces, at + ivec2(1, 0), 0);
  v_look = texelFetch(u_pieces, at + ivec2(2, 0), 0);
  v_dig = texelFetch(u_pieces, at + ivec2(3, 0), 0);
  // un po' più alto del necessario: il bordo sfumato e lo scavo del mouse si decidono pixel per pixel
  float slack = 2. * u_span.x / u_size.x + v_dig.y;
  v_at = vec2(corner % 2 == 0 ? v_place.x : v_place.y, corner / 2 == 0 ? v_place.z - slack : v_place.w + slack);
  gl_Position = vec4(toFrame(v_at) * 2. - 1., 0., 1.);
}`

export const PIECE_FRAG = `${FIELD}
uniform float u_px; // un pixel, in lati corti
uniform float u_floor;
flat in vec4 v_place; // t0 t1, fondo della colata, cima
flat in vec4 v_source; // sorgente: fondo e cima, riga che si stira, fascia dell'atlante
flat in vec4 v_look; // schiacciamento, quanto è pieno, accento, pixel
flat in vec4 v_dig; // centro e mezza apertura dello scavo, raggio, modo: 1 = nasconde ciò che è sotto terra, 2 = in negativo
#define v_mode v_dig.w
in vec2 v_at;
out vec4 color;

/** copertura con il bordo di un pixel, anche dove il campo è stirato */
float ink(float t, float s, float slot, float slope, float fill) {
  const float e = 1. / 1080.;
  float d = field(vec2(t, s), slot);
  vec2 g = vec2(field(vec2(t + e, s), slot) - d, (field(vec2(t, s + e), slot) - d) * slope) / e;
  return clamp(((v_mode == 2. ? -d : d) + fill) / (u_px * max(length(g), .3)) + .5, 0., 1.);
}

void main() {
  float s = v_at.y, slope = 1.;
  // lo scavo: la materia si fa da parte e si stringe ai due lati del buco
  float away = abs(s - v_dig.x), hole = v_dig.y, reach = v_dig.z;
  float open = 1.;
  if (hole > 0. && away < reach) {
    open = clamp((away - hole) / u_px + .5, 0., 1.);
    slope = reach / (reach - hole);
    s = v_dig.x + sign(s - v_dig.x) * max(away - hole, 0.) * slope;
  }
  float px = u_px * slope;
  float low = v_place.z, top = v_place.w, a = v_source.x, b = v_source.y, foot = v_source.z, slot = v_source.w;
  float squash = v_look.x;
  // mezzo pixel in fuori: due pezzi che si toccano non lasciano la fessura
  float edge = clamp((top - s) / px + 1., 0., 1.) * clamp((s - low) / px + 1., 0., 1.);
  if (v_mode == 1.) edge *= step(u_floor, s);
  if (edge <= 0.) discard;

  float body = top - (b - a) * squash;
  float c = 0.;
  if (s > body - px) c = ink(v_at.x, clamp(b - (top - s) / squash, a, b), slot, slope / squash, v_look.y);
  // sotto il piede la riga di taglio si stira fino al fondo della colata
  if (s < body + (foot - a) * squash) c = max(c, ink(v_at.x, foot, slot, 0., v_look.y));
  c *= edge * open;
  color = vec4(c, c * v_look.z, c * v_look.w, 1.);
}`
