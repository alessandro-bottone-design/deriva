import { describe, expect, it } from 'vitest'
import type { SceneMeta } from '../src/engine/types'
import { createDefaults, DEFAULT_WORDS, type Catalog } from '../src/state/defaults'
import { parsePreset, sanitizeState, snap } from '../src/state/sanitize'

const scene = (id: SceneMeta['id']): SceneMeta => ({
  id,
  name: id,
  duration: 8,
  cell: 16,
  params: [
    { key: 'amount', label: 'quantità', type: 'range', min: 0, max: 1, step: 0.05, def: 0.5 },
    { key: 'mode', label: 'modo', type: 'select', options: ['onde', 'righe'], def: 'onde' },
    { key: 'flip', label: 'inverti', type: 'toggle', def: false },
  ],
})
const catalog: Catalog = {
  scenes: (['signal', 'type', 'flow', 'solid', 'voyage'] as const).map(scene),
  formats: ['h', 'v', 'p'],
  ramps: ['classico', 'blocchi'],
}
const defaults = createDefaults(catalog)
const withSignal = (signal: unknown) => sanitizeState({ scenes: { signal } }, catalog).scenes.signal

describe('sanitizeState', () => {
  it('returns defaults for junk', () => {
    for (const junk of [null, undefined, 3, 'ciao', [], true, {}]) expect(sanitizeState(junk, catalog)).toEqual(defaults)
  })

  it('keeps a valid state untouched', () => {
    const state = createDefaults(catalog)
    state.scene = 'flow'
    state.format = 'v'
    state.fps = 60
    state.words = 'uno\ndue'
    state.scenes.flow = { cell: 32, duration: 30, speed: 4, ramp: 'blocchi', seed: 99999, p: { amount: 0.35, mode: 'righe', flip: true } }
    expect(sanitizeState(JSON.parse(JSON.stringify(state)), catalog)).toEqual(state)
  })

  it('clamps numbers to the slider limits', () => {
    expect(withSignal({ cell: 1e9, duration: -5, speed: 40, seed: 1e12, p: { amount: 7 } })).toMatchObject({
      cell: 32,
      duration: 2,
      speed: 4,
      seed: 99999,
      p: { amount: 1 },
    })
    expect(withSignal({ cell: 0, duration: 999, speed: 0, seed: -1, p: { amount: -7 } })).toMatchObject({
      cell: 8,
      duration: 30,
      speed: 1,
      seed: 0,
      p: { amount: 0 },
    })
  })

  it('rounds to integers, allowed cells and slider steps', () => {
    expect(withSignal({ cell: 21, duration: 7.6, speed: 2.4, p: { amount: 0.333 } })).toMatchObject({
      cell: 24,
      duration: 8,
      speed: 2,
      p: { amount: 0.35 },
    })
  })

  it('rejects wrong types and non finite numbers', () => {
    expect(withSignal({ cell: '8', duration: null, speed: NaN, seed: Infinity, p: { amount: '1', flip: 1, mode: 2 } })).toEqual(
      defaults.scenes.signal,
    )
  })

  it('validates enums, including prototype keys', () => {
    const s = sanitizeState({ scene: '__proto__', format: 'toString', fps: 120, scenes: { signal: { ramp: 'constructor', p: { mode: 'boh' } } } }, catalog)
    expect(s).toEqual(defaults)
  })

  it('drops unknown keys', () => {
    const s = sanitizeState(JSON.parse('{"evil":1,"__proto__":{"x":1},"scenes":{"signal":{"extra":1,"p":{"nope":2}}}}'), catalog)
    expect(s).toEqual(defaults)
    expect(Object.keys(s)).toEqual(Object.keys(defaults))
  })

  it('limits and cleans words', () => {
    expect(sanitizeState({ words: 'a\r\nb\u0000c' }, catalog).words).toBe('a\nbc')
    expect(sanitizeState({ words: 'x'.repeat(10_000) }, catalog).words).toHaveLength(2000)
    expect(sanitizeState({ words: '' }, catalog).words).toBe('')
    expect(sanitizeState({ words: ['a'] }, catalog).words).toBe(DEFAULT_WORDS)
  })
})

describe('parsePreset', () => {
  it('rejects files that are not presets', () => {
    for (const text of ['', 'no', '{', '[]', '3', 'null', '{"a":1}', '{"scenes":[]}', '{"scenes":{"x":{}}}']) {
      expect(parsePreset(text, catalog)).toBeNull()
    }
  })

  it('accepts and sanitizes a preset', () => {
    expect(parsePreset('{"scene":"type","scenes":{"type":{"duration":500}}}', catalog)?.scenes.type.duration).toBe(30)
  })
})

describe('snap', () => {
  it('stays inside the range when the step does not divide it', () => {
    expect(snap(10, 0, 10, 3)).toBe(9)
    expect(snap(99, 1, 10, 4)).toBe(9)
  })
})
