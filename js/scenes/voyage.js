// 05 VOYAGE — tre fasi: tunnel di parole, terreno, salto nello spazio.
import { WHITE, GREY, DIM, ACC, INK, textMask } from '../engine.js';
import { TAU, frac, smooth, clamp, mod, hash } from '../noise.js';

function tunnel(g, t, { p, words, ramp }) {
  const { cols, rows, aspect } = g;
  const unit = Math.min(cols, rows * aspect);
  const sway = t * TAU;
  const ox = cols / 2 + Math.sin(sway * 2) * cols * 0.05;
  const oy = rows / 2 + Math.cos(sway * 3) * rows * 0.04;
  const sides = 40;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const dx = (x - ox) / unit, dy = ((y - oy) * aspect) / unit;
      const r = Math.hypot(dx, dy);
      if (r < 0.035) continue;
      const depth = 0.42 / r;
      const ang = frac(Math.atan2(dy, dx) / TAU + Math.sin(depth * 0.5 - sway) * 0.04 * p.twist);
      const z = depth * 3 + t * 15 * p.speed;
      const ring = Math.floor(z);
      const near = r > 0.3;
      const id = mod(ring, 15);
      if (id % 5 === 0) {
        // anello di testo: la parola avvolta intorno al tunnel
        const word = (words[mod(id / 5, words.length)] || 'VOYAGE') + ' · ';
        const chars = [...word];
        const c = chars[Math.floor(frac(ang + t * (id % 2 ? -1 : 1)) * sides * 2) % chars.length];
        g.set(x, y, c, id === 0 ? ACC : WHITE);
      } else {
        const rail = frac(ang * sides / 2) < 0.12;
        const edge = frac(z) < 0.18;
        if (rail) g.set(x, y, '·', near ? WHITE : GREY);
        else if (edge) g.set(x, y, near ? '=' : '-', near ? GREY : DIM);
        else if (hash(Math.floor(ang * sides), ring % 15) > 0.86) g.set(x, y, ramp[1 + Math.floor(clamp(r * 1.6) * (ramp.length - 2))], DIM);
      }
    }
  }
}

function terrain(g, t, { p, words, noise, aspect }) {
  const { cols, rows } = g;
  const horizon = Math.floor(rows * 0.44);
  const unit = Math.min(cols, rows * g.aspect);

  // sole a lamelle
  const rad = unit * 0.26;
  const cy = horizon - (rad * 0.55) / g.aspect;
  for (let y = 0; y < horizon; y++) {
    for (let x = 0; x < cols; x++) {
      const d = Math.hypot(x - cols / 2, (y - cy) * g.aspect);
      if (d < rad) {
        const slice = frac((y * 1.0) / 3 - t * 24);
        if (y < cy || slice > 0.4) g.set(x, y, '█', ACC);
      } else if (hash(x, y, 3) > 0.985) {
        g.set(x, y, frac(t * 8 + hash(x, y)) > 0.5 ? '+' : '·', GREY);
      }
    }
  }

  // rilievo a colonne, dal vicino al lontano
  const travel = t * 15 * p.speed;
  const period = 15;
  const height = (wx, wz) => {
    const a = (mod(wz, period) / period) * TAU;
    const n = noise(wx * 0.22, Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0.5) + 0.4 * noise(wx * 0.6, Math.cos(a) * 4, Math.sin(a) * 4, 2.5);
    return Math.max(0, n + 0.15) * clamp((Math.abs(wx) - 0.45) / 2.4) * 3.4;
  };
  for (let x = 0; x < cols; x++) {
    let top = rows;
    const side = ((x - cols / 2) / cols) * 1.8; // stessa apertura in ogni formato
    for (let k = 0; k < 90 && top > 0; k++) {
      const dist = 0.7 * 1.036 ** k;
      const wz = dist + travel;
      const h = height(side * dist * 2.2, wz);
      const sy = Math.floor(horizon + ((1.25 - h) / dist) * (unit / g.aspect) * 0.55);
      if (sy >= top) continue;
      const ridge = dist < 14 && frac(wz) < 0.14;
      for (let y = Math.max(0, sy); y < top; y++) {
        const crest = y === sy;
        let c = ' ', col = DIM;
        if (crest) { c = h > 1.6 ? '▲' : '─'; col = h > 1.6 ? ACC : dist < 8 ? WHITE : GREY; }
        else if (ridge) { c = dist < 3 ? '=' : '-'; col = dist < 6 ? GREY : DIM; }
        else if (mod(Math.round(side * dist * 4.4), 3) === 0 && dist < 9) c = '·';
        g.set(x, y, c, col);
      }
      top = sy;
    }
  }

  const word = words[Math.floor(t * 6) % (words.length || 1)] || 'VOYAGE';
  const hw = Math.floor(horizon * 0.34);
  const m = textMask(word.split(/\s+/), cols, hw, aspect, { fill: 0.8 });
  for (let y = 0; y < hw; y++) for (let x = 0; x < cols; x++) if (m[y * cols + x] > 0.5) g.set(x, y + 3, '█', WHITE);
}

function warp(g, t, { p, words, aspect }) {
  const { cols, rows } = g;
  const unit = Math.min(cols, rows * aspect);
  // scie radiali
  const count = Math.floor((cols * rows) / 45);
  for (let i = 0; i < count; i++) {
    const a = hash(i, 1) * TAU;
    const z = frac(hash(i, 2) + t * 30 * p.speed);
    const r = z * z * unit * 1.4 + 2;
    const c = Math.cos(a), s = Math.sin(a) / aspect;
    const ch = '-\\|/'[Math.round(mod(a, Math.PI) / (Math.PI / 4)) % 4];
    const tail = Math.floor(z * 6) + 1;
    for (let k = 0; k < tail; k++) {
      g.set(Math.round(cols / 2 + c * (r - k)), Math.round(rows / 2 + s * (r - k)), ch, k === 0 ? WHITE : z > 0.5 ? GREY : DIM);
    }
  }
  // parole che arrivano addosso
  const list = words.length ? words : ['VOYAGE'];
  const beat = t * 24;
  const i = Math.floor(beat);
  const u = frac(beat);
  const word = list[mod(i, list.length)];
  const base = textMask(word.split(/\s+/), cols, rows, aspect, { fill: 0.86 });
  const s = 0.15 + u ** 2.2 * 2.6;
  const inv = mod(i, 4) === 3;
  for (let y = 0; y < rows; y++) {
    const my = Math.floor((y - rows / 2) / s + rows / 2);
    if (my < 0 || my >= rows) continue;
    for (let x = 0; x < cols; x++) {
      const mx = Math.floor((x - cols / 2) / s + cols / 2);
      if (mx < 0 || mx >= cols) continue;
      if (base[my * cols + mx] > 0.5) g.set(x, y, u > 0.7 ? '▓' : '█', inv ? ACC : WHITE);
    }
  }
}

const PHASES = [
  { name: 'TUNNEL', fn: tunnel, start: 0 },
  { name: 'TERRAIN', fn: terrain, start: 0.36 },
  { name: 'WARP', fn: warp, start: 0.72 },
];

export default {
  id: 'voyage',
  name: 'VOYAGE',
  duration: 15,
  cell: 16,
  params: [
    { key: 'speed', label: 'Velocità di volo', min: 1, max: 3, step: 1, def: 1 },
    { key: 'twist', label: 'Torsione tunnel', min: 0, max: 3, step: 0.1, def: 1 },
    { key: 'phase', label: 'Fase', type: 'select', options: ['tutte', 'tunnel', 'terrain', 'warp'], def: 'tutte' },
  ],
  render(g, t, env) {
    const e = { ...env, aspect: g.aspect };
    const { cols, rows } = g;
    const solo = PHASES.findIndex((f) => f.name.toLowerCase() === env.p.phase);
    let idx = solo;
    if (solo < 0) {
      idx = PHASES.length - 1;
      while (idx > 0 && t < PHASES[idx].start) idx--;
    }
    PHASES[idx].fn(g, t, e);

    // passaggio a blocchi: la fase precedente resiste in celle casuali
    if (solo < 0) {
      const since = mod(t - PHASES[idx].start, 1);
      const w = 0.035;
      if (since < w) {
        const chars = g.chars.slice(), fg = g.fg.slice(), bg = g.bg.slice();
        g.clear();
        PHASES[mod(idx - 1, PHASES.length)].fn(g, t, e);
        const k = since / w;
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const i = y * cols + x;
            const h = hash(x >> 3, y >> 1, idx);
            if (h < k) { g.chars[i] = chars[i]; g.fg[i] = fg[i]; g.bg[i] = bg[i]; }
            if (Math.abs(h - k) < 0.05) g.set(x, y, '█', ACC);
          }
        }
      }
    }

    g.text(2, 1, ' VOYAGE/05 ', INK, WHITE);
    const tag = ` ${PHASES[idx].name} ${idx + 1}/3 `;
    g.text(cols - tag.length - 2, 1, tag, INK, ACC);
    for (let x = 2; x < cols - 2; x++) g.set(x, rows - 2, x / cols < t ? '█' : '·', x / cols < t ? WHITE : DIM, INK);
  },
};
