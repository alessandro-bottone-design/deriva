// mosaico: retino a tessere ornamentali di misura variabile, oppure griglia di quadratini con blocchi che scorrono.
import { clamp, frac, hash, loopNoise, mod } from '../engine/noise'
import { BG, INK, LIGHT, MID } from '../engine/palette'
import type { Raster } from '../engine/raster'
import { blit, rule, tile } from './gm-bits'
import { gmSubject } from './gm-field'
import { BY_LEVEL, LEVELS } from './gm-ornaments'
import type { Scene, SceneEnv } from './types'

export const mosaico: Scene = {
  id: 'mosaico',
  name: 'mosaico',
  duration: 8,
  pixel: 16,
  subject: 'forma',
  params: [
    { key: 'modo', label: 'modo', type: 'select', options: ['retino', 'griglia'], def: 'retino' },
    { key: 'grandi', label: 'tessere grandi', type: 'range', min: 0, max: 1, step: 0.05, def: 0.5 },
    { key: 'ritmo', label: 'cambi per giro', type: 'range', min: 1, max: 48, step: 1, def: 12 },
    { key: 'fondo', label: 'sfondo', type: 'range', min: 0, max: 1, step: 0.05, def: 0.4 },
    { key: 'blocchi', label: 'blocchi mobili', type: 'range', min: 0, max: 1, step: 0.05, def: 0.45 },
    { key: 'negativo', label: 'negativo', type: 'toggle', def: false },
  ],
  dot: (pixel) => pixel / 8,
  render(r, t, env) {
    if (env.p.modo === 'griglia') grid(r, t, env)
    else screen(r, t, env)
  },
}

// ---- retino ----
function screen(r: Raster, t: number, env: SceneEnv): void {
  const seed = env.seed
  const beats = Math.max(1, Math.round(Number(env.p.ritmo)))
  const back = Number(env.p.fondo)
  const big = Number(env.p.grandi)
  const negative = Boolean(env.p.negativo)

  const tx = Math.ceil(r.cols / 8)
  const ty = Math.ceil(r.rows / 8)
  const ox = Math.floor((r.cols - tx * 8) / 2)
  const oy = Math.floor((r.rows - ty * 8) / 2)
  const lum = gmSubject(env, t, tx, ty)

  const tone = new Float32Array(tx * ty)
  const s = 3 / Math.min(tx, ty)
  for (let y = 0; y < ty; y++) {
    for (let x = 0; x < tx; x++) {
      const i = y * tx + x
      const v = lum[i]
      let k: number
      if (v > 0.06) k = 0.26 + 0.66 * clamp((v - 0.15) / 0.85)
      else {
        // sfondo: onde larghe e scure, con un fossato attorno al soggetto
        const n = loopNoise(env.noise, x * s + seed * 0.11, y * s, t, 0.5)
        k = back * clamp(0.3 + n * 0.75) * 0.75
        const near =
          (x > 1 && lum[i - 2] > 0.06) || (x < tx - 2 && lum[i + 2] > 0.06) ||
          (y > 1 && lum[i - 2 * tx] > 0.06) || (y < ty - 2 && lum[i + 2 * tx] > 0.06)
        if (near) k *= 0.2
      }
      tone[i] = negative ? 1 - k : k
    }
  }

  const place = (x: number, y: number, size: number, k: number) => {
    const id = y * tx + x
    const clock = t * beats + hash(id, seed, 11)
    const beat = Math.floor(clock) % beats
    // grana: il livello oscilla di un passo su alcune tessere
    const jitter = hash(id, beat, seed + 12)
    const level = clamp(Math.round(k * (LEVELS - 1) + (jitter < 0.1 ? -1 : jitter > 0.9 ? 1 : 0)), 0, LEVELS - 1)
    const list = BY_LEVEL[level]
    // macchie della stessa trama che migrano lentamente
    const region = loopNoise(env.noise, x * 0.09 + 20, y * 0.09 + seed * 0.19, t, 0.5)
    let which = Math.floor(frac(region * 1.6 + 0.5) * list.length)
    if (hash(id, beat, seed + 13) < 0.14) which = (which + 1 + Math.floor(jitter * 3)) % list.length
    const px = ox + x * 8
    const py = oy + y * 8
    const color = level <= 3 ? MID : hash(id, seed, 16) < 0.04 ? LIGHT : INK
    const zoom = size > 1 && hash(id, seed, 14) < 0.55
    if (zoom) blit(r, px, py, list[which], color, BG, size)
    else for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) blit(r, px + i * 8, py + j * 8, list[which], color, BG)
  }

  /** quadtree: una tessera grande dove il tono è piatto */
  const split = (x: number, y: number, size: number) => {
    if (x >= tx || y >= ty) return
    if (size === 1) return place(x, y, 1, tone[y * tx + x])
    let lo = 2
    let hi = -1
    let sum = 0
    let n = 0
    for (let j = y; j < Math.min(ty, y + size); j++) {
      for (let i = x; i < Math.min(tx, x + size); i++) {
        const v = tone[j * tx + i]
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
        sum += v
        n++
      }
    }
    const flat = hi - lo < big * (size === 4 ? 0.14 : 0.2)
    if (flat && hash(x + 1000 * size, y, seed + 15) < 0.35 + big * 0.6) return place(x, y, size, sum / n)
    const h = size / 2
    split(x, y, h)
    split(x + h, y, h)
    split(x, y + h, h)
    split(x + h, y + h, h)
  }
  for (let y = 0; y < ty; y += 4) for (let x = 0; x < tx; x += 4) split(x, y, 4)
}

// ---- griglia ----
const RING = tile('........ .######. .#....#. .#....#. .#....#. .#....#. .######. ........')
const DOT = tile('........ .######. .#....#. .#.##.#. .#.##.#. .#....#. .######. ........')
const HALF = rule((x, y) => x > 0 && x < 7 && y > 0 && y < 7 && (x === 1 || x === 6 || y === 1 || y === 6 || (x + y) % 2 === 0))
const FULL = tile('........ .######. .######. .######. .######. .######. .######. ........')
const HUGE = tile('####### ####### ####### ####### ####### ####### ####### ........')
const GREY = tile('#.#.#.#. .######. ##.#.##. .#.#.#.# ##.#.##. .#.#.#.# ######## .#.#.#.#')
const TINY = tile('........ ........ ..####.. ..#..#.. ..#..#.. ..####.. ........ ........')
const BAND = 6

function grid(r: Raster, t: number, env: SceneEnv): void {
  const seed = env.seed
  const beats = Math.max(1, Math.round(Number(env.p.ritmo)))
  const back = Number(env.p.fondo)
  const amount = Number(env.p.blocchi)
  const negative = Boolean(env.p.negativo)

  const tx = Math.ceil(r.cols / 8)
  const ty = Math.ceil(r.rows / 8)
  const ox = Math.floor((r.cols - tx * 8) / 2)
  const oy = Math.floor((r.rows - ty * 8) / 2)
  const lum = gmSubject(env, t, tx, ty)
  const beat = Math.floor(t * beats) % beats

  for (let y = 0; y < ty; y++) {
    for (let x = 0; x < tx; x++) {
      const id = y * tx + x
      const v = lum[y * tx + x]
      let level = 0
      if (v > 0.06) level = 1 + Math.min(3, Math.floor(clamp((v - 0.18) / 0.74) * 4))
      if (negative) level = 4 - level
      const a = hash(id, Math.floor(t * beats + hash(id, seed, 21)) % beats, seed + 22)
      if (a < 0.015) continue
      // qualche quadratino è fuori posto, come un errore di lettura
      const off = a > 0.975 ? (hash(id, beat, seed + 23) < 0.5 ? -2 : 2) : 0
      const px = ox + x * 8 + off
      const py = oy + y * 8 + (off > 0 ? 1 : 0)
      if (level === 0) {
        if (back > 0.02) blit(r, px, py, hash(id, seed, 24) < back ? RING : TINY, MID)
      } else if (level === 1) blit(r, px, py, DOT, INK)
      else if (level === 2) blit(r, px, py, HALF, INK)
      else if (level === 3) blit(r, px, py, FULL, INK)
      else blit(r, px, py, HUGE, hash(id, seed, 25) < 0.05 ? LIGHT : INK)
    }
  }

  if (amount <= 0) return
  // fasce alte 6 quadratini, una sì e una no: coppie buco + blocco che scorrono
  const first = seed % 2
  const lift = Math.floor((ty % (BAND * 2)) / 2)
  for (let band = -1; band * BAND < ty; band++) {
    if (mod(band, 2) !== first) continue
    const y0 = band * BAND + lift
    const period = Math.round(36 - amount * 20 + hash(band, seed, 31) * 6)
    const dir = mod(band >> 1, 2) ? -1 : 1
    const turns = 1 + (hash(band, seed, 32) < 0.3 ? 1 : 0)
    // a scatti si muove un quadratino per volta, fluido un punto per volta
    const travel = t * period * turns
    const shift = dir * (env.motion < 0.5 ? Math.floor(travel) * 8 : Math.floor(travel * 8))
    const phase = Math.floor(hash(band, seed, 33) * period)
    const span = period * 8
    for (let start = mod(shift + phase * 8, span) - span; start < tx * 8; start += span) {
      const greyFirst = hash(band, seed, 34) < 0.5
      const hole = ox + start + (greyFirst ? BAND * 8 : 0)
      const grey = ox + start + (greyFirst ? 0 : BAND * 8)
      r.rect(hole, oy + y0 * 8, BAND * 8, BAND * 8, BG)
      r.rect(grey, oy + y0 * 8, BAND * 8, BAND * 8, BG)
      for (let j = 0; j < BAND; j++) {
        for (let i = 0; i < BAND; i++) {
          if (hash(i + j * BAND, band * 97 + beat, seed + 35) < 0.03) continue
          const cx = grey + i * 8
          const cy = oy + (y0 + j) * 8
          // il soggetto resta leggibile anche dentro il blocco
          const gx = Math.floor((cx + 4 - ox) / 8)
          const inside = gx >= 0 && gx < tx && y0 + j >= 0 && y0 + j < ty && lum[(y0 + j) * tx + gx] > 0.06
          if (inside !== negative) blit(r, cx, cy, GREY, INK)
          else blit(r, cx, cy, GREY, MID)
        }
      }
    }
  }
}
