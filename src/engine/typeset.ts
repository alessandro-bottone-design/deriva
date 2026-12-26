// impaginazione: come una parola riempie il fotogramma. misure in lati corti, y verso il basso.
import { clamp } from './noise'
import type { TypeStyle } from './types'

/** corpo con cui si misura e si disegna: grande, così il font usa il suo disegno da titolo */
export const EM = 1000

export const STRETCHES: TypeStyle['stretch'][] = [
  'ultra-condensed', 'extra-condensed', 'condensed', 'semi-condensed', 'normal',
  'semi-expanded', 'expanded', 'extra-expanded', 'ultra-expanded',
]

/** i caratteri a disposizione per comporre, dal più stretto al più largo */
export interface Cut {
  font: string
  /** distanza dalla larghezza scelta dalla ricetta, 0..1 */
  far: number
}

interface Ink {
  left: number
  width: number
  ascent: number
  height: number
}

export interface Row {
  text: string
  font: string
  ink: Ink
  x: number
  y: number
  w: number
  h: number
}

export interface Setting {
  rows: Row[]
  /** quarti di giro */
  turn: -1 | 0 | 1
}

// quanto si può stirare in altezza senza che il disegno si rovini
const TALL: Record<TypeStyle['font'], [number, number]> = {
  anybody: [0.7, 2.4],
  flex: [0.75, 2],
  fraunces: [0.8, 1.65],
  handjet: [0.75, 1.8],
}

export function measure(ctx: CanvasRenderingContext2D, font: string, text: string): Ink {
  ctx.font = font
  const m = ctx.measureText(text)
  return {
    left: m.actualBoundingBoxLeft / EM,
    width: Math.max(0.05, (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / EM),
    ascent: m.actualBoundingBoxAscent / EM,
    height: Math.max(0.05, (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / EM),
  }
}

const VOWEL = /[aeiouyà-æè-ïò-öù-ü]/
const TOGETHER = /^(?:[bcdfgptv][lr]|[cgpst]h|gn|gl|qu)$/

/** sillabe all'italiana, quanto basta per andare a capo senza rovinare la lettura */
export function syllables(word: string): string[] {
  const out: string[] = []
  let start = 0
  for (let i = 1; i < word.length; i++) {
    // da vocale a gruppo di consonanti a vocale
    if (!VOWEL.test(word[i - 1]) || VOWEL.test(word[i])) continue
    let end = i
    while (end < word.length && !VOWEL.test(word[end])) end++
    if (end === word.length) break
    const group = word.slice(i, end)
    let cut = i
    if (group.length > 1 && !(group[0] === 's' && group[1] !== 's')) cut = TOGETHER.test(group.slice(-2)) ? end - 2 : i + 1
    if (/[-’]/.test(group)) cut = i + group.search(/[-’]/) + 1
    if (cut - start > 0) out.push(word.slice(start, cut))
    start = cut
    i = end
  }
  out.push(word.slice(start))
  return out
}

interface Split {
  rows: string[]
  /** quante volte si spezza dentro una parola */
  broken: number
}

/** i modi più equilibrati di mettere il testo su n righe */
export function splits(text: string, maxRows: number): Split[] {
  const units = text.split(' ').flatMap((word) => {
    const parts = word.length > 5 ? syllables(word) : [word]
    return parts.map((part, i) => ({ part, space: i === parts.length - 1 }))
  })
  const best = new Map<number, Split & { cost: number }>()
  const walk = (at: number, rows: string[], broken: number) => {
    if (at === units.length) {
      const sizes = rows.map((r) => r.length)
      // con uno spazio a disposizione non si spezza una parola
      const cost = Math.max(...sizes) - Math.min(...sizes) + broken * (text.includes(' ') ? 8 : 1.5)
      const old = best.get(rows.length)
      if (!old || cost < old.cost) best.set(rows.length, { rows, broken, cost })
      return
    }
    if (rows.length === maxRows) return
    let row = ''
    for (let i = at; i < units.length; i++) {
      row += units[i].part
      walk(i + 1, [...rows, row], broken + (units[i].space ? 0 : 1))
      if (units[i].space) row += ' '
    }
  }
  walk(0, [], 0)
  const out: Split[] = [...best.values()]
  // le parole cortissime stanno anche in colonna, una lettera per riga
  if (text.length > 1 && text.length <= 5 && !text.includes(' ') && text.length <= maxRows) out.push({ rows: [...text], broken: 1 })
  return out
}

const GAP = 0.03
const MARGIN = 0.05
const BLEED = 0.05
const SLIM = /[1!iìíjltfr’-]/

export function compose(ctx: CanvasRenderingContext2D, text: string, cuts: Cut[], font: TypeStyle['font'], aspect: number, random: () => number): Setting {
  const W = Math.max(1, aspect)
  const H = Math.max(1, 1 / aspect)
  const tall = TALL[font]
  // un lato può sbordare: la lettera tagliata dal margine fa manifesto
  const bleed = random() < 0.3 && text.length > 2 ? Math.floor(random() * 4) : -1
  const align = Math.floor(random() * 3) / 2
  const anchor = Math.floor(random() * 4)
  const accent = random() < 0.35 ? random() : -1
  const spin = random() < 0.6 ? -1 : 1

  const found: { setting: Setting; score: number }[] = []
  for (const turn of (aspect < 1 && text.length > 3 ? [0, spin] : [0]) as Setting['turn'][]) {
    const [fw, fh] = turn ? [H, W] : [W, H]
    for (const { rows, broken } of splits(text, turn ? 2 : fh > fw ? 5 : 3)) {
      const box = { l: MARGIN, r: fw - MARGIN, t: MARGIN, b: fh - MARGIN }
      // una lettera stretta sul bordo sparirebbe del tutto
      if (bleed === 0 && !rows.some((r) => SLIM.test(r[0]))) box.l = -BLEED
      if (bleed === 1 && !rows.some((r) => SLIM.test(r.at(-1)!))) box.r = fw + BLEED
      if (bleed === 2) box.t = -BLEED
      if (bleed === 3) box.b = fh + BLEED
      const bw = box.r - box.l
      const bh = box.b - box.t
      const n = rows.length
      const room = bh - GAP * (n - 1)
      const loud = accent < 0 ? -1 : Math.floor(accent * n)
      const total = n + (loud < 0 ? 0 : 0.7)
      let strain = 0
      const out = rows.map((row, i): Row => {
        const want = (room * (i === loud ? 1.7 : 1)) / total
        let pick: { cut: Cut; ink: Ink; cost: number } | null = null
        for (const cut of cuts) {
          const ink = measure(ctx, cut.font, row)
          const cost = Math.abs(Math.log(want / ((bw * ink.height) / ink.width))) + cut.far * 0.5
          if (!pick || cost < pick.cost) pick = { cut, ink, cost }
        }
        const { cut, ink } = pick!
        const natural = (bw * ink.height) / ink.width
        const v = clamp(want / natural, tall[0], tall[1])
        // troppo alta anche schiacciata: si rimpicciolisce e non riempie la riga
        const k = Math.min(1, want / (natural * v))
        strain += Math.abs(Math.log(v))
        return { text: row, font: cut.font, ink, x: 0, y: 0, w: bw * k, h: natural * v * k }
      })
      const used = out.reduce((s, r) => s + r.h, 0)
      const spare = Math.max(0, room - used)
      // lo spazio che avanza sta tutto da una parte, oppure tra le righe
      const lead = anchor === 3 && n > 1 ? spare / (n - 1) : 0
      let y = box.t + (lead ? 0 : (spare * [0, 1, 0.5, 0.5][anchor]))
      for (const r of out) {
        r.x = box.l + (bw - r.w) * align
        r.y = y
        y += r.h + GAP + lead
      }
      const fill = out.reduce((s, r) => s + r.w * r.h, 0) / (bw * bh)
      // girata riempie quasi sempre meglio, ma dritta si legge prima
      found.push({ setting: { rows: out, turn }, score: fill - (0.3 * strain) / n - 0.06 * broken - (turn ? 0.2 : 0) })
    }
  }

  const top = Math.max(...found.map((f) => f.score))
  const odds = found.map((f) => Math.exp((f.score - top) * 11))
  let r = random() * odds.reduce((a, b) => a + b, 0)
  return found[Math.max(0, odds.findIndex((o) => (r -= o) <= 0))].setting
}

/** disegna le righe. `scale` = texel per lato corto, `pad` = bordo in texel */
export function paintSetting(ctx: CanvasRenderingContext2D, { rows, turn }: Setting, aspect: number, scale: number, pad: number): void {
  const W = Math.max(1, aspect)
  const H = Math.max(1, 1 / aspect)
  for (const { text, font, ink, x, y, w, h } of rows) {
    ctx.save()
    ctx.transform(scale, 0, 0, scale, pad, pad)
    if (turn) {
      ctx.translate(W / 2, H / 2)
      ctx.rotate((turn * Math.PI) / 2)
      ctx.translate(-H / 2, -W / 2)
    }
    paintRow(ctx, text, font, ink, x, y, w, h)
    ctx.restore()
  }
}

/** porta l'inchiostro del testo a riempire esattamente il rettangolo */
export function paintRow(ctx: CanvasRenderingContext2D, text: string, font: string, ink: Ink, x: number, y: number, w: number, h: number): void {
  const sx = w / ink.width
  const sy = h / ink.height
  ctx.transform(sx / EM, 0, 0, sy / EM, x + ink.left * sx, y + ink.ascent * sy)
  ctx.font = font
  ctx.fillText(text, 0, 0)
}
