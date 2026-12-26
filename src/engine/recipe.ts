// la ricetta: dal seed escono tutte le scelte di una composizione. dati puri, nessuno stato.
import { hash, lerp, rng } from './noise'
import { makePalette, paletteDistance, pick } from './palette'
import type { FontId, PixelStyle, Recipe, SystemId, TypeStyle } from './types'

export const SYSTEM_IDS: readonly SystemId[] = [
  'crescita', 'interferenza', 'divisione', 'flusso', 'spirali', 'erosione', 'ripetizione', 'moduli',
]

const SEEDS = 2 ** 31

type Random = () => number
type Range = readonly [number, number]

const between = (random: Random, [a, b]: Range): number => a + (b - a) * random()

/** ogni scelta ha il suo generatore: ritoccarne una non cambia le altre */
const stream = (seed: number, id: number): Random => rng(Math.floor(hash(seed, id) * 2 ** 32))

// ---- caratteri ----

/** un taglio: valori fissi o intervalli da cui pescare. quasi tutti neri, perché le lettere vanno riempite di trama */
interface Cut {
  odds: number
  weight: Range
  stretch?: TypeStyle['stretch']
  axes?: Record<string, number | Range>
}

// opsz 144 = disegno da titolo, più stretto e contrastato
const CUTS: Record<FontId, readonly Cut[]> = {
  anybody: [
    { odds: 3, weight: [680, 840], stretch: 'ultra-condensed' },
    { odds: 1.5, weight: [420, 600], stretch: 'ultra-condensed' },
    { odds: 1, weight: [820, 900], stretch: 'condensed' },
    { odds: 3, weight: [800, 900], stretch: 'extra-expanded' },
    { odds: 0.6, weight: [520, 620], stretch: 'extra-expanded' },
  ],
  flex: [
    { odds: 2, weight: [680, 860], stretch: 'ultra-condensed', axes: { opsz: 144 } },
    { odds: 1, weight: [480, 600], stretch: 'ultra-condensed', axes: { opsz: 144 } },
    { odds: 1.5, weight: [850, 900], stretch: 'extra-expanded', axes: { opsz: 144, XTRA: [560, 603] } },
    // aste sottili e traverse grosse, e il contrario. più nere di così si chiudono gli occhielli e la e diventa una o
    { odds: 1.5, weight: [680, 800], stretch: 'extra-expanded', axes: { opsz: 144, XOPQ: 27, YOPQ: [115, 135], YTLC: 570 } },
    { odds: 1, weight: [800, 900], stretch: 'normal', axes: { opsz: 144, XOPQ: 175, YOPQ: [25, 40] } },
    // minuscole basse sotto aste altissime, e minuscole alte quanto le maiuscole
    { odds: 1.5, weight: [640, 720], stretch: 'semi-condensed', axes: { opsz: 144, YOPQ: [55, 75], YTLC: 416, YTUC: 760, YTAS: 854 } },
    { odds: 1, weight: [850, 900], stretch: 'normal', axes: { opsz: 144, YTLC: 570, YTUC: 528, YTAS: 649 } },
    { odds: 1, weight: [850, 900], stretch: 'condensed', axes: { opsz: 144, slnt: -10 } },
  ],
  fraunces: [
    { odds: 2, weight: [860, 900], axes: { opsz: 144, SOFT: 0, WONK: 1 } },
    { odds: 2, weight: [860, 900], axes: { opsz: 144, SOFT: 100, WONK: 1 } },
    { odds: 2, weight: [860, 900], axes: { opsz: 9, SOFT: [70, 100], WONK: 0 } },
    { odds: 1, weight: [660, 760], axes: { opsz: 144, SOFT: [0, 100], WONK: 1 } },
  ],
  // ELSH sceglie il tassello. tra 3.5 e 5.5, tra 8.5 e 10.5 e attorno a 0 e 14 le lettere quasi spariscono; a 1 è un dente di sega, da 12.5 un fiore, a 16 un cuore
  handjet: [
    { odds: 1, weight: [820, 900], axes: { ELSH: [1.5, 1.8], ELGR: 1 } },
    { odds: 2, weight: [700, 900], axes: { ELSH: [1.8, 3], ELGR: 1 } },
    { odds: 1, weight: [800, 900], axes: { ELSH: [6.5, 8.2], ELGR: 1 } },
    { odds: 1.5, weight: [840, 900], axes: { ELSH: [11.2, 12], ELGR: 1 } },
    { odds: 2, weight: [860, 900], axes: { ELSH: [11, 12], ELGR: 2 } },
  ],
}
const FONT_IDS = Object.keys(CUTS) as FontId[]

function makeType(random: Random): TypeStyle {
  const font = FONT_IDS[Math.floor(random() * FONT_IDS.length)]
  const cut = pick(random, CUTS[font], (c) => c.odds)
  const axes: Record<string, number> = {}
  for (const [tag, v] of Object.entries(cut.axes ?? {})) {
    axes[tag] = typeof v === 'number' ? v : Math.round(between(random, v) * 10) / 10
  }
  return { font, weight: Math.round(between(random, cut.weight)), stretch: cut.stretch ?? 'normal', axes }
}

// ---- pixel ----

function makePixel(random: Random, scale: number): PixelStyle {
  // un terzo delle composizioni resta quasi tutto vettoriale
  const amount = random() < 1 / 3 ? random() * 0.08 : lerp(0.12, 0.6, random())
  // celle minuscole o enormi: con i motivi grandi vincono le enormi, con la trama fine le minuscole
  const odds: [number, number][] = [
    [16, lerp(3.2, 1, scale)], [24, lerp(1.2, 0.6, scale)], [32, 0.8], [48, lerp(0.6, 1.4, scale)], [64, lerp(1.4, 3.4, scale)],
  ]
  const [cell] = pick(random, odds, (o) => o[1])
  return { cell, amount, mode: random() < 0.5 ? 'celle' : 'retino' }
}

// ---- ricetta ----

export function makeRecipe(seed: number): Recipe {
  const random = stream(seed, 1)
  const system = SYSTEM_IDS[Math.floor(random() * SYSTEM_IDS.length)]
  // gli estremi escono più spesso del centro: o trama finissima o motivi enormi
  const scale = (1 - Math.cos(Math.PI * random())) / 2
  return {
    seed,
    system,
    scale,
    speed: 0.5 + 1.1 * random() ** 2,
    margin: random() < 0.5 ? 0 : between(random, [0.04, 0.08]),
    pixel: makePixel(stream(seed, 2), scale),
    type: makeType(stream(seed, 3)),
    palette: makePalette(stream(seed, 4)),
  }
}

/** un seed a caso, mai con lo stesso sistema del precedente e con colori che si vedono cambiare */
export function nextSeed(previous: number): number {
  const before = makeRecipe(previous)
  let best = -1
  let bestDistance = -1
  for (let i = 0; i < 12 || best < 0; i++) {
    const seed = Math.floor(Math.random() * SEEDS)
    const { system, palette } = makeRecipe(seed)
    if (system === before.system) continue
    const d = paletteDistance(palette, before.palette)
    if (d > 0.85) return seed
    if (d > bestDistance) {
      best = seed
      bestDistance = d
    }
  }
  return best
}
