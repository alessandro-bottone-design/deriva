// Griglia di caratteri, atlante dei glifi, maschere di testo.
import { clamp } from './noise.js';

export const FORMATS = {
  h: { w: 1920, h: 1080, label: '16:9' },
  v: { w: 1080, h: 1920, label: '9:16' },
  p: { w: 1080, h: 1350, label: '4:5' },
};

// Indici colore
export const WHITE = 0, GREY = 1, DIM = 2, ACC = 3, INK = 4;
export const NONE = 255;

export const FONT = '"JBM", Menlo, monospace';

export const RAMPS = {
  classico: ' .:-=+*#%@',
  blocchi: ' ░▒▓█',
  punti: ' ·∙•●',
  codice: ' .;=+x$&#@',
  binario: '  .01',
  linee: " .-~=≡#",
};

export class Grid {
  constructor(format, cell) {
    const { w, h } = FORMATS[format];
    this.format = format;
    this.W = w;
    this.H = h;
    this.ch = Math.max(8, Math.round(cell));
    this.cw = Math.max(5, Math.round(this.ch * 0.62));
    this.cols = Math.floor(w / this.cw);
    this.rows = Math.floor(h / this.ch);
    this.ox = Math.floor((w - this.cols * this.cw) / 2);
    this.oy = Math.floor((h - this.rows * this.ch) / 2);
    this.aspect = this.ch / this.cw;
    const n = this.cols * this.rows;
    this.chars = new Array(n);
    this.fg = new Uint8Array(n);
    this.bg = new Uint8Array(n);
    this.clear();
  }

  clear() {
    this.chars.fill(' ');
    this.fg.fill(WHITE);
    this.bg.fill(NONE);
  }

  set(x, y, c, color = WHITE, bg) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const i = y * this.cols + x;
    this.chars[i] = c;
    this.fg[i] = color;
    if (bg !== undefined) this.bg[i] = bg;
  }

  text(x, y, str, color = WHITE, bg, maxW = Infinity) {
    let k = 0;
    for (const c of str) {
      if (k >= maxW) break;
      this.set(x + k, y, c, color, bg);
      k++;
    }
  }

  fill(x, y, w, h, c = ' ', color = WHITE, bg = NONE) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c, color, bg);
  }

  box(x, y, w, h, color = DIM) {
    for (let i = 1; i < w - 1; i++) {
      this.set(x + i, y, '─', color);
      this.set(x + i, y + h - 1, '─', color);
    }
    for (let j = 1; j < h - 1; j++) {
      this.set(x, y + j, '│', color);
      this.set(x + w - 1, y + j, '│', color);
    }
    this.set(x, y, '┌', color);
    this.set(x + w - 1, y, '┐', color);
    this.set(x, y + h - 1, '└', color);
    this.set(x + w - 1, y + h - 1, '┘', color);
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.atlases = new Map();
  }

  palette(p) {
    return [p.fg, p.grey, p.dim, p.accent, p.bg];
  }

  atlas(grid, color) {
    const key = `${grid.cw}x${grid.ch}:${color}`;
    let a = this.atlases.get(key);
    if (!a) {
      if (this.atlases.size > 40) this.atlases.clear();
      const canvas = document.createElement('canvas');
      canvas.width = grid.cw * 64;
      canvas.height = grid.ch * 8;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = color;
      ctx.font = `600 ${Math.round(grid.ch * 0.92)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      a = { canvas, ctx, map: new Map() };
      this.atlases.set(key, a);
    }
    return a;
  }

  glyph(a, grid, c) {
    let i = a.map.get(c);
    if (i === undefined) {
      i = a.map.size % 512;
      a.map.set(c, i);
      const { cw, ch } = grid;
      const x = (i % 64) * cw, y = Math.floor(i / 64) * ch;
      const g = a.ctx;
      g.clearRect(x, y, cw, ch);
      // blocchi disegnati a mano: bordi netti, senza fessure
      if (c === '█') g.fillRect(x, y, cw, ch);
      else if (c === '▀') g.fillRect(x, y, cw, Math.ceil(ch / 2));
      else if (c === '▄') g.fillRect(x, y + Math.floor(ch / 2), cw, Math.ceil(ch / 2));
      else if (c === '▌') g.fillRect(x, y, Math.ceil(cw / 2), ch);
      else {
        g.save();
        g.beginPath();
        g.rect(x, y, cw, ch);
        g.clip();
        g.fillText(c, x + cw / 2, y + ch / 2 + 1);
        g.restore();
      }
    }
    return i;
  }

  draw(grid, pal) {
    const { canvas, ctx } = this;
    if (canvas.width !== grid.W || canvas.height !== grid.H) {
      canvas.width = grid.W;
      canvas.height = grid.H;
    }
    const colors = this.palette(pal);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, grid.W, grid.H);
    const { cols, rows, cw, ch, ox, oy, chars, fg, bg } = grid;

    // sfondi: celle contigue unite in un solo rettangolo
    for (let y = 0; y < rows; y++) {
      let x = 0;
      while (x < cols) {
        const b = bg[y * cols + x];
        if (b === NONE) { x++; continue; }
        let e = x + 1;
        while (e < cols && bg[y * cols + e] === b) e++;
        ctx.fillStyle = colors[b];
        ctx.fillRect(ox + x * cw, oy + y * ch, (e - x) * cw, ch);
        x = e;
      }
    }

    const at = colors.map((c) => this.atlas(grid, c));
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const c = chars[i];
        if (c === ' ' || c === undefined) continue;
        const a = at[fg[i]];
        const g = this.glyph(a, grid, c);
        ctx.drawImage(a.canvas, (g % 64) * cw, Math.floor(g / 64) * ch, cw, ch, ox + x * cw, oy + y * ch, cw, ch);
      }
    }
  }
}

// ---- Maschere di testo ----
const maskCache = new Map();
const scratch = typeof document !== 'undefined' ? document.createElement('canvas') : null;
export const DISPLAY = '"Helvetica Neue", "Arial Narrow", Arial, sans-serif';

/**
 * Copertura (0..1) per cella di una o più righe di testo, centrate e adattate
 * al riquadro. Le proporzioni tengono conto della cella non quadrata.
 */
export function textMask(lines, cols, rows, aspect, { fill = 0.9, gap = 0.08, stretch = false } = {}) {
  lines = (Array.isArray(lines) ? lines : [lines]).filter((l) => l.length);
  const key = `${lines.join('\n')}|${cols}|${rows}|${aspect.toFixed(2)}|${fill}|${gap}|${stretch}`;
  let m = maskCache.get(key);
  if (m) return m;
  m = new Float32Array(cols * rows);
  if (!lines.length || cols < 1 || rows < 1) return m;

  const S = 4; // supersampling orizzontale
  const w = cols * S;
  const h = Math.round(rows * S * aspect);
  scratch.width = w;
  scratch.height = h;
  const g = scratch.getContext('2d', { willReadFrequently: true });
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#fff';
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.font = `900 100px ${DISPLAY}`;

  const boxW = w * fill;
  const lineH = (h * fill) / lines.length;
  const metrics = lines.map((l) => g.measureText(l));
  const asc = Math.max(...metrics.map((t) => t.actualBoundingBoxAscent)) || 72;
  const desc = Math.max(...metrics.map((t) => t.actualBoundingBoxDescent)) || 0;
  const capH = asc + desc;
  const widest = Math.max(...metrics.map((t) => t.width)) || 1;
  const sy0 = (lineH * (1 - gap)) / capH;
  const sx0 = boxW / widest;
  const uni = Math.min(sx0, sy0);
  const total = (stretch ? lineH : uni * capH / (1 - gap)) * lines.length;
  const top = (h - total) / 2;

  lines.forEach((l, i) => {
    const t = metrics[i];
    const sx = stretch ? boxW / (t.width || 1) : uni;
    const sy = stretch ? sy0 : uni;
    const slot = total / lines.length;
    g.save();
    g.translate(w / 2 - (t.width * sx) / 2, top + slot * i + slot / 2 - (capH * sy) / 2 + asc * sy);
    g.scale(sx, sy);
    g.fillText(l, 0, 0);
    g.restore();
  });

  const data = g.getImageData(0, 0, w, h).data;
  for (let y = 0; y < rows; y++) {
    const y0 = Math.floor((y * h) / rows), y1 = Math.floor(((y + 1) * h) / rows);
    for (let x = 0; x < cols; x++) {
      let sum = 0;
      for (let j = y0; j < y1; j++) for (let i = x * S; i < (x + 1) * S; i++) sum += data[(j * w + i) * 4 + 3];
      m[y * cols + x] = clamp(sum / (255 * S * Math.max(1, y1 - y0)));
    }
  }
  if (maskCache.size > 80) maskCache.clear();
  maskCache.set(key, m);
  return m;
}

export function clearMasks() {
  maskCache.clear();
}
