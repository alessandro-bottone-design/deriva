import { describe, expect, it } from 'vitest'
import { paletteDistance } from '@/engine/palette'
import { makeRecipe, nextSeed, SYSTEM_IDS } from '@/engine/recipe'
import type { Recipe } from '@/engine/types'

const N = 8000
const recipes = Array.from({ length: N }, (_, i) => makeRecipe(i))
const share = (test: (r: Recipe) => boolean) => recipes.filter(test).length / N

// limiti letti dalla tabella fvar dei file woff2
const AXES: Record<string, Record<string, [number, number]>> = {
  anybody: {},
  flex: { opsz: [8, 144], slnt: [-10, 0], XOPQ: [27, 175], YOPQ: [25, 135], XTRA: [323, 603], YTUC: [528, 760], YTLC: [416, 570], YTAS: [649, 854] },
  fraunces: { opsz: [9, 144], SOFT: [0, 100], WONK: [0, 1] },
  handjet: { ELSH: [0, 16], ELGR: [1, 2] },
}

function check(r: Recipe) {
  expect(SYSTEM_IDS).toContain(r.system)
  expect(r.scale).toBeGreaterThanOrEqual(0)
  expect(r.scale).toBeLessThanOrEqual(1)
  expect(r.speed).toBeGreaterThanOrEqual(0.5)
  expect(r.speed).toBeLessThanOrEqual(1.6)
  if (r.margin !== 0) {
    expect(r.margin).toBeGreaterThanOrEqual(0.04)
    expect(r.margin).toBeLessThanOrEqual(0.08)
  }
  expect([16, 24, 32, 48, 64]).toContain(r.pixel.cell)
  expect(r.pixel.amount).toBeGreaterThanOrEqual(0)
  expect(r.pixel.amount).toBeLessThanOrEqual(0.6)
  expect(r.type.weight).toBeGreaterThanOrEqual(400)
  expect(r.type.weight).toBeLessThanOrEqual(900)
  for (const [tag, v] of Object.entries(r.type.axes)) {
    const [min, max] = AXES[r.type.font][tag]
    expect(v).toBeGreaterThanOrEqual(min)
    expect(v).toBeLessThanOrEqual(max)
  }
}

describe('ricetta', () => {
  it('stesso seed, stessa ricetta', () => {
    for (const seed of [0, 1, 77, 123456789, 2 ** 31 - 1]) expect(makeRecipe(seed)).toEqual(makeRecipe(seed))
  })

  it('ogni valore sta nei limiti, anche con i seed estremi', () => {
    for (const r of recipes) check(r)
    for (const seed of [0, 1, 2 ** 30, 2 ** 31 - 2, 2 ** 31 - 1]) {
      const r = makeRecipe(seed)
      check(r)
      expect(JSON.stringify(r)).not.toMatch(/null|NaN/)
    }
  })

  it('sistemi e font escono con la stessa probabilità', () => {
    expect(new Set(SYSTEM_IDS).size).toBe(8)
    for (const id of SYSTEM_IDS) expect(Math.abs(share((r) => r.system === id) - 1 / 8)).toBeLessThan(0.02)
    for (const id of ['anybody', 'flex', 'fraunces', 'handjet']) expect(Math.abs(share((r) => r.type.font === id) - 1 / 4)).toBeLessThan(0.025)
  })

  it('scala agli estremi, velocità lenta, margine una volta su due', () => {
    const middle = share((r) => r.scale > 0.4 && r.scale < 0.6)
    expect(share((r) => r.scale < 0.2)).toBeGreaterThan(middle * 1.6)
    expect(share((r) => r.scale > 0.8)).toBeGreaterThan(middle * 1.6)
    expect(share((r) => r.speed < 0.8)).toBeGreaterThan(0.45)
    expect(share((r) => r.speed > 1.3)).toBeGreaterThan(0.08)
    expect(Math.abs(share((r) => r.margin === 0) - 0.5)).toBeLessThan(0.03)
  })

  it('un terzo quasi vettoriale, celle piccole e celle enormi', () => {
    expect(Math.abs(share((r) => r.pixel.amount <= 0.08) - 1 / 3)).toBeLessThan(0.03)
    expect(share((r) => r.pixel.amount > 0.45)).toBeGreaterThan(0.12)
    const cells = [16, 24, 32, 48, 64].map((c) => share((r) => r.pixel.cell === c))
    expect(cells[0]).toBeGreaterThan(Math.max(cells[1], cells[2], cells[3]))
    expect(cells[4]).toBeGreaterThan(Math.max(cells[1], cells[2], cells[3]))
    expect(share((r) => r.scale > 0.7 && r.pixel.cell === 64)).toBeGreaterThan(share((r) => r.scale < 0.3 && r.pixel.cell === 64))
  })

  it('genera cambia sempre sistema e quasi sempre colori', () => {
    let seed = 5
    let similar = 0
    for (let i = 0; i < 1000; i++) {
      const next = nextSeed(seed)
      expect(Number.isInteger(next) && next >= 0 && next <= 2 ** 31 - 1).toBe(true)
      const a = makeRecipe(seed), b = makeRecipe(next)
      expect(b.system).not.toBe(a.system)
      if (paletteDistance(a.palette, b.palette) < 0.7) similar++
      seed = next
    }
    expect(similar).toBeLessThan(10)
  })
})
