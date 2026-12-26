import { describe, expect, it } from 'vitest'
import { createTears } from '@/engine/tears'

const FPS = 60

/** secondi in cui arriva ogni strappo */
function run(seed: number, seconds: number, chaos: (t: number) => number): number[] {
  const tears = createTears(seed)
  const times: number[] = []
  let count = 0
  for (let i = 0; i < seconds * FPS; i++) {
    const tear = tears.step(chaos(i / FPS))
    if (tear.count !== count) {
      expect(tear.count).toBe(count + 1)
      expect(tear.amount).toBe(1)
      count = tear.count
      times.push(i / FPS)
    }
  }
  return times
}
const gaps = (times: number[]) => times.slice(1).map((t, i) => t - times[i])
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length

describe('strappi', () => {
  it('stesse chiamate, stessi strappi', () => {
    const chaos = (t: number) => 0.5 + 0.5 * Math.sin(t / 7)
    expect(run(9, 600, chaos)).toEqual(run(9, 600, chaos))
    expect(run(9, 600, chaos)).not.toEqual(run(10, 600, chaos))
  })

  it('in media ogni 30 s con caos 0, ogni 5 s con caos 1, in mezzo a metà strada', () => {
    const calm = mean(gaps(run(1, 40000, () => 0)))
    const half = mean(gaps(run(1, 40000, () => 0.5)))
    const wild = mean(gaps(run(1, 40000, () => 1)))
    expect(Math.abs(calm - 30)).toBeLessThan(2)
    expect(half).toBeGreaterThan(9)
    expect(half).toBeLessThan(16)
    expect(Math.abs(wild - 5)).toBeLessThan(0.3)
  })

  it('irregolari ma mai più vicini di 2.5 s, e il primo mai prima di 4 s', () => {
    for (const seed of [0, 1, 2, 500, 2 ** 31 - 1]) {
      const times = run(seed, 3000, () => 1)
      const g = gaps(times)
      expect(times[0]).toBeGreaterThanOrEqual(4)
      expect(Math.min(...g)).toBeGreaterThanOrEqual(2.5)
      expect(Math.max(...g) - Math.min(...g)).toBeGreaterThan(3)
    }
  })

  it('il colpo parte da 1 e si spegne senza scatti in 0.5-0.9 s', () => {
    const tears = createTears(3)
    let previous = 0, length = 0
    const lengths: number[] = []
    for (let i = 0; i < 600 * FPS; i++) {
      const { amount } = tears.step(1)
      expect(amount).toBeGreaterThanOrEqual(0)
      if (amount === 1) length = 1
      else if (amount > 0) {
        expect(amount).toBeLessThan(previous)
        expect(previous - amount).toBeLessThan(0.1)
        length++
      } else if (length) {
        lengths.push(length / FPS)
        length = 0
      }
      previous = amount
    }
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(0.48)
    expect(Math.max(...lengths)).toBeLessThanOrEqual(0.92)
  })

  it('alzare il caos porta presto uno strappo, non una raffica', () => {
    for (let seed = 0; seed < 40; seed++) {
      const times = run(seed, 60, (t) => (t < 20 ? 0 : 1))
      const after = times.filter((t) => t >= 20)
      expect(after[0]).toBeLessThan(28)
      expect(Math.min(...gaps(times))).toBeGreaterThanOrEqual(2.5)
      expect(after.length).toBeLessThanOrEqual(16)
    }
  })

  it('dopo ore continua a funzionare', () => {
    const late = run(4, 6 * 3600, () => 0.7).filter((t) => t > 5 * 3600)
    expect(late.length).toBeGreaterThan(300)
    expect(late.length).toBeLessThan(600)
  })
})
