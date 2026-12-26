// divisione: il fotogramma tagliato in rettangoli che si aprono e si chiudono, ognuno una finestra sulla parola.
//
// l'albero dei tagli ha una gerarchia fissa: in ogni ramo c'è sempre una cella enorme, una media, qualche
// barra e una chiusa. non cambiano le misure, cambia chi le occupa: due celle se le scambiano, e tutto ciò
// che sta in mezzo trasla. una cella nasce e muore sempre a larghezza zero, quindi niente appare di colpo.
// a ogni parola le finestre si rimettono a registro e il resto si stringe in barre: la parola si ricompone.
import { clamp, frac, lerp, mod, smooth, TAU } from '../engine/noise'
import { STEP, type Frame, type SystemDef } from '../engine/types'
import { CODE, FILL, FRAG, FUGUE, MARCH, PATTERN, ROWS, SCENE, SMEAR, SOLID, TEXELS, VERT } from './divisione-shader'

const MAX = 1200

/** 0 = i figli stanno in fila, 1 = in colonna */
type Axis = 0 | 1
/** misure in lati corti */
type Size = [w: number, h: number]
/** x0 y0 x1 y1, in frazioni di fotogramma */
type Rect = [number, number, number, number]
type Looks = Partial<Record<number, number>>

interface Look {
  kind: number
  neg: boolean
  accent: boolean
  /** tutta la cella si rompe in pixel */
  wish: number
  /** una linea che viaggia dentro la finestra: di qua positivo, di là negativo */
  seam: Axis | null
  turn: -1 | 0 | 1
  /** punto della parola su cui sta la finestra quando è fuori registro; con `slide` è uno spostamento */
  at: [number, number]
  zoom: [number, number]
  slide: boolean
  /** parametri del disegno: copie, passo, rapporto */
  map: [number, number, number]
  flip: [number, number]
  phase: number
  speed: number
  angle: number
  pace: number
}

interface Cell {
  look: Look | null
  /** in quale momento del raduno tocca a lei, 0..1 */
  delay: number
  angle: number
  pace: number
  rect: Rect
  // la ferita aperta dal mouse, o dal caos
  hurt: number
  hit: [number, number]
  cut: Axis

  axis: Axis
  kids: (Cell | null)[]
  /** chi partecipa agli scambi: gli altri tengono il loro posto */
  mobile: number[]
  make: (index: number) => Cell
  from: number[]
  to: number[]
  now: number[]
  t: number
  rest: number
  span: number
  /** quanto conta adesso rispetto al suo peso */
  presence: number
}

const NONE = [0, 0, 0, 0]
/** barre che si aprono in una ferita: larghezze, somma 1 */
const BARS = [0.1, 0.09, 0.27, 0.1, 0.08, 0.08, 0.13, 0.15]
/** sotto questa misura, in lati corti, una cella è un capello: meglio chiusa */
const HAIR = 0.005

const other = (axis: Axis): Axis => (axis ? 0 : 1)
/** chiude ciò che è troppo sottile, senza scatti */
const shave = (size: number, unit: number) => Math.min(size, 3 * Math.max(0, size - HAIR / unit))
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

export const divisione: SystemDef = {
  id: 'divisione',
  shaders: [[FRAG, VERT]],
  create({ gl, recipe, letters, aspect, random }) {
    const { scale } = recipe
    const W = Math.max(1, aspect)
    const H = Math.max(1, 1 / aspect)

    const span = (a: number, b: number) => a + (b - a) * random()
    const count = (a: number, b: number) => Math.floor(span(a, b + 1))
    const chance = (p: number) => random() < p
    function shuffle<T>(list: T[]): T[] {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        ;[list[i], list[j]] = [list[j], list[i]]
      }
      return list
    }
    function draw(looks: Looks): number {
      const list = Object.entries(looks) as [string, number][]
      let k = random() * list.reduce((s, [, w]) => s + w, 0)
      for (const [kind, w] of list) if ((k -= w) < 0) return Number(kind)
      return SOLID
    }

    // ---- carattere della composizione ----

    const gutter = chance(0.5) ? 0 : chance(0.65) ? span(0.008, 0.016) : span(0.026, 0.045)
    // fughe del colore dell'inchiostro, invece che del fondo
    const base = gutter && chance(0.3) ? 1 : 0
    const parity = count(0, 1)
    const turning = chance(0.5) ? 1 : -1
    // passo delle trame: tutte parenti tra loro
    const grain = lerp(0.03, 0.2, scale ** 1.4)
    const pixels = recipe.pixel.amount > 0.12 ? 0.16 : 0

    /** l'accento è una barra sola in tutta la composizione */
    let accented = false

    // ---- celle ----

    const blank = (): Cell => ({
      look: null,
      delay: random(),
      angle: span(0, TAU),
      pace: span(0.2, 0.42),
      rect: [0, 0, 0, 0],
      hurt: 0,
      hit: [0, 0],
      cut: 0,
      axis: 0,
      kids: [],
      mobile: [],
      make: blank,
      from: [],
      to: [],
      now: [],
      t: 1,
      rest: 0,
      span: 1,
      presence: 1,
    })

    function leaf([w, h]: Size, index: number, looks: Looks): Cell {
      const cell = blank()
      // senza parole le righe di moduli sono un ornamento: comandano pieni e barre
      let kind = draw(letters.hasWords ? looks : { ...looks, [FILL]: (looks[FILL] ?? 0) * 0.3, [ROWS]: (looks[ROWS] ?? 0) * 0.3 })
      const vast = Math.min(w, h) > 0.5
      // le celle grandi non si riempiono di copie uguali
      if (kind === ROWS && vast) kind = FILL
      if (kind === FILL && Math.min(w, h) > 0.3 && chance(0.45)) kind = FUGUE
      const tall = h > w * 1.25
      const turned = tall && (kind === FUGUE ? chance(0.35) : kind === FILL ? chance(0.6) : kind === CODE ? chance(0.35) : chance(0.75))
      const [along, across] = turned ? [h, w] : [w, h]
      const look: Look = {
        kind,
        neg: (index + parity) % 2 === 1,
        accent: false,
        wish: chance(pixels) ? 1 : 0,
        seam: null,
        turn: turned ? turning : 0,
        at: [span(0.2, 0.8), span(0.2, 0.8)],
        zoom: [1, 1],
        slide: false,
        map: [1, 1, 0],
        flip: [1, 1],
        phase: random(),
        speed: 0,
        angle: span(0, TAU),
        pace: span(0.12, 0.3),
      }
      // una finestra grande può capitare su un piatto: lì la linea c'è sempre
      if (kind === SCENE && (vast || chance(0.45))) look.seam = tall ? 1 : 0
      if (kind === SCENE || kind === SMEAR) {
        look.slide = chance(0.45)
        if (look.slide) look.at = chance(0.5) ? [span(0.1, 0.4) * (chance(0.5) ? 1 : -1), 0] : [0, span(0.08, 0.3) * (chance(0.5) ? 1 : -1)]
        else {
          const z = vast ? span(0.5, 0.8) : lerp(span(0.45, 0.8), span(0.2, 0.5), scale)
          // stirata in una direzione sola
          look.zoom = chance(0.55) ? [z, z] : chance(0.5) ? [z * 0.3, z] : [z, z * 0.3]
        }
        if (kind === SMEAR) look.map[0] = count(0, 1)
      } else if (kind === FILL) {
        // copie: tante quante ne servono perché ognuna sia più o meno schiacciata
        const squash = 2 ** span(-1.4, 1.2)
        look.map[1] = across > 0.4 ? 1 : clamp(Math.round((across * 4 * squash) / along), 1, Math.round(lerp(24, 5, scale)))
        look.map[0] = look.map[1] === 1 && along > across * 12 ? count(2, 3) : 1
        if (chance(0.22)) look.flip = chance(0.5) ? [-1, 1] : [1, -1]
      } else if (kind === FUGUE) {
        look.map[0] = lerp(span(0.55, 0.7), span(0.4, 0.55), scale)
        look.flip[1] = chance(0.5) ? 1 : -1
        look.speed = span(0.035, 0.07)
      } else if (kind === MARCH) {
        look.map = [span(1.05, 1.9), span(0.7, 1.2), span(-0.2, 0.2)]
        look.speed = span(0.014, 0.03) * (chance(0.5) ? 1 : -1)
      } else if (kind === ROWS) {
        const pitch = Math.max(0.022, Math.min(across * 0.45, grain * 2 ** span(-0.6, 0.7)))
        look.map = [pitch, span(0.55, 1.5), chance(0.6) ? 0.5 : 0]
        look.speed = span(0.015, 0.04) * (chance(0.5) ? 1 : -1)
      } else if (kind === CODE) {
        look.map[0] = Math.max(1, Math.round(along / lerp(span(0.25, 0.6), span(0.6, 1.6), scale)))
        look.speed = span(0.008, 0.02) * (chance(0.5) ? 1 : -1)
      } else if (kind === PATTERN) {
        const type = tall ? (chance(0.6) ? 1 : 2) : count(0, 2)
        look.map = [Math.max(0.016, grain * 2 ** span(-1.2, 0.2)), span(0.3, 0.65), type]
        look.speed = span(0.06, 0.14) * (chance(0.5) ? 1 : -1)
      }
      if (!accented && Math.min(w, h) < 0.12 && chance(0.25)) {
        accented = true
        Object.assign(look, { kind: SOLID, neg: false, accent: true, wish: 0 })
      }
      cell.look = look
      return cell
    }

    /**
     * un ramo. `weights` è la gerarchia: 0 = cella chiusa, in attesa. i figli nascono già sulla misura
     * che avranno, così sanno se conviene scrivere in orizzontale o in verticale
     */
    function branch(axis: Axis, size: Size, weights: number[], make: (size: Size, index: number) => Cell, still: number[] = [], slow = 1): Cell {
      const cell = blank()
      const sum = weights.reduce((a, b) => a + b, 0)
      const at = (w: number): Size => (axis ? [size[0], (size[1] * w) / sum] : [(size[0] * w) / sum, size[1]])
      cell.axis = axis
      cell.make = (i) => make(at(cell.to[i]), i)
      cell.from = [...weights]
      cell.to = [...weights]
      cell.now = [...weights]
      cell.kids = weights.map((w, i) => (w > 0 ? make(at(w), i) : null))
      cell.mobile = weights.map((_, i) => i).filter((i) => !still.includes(i))
      cell.span = span(3.4, 6) * slow
      cell.rest = span(0, 3) * slow
      return cell
    }

    /** misure in progressione: la prima domina, le ultime sono barre, `closed` aspettano */
    const ladder = (n: number, ratio: number, closed = 1) => shuffle([...Array.from({ length: n }, (_, i) => ratio ** i), ...Array.from({ length: closed }, () => 0)])

    const holdsAccent = (cell: Cell): boolean => !!cell.look?.accent || cell.kids.some((kid) => !!kid && holdsAccent(kid))

    function plant(): Cell {
      accented = false
      return scheme([W, H])
    }

    // ---- schemi ----

    const schemes: ((size: Size) => Cell)[] = [
      // colonne: codice a barre a tutta altezza, larghezze estreme
      (size) => {
        const n = Math.round(lerp(9, 4, scale))
        return branch(0, size, ladder(n, lerp(0.66, 0.42, scale)), (s, i) =>
          s[0] > 0.16 && chance(0.62)
            ? branch(1, s, ladder(count(2, 4), 0.36), (t, j) => leaf(t, i + j, { [FILL]: 3, [SCENE]: 3, [SOLID]: 2, [ROWS]: 1, [MARCH]: 1 }))
            : leaf(s, i, { [CODE]: 2, [SOLID]: 3, [FILL]: 2, [SMEAR]: 2, [SCENE]: letters.hasWords ? 2 : 1 }),
        )
      },
      // fette: la parola affettata, ogni fascia scivola per conto suo
      (size) => {
        const n = Math.round(lerp(13, 6, scale))
        const axis: Axis = size[0] > size[1] && chance(0.4) ? 0 : 1
        return branch(axis, size, ladder(n, 0.72, 2), (s, i) => {
          if (chance(0.22)) return branch(other(axis), s, ladder(2, 0.3), (t, j) => leaf(t, i + j, { [SCENE]: 2, [SOLID]: 2, [CODE]: 1 }))
          const cell = leaf(s, i, { [SCENE]: 6, [SOLID]: 1.5, [SMEAR]: 1, [ROWS]: 0.6 })
          const { look } = cell
          if (look?.kind === SCENE) {
            const by = span(0.08, 0.5) * (chance(0.5) ? 1 : -1)
            Object.assign(look, { slide: true, seam: null, zoom: [1, 1], at: axis ? [by, 0] : [0, by], neg: chance(0.3) })
          }
          return cell
        })
      },
      // chiocciola: ogni taglio lascia una cella piena e continua a dividere il resto, sempre più piccolo
      (size) => {
        const spiral = (s: Size, depth: number, i: number): Cell => {
          if (!depth || Math.min(...s) < 0.06) return leaf(s, i, { [FILL]: 3, [SOLID]: 1 })
          const axis: Axis = s[0] > s[1] ? 0 : 1
          const inner = span(0.55, 0.9)
          const sides = chance(0.5) ? [1, inner, 0] : [0, inner, 1]
          return branch(
            axis,
            s,
            sides,
            (t, j) => (j === 1 ? spiral(t, depth - 1, i + 1) : leaf(t, i, { [FILL]: 6, [SOLID]: 1.4, [CODE]: 1, [SCENE]: 1, [ROWS]: 0.8 })),
            [1],
            1.5,
          )
        }
        return spiral(size, Math.round(lerp(9, 4, scale)), 0)
      },
      // griglia: poche righe di celle, quasi tutte finestre sulla stessa parola, positive e negative
      (size) => {
        const rows = Math.round(lerp(6, 3, scale))
        return branch(1, size, ladder(rows, 0.6), (s, i) =>
          branch(0, s, ladder(count(2, Math.round(lerp(5, 3, scale))), 0.45), (t, j) =>
            leaf(t, i + j, { [SCENE]: 6, [SOLID]: 2, [FILL]: 1, [CODE]: 1, [PATTERN]: 0.7 }),
          ),
        )
      },
      // blocco: una cella domina, tutto il resto è una fascia fitta che passa da un lato all'altro
      (size) => {
        const axis: Axis = chance(0.5) ? 1 : 0
        const thick = span(0.22, 0.4)
        const band = (s: Size, i: number) =>
          branch(other(axis), s, ladder(Math.round(lerp(9, 4, scale)), lerp(0.75, 0.55, scale)), (t, j) =>
            t[other(axis)] > 0.12 && chance(0.4)
              ? branch(axis, t, ladder(count(2, 5), 0.6), (u, k) => leaf(u, i + j + k, { [SOLID]: 2, [FILL]: 3, [PATTERN]: 1, [CODE]: 1 }))
              : leaf(t, i + j, { [CODE]: 3, [ROWS]: 2, [FILL]: 2, [SOLID]: 2, [PATTERN]: 1 }),
          )
        const big = (s: Size, i: number) =>
          branch(axis, s, ladder(2, 0.06), (t, j) => leaf(t, i + j, { [MARCH]: 3, [FILL]: 4, [SCENE]: 3 }), [], 2.4)
        const sides = chance(0.5) ? [thick, 1, 0] : [0, 1, thick]
        return branch(axis, size, sides, (s, i) => (i === 1 ? big(s, i) : band(s, i)), [1], 2.2)
      },
    ]
    const scheme = schemes[Math.floor(random() * schemes.length)]

    // ---- moto ----

    let root = plant()
    /** l'albero spazzato via dallo strappo, e il verso della spazzata */
    let old: Cell | null = null
    let sweep = { t: 1, axis: 0 as Axis, back: false }
    let gather = 0
    let index = letters.index
    let age = 0
    let last = 0

    /** due celle si scambiano la misura. se una era chiusa, prima si rifà da capo */
    function swap(cell: Cell): void {
      const { mobile, to, kids } = cell
      const open = shuffle(mobile.filter((i) => to[i] > 0))
      const closed = shuffle(mobile.filter((i) => to[i] === 0))
      const top = Math.max(...mobile.map((i) => to[i]))
      if (open.length > 2 && chance(0.4)) open.sort((a, b) => Number(to[b] === top) - Number(to[a] === top))
      const a = open[0]
      const b = closed.length && (open.length < 2 || chance(0.55)) ? closed[0] : open[1]
      if (a === undefined || b === undefined) return
      cell.from = [...cell.now]
      ;[to[a], to[b]] = [to[b], to[a]]
      if (!kids[b]) {
        accented = holdsAccent(root)
        kids[b] = cell.make(b)
      }
      cell.t = 0
    }

    function live(cell: Cell, dt: number, chaos: number): void {
      cell.angle = mod(cell.angle + dt * cell.pace, TAU)
      const { look } = cell
      if (look) {
        look.angle = mod(look.angle + dt * look.pace, TAU)
        look.phase = mod(look.phase + dt * look.speed, 2)
        return
      }
      const rate = dt * lerp(0.8, 1.1, chaos)
      if (cell.t < 1) {
        cell.t = Math.min(1, cell.t + rate / cell.span)
        const k = ease(cell.t)
        cell.now = cell.to.map((w, i) => lerp(cell.from[i], w, k))
        if (cell.t === 1) {
          cell.rest = span(0.3, 2.8) * (cell.span / 4.7)
          cell.kids = cell.kids.map((kid, i) => (cell.to[i] > 0 ? kid : null))
        }
      } else if ((cell.rest -= rate) <= 0) swap(cell)
      for (const kid of cell.kids) if (kid) live(kid, dt, chaos)
    }

    /** il mouse apre le celle vicine, che si richiudono piano. col caos qualcuna si apre da sola */
    function touch(cell: Cell, f: Frame): void {
      for (const kid of cell.kids) if (kid) touch(kid, f)
      if (!cell.look) return
      const { pointer: p, chaos } = f
      const [x0, y0, x1, y1] = cell.rect
      const near = Math.hypot((clamp(p.x, x0, x1) - p.x) * W, (clamp(p.y, y0, y1) - p.y) * H)
      const push = p.force * smooth(0.2, 0, near)
      const from = lerp(1, 0.2, chaos)
      const crack = lerp(0.5, 1, chaos) * smooth(from, from + 0.3, 0.5 + 0.5 * Math.sin(cell.angle * 2 + 1))
      const goal = Math.max(push, crack)
      if (goal > 0.01 && cell.hurt < 0.01) {
        cell.cut = (x1 - x0) * W > (y1 - y0) * H ? 0 : 1
        cell.hit = push > crack ? [p.x, p.y] : [lerp(x0, x1, 0.15 + 0.7 * cell.delay), lerp(y0, y1, 0.15 + 0.7 * frac(cell.delay * 7))]
      }
      if (push > 0.01) cell.hit = [lerp(cell.hit[0], p.x, 0.12), lerp(cell.hit[1], p.y, 0.12)]
      cell.hurt += (goal - cell.hurt) * (push > cell.hurt ? 0.07 : 0.012)
      if (cell.hurt < 1e-3) cell.hurt = 0
    }

    // ---- misure ----

    const cells = new Float32Array(MAX * TEXELS * 4)
    let used = 0
    /** la parte di fotogramma in cui si disegna adesso */
    let bounds: Rect = [0, 0, 1, 1]
    /** col caos la gerarchia si fa più estrema */
    let sharp = 1

    /** `cell` è la cella intera, `shift` quanto si è spostato il suo contenuto, `clip` il pezzo da disegnare */
    function put(part: Rect, cell: Rect, shift: number[], look: number[], map: number[], more: number[]): void {
      const clip: Rect = [Math.max(part[0], bounds[0]), Math.max(part[1], bounds[1]), Math.min(part[2], bounds[2]), Math.min(part[3], bounds[3])]
      if (used >= MAX || clip[2] <= clip[0] || clip[3] <= clip[1]) return
      const frame = cell.map((v, i) => v + shift[i % 2])
      // la fuga si misura dai lati veri della cella, non dai tagli interni, e si chiude contro il bordo del fotogramma
      const gaps = clip.map((v, i) => {
        const unit = i % 2 ? H : W
        const side = cell[i]
        return Math.max(0, Math.min((i < 2 ? side : 1 - side) * unit, gutter) / 2 - Math.abs(v - side) * unit)
      })
      cells.set([...clip, ...frame, ...look, ...map, ...more, ...gaps], used++ * TEXELS * 4)
    }

    const settled = (cell: Cell) => smooth(0, 1, gather * 1.5 - cell.delay * 0.5)

    /** quanto spazio merita: al raduno chi non mostra la parola gigante si stringe in una barra */
    function weigh(cell: Cell): number {
      if (cell.look) cell.presence = cell.look.kind === SCENE ? 1 : lerp(1, cell.look.accent ? 0.5 : 0.13, settled(cell))
      else {
        let sum = 0
        let all = 0
        cell.kids.forEach((kid, i) => {
          if (!kid) return
          sum += cell.now[i] * weigh(kid)
          all += cell.now[i]
        })
        cell.presence = all > 0 ? sum / all : 0
      }
      return cell.presence
    }

    function paint(cell: Cell, look: Look, f: Frame): void {
      const { rect } = cell
      const mid = [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2]
      let map: number[] = [...look.map, 0]
      let more = [look.phase, 0, 0, look.turn]
      const wave = Math.sin(look.angle)
      if (look.kind === SCENE || look.kind === SMEAR) {
        const r = settled(cell)
        const drift = lerp(0.4, 1.4, f.chaos)
        const at = look.at.map((v, k) => (look.slide ? mid[k] + v * drift * (0.75 + 0.35 * wave) : v + 0.06 * drift * (k ? Math.cos(look.angle) : wave)))
        map = [lerp(at[0], mid[0], r), lerp(at[1], mid[1], r), look.zoom[0] ** (1 - r), look.zoom[1] ** (1 - r)]
        const along = look.map[0]
        more = [map[along ? 0 : 1] + 0.3 * wave * map[along ? 2 : 3] * (along ? rect[2] - rect[0] : rect[3] - rect[1]), along, 0, 0]
      } else if (look.kind === FILL) more = [look.flip[0], look.flip[1], 0, look.turn]
      else if (look.kind === ROWS) more[1] = look.phase
      else if (look.kind === FUGUE) more = [-look.phase, look.flip[1], 0, look.turn]
      else if (look.kind === CODE) more[1] = 0.5 + 0.3 * wave
      else if (look.kind === PATTERN) more = [look.map[2] === 1 ? 0 : look.phase, look.map[2] === 0 ? 0 : look.phase, look.map[2], 0]
      const style = [look.kind, Number(look.neg), Number(look.accent), look.wish]

      const wound = (clip: Rect, shift: number[]) => {
        const { seam } = look
        if (seam === null) return put(clip, rect, shift, style, map, more)
        const at = clamp(shift[seam] + lerp(rect[seam], rect[seam + 2], 0.5 + 0.46 * Math.cos(cell.angle)), clip[seam], clip[seam + 2])
        put(seam ? [clip[0], clip[1], clip[2], at] : [clip[0], clip[1], at, clip[3]], rect, shift, style, map, more)
        put(seam ? [clip[0], at, clip[2], clip[3]] : [at, clip[1], clip[2], clip[3]], rect, shift, [style[0], 1 - style[1], style[2], style[3]], map, more)
      }
      // le celle sottili non si spezzano: sono già barre
      const room = smooth(0.03, 0.12, Math.min((rect[2] - rect[0]) * W, (rect[3] - rect[1]) * H))
      if (!cell.hurt || !room) wound(rect, [0, 0])
      else carve(rect, [0, 0], cell.cut, 2)

      /** taglia la cella dove sta il mouse: le due metà si scostano e in mezzo si aprono barre */
      function carve(clip: Rect, shift: number[], axis: Axis, depth: number): void {
        const unit = axis ? H : W
        const lo = clip[axis]
        const hi = clip[axis + 2]
        const whole = hi - lo
        const full = Math.min((depth === 2 ? 0.2 : 0.11) / unit, whole * 0.6) * room
        // la guarigione rallenta all'infinito: l'ultimo tratto si chiude del tutto
        const open = shave(full * smooth(0.12, 1, cell.hurt), unit)
        const k = clamp((cell.hit[axis] - lo) / whole)
        const part = (a: number, b: number): Rect => (axis ? [clip[0], a, clip[2], b] : [a, clip[1], b, clip[3]])
        const halves: [Rect, number][] = [
          [part(lo, lo + k * (whole - open)), -k * open],
          [part(hi - (1 - k) * (whole - open), hi), (1 - k) * open],
        ]
        for (const [half, by] of halves) {
          const moved = [...shift]
          moved[axis] += by
          if (depth > 1) carve(half, moved, other(axis), depth - 1)
          else wound(half, moved)
        }
        // le barre sono già della misura giusta: la ferita le scopre
        const from = lo + k * (whole - open)
        let x = from + (open - full) / 2
        BARS.forEach((w, i) => {
          const a = clamp(x, from, from + open)
          const b = clamp((x += w * full), from, from + open)
          const half = shave(b - a, unit) / 2
          if (i % 2 === 0) put(part((a + b) / 2 - half, (a + b) / 2 + half), rect, NONE, [SOLID, 0, 0, 0], NONE, NONE)
        })
      }
    }

    function place(cell: Cell, rect: Rect, f: Frame): void {
      cell.rect = rect
      if (cell.look) return paint(cell, cell.look, f)
      const { axis } = cell
      const long = rect[axis + 2] - rect[axis]
      const unit = axis ? H : W
      const total = (list: number[]) => list.reduce((a, b) => a + b, 0)
      const weights = cell.kids.map((kid, i) => (kid ? cell.now[i] ** sharp * kid.presence * (1 + 0.14 * Math.sin(kid.angle)) : 0))
      const sum = total(weights)
      if (!sum) return
      let sizes = weights.map((w) => (w / sum) * long)
      const solid = sizes.map((v) => shave(v, unit))
      if (total(solid) > 0) sizes = solid
      // la barra d'accento non ingrassa: quello che le avanza va alle altre
      const thin = cell.kids.findIndex((kid) => kid?.look?.accent)
      const bar = thin < 0 ? 0 : Math.min(sizes[thin], 0.032 / unit)
      const others = total(sizes) - (thin < 0 ? 0 : sizes[thin])
      let at = rect[axis]
      cell.kids.forEach((kid, i) => {
        if (!kid) return
        const next = at + (i === thin ? bar : others && (sizes[i] / others) * (long - bar))
        place(kid, axis ? [rect[0], at, rect[2], next] : [at, rect[1], next, rect[3]], f)
        at = next
      })
    }

    function arrange(f: Frame): void {
      used = 0
      sharp = lerp(0.8, 1.3, f.chaos)
      weigh(root)
      if (!old) return place(root, [0, 0, 1, 1], f)
      weigh(old)
      const k = ease(sweep.t)
      const { axis, back } = sweep
      const bar = (0.05 * Math.sin(Math.PI * k)) / (axis ? H : W)
      const edge = lerp(-bar, 1, k)
      const strip = (a: number, b: number): Rect => {
        const [lo, hi] = back ? [1 - b, 1 - a] : [a, b]
        return axis ? [0, clamp(lo), 1, clamp(hi)] : [clamp(lo), 0, clamp(hi), 1]
      }
      // la barra scopre il quadro nuovo senza schiacciarlo: compresse, le trame lampeggerebbero su tutto il fotogramma
      bounds = strip(0, edge)
      place(root, [0, 0, 1, 1], f)
      bounds = strip(edge + bar, 1)
      place(old, [0, 0, 1, 1], f)
      bounds = [0, 0, 1, 1]
      put(strip(edge, edge + bar), [0, 0, 1, 1], NONE, [SOLID, 0, 1, 0], NONE, NONE)
    }

    // ---- disegno ----

    const program = gl.program(FRAG, VERT)
    const data = gl.target(TEXELS, MAX, { bits: 32, filter: 'nearest' })
    const g = gl.raw
    const vao = g.createVertexArray()
    gl.onDispose(() => g.deleteVertexArray(vao))

    return {
      tear(n) {
        old = root
        sweep = { t: 0, axis: n % 2 ? 0 : 1, back: chance(0.5) }
        root = plant()
      },

      step(f) {
        // il caos moltiplica tagli e crepe: rallentando un po' le trame non lampeggiano
        const dt = clamp(f.flow - last, 0, 0.1) * lerp(1, 0.6, f.chaos)
        last = f.flow
        if (letters.index !== index) {
          index = letters.index
          age = 0
        }
        age += dt
        // la parola si ricompone appena arriva e si disfa prima che ne arrivi un'altra
        const together = age > 0.4 && age < lerp(5.2, 2.2, f.chaos)
        gather = clamp(gather + (together ? dt : -dt) / 3.4)

        live(root, dt, f.chaos)
        if (old) {
          sweep.t = Math.min(1, sweep.t + STEP / 1.1)
          if (sweep.t === 1) old = null
          else live(old, dt, f.chaos)
        }
        touch(root, f)
        arrange(f)
      },

      draw(plate) {
        gl.clear(plate)
        g.activeTexture(g.TEXTURE0)
        g.bindTexture(g.TEXTURE_2D, data.texture)
        g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, TEXELS, Math.max(1, used), g.RGBA, g.FLOAT, cells)
        gl.bind(plate)
        program.use({ ...letters.uniforms(), u_size: [plate.width, plate.height], u_cells: data, u_base: base })
        g.enable(g.BLEND)
        g.blendFunc(g.ONE, g.ONE)
        g.bindVertexArray(vao)
        g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, used)
        g.disable(g.BLEND)
      },
    }
  },
}
