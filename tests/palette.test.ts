import { describe, expect, it } from 'vitest'
import { rng } from '@/engine/noise'
import { contrast, distance, makePalette, MIN_ACCENT_CONTRAST, MIN_ACCENT_DISTANCE, paletteDistance, readTint } from '@/engine/palette'

const N = 6000
const palettes = Array.from({ length: N }, (_, i) => makePalette(rng(i * 7919)))
const tints = palettes.map((p) => ({ ground: readTint(p.ground), ink: readTint(p.ink), accent: readTint(p.accent) }))
const chroma = (t: ReturnType<typeof readTint>) => Math.hypot(t.lab[1], t.lab[2])

describe('palette', () => {
  it('stesso generatore, stessi colori', () => {
    expect(makePalette(rng(42))).toEqual(makePalette(rng(42)))
  })

  it('sono sempre colori #rrggbb', () => {
    for (const p of palettes) for (const c of [p.ground, p.ink, p.accent]) expect(c).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('il contrasto wcag è quello vero', () => {
    expect(contrast(readTint('#000000'), readTint('#ffffff'))).toBeCloseTo(21, 5)
    expect(contrast(readTint('#777777'), readTint('#ffffff'))).toBeCloseTo(4.48, 2)
  })

  it('l\'inchiostro si stacca dal fondo', () => {
    const ratios = tints.map((t) => contrast(t.ground, t.ink))
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(3)
    // sotto 4.5 ci va solo la famiglia dei due colori forti
    const low = tints.filter((t) => contrast(t.ground, t.ink) < 4.5)
    expect(low.length / N).toBeLessThan(0.25)
    for (const t of low) expect(Math.min(chroma(t.ground), chroma(t.ink))).toBeGreaterThan(0.06)
  })

  it('l\'accento si distingue da tutti e due', () => {
    for (const t of tints) {
      expect(contrast(t.accent, t.ground)).toBeGreaterThanOrEqual(MIN_ACCENT_CONTRAST)
      expect(contrast(t.accent, t.ink)).toBeGreaterThan(1.3)
      expect(distance(t.accent, t.ground)).toBeGreaterThanOrEqual(MIN_ACCENT_DISTANCE)
      expect(distance(t.accent, t.ink)).toBeGreaterThanOrEqual(MIN_ACCENT_DISTANCE)
    }
  })

  it('niente marroni, oliva o grigi medi', () => {
    for (const t of tints) {
      for (const c of [t.ground, t.ink, t.accent]) {
        const l = c.lab[0]
        const brown = l > 0.35 && l < 0.65 && c.hue > 42 && c.hue < 125
        const grey = l > 0.3 && l < 0.88 && chroma(c) < 0.04
        expect(brown || grey, c.hex).toBe(false)
      }
    }
  })

  it('i fondi coprono tutte le tinte e tutte le luci', () => {
    const bins = new Array<number>(8).fill(0)
    let dark = 0, neutral = 0
    for (const { ground } of tints) {
      if (ground.lab[0] < 0.25) dark++
      else if (chroma(ground) < 0.02) neutral++
      else bins[Math.floor(ground.hue / 45)]++
    }
    for (const n of bins) {
      expect(n / N).toBeGreaterThan(0.04)
      expect(n / N).toBeLessThan(0.22)
    }
    expect(dark / N).toBeGreaterThan(0.1)
    expect(dark / N).toBeLessThan(0.25)
    expect(neutral / N).toBeLessThan(0.06)
  })

  it('due palette a caso di solito non si somigliano', () => {
    const near = palettes.filter((p, i) => i > 0 && paletteDistance(p, palettes[i - 1]) < 0.4)
    expect(near.length / N).toBeLessThan(0.15)
    expect(paletteDistance(palettes[0], palettes[0])).toBe(0)
  })
})
