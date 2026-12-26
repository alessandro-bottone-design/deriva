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
import { FORMATS, PIXELS } from '../src/engine/formats'
import { loopNoise, makeNoise } from '../src/engine/noise'
import { Lru } from '../src/engine/lru'
import { Raster } from '../src/engine/raster'
import type { FormatId, ParamValue, PixelSize, SceneConfig, SceneId, SubjectId } from '../src/engine/types'
import { displayLines, normalizeWords } from '../src/engine/words'
import { backgroundMask } from '../src/sources/media'
import { SCENE_MAP, SCENES, SUBJECTS } from '../src/scenes'
import type { SceneSource } from '../src/scenes/types'

const WORDS = ['forma', 'segnale', 'rumore', 'ciclo', 'il codice è design']
const FORMAT_IDS = Object.keys(FORMATS) as FormatId[]

const image: SceneSource = { name: 'foto', sample: (c, r) => Float32Array.from({ length: c * r }, (_, i) => (i % 7) / 7) }

const config = (id: SceneId, extra: Partial<SceneConfig> = {}): SceneConfig => ({
  pixel: 32,
  duration: 4,
  speed: 1,
  seed: 7,
  motion: 1,
  subject: SCENE_MAP[id].subject,
  shape: 'sequenza',
  p: {},
  ...extra,
})

const rasterFor = (id: SceneId, format: FormatId, pixel: PixelSize) => {
  const { w, h } = FORMATS[format]
  return new Raster(w, h, Math.max(1, Math.round(SCENE_MAP[id].dot(pixel))))
}

function frame(id: SceneId, u: number, extra: Partial<SceneConfig> = {}, format: FormatId = 'h', words = WORDS) {
  const conf = config(id, extra)
  const r = rasterFor(id, format, conf.pixel)
  compose(r, id, conf, u, words, makeNoise(conf.seed), conf.subject === 'file' ? image : null)
  return r.data
}

const changed = (a: Uint8Array, b: Uint8Array) => a.reduce((n, v, i) => n + (v === b[i] ? 0 : 1), 0)
const valid = (data: Uint8Array) => data.every((v) => v <= 3)

/** ogni scelta di ogni parametro, presa dalle definizioni del pezzo */
const variants = (id: SceneId): Record<string, ParamValue>[] => [
  {},
  ...SCENE_MAP[id].params.flatMap((def): Record<string, ParamValue>[] => {
    if (def.type === 'select') return def.options.map((o) => ({ [def.key]: o }))
    if (def.type === 'toggle') return [{ [def.key]: !def.def }]
    return [{ [def.key]: def.min }, { [def.key]: def.max }]
  }),
]

describe.each(SCENES.map((s) => s.id))('%s', (id) => {
  it.each([0, 0.5, 1])('il loop si chiude, movimento %s', { timeout: 60_000 }, (motion) => {
    expect(changed(frame(id, 0, { motion }), frame(id, 1, { motion }))).toBe(0)

    const frames = 4 * 30
    let previous = frame(id, 0, { motion })
    const first = previous
    let worst = 0
    for (let i = 1; i < frames; i++) {
      const next = frame(id, i / frames, { motion })
      worst = Math.max(worst, changed(previous, next))
      previous = next
    }
    // la giuntura non salta più di un fotogramma qualsiasi (10% di tolleranza)
    expect(changed(previous, first)).toBeLessThanOrEqual(worst * 1.1)
  })

  it.each(SUBJECTS)('deterministico con soggetto %s', { timeout: 30_000 }, (subject: SubjectId) => {
    for (const u of [0, 0.37, 0.81]) {
      const a = frame(id, u, { subject })
      frame(id, 0.5, { subject, seed: 123 })
      expect(changed(a, frame(id, u, { subject }))).toBe(0)
      expect(valid(a)).toBe(true)
    }
  })

  it('ogni parametro è deterministico e disegna indici validi', { timeout: 60_000 }, () => {
    for (const p of variants(id)) {
      const a = frame(id, 0.3, { p })
      expect(valid(a), JSON.stringify(p)).toBe(true)
      expect(changed(a, frame(id, 0.3, { p })), JSON.stringify(p)).toBe(0)
    }
  })

  it('regge formati, pixel e parole difficili', { timeout: 60_000 }, () => {
    const cases = ['', '🔥🔥\n🚀', 'supercalifragilistichespiralidoso'.repeat(5), 'uno due tre quattro cinque sei sette otto nove dieci']
    for (const format of FORMAT_IDS) {
      for (const pixel of [PIXELS[0], PIXELS[PIXELS.length - 1]]) {
        expect(valid(frame(id, 0.6, { pixel }, format))).toBe(true)
      }
    }
    for (const raw of cases) expect(valid(frame(id, 0.4, { subject: 'parole' }, 'v', normalizeWords(raw)))).toBe(true)
  })
})

describe('parti comuni', () => {
  it('normalizza in minuscolo e toglie ciò che il font non ha', () => {
    expect(normalizeWords('  CIAO 🔥 Mondo \n\n漢字\nPERCHÉ')).toEqual(['ciao mondo', 'perché'])
    expect(displayLines('a'.repeat(40)).every((l) => l.length <= 12)).toBe(true)
    expect(displayLines('uno due tre quattro cinque sei sette otto nove').length).toBeLessThanOrEqual(5)
  })

  it('il raster copre tutto il formato', () => {
    for (const format of FORMAT_IDS) {
      for (const { id } of SCENES) {
        for (const pixel of PIXELS) {
          const r = rasterFor(id, format, pixel)
          expect(r.cols * r.dot).toBeGreaterThanOrEqual(r.W)
          expect(r.rows * r.dot).toBeGreaterThanOrEqual(r.H)
        }
      }
    }
  })

  it('il rumore si chiude e le cache restano limitate', () => {
    const n = makeNoise(3)
    expect(loopNoise(n, 0.3, 0.7, 0)).toBe(loopNoise(n, 0.3, 0.7, 1))
    const lru = new Lru<number, number>(3)
    for (let i = 0; i < 10; i++) lru.get(i, () => i)
    expect(lru.size).toBe(3)
  })
})

describe('fondo delle immagini', () => {
  const image = (inside: (x: number, y: number) => number, alpha = 255) =>
    Uint8ClampedArray.from({ length: 20 * 20 * 4 }, (_, i) => {
      const p = i >> 2
      return i % 4 === 3 ? alpha : inside(p % 20, (p / 20) | 0)
    })
  const square = (x: number, y: number) => (x > 5 && x < 14 && y > 5 && y < 14 ? 230 : 20)

  it('toglie il fondo a tinta unita e tiene il soggetto', () => {
    const mask = backgroundMask(image(square), 20, 20)!
    expect(mask[0]).toBe(1)
    expect(mask[10 * 20 + 10]).toBe(0)
  })

  it('non tocca bordi irregolari né immagini piene', () => {
    expect(backgroundMask(image((x, y) => ((x + y) * 37) % 256), 20, 20)).toBeNull()
    expect(backgroundMask(image(() => 20), 20, 20)).toBeNull()
  })
})
