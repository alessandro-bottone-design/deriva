// File trascinati nel tool: immagine, video, modello .obj
import { clamp, frac } from './noise.js';

const canvas = document.createElement('canvas');
const g = canvas.getContext('2d', { willReadFrequently: true });

/** Luminanza per cella; -1 fuori dall'immagine. Adattata con proporzioni corrette. */
function luminance(media, mw, mh, cols, rows, aspect) {
  canvas.width = cols;
  canvas.height = rows;
  g.clearRect(0, 0, cols, rows);
  const scale = Math.min((cols * 0.92) / mw, (rows * aspect * 0.86) / mh);
  const w = mw * scale, h = (mh * scale) / aspect;
  g.drawImage(media, (cols - w) / 2, (rows - h) / 2, w, h);
  const d = g.getImageData(0, 0, cols, rows).data;
  const out = new Float32Array(cols * rows);
  let lo = 1, hi = 0;
  for (let i = 0; i < out.length; i++) {
    if (d[i * 4 + 3] < 128) { out[i] = -1; continue; }
    const v = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
    out[i] = v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (hi - lo > 0.05) for (let i = 0; i < out.length; i++) if (out[i] >= 0) out[i] = clamp((out[i] - lo) / (hi - lo));
  return out;
}

export function parseObj(text) {
  const vertices = [], faces = [];
  for (const line of text.split('\n')) {
    const a = line.trim().split(/\s+/);
    if (a[0] === 'v') vertices.push([+a[1], +a[2], +a[3]]);
    else if (a[0] === 'f') {
      const ids = a.slice(1).map((s) => {
        const n = parseInt(s, 10);
        return n < 0 ? vertices.length + n : n - 1;
      });
      for (let i = 2; i < ids.length; i++) faces.push([ids[0], ids[i - 1], ids[i]]);
    }
  }
  if (!vertices.length || !faces.length) throw new Error('OBJ senza vertici o facce');
  // centra e normalizza in un raggio di 1.3
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const v of vertices) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], v[i]); max[i] = Math.max(max[i], v[i]); }
  let r = 0;
  for (const v of vertices) {
    for (let i = 0; i < 3; i++) v[i] -= (min[i] + max[i]) / 2;
    r = Math.max(r, Math.hypot(...v));
  }
  for (const v of vertices) for (let i = 0; i < 3; i++) v[i] *= 1.3 / (r || 1);
  return { vertices, faces };
}

export async function loadSource(file) {
  const name = file.name.replace(/\.[^.]+$/, '');
  if (/\.obj$/i.test(file.name)) return { kind: 'mesh', name, ...parseObj(await file.text()) };

  const url = URL.createObjectURL(file);
  if (file.type.startsWith('image/')) {
    const img = new Image();
    img.src = url;
    await img.decode();
    let cache, key;
    return {
      kind: 'image',
      name,
      sample(cols, rows, aspect) {
        const k = `${cols}x${rows}`;
        if (k !== key) {
          key = k;
          cache = luminance(img, img.naturalWidth || 1000, img.naturalHeight || 1000, cols, rows, aspect);
        }
        return cache;
      },
    };
  }

  if (file.type.startsWith('video/')) {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.src = url;
    await new Promise((res, rej) => {
      video.onloadeddata = res;
      video.onerror = () => rej(new Error('video non leggibile'));
    });
    return {
      kind: 'video',
      name,
      // il video copre un intero loop
      seek(t) {
        const target = frac(t) * video.duration * 0.999;
        if (Math.abs(video.currentTime - target) < 1e-3) return Promise.resolve();
        return new Promise((res) => {
          video.addEventListener('seeked', res, { once: true });
          video.currentTime = target;
        });
      },
      sample: (cols, rows, aspect) => luminance(video, video.videoWidth, video.videoHeight, cols, rows, aspect),
    };
  }
  throw new Error(`Formato non supportato: ${file.name}`);
}
