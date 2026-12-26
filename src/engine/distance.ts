// da un disegno su canvas 2d a un campo di distanze: positivo dentro, negativo fuori.
import type { Gl, Pair, Target } from './gl'

/** lavoro spezzato in pezzi brevi: uno per fotogramma non si nota, tutti insieme servono all'avvio */
export type Jobs = (() => void)[]

export type Paint = (ctx: CanvasRenderingContext2D) => void

// il disegno è FINE volte più grande del campo, e si fa a strisce per non fermare il fotogramma
export const FINE = 3
const STRIP_AREA = 300_000 // texel del campo: circa 3 ms

// il contorno dentro ogni texel, ricavato dalla copertura: due estremi rispetto al centro del texel
const EDGE = `
uniform sampler2D u_ink;
out vec4 o;
float ink(ivec2 p) { return texelFetch(u_ink, clamp(p, ivec2(0), ivec2(u_size) - 1), 0).r; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float a = ink(p);
  float l = ink(p + ivec2(-1, 0)), r = ink(p + ivec2(1, 0)), d = ink(p + ivec2(0, -1)), u = ink(p + ivec2(0, 1));
  // un bordo che cade esatto tra due texel non lascia mezzi toni: lo segna il texel pieno
  bool crisp = a > .998 && min(min(l, r), min(d, u)) < .002;
  bool soft = a > .002 && a < .998;
  if (!crisp && !soft) { o = vec4(999.); return; }
  float ld = ink(p + ivec2(-1, -1)), rd = ink(p + ivec2(1, -1)), lu = ink(p + ivec2(-1, 1)), ru = ink(p + ivec2(1, 1));
  vec2 n = vec2(ru + rd - lu - ld + 1.4142 * (r - l), ru + lu - rd - ld + 1.4142 * (u - d));
  if (dot(n, n) < 1e-8) n = vec2(0., 1.);
  n = normalize(n);
  // distanza del centro dal bordo che lascia proprio quell'area coperta nel quadrato
  vec2 m = abs(n);
  if (m.y > m.x) m = m.yx;
  float k = .5 * m.y / m.x, s;
  if (a < k) s = sqrt(2. * m.x * m.y * a) - .5 * (m.x + m.y);
  else if (a < 1. - k) s = (a - .5) * m.x;
  else s = .5 * (m.x + m.y) - sqrt(2. * m.x * m.y * (1. - a));
  vec2 c = -n * s, t = vec2(-n.y, n.x);
  // la corda si ferma ai lati del texel
  vec2 inv = 1. / (abs(t) + 1e-6);
  vec2 lo = (-.5 - c * sign(t)) * inv, hi = (.5 - c * sign(t)) * inv;
  float from = clamp(max(lo.x, lo.y), -1.5, 0.), to = clamp(min(hi.x, hi.y), 0., 1.5);
  o = vec4(c + t * from, c + t * to);
}`

// chrome spezza le curve in segmenti con l'errore di una frazione di pixel: disegnando in grande e
// riducendo, le sfaccettature spariscono
const SHRINK = `
uniform sampler2D u_tile;
uniform int u_row; // prima riga del bersaglio coperta dalla striscia
out vec4 o;
void main() {
  ivec2 p = (ivec2(gl_FragCoord.xy) - ivec2(0, u_row)) * ${FINE};
  float s = 0.;
  for (int y = 0; y < ${FINE}; y++) for (int x = 0; x < ${FINE}; x++) s += texelFetch(u_tile, p + ivec2(x, y), 0).r;
  o = vec4(s / ${FINE * FINE}.);
}`

const SEGMENT = `
uniform sampler2D u_edge;
/** distanza dal pezzo di contorno contenuto nel texel p + o */
float reach(ivec2 p, ivec2 o) {
  vec4 e = texelFetch(u_edge, p + o, 0);
  if (e.x > 900.) return 1e5;
  vec2 a = vec2(o) + e.xy, b = e.zw - e.xy;
  return length(a + b * clamp(-dot(a, b) / max(dot(b, b), 1e-9), 0., 1.));
}
bool within(ivec2 p) { return all(greaterThanEqual(p, ivec2(0))) && all(lessThan(p, ivec2(u_size))); }`

// jump flooding: ogni texel tiene lo scarto intero verso il contorno più vicino (esatto anche a 16 bit fino a 2048)
const FLOOD = `${SEGMENT}
uniform sampler2D u_near;
uniform int u_step; // 0 = semina
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (u_step == 0) { o = vec4(vec2(texelFetch(u_edge, p, 0).x > 900. ? 9999. : 0.), 0., 1.); return; }
  float best = 1e5;
  vec2 near = vec2(9999.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = ivec2(x, y) * u_step;
    if (!within(p + q)) continue;
    vec2 s = texelFetch(u_near, p + q, 0).xy;
    if (s.x > 9000.) continue;
    ivec2 to = q + ivec2(s);
    float d = reach(p, to);
    if (d < best) { best = d; near = vec2(to); }
  }
  o = vec4(near, 0., 1.);
}`

// il valore si divide in due mezzi float da sommare: a 16 bit soli le curve di livello lontane dalle
// lettere tremano, e le texture a 32 bit non si possono disegnare ovunque
const RESOLVE = `${SEGMENT}
uniform sampler2D u_ink;
uniform sampler2D u_near;
uniform float u_unit;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 s = texelFetch(u_near, p, 0).xy;
  float d = 1e4;
  if (s.x < 9000.) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 to = ivec2(s) + ivec2(x, y);
    if (within(p + to)) d = min(d, reach(p, to));
  }
  if (texelFetch(u_ink, p, 0).r < .5) d = -d;
  d /= u_unit;
  float hi = unpackHalf2x16(packHalf2x16(vec2(d, 0.))).x;
  o = vec4(hi, d - hi, 0., 1.);
}`

let board: CanvasRenderingContext2D | null = null

/** il canvas su cui si misura e si disegna: uno solo, in memoria normale per avere bordi sfumati precisi */
export function sketch(width?: number, height?: number): CanvasRenderingContext2D {
  board ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true, alpha: false })!
  if (width && height) {
    // riassegnare le misure azzera anche trasformazioni e font
    board.canvas.width = width
    board.canvas.height = height
  }
  return board
}

/**
 * prepara il campo di un disegno bianco su nero, in coordinate di texel con y verso il basso.
 * `paint` è chiamata più volte, una per striscia: deve partire dalla trasformazione che trova. `unit` = quanti texel vale una distanza di 1.
 * la texture va letta sommando r e g.
 */
export function distanceField(gl: Gl, width: number, height: number, unit: number, paint: Paint): { field: Target; jobs: Jobs } {
  const field = gl.target(width, height, { bits: 16, channels: 2 })
  const work = gl.scope()
  gl.onDispose(() => work.dispose())

  const jobs: Jobs = []
  const strip = Math.ceil(STRIP_AREA / width)
  let ink: Target
  let tile: Target
  let edge: Target
  for (let top = 0; top < height; top += strip)
    jobs.push(() => {
      const g = gl.raw
      const ctx = sketch(width * FINE, strip * FINE)
      ctx.fillStyle = '#fff'
      ctx.setTransform(FINE, 0, 0, FINE, 0, -top * FINE)
      paint(ctx)
      ink ??= work.target(width, height, { bits: 16, channels: 1, filter: 'nearest' })
      tile ??= work.target(width * FINE, strip * FINE, { channels: 1, filter: 'nearest' })
      g.activeTexture(g.TEXTURE0)
      g.bindTexture(g.TEXTURE_2D, tile.texture)
      g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true)
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RED, g.UNSIGNED_BYTE, ctx.canvas)
      g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
      // nella texture y va verso l'alto; l'ultima striscia può uscire dal fondo
      const row = height - top - strip
      g.enable(g.SCISSOR_TEST)
      g.scissor(0, Math.max(0, row), width, strip + Math.min(0, row))
      gl.pass(gl.program(SHRINK), ink, { u_tile: tile, u_row: row })
      g.disable(g.SCISSOR_TEST)
    })

  const steps = [0]
  for (let s = 2 ** Math.ceil(Math.log2(Math.max(width, height)) - 1); s >= 1; s /= 2) steps.push(s)
  // un ultimo giro stretto corregge i pochi errori del metodo
  steps.push(1)
  jobs.push(() => {
    edge = work.target(width, height, { bits: 16, filter: 'nearest' })
    gl.pass(gl.program(EDGE), edge, { u_ink: ink })
  })
  let pair: Pair | undefined
  const near = () => (pair ??= work.pair(width, height, { bits: 16, channels: 2, filter: 'nearest' }))
  for (let i = 0; i < steps.length; i += 3)
    jobs.push(() => {
      for (const s of steps.slice(i, i + 3)) gl.pass(gl.program(FLOOD), near(), { u_edge: edge, u_near: near(), u_step: s })
    })
  jobs.push(() => {
    gl.pass(gl.program(RESOLVE), field, { u_ink: ink, u_edge: edge, u_near: near(), u_unit: unit })
    work.dispose()
  })
  return { field, jobs }
}
