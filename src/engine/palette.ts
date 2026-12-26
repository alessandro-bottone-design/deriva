// tre tinte piatte alla volta, come una serigrafia. si ragiona in oklch, si esce in srgb.
import type { Palette } from './types'

type Random = () => number

/** un colore già in srgb, con quello che serve per confrontarlo */
interface Tint {
  hex: string
  /** luminanza wcag */
  y: number
  lab: [number, number, number]
  hue: number
}

/** gradazione di partenza in oklch. il tetto al croma toglie il verde e il fucsia da evidenziatore */
type Shade = readonly [hue: number, light: number, maxChroma: number, weight: number]

// ogni tinta alla chiarezza in cui rende di più. i passi sono regolari per l'occhio, non in gradi:
// così rossi e gialli pesano quanto blu e viola.
const BRIGHT: readonly Shade[] = [
  [28, 0.68, 0.22, 1], [43, 0.7, 0.24, 1.2], [68, 0.8, 0.2, 1], [98, 0.9, 0.2, 1.1], [118, 0.91, 0.2, 1], [143, 0.83, 0.18, 0.9],
  [165, 0.86, 0.14, 0.9], [200, 0.85, 0.14, 1], [235, 0.78, 0.14, 0.9], [278, 0.68, 0.18, 0.8], [305, 0.77, 0.14, 0.5],
  [330, 0.79, 0.19, 0.8], [355, 0.78, 0.17, 1.1],
]
// senza le tinte tra arancio e lime: scurite diventano marroni e oliva
const FULL: readonly Shade[] = [
  [29, 0.59, 0.24, 1.3], [17, 0.54, 0.21, 0.9], [150, 0.5, 0.15, 0.9], [185, 0.48, 0.1, 0.5], [250, 0.5, 0.18, 0.8], [267, 0.47, 0.28, 1.2],
  [285, 0.45, 0.26, 0.6], [356, 0.56, 0.22, 0.7],
]
const DEEP: readonly Shade[] = [
  [8, 0.31, 0.13, 1.3], [24, 0.31, 0.12, 0.8], [345, 0.3, 0.13, 0.8], [305, 0.27, 0.15, 0.7], [268, 0.28, 0.16, 1], [235, 0.3, 0.08, 0.7],
  [190, 0.31, 0.06, 0.6], [155, 0.32, 0.08, 1],
]

// ---- colore ----

function toLinear(l: number, c: number, hue: number): [number, number, number] {
  const a = c * Math.cos((hue * Math.PI) / 180), b = c * Math.sin((hue * Math.PI) / 180)
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ]
}

/** il croma più alto che lo schermo sa mostrare con questa chiarezza e questa tinta */
function maxChroma(l: number, hue: number): number {
  let low = 0, high = 0.4
  for (let i = 0; i < 18; i++) {
    const c = (low + high) / 2
    if (toLinear(l, c, hue).every((v) => v >= -1e-4 && v <= 1.0001)) low = c
    else high = c
  }
  return low
}

/** legge un colore #rrggbb */
export function readTint(hex: string): Tint {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  const x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const lab: Tint['lab'] = [
    0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z,
    1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z,
    0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z,
  ]
  return {
    hex,
    y: 0.2126 * r + 0.7152 * g + 0.0722 * b,
    lab,
    hue: ((Math.atan2(lab[2], lab[1]) * 180) / Math.PI + 360) % 360,
  }
}

/** vivid = quota del croma massimo. se un colore non sta in srgb perde solo croma, mai tinta o chiarezza */
function tint(l: number, vivid: number, hue: number, maxC = 0.4): Tint {
  const rgb = toLinear(l, Math.min(maxChroma(l, hue) * vivid, maxC), hue).map((v) => {
    const k = Math.min(1, Math.max(0, v))
    const s = k <= 0.0031308 ? 12.92 * k : 1.055 * k ** (1 / 2.4) - 0.055
    return Math.round(s * 255).toString(16).padStart(2, '0')
  })
  return readTint(`#${rgb.join('')}`)
}

export function contrast(a: { y: number }, b: { y: number }): number {
  return (Math.max(a.y, b.y) + 0.05) / (Math.min(a.y, b.y) + 0.05)
}

/** distanza a occhio in oklab. a e b contano doppio, altrimenti vince sempre la chiarezza */
export function distance(a: Tint, b: Tint): number {
  return Math.hypot(a.lab[0] - b.lab[0], 2 * (a.lab[1] - b.lab[1]), 2 * (a.lab[2] - b.lab[2]))
}

/**
 * quanto cambia tra due palette: 0 = uguali, 1 = tutta un'altra cosa. conta soprattutto il fondo.
 * oltre una certa distanza non si guadagna altro, così neri e bianchi non escono più spesso dei colori
 */
export function paletteDistance(a: Palette, b: Palette): number {
  const d = (k: keyof Palette) => Math.min(1, distance(readTint(a[k]), readTint(b[k])) / 0.45)
  return 0.6 * d('ground') + 0.3 * d('ink') + 0.1 * d('accent')
}

const hueGap = (a: number, b: number): number => Math.abs(((((a - b) % 360) + 540) % 360) - 180)

// ---- scelta ----

export const MIN_ACCENT_CONTRAST = 1.8
export const MIN_ACCENT_DISTANCE = 0.34

/** estrae un elemento, con probabilità proporzionale al peso */
export function pick<T>(random: Random, list: readonly T[], weight: (item: T) => number): T {
  const weights = list.map(weight)
  let k = random() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < list.length; i++) if ((k -= weights[i]) < 0) return list[i]
  return list[weights.indexOf(Math.max(...weights))]
}

/** come stanno insieme due tinte: vicine o lontane sì, a metà strada meno */
function harmony(a: number, b: number): number {
  const gap = hueGap(a, b)
  const isRed = (h: number) => hueGap(h, 25) < 28
  const isGreen = (h: number) => hueGap(h, 168) < 45
  const isCold = (h: number) => hueGap(h, 250) < 62
  // rosso e verde fanno natale, rosso e ciano ballano, blu e viola tra loro fanno schermata tecnologica
  if ((isRed(a) && isGreen(b)) || (isRed(b) && isGreen(a))) return 0.05
  if (isCold(a) && isCold(b)) return 0.15
  return gap < 30 ? 0.7 : gap < 60 ? 0.35 : gap < 80 ? 0.6 : 1
}

/** sceglie una gradazione che stia bene con la tinta data e le dà un po' di gioco: due verdi non sono mai lo stesso */
function shade(random: Random, list: readonly Shade[], beside?: number): Shade {
  const [hue, light, max, weight] = pick(random, list, (s) => s[3] * (beside === undefined ? 1 : harmony(s[0], beside)))
  return [hue + (random() - 0.5) * 12, light + (random() - 0.5) * 0.04, max, weight]
}

const paint = ([hue, light, max]: Shade, vivid = 1): Tint => tint(light, vivid, hue, max)

/** la gradazione data, spostata in chiarezza finché stacca abbastanza dal fondo */
function inkOn(ground: Tint, [hue, light, max]: Shade, min: number): Tint {
  const step = ground.lab[0] > light ? -0.01 : 0.01
  // un rosso che si scurisce deve virare al borgogna, non al marrone
  const turn = hueGap(hue, 28) < 14 && step < 0 ? 1.5 : 0
  let ink = tint(light, 1, hue, max)
  for (let i = 1; contrast(ground, ink) < min && i < 60; i++) ink = tint(light + i * step, 1, hue - i * turn, max)
  return ink
}

type Pair = [ground: Tint, ink: Tint]

const FAMILIES: { weight: number; make: (random: Random) => Pair }[] = [
  // fondo squillante, inchiostro scurissimo ma colorato
  {
    weight: 30,
    make(random) {
      const s = shade(random, BRIGHT)
      const ground = paint(s, random() < 0.75 ? 1 : 0.65)
      return [ground, inkOn(ground, shade(random, DEEP, s[0]), 4.6)]
    },
  },
  // carta tinta, inchiostro pieno
  {
    weight: 19,
    make(random) {
      const [hue] = shade(random, BRIGHT)
      // i viola pallidi sanno di cosmetico: la carta resta tra rosa, crema e menta
      const paper = hueGap(hue, 295) < 45 ? 100 + random() * 30 : hue
      const ground = tint(0.9 + random() * 0.05, 1, paper, 0.045 + random() * 0.06)
      return [ground, inkOn(ground, shade(random, random() < 0.7 ? FULL : DEEP, paper), 4.6)]
    },
  },
  // quasi nero con un colore acido
  {
    weight: 13,
    make(random) {
      const ground = random() < 0.35 ? readTint('#000000') : tint(0.15 + random() * 0.04, 1, random() * 360, 0.035)
      return [ground, inkOn(ground, shade(random, BRIGHT.filter((s) => hueGap(s[0], 275) > 45)), 4.6)]
    },
  },
  // due colori forti che si reggono solo sul salto di chiarezza
  {
    weight: 21,
    make(random) {
      const s = shade(random, BRIGHT)
      const light = tint(s[1] + 0.04, 1, s[0], s[2])
      const full = inkOn(light, shade(random, FULL, s[0]), 3.1)
      return random() < 0.55 ? [light, full] : [full, light]
    },
  },
  // fondo profondo e saturo, inchiostro chiaro
  {
    weight: 11,
    make(random) {
      const s = shade(random, DEEP)
      const ground = paint(s)
      return [ground, inkOn(ground, shade(random, BRIGHT, s[0]), 4.6)]
    },
  },
  // bianco e nero: tutto il colore sta nell'accento
  {
    weight: 6,
    make(random) {
      const white = readTint('#f4f4f1'), black = readTint('#0b0b0b')
      return random() < 0.5 ? [white, black] : [black, white]
    },
  },
]

function accentFor(random: Random, ground: Tint, ink: Tint): Tint {
  const isGrey = (t: Tint) => Math.hypot(t.lab[1], t.lab[2]) < 0.02
  const options = [
    ...[...BRIGHT, ...FULL.filter((s) => s[2] > 0.2)].map((s) => shade(random, [s])),
    // quasi bianco, crema e quasi nero
    [ground.hue, 0.97, 0.02, 1.6] as Shade,
    [105, 0.97, 0.07, 1.2] as Shade,
    [ink.hue, 0.13, 0.03, 0.8] as Shade,
  ].map((s) => {
    const color = paint(s)
    const gap = Math.min(distance(color, ground), distance(color, ink))
    const onGround = contrast(color, ground)
    // spesso cade sopra l'inchiostro: deve staccare anche da lì
    const onInk = contrast(color, ink)
    if (onGround < MIN_ACCENT_CONTRAST || onInk < 1.35 || gap < MIN_ACCENT_DISTANCE) return { color, weight: 0 }
    const pop = Math.min(1, onGround - 1.5) * Math.min(1, onInk - 1.25)
    const beside = [ground, ink].filter((t) => !isGrey(t)).reduce((k, t) => k * harmony(s[0], t.hue), 1)
    return { color, weight: s[3] * pop * beside * gap }
  })
  return pick(random, options, (o) => o.weight).color
}

export function makePalette(random: Random): Palette {
  const [ground, ink] = pick(random, FAMILIES, (f) => f.weight).make(random)
  return { ground: ground.hex, ink: ink.hex, accent: accentFor(random, ground, ink).hex }
}
