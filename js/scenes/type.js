// 02 TYPE — parole giganti che si compongono, restano, si disfano.
import { WHITE, GREY, DIM, ACC, INK, textMask } from '../engine.js';
import { hash, frac, smooth, clamp, loopNoise, mod, TAU } from '../noise.js';

const easeOut = (k) => 1 - (1 - k) ** 3;

export default {
  id: 'type',
  name: 'TYPE',
  duration: 8,
  cell: 16,
  params: [
    { key: 'style', label: 'Transizione', type: 'select', options: ['misto', 'sciame', 'lamelle', 'pioggia'], def: 'misto' },
    { key: 'spread', label: 'Dispersione', min: 0.1, max: 2, step: 0.05, def: 0.9 },
    { key: 'repeat', label: 'Ripeti in verticale', type: 'toggle', def: true },
  ],
  render(g, t, { p, words, noise, ramp, seed }) {
    const { cols, rows, aspect } = g;
    const list = words.length ? words : ['TYPE'];
    const wi = Math.floor(t * list.length) % list.length;
    const u = frac(t * list.length);
    const word = list[wi];
    const tokens = word.split(/\s+/).filter(Boolean);
    const letters = word.replace(/\s+/g, '') || '#';

    // quante volte ripetere la parola per riempire il formato
    let lines = tokens;
    let reps = 1;
    if (p.repeat && tokens.length === 1) {
      const ratio = (rows * aspect) / cols;
      reps = ratio > 1.4 ? 5 : ratio > 1 ? 3 : 1;
      if (word.length <= 3) reps = Math.max(1, reps - 2);
      lines = Array(reps).fill(word);
    }
    const mask = textMask(lines, cols, rows - 6, aspect, { fill: 0.92, gap: 0.14, stretch: true });

    // 0..1: quanto la parola è composta
    const k = easeOut(smooth(0.02, 0.36, u)) * (1 - smooth(0.74, 0.98, u) ** 1.5);
    const away = 1 - k;
    const styles = ['sciame', 'lamelle', 'pioggia'];
    const style = p.style === 'misto' ? styles[mod(wi + seed, 3)] : p.style;

    // fondo: reticolo e rumore tenue
    for (let y = 3; y < rows - 3; y++) {
      for (let x = 0; x < cols; x++) {
        if (x % 8 === 0 && y % 4 === 0) g.set(x, y, '+', DIM);
        else if (loopNoise(noise, x * 0.04, y * 0.07, t, 1.2) > 0.62) g.set(x, y, '·', DIM);
      }
    }

    const band = Math.max(1, Math.floor((rows - 6) / Math.max(1, reps)));
    for (let my = 0; my < rows - 6; my++) {
      for (let x = 0; x < cols; x++) {
        const v = mask[my * cols + x];
        if (v < 0.25) continue;
        const h1 = hash(x, my, seed), h2 = hash(x, my, seed + 1);
        const d = clamp((away - h1 * 0.35) / 0.65); // partenza sfalsata
        let px = x, py = my + 3;
        if (style === 'sciame') {
          const a = loopNoise(noise, x * 0.03, my * 0.05, t, 0.4) * TAU * 2;
          px += (Math.cos(a) + (h1 - 0.5)) * d * cols * 0.35 * p.spread;
          py += (Math.sin(a) + (h2 - 0.5)) * d * rows * 0.25 * p.spread;
        } else if (style === 'lamelle') {
          const s = Math.floor(my / 3);
          const dir = hash(s, wi, seed) > 0.5 ? 1 : -1;
          px += dir * clamp(away * 1.4 - hash(s, wi) * 0.4) ** 2 * cols * 1.1;
        } else {
          const fall = clamp(away * 1.5 - hash(x, wi, seed) * 0.5);
          py += fall * fall * rows * (1 + h2 * p.spread) * (u < 0.5 ? -1 : 1);
        }
        px = Math.round(px); py = Math.round(py);
        if (py < 3 || py >= rows - 3) continue;

        const moving = d > 0.04;
        const accentLine = reps > 1 && Math.floor(my / band) === mod(Math.floor(u * reps * 2), reps);
        let ch, color;
        if (v > 0.75) {
          ch = letters[mod(x + my * 3 + Math.floor(t * 24), letters.length)];
          if (!moving && u > 0.42 && u < 0.7 && loopNoise(noise, x * 0.05 - t * 8, my * 0.08, t, 0.3) > 0.1) ch = '█';
          color = accentLine ? ACC : WHITE;
        } else {
          ch = ramp[clamp(Math.floor(v * ramp.length), 1, ramp.length - 1)];
          color = ACC;
        }
        if (moving && h2 > 0.8) color = GREY;
        g.set(px, py, ch, color);
      }
    }

    // didascalie
    const n = `${String(wi + 1).padStart(2, '0')}/${String(list.length).padStart(2, '0')}`;
    g.text(2, 1, 'TYPE/02', WHITE);
    g.text(cols - n.length - 2, 1, n, GREY);
    g.text(2, rows - 2, ` ${word} `, INK, ACC, cols - 4);
    const bar = Math.max(0, cols - word.length - 9);
    for (let i = 0; i < bar; i++) g.set(word.length + 6 + i, rows - 2, i < u * bar ? '─' : '·', i < u * bar ? WHITE : DIM);
  },
};
