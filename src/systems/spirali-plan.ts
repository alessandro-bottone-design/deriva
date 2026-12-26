// come si compone un fotogramma di spirali: poche impaginazioni molto diverse, scelte dal seed.
import { clamp, lerp } from '../engine/noise'

type Random = () => number

/** cosa disegna ogni gruppo di stati: [segno, peso]. la somma dei pesi è un'onda intera */
export type Score = [glyph: number, weight: number][]

const NONE = 0, FULL = 1, LACE = 2, BIG = 3, MID = 4, DOT = 5, RING = 6, PLUS = 7, ROW = 8, COL = 9, WEDGE = 10, HOLE = 11, PIN = 12, CHECK = 13

export interface Core {
  /** 0..1 nel fotogramma */
  x: number
  y: number
  /** quanti bracci; il segno è il verso */
  arms: number
  /** vantaggio sugli altri, in lunghezze d'onda */
  lead?: number
}

export interface Layer {
  /** lato della casella in px, riferito al 4k: divisori di 240, così entrano intere nei due formati */
  cell: number
  /** stati = caselle per lunghezza d'onda, divise per il passo */
  states: number
  /** secondi di flusso per un ciclo intero */
  period: number
  range: [number, number]
  /** passo dentro le lettere */
  inner: [number, number]
  /** quante vicine servono per farsi mangiare */
  need: number
  /** 0 rombi, 1 quadrati, 2 tondi */
  square: number
  /** 0 le onde attraversano le lettere, 1 si fermano al bordo, 2 nascono dal bordo */
  edge: 0 | 1 | 2
  /** vuoto = si parte dal caso */
  cores: Core[]
}

export interface Plan {
  name: string
  macro: Layer
  micro: Layer
  /** caselle con cui si tagliano le lettere */
  type: number
  /** fuori, dentro, zona fuori, zona dentro. con le parole vince la leggibilità, con le forme il contrasto */
  scores: (words: boolean) => [Score, Score, Score, Score]
  lace: [Score, Score]
  zone: { kind: 0 | 1 | 2 | 3; x: number; y: number; a: number; b: number }
  /** secondi di flusso tra una nascita e l'altra */
  renew: number
  /** dove nasce il prossimo nucleo */
  born: (random: Random) => Core
}

const swap: Record<number, number> = { [NONE]: FULL, [FULL]: NONE, [MID]: HOLE, [HOLE]: MID, [DOT]: PIN, [PIN]: DOT }
/** la stessa partitura in negativo. `solid`: anche la trama diventa piena, così il bordo delle lettere si legge ovunque */
const negative = (score: Score, solid = false): Score => score.map(([g, w]) => [g === LACE && solid ? FULL : (swap[g] ?? g), w])

/** come un'incisione: le stesse onde, sottili fuori e grasse dentro le lettere */
const THIN: Score[] = [
  [[NONE, 0.1], [FULL, 0.2], [NONE, 0.7]],
  [[NONE, 0.08], [FULL, 0.14], [NONE, 0.08], [FULL, 0.08], [NONE, 0.62]],
  [[NONE, 0.05], [FULL, 0.28], [NONE, 0.67]],
]
const FAT: Score = [[FULL, 0.87], [NONE, 0.13]]

/** riempie i posti di una riga della partitura: ogni gruppo vale almeno uno stato */
export function spread(score: Score, states: number): number[] {
  const total = score.reduce((sum, [, w]) => sum + w, 0)
  const out: number[] = []
  let edge = 0
  score.forEach(([glyph, w], i) => {
    edge += (w / total) * states
    const left = score.length - 1 - i
    const stop = clamp(Math.round(edge), out.length + 1, states - left)
    while (out.length < stop) out.push(glyph)
  })
  return out
}

export function makePlan(random: Random, scale: number, aspect: number): Plan {
  const span = (a: number, b: number) => a + (b - a) * random()
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]
  /** dalla lista ordinata, il valore più vicino alla scala della ricetta */
  const sized = <T,>(list: readonly T[], k = scale): T => list[clamp(Math.floor((k + span(-0.15, 0.15)) * list.length), 0, list.length - 1)]
  const hand = () => pick([-1, 1])
  /** onda in lati corti -> stati */
  const states = (wave: number, cell: number, range: number) => clamp(Math.round((wave * 2160) / cell / range), 8, SCORE_MAX)

  /** le regole note che da un disordine iniziale fanno spirali: greche in diagonale, greche dritte, riccioli, uncini */
  const lace = (cell: number): Layer => {
    const base: Layer = { cell, states: 8, period: span(3, 4.5), range: [1, 1], inner: [1, 1], need: 1, square: 0, edge: 1, cores: [] }
    return pick<() => Layer>([
      () => ({ ...base, states: Math.round(span(7, 13)), square: pick([0, 0.4]) }),
      () => ({ ...base, states: Math.round(span(7, 13)), square: 0 }),
      () => ({ ...base, states: Math.round(span(16, 20)), square: 1 }),
      () => ({ ...base, range: [2, 2], inner: [2, 2], need: 2 }),
      () => ({ ...base, states: 3, need: 3, square: 1, period: 2.2 }),
      () => ({ ...base, cell: Math.min(cell, 10), range: [3, 3], inner: [3, 3], need: 5, square: 1 }),
    ])()
  }

  const layouts: (() => Plan)[] = [
    // una sola spirale enorme, fuori centro
    () => {
      const cell = sized([15, 24, 40, 60, 80, 120])
      const wave = lerp(0.46, 1.05, scale) * span(0.85, 1.15)
      const arms = hand() * pick([1, 1, 2, 3])
      const place = (r: Random): Core => ({ x: r() < 0.5 ? 0.12 + r() * 0.2 : 0.68 + r() * 0.2, y: r() < 0.5 ? 0.12 + r() * 0.2 : 0.68 + r() * 0.2, arms })
      return {
        name: 'colosso',
        macro: { cell, states: states(wave, cell, 1), period: span(7, 9), range: [1, 1], inner: [1, 1], need: 1, square: pick([0, 0.4, 1]), edge: 0, cores: [place(random)] },
        micro: lace(cell % 24 ? 10 : 12),
        type: 15,
        scores: (words) => {
          const out = pick<Score>([
            [[FULL, 0.3], [LACE, 0.24], [NONE, 0.46]],
            [[FULL, 0.42], [NONE, 0.12], [LACE, 0.1], [NONE, 0.36]],
            // le strisce sottili si mangiano le lettere, una fascia sola lascia vuote le forme
            words ? [[FULL, 0.42], [NONE, 0.58]] : [[FULL, 0.34], [NONE, 0.08], [FULL, 0.08], [NONE, 0.1], [FULL, 0.05], [NONE, 0.35]],
          ])
          const inside = negative(out, words || random() < 0.5)
          return [out, inside, out, inside]
        },
        lace: [[[FULL, 1], [NONE, 1]], [[FULL, 1], [NONE, 1]]],
        zone: { kind: 0, x: 0, y: 0, a: 0, b: 0 },
        renew: span(18, 26),
        born: place,
      }
    },
    // le lettere battono il tempo e mandano onde
    () => {
      const cell = sized([10, 12, 16, 20, 24])
      const wave = lerp(0.3, 0.8, scale) * span(0.85, 1.15)
      const place = (r: Random): Core => ({ x: r(), y: r(), arms: r() < 0.5 ? -1 : 1 })
      return {
        name: 'eco',
        macro: { cell, states: states(wave, cell, 1), period: span(5, 7), range: [1, 1], inner: [1, 1], need: 1, square: pick([0, 0.4, 1]), edge: 2, cores: [place(random), place(random)] },
        micro: lace(cell),
        type: cell,
        scores: (words) => {
          const out = words || random() < 0.6 ? pick(THIN) : ([[FULL, 0.4], [NONE, 0.6]] as Score)
          // le forme sono grandi: dentro le onde devono vedersi quanto fuori
          const inside = words ? FAT : pick<Score>([[[FULL, 0.45], [LACE, 0.55]], [[FULL, 0.45], [NONE, 0.55]], [[LACE, 0.4], [NONE, 0.2], [FULL, 0.4]]])
          return [out, inside, out, inside]
        },
        lace: [[[FULL, 1], [NONE, 1]], [[FULL, 1], [NONE, 1]]],
        zone: { kind: 0, x: 0, y: 0, a: 0, b: 0 },
        renew: span(14, 20),
        born: place,
      }
    },
    // trama fine ovunque; dentro le lettere passano fasce piatte enormi
    () => {
      const cell = sized([24, 30, 40, 60])
      const fine = sized([8, 10, 12, 15])
      const place = (r: Random): Core => ({ x: r(), y: r(), arms: r() < 0.5 ? -1 : 1 })
      return {
        name: 'trama',
        macro: { cell, states: states(span(1, 1.6), cell, 1), period: span(7, 9), range: [1, 1], inner: [1, 1], need: 1, square: pick([0, 1]), edge: 0, cores: [place(random)] },
        micro: lace(fine),
        type: fine,
        scores: (words) => {
          const out: Score = [[LACE, 0.7], [NONE, 0.3]]
          // dove fuori c'è trama dentro è piatto, dove fuori è vuoto dentro è pieno
          const inside: Score = words ? [[NONE, 0.3], [FULL, 0.7]] : [[NONE, 0.2], [FULL, 0.3], [NONE, 0.12], [FULL, 0.1], [NONE, 0.08], [FULL, 0.2]]
          return [out, inside, out, inside]
        },
        lace: [[[FULL, 1], [NONE, 1]], [[FULL, 1], [NONE, 1]]],
        zone: { kind: 0, x: 0, y: 0, a: 0, b: 0 },
        renew: span(14, 20),
        born: place,
      }
    },
    // onde schiacciate: spirali rettangolari a strisce fitte, attraversate da una fascia di trama fine
    () => {
      const cell = sized([12, 20, 30, 40, 60])
      const flat = pick([3, 4])
      const tall = random() < 0.35
      const wave = lerp(0.12, 0.42, scale) * span(0.85, 1.15)
      const place = (r: Random): Core => ({ x: 0.15 + 0.7 * r(), y: 0.15 + 0.7 * r(), arms: r() < 0.5 ? -1 : 1 })
      const across = aspect < 1 ? !tall : tall
      const at = span(0.18, 0.4) * hand()
      const thick = span(0.1, 0.22)
      return {
        name: 'strati',
        macro: { cell, states: states(wave, cell, 1), period: span(5.5, 7.5), range: tall ? [1, flat] : [flat, 1], inner: tall ? [1, flat] : [flat, 1], need: 1, square: pick([0.3, 1]), edge: 0, cores: [place(random)] },
        micro: lace(sized([8, 10, 12, 15])),
        type: Math.min(cell, 15),
        scores: (words) => {
          const out = pick<Score>([
            [[FULL, 0.5], [NONE, 0.5]],
            [[FULL, 0.62], [NONE, 0.38]],
            [[FULL, 0.34], [NONE, 0.14], [FULL, 0.12], [NONE, 0.4]],
          ])
          const flat: Score = random() < 0.5 ? [[FULL, 1]] : [[NONE, 1]]
          if (words) return [pick(THIN), FAT, [[LACE, 1]], flat]
          return [out, negative(out), [[LACE, 1]], random() < 0.5 ? out : negative(out)]
        },
        lace: [[[FULL, 1], [NONE, 1]], [[FULL, 1], [NONE, 1]]],
        zone: across ? { kind: 1, x: 0, y: at * Math.max(1, 1 / aspect), a: 3, b: thick } : { kind: 1, x: at * Math.max(1, aspect), y: 0, a: thick, b: 3 },
        renew: span(14, 20),
        born: place,
      }
    },
    // caselle grandi con un segno dentro
    () => {
      const cell = sized([48, 60, 80, 120])
      const place = (r: Random): Core => ({ x: r(), y: r(), arms: (r() < 0.5 ? -1 : 1) * (r() < 0.3 ? 2 : 1) })
      return {
        name: 'tessere',
        macro: { cell, states: states(span(0.7, 1.3), cell, 1), period: span(6, 8), range: [1, 1], inner: [1, 1], need: 1, square: pick([0, 0.4]), edge: 0, cores: [place(random)] },
        micro: lace(cell % 24 ? 10 : 12),
        type: 15,
        scores: (words) => {
          const out = pick<Score>([
            [[FULL, 0.2], [HOLE, 0.1], [BIG, 0.12], [MID, 0.12], [DOT, 0.12], [NONE, 0.34]],
            [[FULL, 0.16], [RING, 0.16], [NONE, 0.1], [PLUS, 0.14], [NONE, 0.44]],
            [[FULL, 0.22], [WEDGE, 0.2], [CHECK, 0.12], [NONE, 0.46]],
            [[FULL, 0.2], [ROW, 0.2], [COL, 0.2], [NONE, 0.4]],
          ])
          // dove fuori è pieno le lettere si svuotano
          const inside: Score = words ? [[NONE, 0.24], [FULL, 0.76]] : [[LACE, 1]]
          return [out, inside, out, inside]
        },
        lace: [[[FULL, 1], [NONE, 1]], [[FULL, 1], [NONE, 1]]],
        zone: { kind: 0, x: 0, y: 0, a: 0, b: 0 },
        renew: span(14, 20),
        born: place,
      }
    },
    // riccioli larghi e morbidi, da una regola che vuole più vicine
    () => {
      const kind = pick([
        { states: 8, range: 3, need: 5, cells: [15, 20, 24, 30, 40] },
        { states: 6, range: 2, need: 4, cells: [20, 24, 30, 40, 48] },
        { states: 3, range: 1, need: 3, cells: [30, 40, 48, 60, 80] },
      ])
      const cell = sized(kind.cells)
      const step: [number, number] = [kind.range, kind.range]
      const place = (r: Random): Core => ({ x: r(), y: r(), arms: (r() < 0.5 ? -1 : 1) * (r() < 0.4 ? 2 : 1) })
      // con tanti stati il caso puro si addormenta in campiture vuote: si parte da quattro nuclei
      const cores = kind.states === 3 ? [] : [0, 1, 2, 3].map((i): Core => ({ ...place(random), x: ((i % 2) + 0.2 + 0.6 * random()) / 2, y: ((i >> 1) + 0.2 + 0.6 * random()) / 2 }))
      return {
        name: 'riccioli',
        macro: { cell, states: kind.states, period: span(5, 7) * (kind.states === 3 ? 0.6 : 1), range: step, inner: step, need: kind.need, square: 2, edge: 0, cores },
        micro: lace(cell % 24 ? 10 : 12),
        type: 15,
        scores: (words) => {
          if (words) {
            const thin: Score = kind.states === 3 ? [[FULL, 1], [NONE, 2]] : pick<Score>([[[NONE, 1], [FULL, 2], [NONE, 5]], [[NONE, 1], [FULL, 1], [NONE, 4]]])
            const fat: Score = kind.states === 3 ? [[FULL, 1]] : [[FULL, 5], [NONE, 1]]
            return [thin, fat, thin, fat]
          }
          const out: Score = kind.states === 3 ? pick<Score>([[[FULL, 1], [NONE, 2]], [[FULL, 2], [NONE, 1]], [[FULL, 1], [LACE, 1], [NONE, 1]]]) : pick<Score>([[[FULL, 3], [NONE, 5]], [[FULL, 1], [NONE, 1]], [[FULL, 3], [LACE, 2], [NONE, 3]]])
          return [out, negative(out), out, out]
        },
        lace: [[[FULL, 1], [NONE, 1]], [[FULL, 1], [NONE, 1]]],
        zone: { kind: 0, x: 0, y: 0, a: 0, b: 0 },
        // le regole a tanti stati col tempo si spengono: nascite fitte, che ogni pochi giri coprono tutto
        renew: kind.states === 3 ? span(16, 24) : span(8, 12),
        born: place,
      }
    },
  ]
  return layouts[pick([0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5])]()
}

const SCORE_MAX = 120
