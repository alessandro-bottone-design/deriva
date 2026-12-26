// barrette orizzontali su carta: interferenze a righe verticali, bordi strappati, blocchi e colature.
import { TAU, clamp, hash, loopNoise, mod, smooth } from '../engine/noise'
import { BG, INK, MID } from '../engine/palette'
import { snapper } from './mf-util'
import type { Scene } from './types'

export const fasce: Scene = {
  id: 'fasce',
  name: 'fasce',
  duration: 8,
  pixel: 8,
  subject: 'forma',
  params: [
    { key: 'altezza', label: 'altezza barre', type: 'range', min: 8, max: 48, step: 4, def: 16 },
    { key: 'pieno', label: 'densità', type: 'range', min: 0, max: 1, step: 0.05, def: 0.55 },
    { key: 'strappo', label: 'strappo', type: 'range', min: 0, max: 1, step: 0.05, def: 0.5 },
    { key: 'direzione', label: 'direzione', type: 'select', options: ['destra', 'sinistra', 'alternata'], def: 'destra' },
    { key: 'interferenza', label: 'interferenza', type: 'range', min: 0, max: 1, step: 0.05, def: 0.7 },
    { key: 'colature', label: 'colature', type: 'range', min: 0, max: 1, step: 0.05, def: 0.6 },
  ],
  dot: (pixel) => pixel / 4,
  render(r, t, env) {
    const { cols, rows, data, dot } = r
    const seed = env.seed
    const phase = t * TAU
    const snap = snapper(env.motion)
    const full = Number(env.p.pieno)
    const tear = Number(env.p.strappo)
    const inter = Number(env.p.interferenza)
    const drip = Number(env.p.colature)
    const way = String(env.p.direzione)
    const side = way === 'sinistra' ? -1 : 1

    // passo di riga e unità orizzontale, in punti
    // con le parole le barre restano basse, o le lettere non si leggono
    const height = Math.min(Number(env.p.altezza), env.subjectId === 'parole' ? 20 : 48)
    const pitch = Math.max(3, Math.round(height / dot))
    const gap = Math.max(1, Math.round(pitch * (env.subjectId === 'parole' ? 0.12 : 0.2)))
    const unit = Math.max(1, Math.round(4 / dot))
    const W = Math.min(cols, Math.ceil(r.W / dot))
    const H = Math.min(rows, Math.ceil(r.H / dot))
    const portrait = r.H > r.W

    // ---- campo di densità a bassa risoluzione ----
    const words = env.subjectId === 'parole'
    // le lettere chiedono un campo più fine
    const G = Math.max(words ? 1 : 2, Math.round((words ? 4 : 8) / dot))
    const gc = Math.ceil(W / G) + 1
    const gr = Math.ceil(H / G) + 1
    const field = new Float32Array(gc * gr)
    const top = Math.round((gr - 1) * (portrait ? 0.08 : 0.06))
    const bottom = Math.round((gr - 1) * (portrait ? 0.74 : 0.8))

    if (env.subjectId === 'nessuno') {
      const ex = 0.5 - side * (0.14 + 0.1 * hash(seed, 1))
      const ey = 0.38 + 0.08 * hash(seed, 2)
      const rx = 0.5 + 0.18 * hash(seed, 3)
      const ry = portrait ? 0.32 : 0.4
      const short = Math.min(gc, gr)
      for (let y = 0; y < gr; y++) {
        for (let x = 0; x < gc; x++) {
          const u = x / gc
          const v = y / gr
          const n = loopNoise(env.noise, (x / short) * 3.2 + seed * 0.37, (y / short) * 3.2, t, 0.45)
          const n2 = loopNoise(env.noise, (x / short) * 7 + 31, (y / short) * 7, t, 0.3)
          const e = Math.hypot((u - ex) / rx, (v - ey) / ry)
          let d = 1.15 - e + n * 0.75 + n2 * 0.3 + (full - 0.55)
          d *= 1 - smooth(ey + ry * 0.85, ey + ry * 1.05, v)
          field[y * gc + x] = clamp(d)
        }
      }
    } else {
      const left = Math.round((gc - 1) * (words ? 0.06 : 0.02))
      const bw = gc - 1 - left * 2
      // le parole stanno in un riquadro basso, o le lettere si allungano troppo
      const bh = words ? Math.min(bottom - top, Math.round(bw * (portrait ? 0.75 : 0.62))) : bottom - top
      const yt = words ? top + Math.round((bottom - top - bh) * 0.45) : top
      const lum = env.subject(bw, bh)
      for (let y = 0; y < bh; y++)
        for (let x = 0; x < bw; x++) {
          const l = lum[y * bw + x]
          // nei file il tono conta di più: una foto non deve diventare un blocco
          const tone = env.subjectId === 'file' ? 0.14 + l * 0.8 : 0.42 + l * 0.6
          if (l >= 0) field[(y + yt) * gc + x + left] = words ? 1 : clamp(tone + (full - 0.55) * 0.5)
        }
    }
    const at = (x: number, y: number): number => {
      const i = Math.floor(x / G)
      const j = Math.floor(y / G)
      return i < 0 || j < 0 || i >= gc || j >= gr ? 0 : field[j * gc + i]
    }

    // centri dell'interferenza
    const centres = [0, 1, 2].map((k) => ({
      x: W * (0.15 + 0.7 * hash(seed, k, 11)) + Math.cos(phase + k * 2) * W * 0.05,
      y: H * (0.12 + 0.55 * hash(seed, k, 12)) + Math.sin(phase + k * 2) * H * 0.04,
      f: TAU / (Math.min(W, H) * (0.09 + 0.09 * hash(seed, k, 13))),
    }))

    r.clear(BG)
    const bar = (x0: number, x1: number, y0: number, y1: number, color: number) => r.rect(x0, y0, x1 - x0, y1 - y0, color)

    const nRows = Math.floor(H / pitch)
    const offY = Math.floor((H - nRows * pitch) / 2)
    const seam = Math.round(nRows * (0.3 + 0.2 * hash(seed, 21)))
    const lowest = new Int16Array(gc).fill(-1)
    const period = 3 * unit

    for (let j = 0; j < nRows; j++) {
      const y0 = offY + j * pitch
      // alcune righe sono sottili, come inchiostro mancato
      const thin = !words && hash(j, seed, 31) < 0.12
      const y1 = y0 + (thin ? Math.max(1, Math.round((pitch - gap) / 2)) : pitch - gap)
      const ym = y0 + pitch / 2
      const dir = way === 'alternata' ? (Math.floor(j / 3) & 1 ? -1 : 1) : side
      const h1 = hash(j, seed, 32)
      const reach = tear * W * (0.02 + 0.2 * h1 * h1 * h1) * (words ? 0.3 : 1)
      const shift = snap(reach * (0.65 + 0.35 * Math.sin(phase + hash(j, seed, 33) * TAU))) * dir
      const jitter = snap(Math.sin(phase * 2 + j * 0.7) * unit * 4 * tear)

      // segmenti di lunghezza diversa, fissi per riga, che oscillano
      let x = -Math.floor(hash(j, seed, 34) * 30 * unit) - 20 * unit + Math.round(jitter)
      for (let s = 0; x < W; s++) {
        const k = hash(j, s, seed)
        const len = unit * (2 + Math.floor(k * k * 16))
        const mid = x + len / 2
        const here = at(mid, ym)
        const smeared = Math.max(at(mid - shift * 0.5, ym), at(mid - shift, ym))
        const d = Math.max(here, smeared * 0.55)
        const beat = Math.floor(t * 8 + hash(s, j, seed + 2)) & 7
        const q = hash(j * 8 + beat, s, seed + 1)

        if (words) {
          // le lettere si tagliano punto per punto, o i segmenti lunghi le cancellano
          const lines = q < 0.22
          const slip = q > 0.9 ? shift : 0
          const end = Math.min(W, x + len)
          for (let px = Math.max(0, x); px < end; px++) {
            if (at(px - slip, ym) < 0.35) continue
            // con il punto grosso i tagli mangerebbero le aste: restano piene
            if (dot < 6 && (lines ? mod(px, period) >= period - 1 : px === x)) continue
            for (let yy = y0; yy < y1; yy++) data[yy * cols + px] = INK
            lowest[Math.floor(px / G)] = Math.max(lowest[Math.floor(px / G)], j)
          }
          // qualche trattino trascinato fuori dalla parola
          if (here < 0.5 && d > 0.2 && q < 0.45) bar(x, x + unit * (1 + Math.floor(k * 5)), y0, y1, INK)
        } else if (d > 0.03) {
          if (here > 0.36 && (here > 0.72 || q < 0.93)) {
            // corpo: chiuso da righe verticali il cui spessore disegna gli anelli
            const dense = smooth(0.38, 0.7, here)
            if (q > dense * 0.95 + 0.05) {
              bar(x, x + len - unit * (1 + (q > 0.6 ? 1 : 0)), y0, y1, INK)
            } else {
              const end = Math.min(W, x + len)
              for (let px = Math.max(0, x); px < end; px++) {
                let ring = 0
                for (const c of centres) ring += Math.sin(Math.hypot(px - c.x, (ym - c.y) * 1.25) * c.f - phase * 2)
                ring = clamp(0.5 + ring * 0.45)
                const wave = px + Math.sin(ym * 0.013 + phase) * unit * 2
                const cell = mod(wave + j * unit * 0.34, period)
                const duty = Math.min(period - 0.7 * inter, period * (0.62 + (0.5 - ring) * 0.9 * inter))
                if (cell >= Math.max(1, duty) && px + 1 < end) continue
                const color = ring > 0.72 && inter > 0.2 ? MID : INK
                for (let yy = y0; yy < y1; yy++) data[yy * cols + px] = color
              }
            }
            const gx = Math.floor(mid / G)
            if (gx >= 0 && gx < gc && here > 0.5) lowest[gx] = Math.max(lowest[gx], j)
          } else if (q < d * 1.25) {
            // frangia: trattini che si diradano
            const l = Math.max(unit, Math.round(len * (0.35 + d)))
            bar(x, x + l, y0, y1, INK)
          }
        }
        x += len + unit * (here > 0.36 ? 0 : 1 + Math.floor(hash(s, j, seed + 3) * 5))
      }

      // la cucitura: una riga di tacche alte che attraversa il foglio
      if (j === seam && !words) {
        const step = 6 * unit
        bar(0, W, y0 - gap, y0 + pitch * 2, BG)
        const scroll = Math.round(snap(t * step * 8)) * side
        for (let i = -1; i * step < W + step; i++) {
          const cell = mod(i - Math.floor(scroll / step), 8)
          const k = hash(Math.floor((i * step - scroll) / (step * 8)), cell, seed + 4)
          const xx = i * step + mod(scroll, step)
          const inside = at(xx, ym)
          if (inside < 0.1 && k > 0.2) continue
          const wd = unit * (1 + Math.floor(k * 6))
          bar(xx, xx + wd, y0, y0 + pitch * 2 - gap, INK)
        }
        j++
      }
    }

    // ---- blocchi e colature sotto la massa ----
    if (drip > 0) {
      const colW = Math.max(unit * 8, Math.round(W / (portrait ? 17 : 30)))
      const longest = Math.floor(hash(seed, 41) * 1000)
      const n = Math.floor(W / colW)
      // la colatura lunga sta verso il lato da cui parte la massa
      const wanted = Math.floor(n * (side > 0 ? 0.08 + 0.22 * hash(longest, 1) : 0.7 + 0.22 * hash(longest, 1)))
      let hero = -1
      const bases: number[] = []
      for (let i = 0; i < n; i++) {
        let base = -1
        for (let g = Math.floor((i * colW) / G); g < Math.floor(((i + 1) * colW) / G) && g < gc; g++) base = Math.max(base, lowest[g])
        bases.push(base)
        // sotto le parole niente colatura lunga: si leggerebbe come un'asta in più
        if (!words && base >= 0 && (hero < 0 || Math.abs(i - wanted) < Math.abs(hero - wanted))) hero = i
      }
      for (let i = 0; i < n; i++) {
        const base = bases[i]
        if (base < 0) continue
        if (i !== hero && hash(i, seed, 42) > drip * (words ? 0.35 : 0.75)) continue
        const x0 = i * colW + Math.round(hash(i, seed, 43) * colW * 0.3)
        let y = offY + (base + 1) * pitch
        const breathe = 0.5 + 0.5 * Math.sin(phase + hash(i, seed, 44) * TAU)
        const parts = i === hero ? 3 : 1 + Math.floor(hash(i, seed, 45) * 2.4)
        for (let k = 0; k < parts; k++) {
          const wd = Math.round(colW * (0.35 + 0.6 * hash(i, k, seed + 46)) / unit) * unit
          let tall = 1 + Math.floor(hash(i, k, seed + 47) * 2.5 + breathe * 1.5 * drip)
          if (i === hero && k === 2) tall = Math.floor(((H - y) / pitch) * (0.45 + 0.4 * breathe) * drip)
          if (tall < 1) break
          const yEnd = Math.min(H - pitch, y + tall * pitch * (k ? 2 : 1) - gap)
          if (yEnd <= y) break
          bar(x0, x0 + wd, y, yEnd, INK)
          y = yEnd + (i === hero ? gap : gap + (hash(i, k, seed + 48) < 0.3 ? pitch : 0))
        }
      }
    }
  },
}
