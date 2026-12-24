// RNG con seed, hash e simplex 4D. Tutto deterministico.

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
export const frac = (v) => v - Math.floor(v);
export const mod = (v, n) => ((v % n) + n) % n;

/** Hash intero -> [0,1) */
export function hash(a, b = 0, c = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Simplex 4D ----
const GRAD4 = [];
for (let zero = 0; zero < 4; zero++) {
  for (let m = 0; m < 8; m++) {
    const g = [m & 1 ? -1 : 1, m & 2 ? -1 : 1, m & 4 ? -1 : 1];
    g.splice(zero, 0, 0);
    GRAD4.push(g);
  }
}
const F4 = (Math.sqrt(5) - 1) / 4;
const G4 = (5 - Math.sqrt(5)) / 20;

export function makeNoise(seed) {
  const r = rng(seed * 2654435761);
  const p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];

  const corner = (x, y, z, w, gi) => {
    let a = 0.6 - x * x - y * y - z * z - w * w;
    if (a < 0) return 0;
    const g = GRAD4[gi & 31];
    a *= a;
    return a * a * (g[0] * x + g[1] * y + g[2] * z + g[3] * w);
  };

  return function noise4(x, y, z, w) {
    const s = (x + y + z + w) * F4;
    const i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), l = Math.floor(w + s);
    const t = (i + j + k + l) * G4;
    const x0 = x - i + t, y0 = y - j + t, z0 = z - k + t, w0 = w - l + t;
    let rx = 0, ry = 0, rz = 0, rw = 0;
    x0 > y0 ? rx++ : ry++;
    x0 > z0 ? rx++ : rz++;
    x0 > w0 ? rx++ : rw++;
    y0 > z0 ? ry++ : rz++;
    y0 > w0 ? ry++ : rw++;
    z0 > w0 ? rz++ : rw++;
    const ii = i & 255, jj = j & 255, kk = k & 255, ll = l & 255;
    let n = corner(x0, y0, z0, w0, p[ii + p[jj + p[kk + p[ll]]]]);
    for (let c = 3; c >= 1; c--) {
      const a = rx >= c ? 1 : 0, b = ry >= c ? 1 : 0, d = rz >= c ? 1 : 0, e = rw >= c ? 1 : 0;
      const o = (4 - c) * G4;
      n += corner(x0 - a + o, y0 - b + o, z0 - d + o, w0 - e + o, p[ii + a + p[jj + b + p[kk + d + p[ll + e]]]]);
    }
    n += corner(x0 - 1 + 4 * G4, y0 - 1 + 4 * G4, z0 - 1 + 4 * G4, w0 - 1 + 4 * G4,
      p[ii + 1 + p[jj + 1 + p[kk + 1 + p[ll + 1]]]]);
    return 27 * n;
  };
}

/** Noise 2D che evolve in loop: il tempo percorre un cerchio di raggio r. */
export function loopNoise(noise4, x, y, t, r = 0.5) {
  return noise4(x, y, Math.cos(t * TAU) * r, Math.sin(t * TAU) * r);
}
