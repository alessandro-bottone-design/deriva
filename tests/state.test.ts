import { describe, expect, it } from 'vitest'
import type { SceneMeta } from '../src/engine/types'
import { CATALOG } from '../src/state/catalog'
import { createDefaults, DEFAULT_WORDS, type Catalog } from '../src/state/defaults'
import { parsePreset, sanitizeState, snap } from '../src/state/sanitize'

// parametri fissi: le prove non dipendono da quelli dei pezzi veri
const scene = (id: SceneMeta['id']): SceneMeta => ({
  id,
  name: id,
  duration: 8,
  pixel: 16,
  subject: 'forma',
  params: [
    { key: 'amount', label: 'quantità', type: 'range', min: 0, max: 1, step: 0.05, def: 0.5 },
    { key: 'mode', label: 'modo', type: 'select', options: ['onde', 'righe'], def: 'onde' },
    { key: 'flip', label: 'inverti', type: 'toggle', def: false },
  ],
})
const catalog: Catalog = { ...CATALOG, scenes: (['moire', 'glifi', 'fasce', 'mosaico'] as const).map(scene) }
const defaults = createDefaults(catalog)
const withMoire = (moire: unknown) => sanitizeState({ scenes: { moire } }, catalog).scenes.moire

describe('sanitizeState', () => {
  it('returns defaults for junk', () => {
    for (const junk of [null, undefined, 3, 'ciao', [], true, {}]) expect(sanitizeState(junk, catalog)).toEqual(defaults)
  })

  it('keeps a valid state untouched', () => {
    const state = createDefaults(catalog)
    state.scene = 'fasce'
    state.format = 'v'
    state.palette = 'neon'
    state.fps = 60
    state.words = 'uno\ndue'
    state.scenes.fasce = { pixel: 32, duration: 30, speed: 4, seed: 99999, motion: 0.35, subject: 'file', shape: 'toro', p: { amount: 0.35, mode: 'righe', flip: true } }
    expect(sanitizeState(JSON.parse(JSON.stringify(state)), catalog)).toEqual(state)
  })

  it('clamps numbers to the slider limits', () => {
    expect(withMoire({ pixel: 1e9, duration: -5, speed: 40, seed: 1e12, motion: 9, p: { amount: 7 } })).toMatchObject({
      pixel: 32,
      duration: 2,
      speed: 4,
      seed: 99999,
      motion: 1,
      p: { amount: 1 },
    })
    expect(withMoire({ pixel: 0, duration: 999, speed: 0, seed: -1, motion: -3, p: { amount: -7 } })).toMatchObject({
      pixel: 8,
      duration: 30,
      speed: 1,
      seed: 0,
      motion: 0,
      p: { amount: 0 },
    })
  })

  it('rounds to the allowed steps', () => {
    expect(withMoire({ pixel: 23, motion: 0.333, speed: 2.4 })).toMatchObject({ pixel: 24, motion: 0.35, speed: 2 })
  })

  it('rejects wrong types and non finite numbers', () => {
    const junk = { pixel: '8', duration: null, speed: NaN, seed: Infinity, motion: '1', subject: 1, shape: ['toro'], p: { amount: '1', flip: 1, mode: 2 } }
    expect(withMoire(junk)).toEqual(defaults.scenes.moire)
  })

  it('validates enums, including prototype keys', () => {
    const s = sanitizeState(
      {
        scene: '__proto__',
        format: 'toString',
        palette: 'constructor',
        fps: 120,
        scenes: { moire: { subject: 'hasOwnProperty', shape: '__proto__', p: { mode: 'boh' } } },
      },
      catalog,
    )
    expect(s).toEqual(defaults)
  })

  it('drops unknown keys, also from the old version', () => {
    const s = sanitizeState(JSON.parse('{"evil":1,"__proto__":{"x":1},"scenes":{"moire":{"cell":8,"ramp":"classico","p":{"nope":2}}}}'), catalog)
    expect(s).toEqual(defaults)
    expect(Object.keys(s)).toEqual(Object.keys(defaults))
    expect(Object.keys(s.scenes.moire)).toEqual(Object.keys(defaults.scenes.moire))
  })

  it('limits and cleans words', () => {
    expect(sanitizeState({ words: 'a\r\nb\u0000c' }, catalog).words).toBe('a\nbc')
    expect(sanitizeState({ words: 'x'.repeat(10_000) }, catalog).words).toHaveLength(2000)
    expect(sanitizeState({ words: '' }, catalog).words).toBe('')
    expect(sanitizeState({ words: ['a'] }, catalog).words).toBe(DEFAULT_WORDS)
  })

  it('works with the real scenes', () => {
    const real = createDefaults(CATALOG)
    expect(sanitizeState(JSON.parse(JSON.stringify(real)), CATALOG)).toEqual(real)
  })
})

describe('parsePreset', () => {
  it('rejects files that are not presets', () => {
    for (const text of ['', 'no', '{', '[]', '3', 'null', '{"a":1}', '{"scenes":[]}', '{"scenes":{"x":{}}}', '{"scenes":{"signal":{}}}']) {
      expect(parsePreset(text, catalog)).toBeNull()
    }
  })

  it('accepts and sanitizes a preset', () => {
    expect(parsePreset('{"scene":"glifi","scenes":{"glifi":{"duration":500}}}', catalog)?.scenes.glifi.duration).toBe(30)
  })
})

describe('snap', () => {
  it('stays inside the range when the step does not divide it', () => {
    expect(snap(10, 0, 10, 3)).toBe(9)
    expect(snap(99, 1, 10, 4)).toBe(9)
  })
})
