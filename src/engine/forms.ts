// senza parole: composizioni di poche forme grandi, e "righe" di moduli che sembrano scrittura illeggibile.
// sono formule, non disegni: si ricalcolano a ogni passo e restano sempre in lento movimento.
import type { Gl, Target } from './gl'

const MAX = 24

const FRAG = `
uniform vec4 u_a[${MAX}]; // tipo, operazione, centro
uniform vec4 u_b[${MAX}]; // misure, angolo, extra
uniform int u_count;
uniform vec4 u_map; // origine in texel, scala
out vec4 o;
float box(vec2 p, vec2 h) {
  vec2 q = h - abs(p);
  float m = min(q.x, q.y);
  return m > 0. ? m : -length(max(-q, 0.));
}
float shape(int kind, vec2 p, vec4 b) {
  if (kind == 0) return box(p, b.xy);
  float r = length(p);
  if (kind == 1) return b.x - r;
  if (kind == 2) return b.y - abs(r - b.x);
  if (kind == 3) {
    // arco con le punte tagliate dritte; extra = mezza apertura
    p.x = abs(p.x);
    vec2 n = vec2(sin(b.w), cos(b.w));
    float side = n.x * p.y - n.y * p.x;
    float along = dot(p, n);
    if (side >= 0. || b.w > 3.13) return min(b.y - abs(r - b.x), b.w > 3.13 ? 1e3 : along > 0. ? side : r);
    return -length(vec2(side, max(abs(along - b.x) - b.y, 0.)));
  }
  if (kind == 4) return p.y >= 0. ? min(b.x - r, p.y) : -length(vec2(max(abs(p.x) - b.x, 0.), p.y));
  if (kind == 5) {
    if (p.x >= 0. && p.y >= 0.) return min(b.x - r, min(p.x, p.y));
    return -length(p - (p.x < 0. ? vec2(0., clamp(p.y, 0., b.x)) : vec2(clamp(p.x, 0., b.x), 0.)));
  }
  if (kind == 6) {
    // gradini: extra = quanti
    float d = -1e3, n = floor(b.w + .5);
    for (float i = 0.; i < n; i++) {
      float top = (i + 1.) / n;
      // ogni gradone arriva fino in fondo a destra: niente fessure tra uno e l'altro
      d = max(d, box(p - vec2(b.x * (i / n), b.y * (top - 1.)), abs(b.xy) * vec2(1. - i / n, top)));
    }
    return d;
  }
  // barre: extra = quante, metà piene e metà vuote
  float n = floor(b.w + .5), pitch = 2. * b.x / (n - .5);
  float i = clamp(floor((p.x + b.x) / pitch), 0., n - 1.);
  float d = -1e3;
  for (float j = -1.; j <= 1.; j++) {
    float k = clamp(i + j, 0., n - 1.);
    d = max(d, box(p - vec2(-b.x + pitch * (k + .25), 0.), vec2(pitch * .25, b.y)));
  }
  return d;
}
void main() {
  vec2 p = (gl_FragCoord.xy - u_map.xy) * u_map.z;
  float d = -1e3;
  for (int i = 0; i < u_count; i++) {
    vec4 a = u_a[i], b = u_b[i];
    float s = shape(int(a.x), (p - a.zw) * rot(b.z), b);
    d = a.y < .5 ? max(d, s) : a.y < 1.5 ? min(d, -s) : max(min(d, -s), min(-d, s));
  }
  float hi = unpackHalf2x16(packHalf2x16(vec2(d, 0.))).x;
  o = vec4(hi, d - hi, 0., 1.);
}`

const RECT = 0, DISC = 1, RING = 2, ARC = 3, HALF = 4, QUARTER = 5, STAIRS = 6, BARS = 7
const ADD = 0, SUB = 1, XOR = 2

interface Shape {
  kind: number
  op: number
  /** centro x y, misure a b, angolo, extra */
  at: number[]
  /** quanto oscilla ciascun valore */
  sway: number[]
  /** radianti al secondo, e fase */
  pace: number
  phase: number
  spin: number
}

export interface Forms {
  shapes: Shape[]
  /** larghezza / altezza, solo per le righe di moduli */
  ratio: number
}

type Random = () => number

/** aiuti per comporre: ogni forma nasce già con un suo respiro lento */
function pen(random: Random) {
  const shapes: Shape[] = []
  const span = (a: number, b: number) => a + (b - a) * random()
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]
  const put = (kind: number, op: number, at: number[], sway: number[] = [], spin = 0) => {
    shapes.push({ kind, op, at: [...at, 0, 0].slice(0, 6), sway, pace: span(0.16, 0.34), phase: span(0, 6.28), spin })
  }
  return { shapes, span, pick, put }
}

const Q = Math.PI / 2

/**
 * una composizione per il fotogramma intero. coordinate centrate, lato corto = 1, y verso l'alto.
 * `turn` scorre gli schemi uno dopo l'altro: due composizioni vicine non si somigliano mai
 */
export function composeForms(random: Random, aspect: number, turn: number): Forms {
  const { shapes, span, pick, put } = pen(random)
  const w = Math.max(1, aspect) / 2
  const h = Math.max(1, 1 / aspect) / 2
  const sx = pick([-1, 1])
  const sy = pick([-1, 1])
  const long = Math.max(w, h)
  const tallFrame = h > w

  const scenes = [
    // disco enorme, rovesciato dove incontra una fascia
    () => {
      const r = span(0.44, 0.62)
      const x = sx * (w - r * span(0.7, 1))
      const y = sy * (h - r * span(0.75, 1.05))
      put(DISC, ADD, [x, y, r], [0.02, 0.03, 0.03])
      if (tallFrame) put(RECT, XOR, [0, y - sy * r * span(0.2, 0.7), w * 1.3, span(0.12, 0.3)], [0, 0.08, 0, 0.03])
      else put(RECT, XOR, [x - sx * r * span(0.2, 0.7), 0, span(0.12, 0.3), h * 1.3], [0.08, 0, 0.03])
      const s = span(0.14, 0.24)
      put(BARS, ADD, [-sx * (w - s - 0.07), -sy * (h - s - 0.07), s, s, pick([0, Q]), pick([4, 6, 8])], [0, 0, 0, 0.02])
    },
    // anelli che escono da un angolo
    () => {
      const x = sx * w * span(0.55, 1)
      const y = sy * h * span(0.5, 0.95)
      const step = span(0.17, 0.26)
      const n = Math.ceil((long * 1.5) / step / 1.6)
      put(DISC, ADD, [x, y, step * 0.6], [0.02, 0.02, 0.03])
      for (let i = 1; i <= Math.min(n, 5); i++) put(RING, ADD, [x, y, step * (i * 1.55), step * span(0.2, 0.42)], [0.02, 0.02, 0.025, 0.02])
      const b = span(0.16, 0.26)
      put(RECT, XOR, [-sx * (w - b), -sy * (h - b * 1.4), b, b * 1.4], [0, 0.03, 0.02, 0.05])
    },
    // colonne di larghezze molto diverse, appese o in piedi
    () => {
      const n = Math.floor(span(4, 7))
      const widths = Array.from({ length: n }, () => 2 ** span(0, 3.4))
      const gap = 0.045
      const unit = (2 * w - 0.12 - gap * (n - 1)) / widths.reduce((a, b) => a + b, 0)
      let x = -w + 0.06
      for (const size of widths) {
        const bw = (size * unit) / 2
        const len = h * span(0.3, 0.95)
        put(RECT, ADD, [x + bw, pick([-1, 1]) * (h - len + 0.05), bw, len], [0, 0, 0, 0.12])
        x += bw * 2 + gap
      }
      put(DISC, XOR, [sx * w * span(0, 0.4), sy * h * span(0, 0.45), span(0.24, 0.38)], [0.06, 0.1, 0.02])
    },
    // scalinata gigante e disco
    () => {
      const steps = pick([3, 4, 5, 6])
      put(STAIRS, ADD, [0, -sy * h * span(0.25, 0.4), w * 1.02 * sx, h * span(0.6, 0.75) * sy, 0, steps], [0, 0.04, 0, 0.04])
      const r = span(0.16, 0.27)
      put(DISC, XOR, [-sx * (w - r - 0.08), sy * (h - r - 0.08) * span(0.5, 1), r], [0.03, 0.08, 0.02])
    },
    // orizzonte: mezzo disco che sorge o tramonta, tagliato da fasce sempre più spesse
    () => {
      const r = tallFrame ? w * span(0.8, 1.25) : h * span(1.25, 1.7)
      const up = pick([-1, 1])
      const x = sx * Math.max(0, w - r) * 0.8
      const y = -up * h * span(tallFrame ? 0.55 : 0.85, 0.98)
      put(HALF, ADD, [x, y, r, 0, up > 0 ? 0 : 2 * Q], [0.02, 0.03, 0.03])
      if (random() < 0.45) put(BARS, SUB, [x, y + up * r * 0.16, r * 1.02, r * span(0.1, 0.16), 0, pick([5, 7, 9])], [0.03, 0, 0, 0.03])
      else for (let i = 0; i < 4; i++) put(RECT, SUB, [x, y + up * r * (0.12 + i * 0.19), r * 1.1, r * (0.062 - i * 0.013)], [0, 0.012, 0, 0.012])
      const free = 2 * h - (h + up * y + r) - 0.12
      const rows = pick([2, 3, 4])
      for (let i = 0; i < rows && free > 0.2; i++) {
        const half = (free / rows / 2) * span(0.25, 0.9)
        const len = w * span(0.35, 1.05)
        put(RECT, ADD, [pick([-1, 1]) * (w - len), up * (h - 0.06 - ((i + 0.5) * free) / rows), len, half], [0, 0, 0.12, 0.01])
      }
    },
    // archi annidati che ruotano ognuno per conto suo
    () => {
      const cy = tallFrame ? sy * span(0, h - 0.5) : 0
      const cx = tallFrame ? 0 : sx * span(0, w - 0.5)
      let r = span(0.5, 0.6)
      put(DISC, ADD, [cx, cy, span(0.05, 0.11)], [0, 0, 0.02])
      while (r > 0.22) {
        const t = span(0.03, 0.075)
        put(ARC, ADD, [cx, cy, r - t, t, span(0, 6.28), span(1, 2.5)], [0, 0, 0, 0, 0, 0.3], pick([-1, 1]) * span(0.05, 0.14))
        r -= t * 2 + span(0.03, 0.05)
      }
      const b = span(0.13, 0.2)
      if (tallFrame) put(RECT, XOR, [0, -Math.sign(cy || 1) * (h - b), w * 1.1, b], [0, 0, 0, 0.06])
      else put(RECT, XOR, [-Math.sign(cx || 1) * (w - b), 0, b, h * 1.1], [0, 0, 0.06])
    },
    // pochi moduli enormi su griglia
    () => {
      const cols = tallFrame ? 2 : pick([3, 4])
      const cell = (2 * w) / cols
      const rows = Math.ceil((2 * h) / cell)
      const oy = -h + (2 * h - rows * cell) / 2
      const r = cell / 2
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const x = -w + (i + 0.5) * cell
          const y = oy + (j + 0.5) * cell
          const turn = Math.floor(span(0, 4)) * Q
          const kind = random()
          if (kind < 0.34) {
            // il quarto di disco occupa tutta la cella, con lo spigolo in un angolo
            const c = Math.cos(turn), s = Math.sin(turn)
            put(QUARTER, ADD, [x - r * (c - s), y - r * (s + c), cell * 0.985, 0, turn], [0, 0, 0.03])
          } else if (kind < 0.55) put(HALF, ADD, [x + Math.sin(turn) * r * 0.5, y - Math.cos(turn) * r * 0.5, r * 0.97, 0, turn], [0, 0, 0.03])
          else if (kind < 0.7) put(RING, ADD, [x, y, r * 0.66, r * 0.3], [0, 0, 0.02, 0.04])
          else if (kind < 0.86) put(RECT, ADD, [x, y, r * 1.002, r * 1.002])
        }
      // mai vuoto, mai tutto uguale: un disco piccolo rompe il passo
      put(DISC, XOR, [sx * w * 0.5, sy * h * 0.5, cell * span(0.16, 0.3)], [0.1, 0.16, 0.02])
    },
    // due blocchi che si scavano a vicenda
    () => {
      const cut = span(-0.25, 0.25)
      if (tallFrame) put(RECT, ADD, [0, sy * h * (0.5 + cut * 0.5), w * 1.1, h * (0.5 - cut * 0.5) + 0.05], [0, 0.04])
      else put(RECT, ADD, [sx * w * (0.5 + cut * 0.5), 0, w * (0.5 - cut * 0.5) + 0.05, h * 1.1], [0.04])
      const edge = cut * long * (tallFrame ? sy : sx)
      const r = span(0.3, 0.43)
      put(DISC, XOR, tallFrame ? [sx * span(0, 0.1), edge, r] : [edge, sy * span(0, 0.1), r], [0.05, 0.05, 0.03])
      // un secondo disco scava il primo, sempre fuori centro
      const r2 = r * span(0.3, 0.62)
      const off = (r - r2) * 0.85
      const a = span(0, 6.28)
      const at = [(tallFrame ? sx * 0.05 : edge) + Math.cos(a) * off, (tallFrame ? edge : sy * 0.05) + Math.sin(a) * off, r2]
      if (random() < 0.7) put(DISC, XOR, at, [0.05, 0.05, 0.02])
      const s = span(0.1, 0.17)
      put(BARS, XOR, [-sx * (w - s - 0.08), -sy * (h - s - 0.08), s, s, pick([0, Q]), pick([4, 5, 7])], [0, 0, 0, 0.02])
    },
    // traverse in diagonale, una enorme e le altre sempre più sottili
    () => {
      const angle = sx * pick([Q / 2, Q / 3, (Q * 2) / 3])
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      let at = -long * 0.75
      let half = span(0.2, 0.3)
      while (at < long * 0.95 && half > 0.012) {
        at += half
        put(RECT, ADD, [-s * at * sy, c * at * sy, 3, half, angle], [0.03, 0.03, 0, half * 0.25])
        at += half + span(0.05, 0.1)
        half *= span(0.5, 0.72)
      }
      put(DISC, XOR, [sx * w * span(0, 0.3), -sy * h * span(0, 0.4), span(0.24, 0.36)], [0.08, 0.1, 0.02])
    },
    // blocchi: il campo diviso poche volte, con tagli molto sbilanciati
    () => {
      const gap = 0.022
      const cells: number[][] = [[-w + 0.05, w - 0.05, -h + 0.05, h - 0.05]]
      for (let i = 0; i < 7; i++) {
        const area = (q: number[]) => (q[1] - q[0]) * (q[3] - q[2])
        const at = cells.indexOf(cells.reduce((a, b) => (area(b) > area(a) ? b : a)))
        const [x0, x1, y0, y1] = cells.splice(at, 1)[0]
        const k = pick([0.22, 0.3, 0.7, 0.78])
        const tall = y1 - y0 > x1 - x0
        const m = tall ? y0 + (y1 - y0) * k : x0 + (x1 - x0) * k
        if (tall) cells.push([x0, x1, y0, m - gap], [x0, x1, m + gap, y1])
        else cells.push([x0, m - gap, y0, y1], [m + gap, x1, y0, y1])
      }
      for (const [i, [x0, x1, y0, y1]] of cells.entries()) {
        const at = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2]
        const kind = (i + Math.floor(random() * 2)) % 5
        if (kind === 0 || Math.min(at[2], at[3]) < (kind === 1 ? 0.14 : 0.03)) put(RECT, ADD, at)
        else if (kind === 1) put(DISC, ADD, [at[0], at[1], Math.min(at[2], at[3])], [0, 0, 0.02])
        else if (kind === 2) put(BARS, ADD, [...at, 0, Math.max(2, Math.round(at[2] * 14))], [0, 0, 0, 0.04])
        else if (kind === 3) put(RECT, ADD, at, [0, 0, 0, at[3] * 0.4])
      }
    },
    // mezzi dischi impilati e sfalsati, come un'onda squadrata
    () => {
      const across = tallFrame ? w : h
      const r = across * span(0.75, 1)
      const n = Math.ceil((2 * long) / r)
      const start = -long + (2 * long - n * r) / 2
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1
        const along = start + i * r
        const lateral = side * across * span(0.1, 0.35)
        put(HALF, ADD, tallFrame ? [lateral, along, r * 0.97, 0, 0] : [along + r, lateral, r * 0.97, 0, Q], tallFrame ? [0.12, 0, 0.02] : [0, 0.12, 0.02])
      }
      const b = span(0.03, 0.07)
      put(RECT, XOR, tallFrame ? [sx * w * span(0, 0.6), 0, b, h * 1.1] : [0, sy * h * span(0, 0.6), w * 1.1, b], [0.06, 0.06])
    },
    // pettine gigante: aste che nascono da un blocco pieno
    () => {
      const n = pick([4, 5, 6, 8])
      const solid = span(0.25, 0.45)
      const cut = -h + 2 * h * solid
      put(RECT, ADD, [0, sy * (cut - h) / 2, w * 1.1, (h + cut) / 2], [0, 0, 0, 0.03])
      const pitch = (2 * w) / n
      for (let i = 0; i < n; i++) {
        const len = (h - cut) * span(0.15, 0.95)
        put(RECT, ADD, [-w + (i + 0.5) * pitch, sy * (cut + len / 2 - 0.03), pitch * span(0.16, 0.42), len / 2 + 0.03], [0, 0, 0, 0.08])
      }
      put(DISC, XOR, [sx * w * span(0.2, 0.6), sy * (cut - span(0, 0.12)), span(0.15, 0.24)], [0.1, 0.04, 0.02])
    },
  ]
  scenes[turn % scenes.length]()
  return { shapes: shapes.slice(0, MAX), ratio: 1 }
}

/** una fila serrata di moduli. coordinate: altezza 1, x da 0 a ratio */
export function composeLine(random: Random): Forms {
  const { shapes, span, pick, put } = pen(random)
  const n = Math.floor(span(6, 10))
  const gap = span(0.05, 0.1)
  let x = 0
  let last = -1
  for (let i = 0; i < n; i++) {
    let kind = Math.floor(random() * 8)
    if (kind === last) kind = (kind + 1) % 8
    last = kind
    const side = pick([-1, 1])
    // larghezza del modulo
    const w = [span(0.14, 0.34), 0.5, 1, span(0.45, 0.9), span(0.7, 1), 1, 0.5, span(0.5, 0.9)][kind]
    const cx = x + w / 2
    if (kind === 0) put(RECT, ADD, [cx, 0.5, w / 2, 0.5])
    else if (kind === 1) put(HALF, ADD, [side > 0 ? x : x + w, 0.5, 0.5, 0, -side * Q])
    else if (kind === 2) put(DISC, ADD, [cx, 0.5, 0.5])
    else if (kind === 3) {
      put(RECT, ADD, [cx, 0.5, w / 2, 0.5])
      put(RECT, SUB, [cx + side * w * 0.3, pick([0.5, 0.05, 0.95]), w * 0.3, 0.16])
    } else if (kind === 4) put(STAIRS, ADD, [cx, 0.5, (w / 2) * side, 0.5, 0, pick([3, 4])])
    else if (kind === 5) put(QUARTER, ADD, [side > 0 ? x : x + w, side > 0 ? 0 : 1, 1, 0, side > 0 ? 0 : 2 * Q])
    else if (kind === 6) put(ARC, ADD, [side > 0 ? x : x + w, 0.5, 0.36, 0.14, -side * Q, Q])
    else put(BARS, ADD, [cx, 0.5, 0.5, w / 2, Q, pick([3, 4])])
    x += w + gap
  }
  return { shapes: shapes.slice(0, MAX), ratio: x - gap }
}

/** disegna il campo di distanze delle forme all'istante t */
export function drawForms(gl: Gl, target: Target, { shapes }: Forms, t: number, origin: [number, number], unit: number): void {
  const a = new Float32Array(MAX * 4)
  const b = new Float32Array(MAX * 4)
  shapes.forEach(({ kind, op, at, sway, pace, phase, spin }, i) => {
    const wave = Math.sin(t * pace + phase)
    const v = at.map((x, k) => x + (sway[k] ?? 0) * (k % 2 ? wave : Math.sin(t * pace * 0.73 + phase * 2)))
    a.set([kind, op, v[0], v[1]], i * 4)
    b.set([v[2], v[3], (v[4] + spin * t) % (Math.PI * 2), v[5]], i * 4)
  })
  gl.pass(gl.program(FRAG), target, { u_a: a, u_b: b, u_count: shapes.length, u_map: [origin[0], origin[1], 1 / unit, 0] })
}
