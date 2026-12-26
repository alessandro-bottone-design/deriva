import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDefaults, DEFAULT_SEED, formatFor, PHRASE_MAX, SEED_MAX } from '../src/state/defaults'
import { cleanPhrase, loadState, sanitizeState, saveState, STORE_KEY } from '../src/state/storage'

const defaults = createDefaults('h')

describe('sanitizeState', () => {
  it('returns defaults for junk', () => {
    for (const junk of [null, undefined, 3, NaN, 'ciao', [], [1, 2], true, {}]) expect(sanitizeState(junk, 'h')).toEqual(defaults)
  })

  it('keeps a valid state untouched', () => {
    for (const state of [
      { seed: 0, phrase: '', chaos: 0, format: 'v' },
      { seed: SEED_MAX, phrase: 'forma e rumore', chaos: 1, format: 'h' },
    ]) expect(sanitizeState(JSON.parse(JSON.stringify(state)), 'h')).toEqual(state)
  })

  it('replaces only the broken fields', () => {
    expect(sanitizeState({ seed: '12', phrase: 'resta', chaos: 0.7, format: 'quadrato' }, 'v')).toEqual({
      seed: DEFAULT_SEED,
      phrase: 'resta',
      chaos: 0.7,
      format: 'v',
    })
  })

  it('rejects seeds that are not whole numbers in range', () => {
    for (const seed of [NaN, Infinity, -1, 1.5, SEED_MAX + 1, 1e300, '7', null, [7], { valueOf: () => 7 }])
      expect(sanitizeState({ seed }, 'h').seed).toBe(DEFAULT_SEED)
  })

  it('clamps chaos and rejects what is not a number', () => {
    expect(sanitizeState({ chaos: 9 }, 'h').chaos).toBe(1)
    expect(sanitizeState({ chaos: -9 }, 'h').chaos).toBe(0)
    for (const chaos of [NaN, Infinity, '0.9', null, [], {}]) expect(sanitizeState({ chaos }, 'h').chaos).toBe(defaults.chaos)
  })

  it('rejects phrases that are not strings', () => {
    for (const phrase of [null, 5, ['a'], { toString: () => 'a' }]) expect(sanitizeState({ phrase }, 'h').phrase).toBe(createDefaults('h').phrase)
  })

  it('ignores inherited and extra keys', () => {
    const evil = JSON.parse('{"__proto__":{"phrase":"male","chaos":1,"polluted":true},"constructor":{"prototype":{"polluted":true}},"extra":1}')
    const state = sanitizeState(evil, 'h')
    expect(state).toEqual(defaults)
    expect(Object.keys(state).sort()).toEqual(['chaos', 'format', 'phrase', 'seed'])
    expect(Object.getPrototypeOf(state)).toBe(Object.prototype)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(sanitizeState(Object.create({ phrase: 'ereditata' }), 'h').phrase).toBe(createDefaults('h').phrase)
  })
})

describe('cleanPhrase', () => {
  it('keeps one line of plain text', () => {
    expect(cleanPhrase('uno\ndue\r\n\ttre\u0000')).toBe('uno due tre ')
    expect(cleanPhrase('così è, perché no?')).toBe('così è, perché no?')
  })

  it('cuts huge strings without breaking a character', () => {
    expect(cleanPhrase('a'.repeat(1e6))).toHaveLength(PHRASE_MAX)
    const cut = cleanPhrase('a'.repeat(PHRASE_MAX - 1) + '😀')
    expect(cut).toBe('a'.repeat(PHRASE_MAX - 1))
    expect(cleanPhrase('a😀b\udc00')).toBe('a😀b')
  })
})

describe('storage', () => {
  afterEach(() => vi.unstubAllGlobals())
  const stub = (initial: Record<string, string> = {}) => {
    const data = new Map(Object.entries(initial))
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) })
  }

  it('gives back what it saved', () => {
    stub()
    const state = { seed: 42, phrase: 'eco', chaos: 0.25, format: 'v' } as const
    saveState(state)
    expect(loadState('h')).toEqual(state)
  })

  it('survives broken json and a denied storage', () => {
    stub({ [STORE_KEY]: '{"seed":' })
    expect(loadState('h')).toEqual(defaults)
    const denied = () => {
      throw new Error('negato')
    }
    vi.stubGlobal('localStorage', { getItem: denied, setItem: denied })
    expect(loadState('v')).toEqual(createDefaults('v'))
    expect(() => saveState(defaults)).not.toThrow()
  })
})

it('picks the format from the window shape', () => {
  expect(formatFor(1440, 900)).toBe('h')
  expect(formatFor(390, 844)).toBe('v')
  expect(formatFor(800, 800)).toBe('v')
})
