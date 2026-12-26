// la zona che si rompe in pixel: dove sta, che forma ha, come si muove.
import { clamp, hash, rng, smooth } from './noise'
import type { Recipe } from './types'

type Kind = 'blocchi' | 'righe' | 'colonne' | 'fasce' | 'gradini' | 'disco'

export interface Zone {
  /** misura della griglia, in blocchi */
  readonly cols: number
  readonly rows: number
  /** lato di un blocco, in celle */
  readonly block: readonly [number, number]
  /**
   * per ogni blocco il suo posto in classifica, 0..1: 0 = il cuore della zona, 1 = l'ultimo a cedere.
   * rompere i blocchi sotto k vuol dire rompere una quota k di superficie, qualunque sia la forma.
   */
  readonly rank: Float32Array
  /** due blocchi in accento: colonna e riga, uno dietro l'altro */
  readonly spots: Float32Array
  /** vero se nel cuore le celle raddoppiano */
  readonly double: boolean
  update(flow: number): void
}

/** oscillazione che non si ripete, -1..1 */
const wander = (t: number, phase: number) => 0.6 * Math.sin(t + phase * 6.283) + 0.4 * Math.sin(t * 0.618 + phase * 17.1)

/** valore casuale di una riga, che cambia piano da un'epoca alla successiva */
function drift(i: number, t: number, seed: number): number {
  const at = t + hash(i, seed, 7) * 5
  const n = Math.floor(at)
  const a = hash(i, n, seed)
  return a + (hash(i, n + 1, seed) - a) * smooth(0.6, 1, at - n)
}

/** cols e rows in celle; unit = quante celle stanno sul lato corto */
export function createZone(recipe: Recipe, cellCols: number, cellRows: number, unit: number): Zone {
  const seed = recipe.seed & 0xffffff
  const random = rng(seed ^ 0x2f6b1d)
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]
  const kind = pick<Kind>(['blocchi', 'blocchi', 'righe', 'righe', 'colonne', 'fasce', 'gradini', 'disco'])

  // misura dei blocchi in frazione di lato corto, poi arrotondata a celle intere
  const size: Record<Kind, [number, number]> = {
    blocchi: [0.09, 0.09],
    righe: [0.06, 0.028],
    colonne: [0.028, 0.06],
    fasce: [0.12, 0.05],
    gradini: [0.07, 0.07],
    disco: [0.034, 0.034],
  }
  const grow = 0.8 + random() * 0.7
  const double = random() < 0.5
  // blocchi pari: le celle doppie ci stanno intere
  const step = double ? 2 : 1
  const block = size[kind].map((v) => Math.max(1, Math.round((v * grow * unit) / step)) * step) as [number, number]
  const cols = Math.ceil(cellCols / block[0])
  const rows = Math.ceil(cellRows / block[1])
  const halfX = cellCols / unit / 2
  const halfY = cellRows / unit / 2
  const long = Math.max(halfX, halfY)

  const parts = Array.from({ length: kind === 'blocchi' ? 2 + Math.floor(random() * 2) : 2 }, (_, i) => ({
    x: random(),
    y: random(),
    // la prima parte comanda, le altre fanno da contrappunto
    size: i ? 0.35 + random() * 0.3 : 1,
    flat: 0.4 + random() * 1.8,
  }))
  const lean = random() * Math.PI * 2
  const ring = random() < 0.4 ? 0.25 + random() * 0.2 : 0

  /** quanto un punto appartiene alla zona. conta solo l'ordine dei valori, non la scala */
  function field(x: number, y: number, col: number, row: number, t: number): number {
    const [a, b] = parts
    const ax = wander(t, a.x) * halfX * 0.7
    const ay = wander(t * 0.83, a.y) * halfY * 0.7
    switch (kind) {
      case 'blocchi': {
        let best = -9
        for (const p of parts) {
          const dx = Math.abs(x - wander(t, p.x) * halfX * 0.8) / p.flat
          const dy = Math.abs(y - wander(t * 0.83, p.y) * halfY * 0.8) * p.flat
          best = Math.max(best, p.size * 0.3 - Math.max(dx, dy))
        }
        return best + hash(col, row, seed) * 0.05
      }
      case 'righe':
        return drift(row, t * 2, seed) * halfX * 1.3 - Math.abs(x - ax) - Math.max(0, Math.abs(y - ay) - halfY * 0.35) * 1.6
      case 'colonne':
        return drift(col, t * 2, seed) * halfY * 1.3 - Math.abs(y - ay) - Math.max(0, Math.abs(x - ax) - halfX * 0.35) * 1.6
      case 'fasce': {
        const cut = drift(col, t, seed) * 0.05
        const first = 0.3 - Math.abs(y - ay)
        const second = 0.3 * b.size - Math.abs(y - wander(t * 0.7, b.y) * halfY * 0.9)
        return Math.max(first, second) + cut
      }
      case 'gradini': {
        const angle = lean + wander(t * 0.4, a.x) * 0.8
        return x * Math.cos(angle) + y * Math.sin(angle) + hash(col, row, seed) * 0.04
      }
      case 'disco': {
        const d = Math.hypot(x - ax, y - ay)
        return -Math.abs(d - ring * (1 + 0.3 * wander(t, b.x))) + (d > long ? -1 : 0)
      }
    }
  }

  const rank = new Float32Array(cols * rows)
  const values = new Float32Array(cols * rows)
  const sorted = new Float32Array(cols * rows)
  const spots = new Float32Array(4)

  return {
    cols,
    rows,
    block,
    rank,
    spots,
    double,
    update(flow) {
      const t = flow * 0.09 + 20
      for (let i = 0; i < 2; i++) {
        spots[i * 2] = Math.floor((0.5 + 0.45 * wander(t * 1.3, lean + i * 0.31)) * cols)
        spots[i * 2 + 1] = Math.floor((0.5 + 0.45 * wander(t * 1.1, lean + i * 0.47 + 0.2)) * rows)
      }
      for (let row = 0, i = 0; row < rows; row++) {
        const y = ((row + 0.5) * block[1]) / unit - halfY
        for (let col = 0; col < cols; col++, i++) {
          const x = ((col + 0.5) * block[0]) / unit - halfX
          values[i] = field(x, y, col, row, t) + hash(row, col, 3) * 1e-3
        }
      }
      sorted.set(values)
      sorted.sort()
      for (let i = 0; i < values.length; i++) {
        let lo = 0
        let hi = sorted.length
        while (lo < hi) {
          const mid = (lo + hi) >> 1
          if (sorted[mid] < values[i]) lo = mid + 1
          else hi = mid
        }
        rank[i] = clamp(1 - (lo + 0.5) / sorted.length)
      }
    },
  }
}
