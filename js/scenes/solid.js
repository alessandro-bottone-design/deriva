// 04 SOLID — 3D in ASCII: SDF in morphing, oppure un file trascinato.
import { WHITE, GREY, DIM, ACC, INK } from '../engine.js';
import { TAU, frac, smooth, clamp, lerp, mod, hash } from '../noise.js';

const len = Math.hypot;
const SHAPES = {
  toro: (x, y, z) => len(len(x, z) - 0.95, y) - 0.4,
  cubo: (x, y, z) => {
    const qx = Math.abs(x) - 0.82, qy = Math.abs(y) - 0.82, qz = Math.abs(z) - 0.82;
    return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.1;
  },
  telaio: (x, y, z) => {
    const b = 1, e = 0.13;
    const px = Math.abs(x) - b, py = Math.abs(y) - b, pz = Math.abs(z) - b;
    const qx = Math.abs(px + e) - e, qy = Math.abs(py + e) - e, qz = Math.abs(pz + e) - e;
    const edge = (a, c, d) => len(Math.max(a, 0), Math.max(c, 0), Math.max(d, 0)) + Math.min(Math.max(a, c, d), 0);
    return Math.min(edge(px, qy, qz), edge(qx, py, qz), edge(qx, qy, pz));
  },
  sfere: (x, y, z, t) => {
    let d = 9;
    for (let i = 0; i < 4; i++) {
      const a = TAU * (t * 2 + i / 4);
      const s = len(x - Math.cos(a) * 0.8, y - Math.sin(a * 2 + i) * 0.45, z - Math.sin(a) * 0.8) - 0.48;
      const h = clamp(0.5 + (0.5 * (s - d)) / 0.5);
      d = lerp(s, d, h) - 0.5 * h * (1 - h);
    }
    return d;
  },
  ottaedro: (x, y, z) => (Math.abs(x) + Math.abs(y) + Math.abs(z) - 1.45) * 0.577,
  onda: (x, y, z, t) => len(x, y, z) - 1.05 - 0.16 * Math.sin(5 * x + TAU * t * 3) * Math.sin(5 * y) * Math.sin(5 * z + TAU * t * 2),
};
const SEQUENCE = ['toro', 'sfere', 'telaio', 'onda', 'ottaedro', 'cubo'];

function drawMesh(g, mesh, t, p, ramp, ink) {
  const { cols, rows, aspect } = g;
  const zbuf = new Float32Array(cols * rows).fill(-1e9);
  const ay = t * TAU, ax = 0.35 * Math.sin(t * TAU);
  const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
  const scale = Math.min(cols, rows * aspect) * 0.33 * p.zoom;
  const pts = mesh.vertices.map(([x, y, z]) => {
    const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    const y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
    const f = 3.5 / (3.5 - z2);
    return [cols / 2 + x1 * f * scale, rows / 2 - (y1 * f * scale) / aspect, z2, x1, y1];
  });
  for (const [ia, ib, ic] of mesh.faces) {
    const a = pts[ia], b = pts[ib], c = pts[ic];
    if (!a || !b || !c) continue;
    const ux = b[3] - a[3], uy = b[4] - a[4], uz = b[2] - a[2];
    const vx = c[3] - a[3], vy = c[4] - a[4], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = len(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const light = clamp(0.15 + Math.max(0, nx * -0.5 + ny * 0.6 + nz * 0.62));
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(cols - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(rows - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
        const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2];
        const i = y * cols + x;
        if (z <= zbuf[i]) continue;
        zbuf[i] = z;
        g.set(x, y, ramp[clamp(Math.ceil(ink(light) * (ramp.length - 1)), 1, ramp.length - 1)], light > 0.82 ? ACC : light < 0.35 ? GREY : WHITE);
      }
    }
  }
}

function drawImage(g, source, t, ramp, ink) {
  const { cols, rows } = g;
  const lum = source.sample(cols, rows, g.aspect, t);
  const scan = frac(t * 2) * 1.3 - 0.15;
  for (let y = 0; y < rows; y++) {
    const d = y / rows - scan;
    const shift = Math.abs(d) < 0.06 ? Math.round((hash(y, Math.floor(t * 48)) - 0.5) * 8) : 0;
    for (let x = 0; x < cols; x++) {
      const v = lum[y * cols + clamp(x + shift, 0, cols - 1)];
      if (v < 0) continue;
      const i = clamp(Math.floor(ink(v) * ramp.length), 0, ramp.length - 1);
      g.set(x, y, ramp[i], Math.abs(d) < 0.06 ? ACC : v < 0.3 ? GREY : WHITE);
    }
  }
}

export default {
  id: 'solid',
  name: 'SOLID',
  duration: 6,
  cell: 16,
  params: [
    { key: 'shape', label: 'Solido', type: 'select', options: ['sequenza', ...SEQUENCE], def: 'sequenza' },
    { key: 'count', label: 'Forme nel loop', min: 2, max: 6, step: 1, def: 3 },
    { key: 'zoom', label: 'Grandezza', min: 0.5, max: 1.5, step: 0.05, def: 1 },
    { key: 'floor', label: 'Pavimento e sfondo', type: 'toggle', def: true },
  ],
  render(g, t, { p, words, ramp, source, seed, light: paper }) {
    // su carta l'inchiostro è scuro: la densità dei caratteri va invertita
    const ink = (v) => (paper ? 1.12 - v : v);
    const { cols, rows, aspect } = g;
    const unit = Math.min(cols, rows * aspect);
    const list = words.length ? words : ['SOLID'];

    // sfondo: parole che scorrono e pavimento in prospettiva
    if (p.floor) {
      const horizon = Math.floor(rows * 0.64);
      for (let y = 3; y < horizon; y += 4) {
        const line = list.join(' / ') + ' / ';
        const n = [...line];
        const off = Math.floor(t * n.length) * (y % 8 === 3 ? 1 : -1);
        for (let x = 0; x < cols; x++) g.set(x, y, n[mod(x + off + y * 3, n.length)], DIM);
      }
      for (let y = horizon; y < rows - 2; y++) {
        const depth = (rows - horizon) / (y - horizon + 1);
        for (let x = 0; x < cols; x++) {
          const wx = ((x - cols / 2) / unit) * depth * 4;
          const rail = Math.abs(frac(wx) - 0.5) < (depth * 4) / unit / 2;
          const tie = frac(depth * 2 + t * 4) < 0.14;
          g.set(x, y, rail && tie ? '+' : rail ? '│' : tie ? '─' : ' ', depth > 4 ? DIM : GREY);
        }
      }
    }

    let label;
    if (source?.kind === 'mesh') {
      drawMesh(g, source, t, p, ramp, ink);
      label = source.name;
    } else if (source) {
      drawImage(g, source, t, ramp, ink);
      label = source.name;
    } else {
      const single = p.shape !== 'sequenza';
      const n = p.count;
      const i = Math.floor(t * n) % n;
      const nameA = single ? p.shape : SEQUENCE[mod(i + seed, SEQUENCE.length)];
      const nameB = single ? p.shape : SEQUENCE[mod(((i + 1) % n) + seed, SEQUENCE.length)];
      const m = single ? 0 : smooth(0.6, 1, frac(t * n));
      const A = SHAPES[nameA], B = SHAPES[nameB];
      label = m > 0.5 ? nameB : nameA;
      const sdf = (x, y, z) => (m === 0 ? A(x, y, z, t) : m === 1 ? B(x, y, z, t) : lerp(A(x, y, z, t), B(x, y, z, t), m));

      const ay = t * TAU, ax = 0.55 + 0.35 * Math.sin(t * TAU);
      const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
      // ruota un vettore dallo spazio camera a quello dell'oggetto
      const rot = (x, y, z) => {
        const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
        return [x * cy + z1 * sy, y1, -x * sy + z1 * cy];
      };
      const [lx, ly, lz] = rot(-0.55, 0.65, 0.52);
      const [vx, vy, vz] = rot(0, 0, -1);
      const ro = rot(0, 0, 5);
      const scale = 3.6 / (unit * p.zoom);
      const R2 = 2.1 ** 2;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const sxp = (x - cols / 2 + 0.5) * scale, syp = -(y - rows * 0.47) * aspect * scale;
          // scarta i raggi che non toccano la sfera di ingombro
          const l = len(sxp, syp, 5);
          const b = 5 * (5 / l);
          if (25 - b * b > R2) continue;
          const [dx, dy, dz] = rot(sxp / l, syp / l, -5 / l);
          let dist = 2.6, hit = false, px, py, pz;
          for (let s = 0; s < 48 && dist < 7.5; s++) {
            px = ro[0] + dx * dist; py = ro[1] + dy * dist; pz = ro[2] + dz * dist;
            const d = sdf(px, py, pz);
            if (d < 0.008) { hit = true; break; }
            dist += d * 0.85;
          }
          if (!hit) continue;
          const e = 0.02;
          let nx = sdf(px + e, py, pz) - sdf(px - e, py, pz);
          let ny = sdf(px, py + e, pz) - sdf(px, py - e, pz);
          let nz = sdf(px, py, pz + e) - sdf(px, py, pz - e);
          const nl = len(nx, ny, nz) || 1;
          nx /= nl; ny /= nl; nz /= nl;
          const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
          const rim = 1 - Math.abs(nx * vx + ny * vy + nz * vz);
          const light = clamp(0.2 + diff * 0.8);
          const ch = ramp[clamp(Math.ceil(ink(light) * (ramp.length - 1)), 1, ramp.length - 1)];
          g.set(x, y, ch, rim > 0.62 ? ACC : light < 0.3 ? GREY : WHITE);
        }
      }
    }

    g.text(2, 1, 'SOLID/04', WHITE);
    const rotTxt = `ROT ${String(Math.round(t * 360)).padStart(3, '0')}°`;
    g.text(cols - rotTxt.length - 2, 1, rotTxt, GREY);
    g.text(2, rows - 2, ` ${label.toUpperCase()} `, INK, ACC, cols - 4);
    const word = list[Math.floor(t * list.length) % list.length];
    if (cols - word.length - 2 > label.length + 6) g.text(cols - word.length - 2, rows - 2, word, WHITE);
  },
};
