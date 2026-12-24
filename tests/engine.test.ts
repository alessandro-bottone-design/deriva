import { describe, expect, it, vi } from 'vitest'

// senza dom: la maschera di testo diventa un disegno fisso che dipende solo dal contenuto
vi.mock('../src/engine/textmask', () => ({
  clearMasks: () => {},
  textMask: (lines: string[], cols: number, rows: number) => {
    const text = lines.join('')
    return Float32Array.from({ length: Math.max(0, cols * rows) }, (_, i) => {
      const x = i % cols
      const y = (i / cols) | 0
      const inside = x > cols * 0.2 && x < cols * 0.8 && y > rows * 0.3 && y < rows * 0.7
      return inside && text && (text.charCodeAt((x >> 2) % text.length) + (y >> 1)) % 3 ? 1 : 0
    })
  },
}))

import { compose } from '../src/engine/compose'
import { CELLS, FORMATS, snapCell } from '../src/engine/formats'
import { Grid } from '../src/engine/grid'
import { loopNoise, makeNoise } from '../src/engine/noise'
import { Lru } from '../src/engine/lru'
import type { FormatId, SceneConfig, SceneId } from '../src/engine/types'
import { displayLines, normalizeWords } from '../src/engine/words'
import { SCENE_MAP, SCENES } from '../src/scenes'
import type { SceneSource } from '../src/scenes/types'

const WORDS = ['forma', 'segnale', 'rumore', 'ciclo', 'il codice è design']
const BAND = 2

const config = (id: SceneId, extra: Partial<SceneConfig> = {}): SceneConfig => ({
  cell: 32,
  duration: SCENE_MAP[id].duration,
  speed: 1,
  ramp: 'classico',
  seed: 7,
  p: {},
  ...extra,
})

/** il contenuto senza testata e piede (timecode e barre di avanzamento) */
function body(g: Grid): string[] {
  const out: string[] = []
  for (let i = BAND * g.cols; i < (g.rows - BAND) * g.cols; i++) out.push(`${g.chars[i]}|${g.fg[i]}|${g.bg[i]}`)
  return out
}

const changed = (a: string[], b: string[]) => a.reduce((n, v, i) => n + (v === b[i] ? 0 : 1), 0)

const variants: [string, SceneId, Record<string, string | number>, SceneSource | null][] = [
  ...SCENES.map((s) => [s.id, s.id, {}, null] as [string, SceneId, Record<string, string>, null]),
  ['segnale senza cambi', 'signal', { shuffle: 1 }, null],
  ['terreno', 'voyage', { phase: 'terreno' }, null],
  ['salto', 'voyage', { phase: 'salto' }, null],
  ['tunnel', 'voyage', { phase: 'tunnel' }, null],
  ['immagine', 'solid', {}, { name: 'foto', sample: (c, r) => Float32Array.from({ length: c * r }, (_, i) => (i % 7) / 7) }],
  [
    'modello',
    'solid',
    {},
    { name: 'tri', mesh: { positions: Float32Array.from([-1, -1, 0, 1, -1, 0, 0, 1, 0.5]), faces: Uint32Array.from([0, 1, 2]) } },
  ],
]

describe.each(variants)('%s', (_, id, p, source) => {
  const noise = makeNoise(7)
  const grid = new Grid('h', 32)
  const scene = SCENE_MAP[id]
  const defaults = Object.fromEntries(scene.params.map((d) => [d.key, d.def]))
  const env = { p: { ...defaults, ...p }, seed: 7, words: WORDS, noise, ramp: [...' .:-=+*#%@'], source }
  const at = (t: number) => {
    grid.clear()
    scene.render(grid, t, env)
    return body(grid)
  }

  it('t = 1 coincide con t = 0', () => {
    expect(changed(at(0), at(1))).toBe(0)
  })

  it('la giuntura non salta più di un fotogramma qualsiasi', () => {
    const frames = scene.duration * 30
    let previous = at(0)
    const first = previous
    let worst = 0
    for (let i = 1; i < frames; i++) {
      const next = at(i / frames)
      worst = Math.max(worst, changed(previous, next))
      previous = next
    }
    // 10% di tolleranza: nel terminale ogni battuta è uno stacco, di ampiezza variabile
    expect(changed(previous, first)).toBeLessThanOrEqual(worst * 1.1)
  })
})

describe('robustezza', () => {
  const cases: [string, string][] = [
    ['vuoto', ''],
    ['solo emoji', '🔥🔥\n🚀'],
    ['lunghissima', 'supercalifragilistichespiralidoso'.repeat(5)],
    ['frase', 'uno due tre quattro cinque sei sette otto nove dieci'],
  ]

  it.each(cases)('parole: %s', (_, raw) => {
    const words = normalizeWords(raw)
    for (const scene of SCENES) {
      for (const cell of [8, 32]) {
        const g = new Grid('v', cell)
        for (const u of [0, 0.3, 0.5, 0.8]) compose(g, scene.id, config(scene.id, { cell }), u, words, makeNoise(1), null)
        expect(g.chars).toHaveLength(g.cols * g.rows)
        expect(g.chars.every((c) => typeof c === 'string' && c.length === 1)).toBe(true)
        expect(g.chars.join('')).toBe(g.chars.join('').toLocaleLowerCase('it'))
      }
    }
  })

  it('normalizza in minuscolo e toglie ciò che il font non ha', () => {
    expect(normalizeWords('  CIAO 🔥 Mondo \n\n漢字\nPERCHÉ')).toEqual(['ciao mondo', 'perché'])
    expect(displayLines('a'.repeat(40)).every((l) => l.length <= 12)).toBe(true)
    expect(displayLines('uno due tre quattro cinque sei sette otto nove').length).toBeLessThanOrEqual(5)
  })

  it('i margini della griglia sono multipli di 8 e almeno 24 px', () => {
    for (const format of Object.keys(FORMATS) as FormatId[]) {
      for (const cell of CELLS) {
        const g = new Grid(format, cell)
        expect(g.ox % 8).toBe(0)
        expect(g.oy % 8).toBe(0)
        expect(g.ox).toBeGreaterThanOrEqual(24)
        expect(g.oy).toBeGreaterThanOrEqual(24)
        expect(g.W - g.ox - g.cols * g.cw).toBeGreaterThanOrEqual(24)
        // niente margini larghi: la griglia prende tutte le celle che ci stanno
        expect(g.W - g.ox * 2 - g.cols * g.cw).toBeLessThan(16)
        expect(g.ox).toBeLessThanOrEqual(40)
        expect(g.oy).toBeLessThanOrEqual(40)
      }
    }
    expect(snapCell(18)).toBe(16)
  })

  it('il rumore si chiude e le cache restano limitate', () => {
    const n = makeNoise(3)
    expect(loopNoise(n, 0.3, 0.7, 0)).toBe(loopNoise(n, 0.3, 0.7, 1))
    const lru = new Lru<number, number>(3)
    for (let i = 0; i < 10; i++) lru.get(i, () => i)
    expect(lru.size).toBe(3)
  })
})
