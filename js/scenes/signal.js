// 01 SIGNAL — terminale brutalista: pannelli di dati che si ridisegnano a tempo.
import { WHITE, GREY, DIM, ACC, INK, NONE, textMask } from '../engine.js';
import { hash, rng, frac, mod, TAU, clamp, loopNoise } from '../noise.js';

const HEX = '0123456789ABCDEF';
const SPARK = ' ▏▎▍▌▋▊▉█';

// divide lo spazio in pannelli (BSP con seed)
function split(x, y, w, h, depth, r, aspect, out) {
  const wide = w > h * aspect * 1.1;
  const canX = w >= 30, canY = h >= 14;
  if (depth <= 0 || (!canX && !canY)) return out.push({ x, y, w, h });
  const vertical = canX && (wide || !canY);
  const cut = 0.32 + r() * 0.36;
  if (vertical) {
    const a = Math.round(w * cut);
    split(x, y, a, h, depth - 1, r, aspect, out);
    split(x + a, y, w - a, h, depth - 1, r, aspect, out);
  } else {
    const a = Math.round(h * cut);
    split(x, y, w, a, depth - 1, r, aspect, out);
    split(x, y + a, w, h - a, depth - 1, r, aspect, out);
  }
  return out;
}

const PANELS = {
  hex(g, x, y, w, h, t, s) {
    const off = Math.floor(t * 64);
    for (let j = 0; j < h; j++) {
      const row = mod(j + off, 64);
      let str = (row * 16).toString(16).padStart(4, '0').toUpperCase() + '  ';
      for (let i = 0; str.length < w; i++) {
        const n = (hash(row, i, s) * 256) | 0;
        str += HEX[n >> 4] + HEX[n & 15] + ' ';
      }
      const hot = hash(row, s, 9) > 0.9;
      g.text(x, y + j, str, hot ? ACC : j % 2 ? DIM : GREY, undefined, w);
    }
  },
  wave(g, x, y, w, h, t, s, { noise }) {
    for (let i = 0; i < w; i++) {
      const env = 0.35 + 0.65 * Math.abs(loopNoise(noise, i * 0.05 + s, 0, t, 1.5));
      const v = Math.sin((i / w) * TAU * (2 + (s % 4)) + t * TAU * 4) * env;
      const py = Math.round((0.5 - v * 0.48) * (h - 1));
      const mid = (h - 1) >> 1;
      g.set(x + i, y + mid, '·', DIM);
      for (let j = Math.min(py, mid); j <= Math.max(py, mid); j++) g.set(x + i, y + j, '│', GREY);
      g.set(x + i, y + py, '█', WHITE);
    }
  },
  bars(g, x, y, w, h, t, s, { noise }) {
    for (let j = 0; j < h; j += 2) {
      const v = clamp(0.5 + loopNoise(noise, j * 0.7 + s, 2, frac(t * 2), 1.4) * 0.8, 0.04, 1);
      const label = `CH${String(j / 2 + 1).padStart(2, '0')} `;
      const tail = ` ${String(Math.round(v * 99)).padStart(2, '0')}`;
      const len = Math.max(1, w - label.length - tail.length);
      g.text(x, y + j, label, DIM);
      const full = v * len;
      for (let i = 0; i < len; i++) {
        const c = i < Math.floor(full) ? '█' : i < full ? SPARK[Math.floor(frac(full) * 8)] : '·';
        g.set(x + label.length + i, y + j, c, i >= full ? DIM : v > 0.75 ? ACC : WHITE);
      }
      g.text(x + label.length + len, y + j, tail, GREY);
    }
  },
  log(g, x, y, w, h, t, s, { words }) {
    const verbs = ['init', 'read', 'sync', 'emit', 'load', 'trace', 'bind', 'render'];
    const list = words.length ? words : ['—'];
    const N = 24;
    const head = Math.floor(t * N);
    for (let j = 0; j < h; j++) {
      const line = mod(head - (h - 1 - j), N);
      const word = list[mod(line + s, list.length)];
      const verb = verbs[(hash(line, s) * verbs.length) | 0];
      const last = j === h - 1;
      let str = `> ${verb} ${word}`;
      if (last) str = str.slice(0, Math.floor(clamp(frac(t * N) * 1.6) * str.length)) + '█';
      else str += hash(line, s, 2) > 0.8 ? '  [!]' : '  ok';
      g.text(x, y + j, str, last ? WHITE : str.endsWith('[!]') ? ACC : GREY, undefined, w);
    }
  },
  matrix(g, x, y, w, h, t, s) {
    const scan = frac(t * 2 + (s % 10) / 10) * (w + h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i += 2) {
        const d = scan - (i * 0.6 + j);
        const on = hash(i, j, s) > 0.72;
        if (d > 0 && d < 3) g.set(x + i, y + j, '█', ACC);
        else g.set(x + i, y + j, on ? '■' : '·', on ? (d > 0 && d < 12 ? WHITE : GREY) : DIM);
      }
    }
  },
  barcode(g, x, y, w, h, t, s) {
    const off = Math.floor(t * 48);
    for (let i = 0; i < w; i++) {
      const n = hash(mod(i + off, 48), s);
      const c = n > 0.66 ? '█' : n > 0.45 ? '▌' : ' ';
      for (let j = 0; j < h - 2; j++) g.set(x + i, y + j, c, WHITE);
    }
    g.text(x, y + h - 1, `8 ${String((hash(s) * 1e9) | 0).padStart(9, '0')} ${s % 10}`, GREY, undefined, w);
  },
  word(g, x, y, w, h, t, s, { words, aspect }) {
    const list = words.length ? words : ['SIGNAL'];
    const beat = Math.floor(t * 8);
    const word = list[mod((beat % 8) + s, list.length)];
    const inv = mod(beat, 4) === 3;
    if (inv) g.fill(x, y, w, h, ' ', INK, ACC);
    const m = textMask(word.split(/\s+/), w, h, aspect, { fill: 0.94, stretch: true, gap: 0.12 });
    const wipe = clamp(frac(t * 8) * 4);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        if (i > wipe * w) break;
        const v = m[j * w + i];
        if (v > 0.6) g.set(x + i, y + j, '█', inv ? INK : WHITE);
        else if (v > 0.2) g.set(x + i, y + j, '▒', inv ? INK : GREY);
      }
    }
  },
};

export default {
  id: 'signal',
  name: 'SIGNAL',
  duration: 8,
  cell: 18,
  params: [
    { key: 'depth', label: 'Suddivisioni', min: 1, max: 5, step: 1, def: 3 },
    { key: 'glitch', label: 'Glitch', min: 0, max: 1, step: 0.05, def: 0.5 },
    { key: 'shuffle', label: 'Cambi di layout', min: 1, max: 8, step: 1, def: 2 },
  ],
  render(g, t, env) {
    const { p, seed, words } = env;
    const { cols, rows, aspect } = g;
    const layout = Math.floor(t * p.shuffle) % p.shuffle;
    const r = rng(seed * 31 + layout * 977);
    const panels = split(1, 3, cols - 2, rows - 5, p.depth, r, aspect, []);

    // il pannello più grande ospita sempre la parola
    const order = panels.map((q, i) => i).sort((a, b) => panels[b].w * panels[b].h - panels[a].w * panels[a].h);
    const kinds = ['log', 'bars', 'wave', 'hex', 'matrix', 'barcode'];
    const start = Math.floor(r() * kinds.length);
    order.forEach((idx, rank) => {
      const q = panels[idx];
      const kind = rank === 0 ? 'word' : kinds[(start + rank) % kinds.length];
      g.box(q.x, q.y, q.w, q.h, DIM);
      g.text(q.x + 2, q.y, ` ${String(idx + 1).padStart(2, '0')}.${kind.toUpperCase()} `, rank === 0 ? ACC : GREY, undefined, q.w - 4);
      const w = q.w - 4, h = q.h - 2;
      if (w > 2 && h > 0) PANELS[kind](g, q.x + 2, q.y + 1, w, h, t, idx * 7 + layout + seed, { ...env, aspect });
    });

    // testata e piede
    g.fill(0, 1, cols, 1, ' ', INK, ACC);
    g.text(2, 1, `SIGNAL/01  ${words[mod(Math.floor(t * 8) % 8, words.length || 1)] ?? ''}`, INK, ACC, cols - 16);
    const tc = `00:${String(Math.floor(t * 8)).padStart(2, '0')}:${String(Math.floor(frac(t * 8) * 30)).padStart(2, '0')}`;
    g.text(cols - tc.length - 2, 1, tc, INK, ACC);
    const fy = rows - 1;
    for (let x = 1; x < cols - 1; x++) g.set(x, fy, x / cols < t ? '▀' : '·', x / cols < t ? WHITE : DIM);

    // glitch: righe intere traslate, solo per un istante dopo ogni battuta
    const beat = Math.floor(t * 16) % 16;
    if (p.glitch > 0 && frac(t * 16) < 0.3 * p.glitch) {
      const n = Math.ceil(p.glitch * 5);
      for (let k = 0; k < n; k++) {
        const y = 3 + Math.floor(hash(beat, k, seed) * (rows - 6));
        const hh = 1 + Math.floor(hash(beat, k, 4) * 3);
        const dx = Math.round((hash(beat, k, 8) - 0.5) * cols * 0.3 * p.glitch);
        for (let j = y; j < Math.min(rows - 2, y + hh); j++) {
          const i0 = j * cols;
          const c = g.chars.slice(i0, i0 + cols), f = g.fg.slice(i0, i0 + cols), b = g.bg.slice(i0, i0 + cols);
          for (let x = 0; x < cols; x++) {
            const s = mod(x - dx, cols);
            g.set(x, j, c[s], k === 0 && f[s] !== INK ? ACC : f[s], b[s]);
          }
        }
      }
    }
  },
};
