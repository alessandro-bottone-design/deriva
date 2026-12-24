// 03 FLOW — campo di noise deformato, disegnato a curve di livello.
import { WHITE, GREY, DIM, ACC, textMask } from '../engine.js';
import { loopNoise, frac, mod, TAU, hash } from '../noise.js';

export default {
  id: 'flow',
  name: 'FLOW',
  duration: 6,
  cell: 16,
  params: [
    { key: 'scale', label: 'Scala del campo', min: 0.4, max: 3, step: 0.05, def: 1.2 },
    { key: 'warp', label: 'Deformazione', min: 0, max: 2.5, step: 0.05, def: 1.1 },
    { key: 'bands', label: 'Curve di livello', min: 3, max: 18, step: 1, def: 8 },
    { key: 'relief', label: 'Parola in rilievo', min: 0, max: 2, step: 0.05, def: 1.2 },
  ],
  render(g, t, { p, words, noise, ramp }) {
    const { cols, rows, aspect } = g;
    const unit = Math.min(cols, rows * aspect);
    const k = p.scale * 1.6 / unit;

    // parola corrente: sale e scende nel campo
    const list = words.length ? words : [''];
    const wi = Math.floor(t * list.length) % list.length;
    const local = frac(t * list.length);
    const rise = Math.sin(local * Math.PI) ** 0.6;
    const mask = textMask(list[wi].split(/\s+/), cols, rows, aspect, { fill: 0.82 });

    const v = new Float32Array((cols + 1) * (rows + 1));
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= cols; x++) {
        const u = (x - cols / 2) * k, w = (y - rows / 2) * aspect * k;
        const qx = loopNoise(noise, u + 7.1, w, t, 0.35);
        const qy = loopNoise(noise, u, w + 3.3, t, 0.35);
        let n = loopNoise(noise, u + qx * p.warp, w + qy * p.warp, t, 0.45);
        const m = mask[Math.min(rows - 1, y) * cols + Math.min(cols - 1, x)];
        n += m * p.relief * rise;
        v[y * (cols + 1) + x] = n * p.bands * 0.5 + t * p.bands; // un giro completo di bande per loop
      }
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * (cols + 1) + x;
        const a = v[i], b = v[i + 1], c = v[i + cols + 1];
        const fa = Math.floor(a);
        const m = mask[y * cols + x] * rise;
        if (m < 0.55 && (Math.floor(b) !== fa || Math.floor(c) !== fa)) {
          // tangente alla curva = gradiente ruotato di 90°
          const ang = mod(Math.atan2((c - a) / aspect, b - a) + Math.PI / 2, Math.PI);
          const ch = '-\\|/'[Math.round(ang / (TAU / 8)) % 4];
          const level = mod(Math.floor(Math.max(a, b, c)), p.bands);
          // fuori dalla parola le linee si abbassano: la parola emerge
          const color = m > 0.5 ? WHITE : level === 0 ? ACC : level % 2 ? GREY : DIM;
          g.set(x, y, ch, color);
        } else if (m > 0.55) {
          const r = frac(a);
          g.set(x, y, r > 0.5 ? '█' : ramp[ramp.length - 1], WHITE);
        } else if (mod(fa, p.bands) === 1) {
          g.set(x, y, hash(x, y) > 0.5 ? '·' : ':', ACC);
        } else if (hash(x, y, 5) > 0.93) {
          g.set(x, y, '·', DIM);
        }
      }
    }

    g.text(2, 1, ` FLOW/03 `, 4, 0);
    g.text(2, rows - 2, ` ${list[wi]} `.slice(0, cols - 4), 4, ACC);
  },
};
