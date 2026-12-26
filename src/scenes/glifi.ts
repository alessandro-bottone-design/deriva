// il soggetto ricostruito tessera per tessera: glifi 8x8 scelti per tono e un bordo luminoso frastagliato.
import { clamp, frac, hash, loopNoise } from '../engine/noise'
import { BG, INK, LIGHT, MID } from '../engine/palette'
import { blit, type Tile } from './gm-bits'
import { gmSubject } from './gm-field'
import { BLOCKS, HATCH, LETTERS, PUNCT, SIGNS } from './gm-glyphs'
import type { Scene } from './types'

const BORDER = { medio: MID, chiaro: LIGHT, inchiostro: INK } as Record<string, number>

const pick = (list: Tile[], k: number): Tile => list[Math.min(list.length - 1, (k * list.length) | 0)]

export const glifi: Scene = {
  id: 'glifi',
  name: 'glifi',
  duration: 8,
  pixel: 16,
  subject: 'forma',
  params: [
    { key: 'densita', label: 'densità', type: 'range', min: 0.2, max: 1, step: 0.05, def: 0.75 },
    { key: 'bordo', label: 'spessore bordo', type: 'range', min: 0, max: 3, step: 0.25, def: 1.25 },
    { key: 'colorebordo', label: 'colore bordo', type: 'select', options: ['medio', 'chiaro', 'inchiostro'], def: 'medio' },
    { key: 'ritmo', label: 'cambi per giro', type: 'range', min: 1, max: 48, step: 1, def: 16 },
    { key: 'fondo', label: 'tessere sullo sfondo', type: 'range', min: 0, max: 1, step: 0.05, def: 0.15 },
    { key: 'negativo', label: 'negativo', type: 'toggle', def: false },
  ],
  dot: (pixel) => pixel / 4,
  render(r, t, env) {
    const seed = env.seed
    const density = Number(env.p.densita)
    const border = Number(env.p.bordo)
    const beats = Math.max(1, Math.round(Number(env.p.ritmo)))
    const back = Number(env.p.fondo)
    const negative = Boolean(env.p.negativo)
    const edge = BORDER[String(env.p.colorebordo)] ?? MID

    const tx = Math.ceil(r.cols / 8)
    const ty = Math.ceil(r.rows / 8)
    const ox = Math.floor((r.cols - tx * 8) / 2)
    const oy = Math.floor((r.rows - ty * 8) / 2)
    // celle di soggetto per tessera: abbastanza fini per il bordo, senza pesare
    const k = clamp(Math.floor(Math.sqrt(36000 / (tx * ty))), 1, 4) | 0
    const sc = tx * k
    const sr = ty * k
    const lum = gmSubject(env, t, sc, sr)
    // le lettere hanno aste sottili: tessere piene, senza buchi, e bordo solo all'esterno
    const words = env.subjectId === 'parole'

    // tessere
    for (let y = 0; y < ty; y++) {
      for (let x = 0; x < tx; x++) {
        let sum = 0
        let n = 0
        for (let j = y * k; j < (y + 1) * k; j++) {
          for (let i = x * k; i < (x + 1) * k; i++) {
            const v = lum[j * sc + i]
            if (v > 0.12) {
              sum += v
              n++
            }
          }
        }
        const id = y * tx + x
        const clock = t * beats + hash(id, seed, 1)
        const beat = Math.floor(clock) % beats
        const a = hash(id, beat, seed + 2)
        const b = hash(id, beat, seed + 3)
        const px = ox + x * 8
        const py = oy + y * 8

        if (words ? n === 0 : n * 2 < k * k) {
          // sfondo: segni radi che si accendono e spengono
          if (hash(id, seed, 4) < back * 0.22 && a < 0.7) blit(r, px, py, pick(b < 0.6 ? PUNCT : LETTERS, a / 0.7), MID)
          continue
        }

        const wobble = loopNoise(env.noise, x * 0.16 + seed * 0.13, y * 0.16, t, 0.6)
        let tone = clamp(0.2 + clamp((sum / n - 0.2) / 0.7) * 0.8 + wobble * 0.24 + (hash(id, seed, 5) - 0.5) * 0.12)
        if (negative) tone = 1 - tone
        else if (words) tone = 0.55 + tone * 0.45

        // buchi a macchie, più frequenti dove il tono è basso
        const hole = loopNoise(env.noise, x * 0.3, y * 0.3 + 40 + seed * 0.07, t, 0.8)
        if (!words && hole > 0.24 + density * 0.55 + tone * 0.3) continue

        const family = HATCH[Math.min(4, (frac(env.noise(x * 0.07, y * 0.07, seed * 0.31, 7) * 1.7 + 0.5) * 5) | 0)]
        const patch = env.noise(x * 0.12 + 90, y * 0.12, seed * 0.17, 3)
        const ink = patch > 0.5 ? MID : INK
        const c = hash(id, seed, 6 + (beat >> 1))

        const draw = () => {
          if (tone < 0.24) {
            if (c < 0.4 + density * 0.55) blit(r, px, py, pick(b < 0.4 ? PUNCT : b < 0.7 ? SIGNS : LETTERS, a), ink)
          } else if (tone < 0.52) {
            if (c < 0.6) blit(r, px, py, pick(LETTERS, a), ink)
            else if (c < 0.82) blit(r, px, py, pick(SIGNS, a), ink)
            else blit(r, px, py, family[0], ink)
          } else if (tone < 0.76) {
            if (c < 0.34) blit(r, px, py, pick(LETTERS, a), ink)
            else if (c < 0.66) blit(r, px, py, family[1], ink)
            else if (c < 0.9) blit(r, px, py, pick(b < 0.65 ? LETTERS : SIGNS, a), BG, ink)
            else blit(r, px, py, pick(BLOCKS, a), ink)
          } else {
            if (c < 0.42) blit(r, px, py, family[2], ink)
            else if (c < 0.78) blit(r, px, py, pick(b < 0.7 ? LETTERS : SIGNS, a), BG, ink)
            else if (c < 0.9) blit(r, px, py, family[1], ink)
            else blit(r, px, py, pick(BLOCKS, a), ink)
          }
        }
        draw()
        // con le parole la tessera si ritaglia sulla lettera: le controforme restano aperte
        if (words && n < k * k) {
          const s = 8 / k
          for (let j = 0; j < k; j++)
            for (let i = 0; i < k; i++)
              if (lum[(y * k + j) * sc + x * k + i] <= 0.12) r.rect(px + i * s, py + j * s, s, s, BG)
        }
      }
    }

    if (border <= 0) return
    drawBorder(r, lum, sc, sr, 8 / k, ox, oy, border * (words ? 1.8 : 4.5), words ? 0 : 1, edge, t, seed, env.noise)
  },
}

/** distanza (in punti) dal bordo della sagoma, poi grumi e spruzzi a blocchi di 1-2 punti */
function drawBorder(
  r: Parameters<Scene['render']>[0],
  lum: Float32Array,
  sc: number,
  sr: number,
  cell: number,
  ox: number,
  oy: number,
  width: number,
  /** 0 = il bordo non entra nella sagoma */
  inward: number,
  color: number,
  t: number,
  seed: number,
  noise: Parameters<typeof loopNoise>[0],
): void {
  const n = sc * sr
  const inside = new Uint8Array(n)
  for (let i = 0; i < n; i++) inside[i] = lum[i] > 0.12 ? 1 : 0
  // distanza chamfer dalle celle di confine, con segno: fuori positiva
  const dist = new Float32Array(n).fill(1e6)
  for (let y = 0; y < sr; y++) {
    for (let x = 0; x < sc; x++) {
      const i = y * sc + x
      const v = inside[i]
      if ((x > 0 && inside[i - 1] !== v) || (x < sc - 1 && inside[i + 1] !== v) || (y > 0 && inside[i - sc] !== v) || (y < sr - 1 && inside[i + sc] !== v))
        dist[i] = 0.5
    }
  }
  const relax = (i: number, j: number, d: number) => {
    if (dist[j] + d < dist[i]) dist[i] = dist[j] + d
  }
  for (let y = 0; y < sr; y++) {
    for (let x = 0; x < sc; x++) {
      const i = y * sc + x
      if (x > 0) relax(i, i - 1, 1)
      if (y > 0) relax(i, i - sc, 1)
      if (x > 0 && y > 0) relax(i, i - sc - 1, 1.41)
      if (x < sc - 1 && y > 0) relax(i, i - sc + 1, 1.41)
    }
  }
  for (let y = sr - 1; y >= 0; y--) {
    for (let x = sc - 1; x >= 0; x--) {
      const i = y * sc + x
      if (x < sc - 1) relax(i, i + 1, 1)
      if (y < sr - 1) relax(i, i + sc, 1)
      if (x < sc - 1 && y < sr - 1) relax(i, i + sc + 1, 1.41)
      if (x > 0 && y < sr - 1) relax(i, i + sc - 1, 1.41)
    }
  }
  // distanza in punti, negativa dentro
  for (let i = 0; i < n; i++) dist[i] *= inside[i] ? -cell : cell

  const x1 = r.cols
  const y1 = r.rows
  const beat = Math.floor(t * 12) % 12
  const reach = width * 2.4
  for (let y = 0; y < y1; y += 2) {
    const gy = clamp((y - oy) / cell - 0.5, 0, sr - 1.001)
    const j = gy | 0
    const fy = gy - j
    for (let x = 0; x < x1; x += 2) {
      const gx = clamp((x - ox) / cell - 0.5, 0, sc - 1.001)
      const i = gx | 0
      const fx = gx - i
      const o = j * sc + i
      const d =
        (dist[o] * (1 - fx) + dist[o + 1] * fx) * (1 - fy) +
        (dist[o + sc] * (1 - fx) + dist[o + sc + 1] * fx) * fy
      if (d > reach || d < -width) continue
      const bulk = loopNoise(noise, x * 0.045 + seed * 0.21, y * 0.045, t, 0.7)
      const fine = loopNoise(noise, x * 0.17, y * 0.17 + 11, t, 0.9)
      // cuore pieno a cavallo del confine, spesso a tratti
      const outer = width * (0.55 + bulk * 1.1 + fine * 0.7)
      const inner = width * (0.12 + Math.max(0, fine) * 0.6) * inward
      // attorno alle lettere il bordo è un filo staccato, per non ingrossarle
      let on = d <= outer && d >= (inward > 0 ? -inner : 2)
      if (on && d > outer * 0.45) on = hash(x, y, seed + beat) > 0.18
      else if (!on && d > outer) on = hash(x, y, seed + beat + 50) < 0.16 * (1 - (d - outer) / (reach - outer + 1))
      else if (!on && d < 0) on = inward > 0 && hash(x, y, seed + beat + 90) < 0.12
      if (!on) continue
      r.rect(x, y, 2, 2, color)
    }
  }
}
