// Stato, controlli, anteprima e preset.
import { Grid, Renderer, FORMATS, RAMPS, FONT, clearMasks } from './engine.js';
import { makeNoise, frac } from './noise.js';
import { loadSource } from './sources.js';
import { recordMp4, savePng, download } from './export.js';
import signal from './scenes/signal.js';
import type from './scenes/type.js';
import flow from './scenes/flow.js';
import solid from './scenes/solid.js';
import voyage from './scenes/voyage.js';

const SCENES = [signal, type, flow, solid, voyage];
const SWATCHES = ['#ff4d00', '#c8ff00', '#00e5ff', '#ff2bd1', '#2b59ff', '#ff1f1f'];
const STORE = 'ascii-motion-v1';
const $ = (id) => document.getElementById(id);

const defaults = () => ({
  scene: 'signal',
  format: 'h',
  words: 'FORM\nSIGNAL\nNOISE\nLOOP\nCODE IS DESIGN',
  upper: true,
  accent: '#ff4d00',
  light: false,
  fps: 30,
  scenes: Object.fromEntries(SCENES.map((s) => [s.id, sceneDefaults(s)])),
});
function sceneDefaults(s) {
  return {
    cell: s.cell,
    duration: s.duration,
    speed: 1,
    ramp: 'classico',
    seed: 7,
    p: Object.fromEntries(s.params.map((p) => [p.key, p.def])),
  };
}

/** Unisce un preset ai default, scartando valori sconosciuti o di tipo sbagliato. */
function merge(base, data) {
  if (!data || typeof data !== 'object') return base;
  for (const key of Object.keys(base)) {
    const v = data[key];
    if (base[key] && typeof base[key] === 'object') merge(base[key], v);
    else if (typeof v === typeof base[key]) base[key] = v;
  }
  return base;
}
const sanitize = (s) => {
  if (!SCENES.some((x) => x.id === s.scene)) s.scene = 'signal';
  if (!FORMATS[s.format]) s.format = 'h';
  for (const c of Object.values(s.scenes)) if (!RAMPS[c.ramp]) c.ramp = 'classico';
  return s;
};

let saved;
try { saved = JSON.parse(localStorage.getItem(STORE)); } catch { saved = null; }
const state = sanitize(merge(defaults(), saved));

const canvas = $('view');
const renderer = new Renderer(canvas);
const grids = new Map();
const noises = new Map();
let source = null;
let t = 0;
let playing = true;
let busy = null; // AbortController durante l'export
let dirty = true;

const scene = () => SCENES.find((s) => s.id === state.scene);
const conf = () => state.scenes[state.scene];
const words = () =>
  state.words.split('\n').map((w) => w.trim()).filter(Boolean).map((w) => (state.upper ? w.toLocaleUpperCase('it') : w));

function palette() {
  return state.light
    ? { bg: '#f1eee7', fg: '#0d0d0d', grey: '#6d6a64', dim: '#bdb9b0', accent: state.accent }
    : { bg: '#050505', fg: '#f2f2f2', grey: '#8c8c8c', dim: '#505050', accent: state.accent };
}

/** Disegna il fotogramma al tempo u (0..1) di un pezzo in un formato. */
function paint(u, sceneId = state.scene, format = state.format) {
  const s = SCENES.find((x) => x.id === sceneId);
  const c = state.scenes[sceneId];
  const key = `${format}:${c.cell}`;
  let grid = grids.get(key);
  if (!grid) grids.set(key, (grid = new Grid(format, c.cell)));
  if (!noises.has(c.seed)) noises.set(c.seed, makeNoise(c.seed));
  grid.clear();
  s.render(grid, frac(u * c.speed), {
    p: c.p,
    seed: c.seed,
    words: words(),
    noise: noises.get(c.seed),
    ramp: [...RAMPS[c.ramp]],
    source: sceneId === 'solid' ? source : null,
    light: state.light,
  });
  renderer.draw(grid, palette());
}

async function frame(u, sceneId = state.scene, format = state.format) {
  if (sceneId === 'solid' && source?.seek) await source.seek(frac(u * state.scenes[sceneId].speed));
  paint(u, sceneId, format);
}

// ---- ciclo di anteprima ----
let last = performance.now();
let painting = false;
async function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!busy && !painting && (playing || dirty)) {
    if (playing) t = frac(t + dt / conf().duration);
    dirty = false;
    painting = true;
    try {
      await frame(t);
      $('scrub').value = t;
      const d = conf().duration;
      $('time').textContent = `${(t * d).toFixed(1)} / ${d} s`;
    } catch (err) {
      playing = false;
      status(`errore: ${err.message}`);
      console.error(err);
    }
    painting = false;
  }
  requestAnimationFrame(tick);
}

// ---- controlli ----
function status(msg) { $('status').textContent = msg; }
function changed() {
  dirty = true;
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* spazio pieno o negato */ }
}

function button(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = label;
  b.onclick = onClick;
  return b;
}

SCENES.forEach((s, i) => {
  const b = button(`${String(i + 1).padStart(2, '0')} ${s.name}<span></span>`, () => pick(s.id));
  b.dataset.id = s.id;
  $('scenes').append(b);
});
for (const [id, f] of Object.entries(FORMATS)) {
  const b = button(f.label, () => { state.format = id; sync(); });
  b.dataset.id = id;
  $('formats').append(b);
}
for (const c of SWATCHES) {
  const b = button('', () => { state.accent = c; sync(); });
  b.style.background = c;
  b.setAttribute('aria-label', `Accento ${c}`);
  $('swatches').append(b);
}
for (const name of Object.keys(RAMPS)) $('ramp').add(new Option(`${name}  ${RAMPS[name].trim()}`, name));

function pick(id) {
  state.scene = id;
  t = 0;
  sync();
}

function buildParams() {
  const box = $('sceneParams');
  box.replaceChildren();
  const c = conf();
  for (const def of scene().params) {
    const label = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = def.label;
    let input;
    if (def.type === 'select') {
      input = document.createElement('select');
      for (const o of def.options) input.add(new Option(o, o));
      input.value = c.p[def.key];
      input.onchange = () => { c.p[def.key] = input.value; changed(); };
      label.className = 'row';
    } else if (def.type === 'toggle') {
      input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = c.p[def.key];
      input.onchange = () => { c.p[def.key] = input.checked; changed(); };
      label.className = 'row';
    } else {
      input = document.createElement('input');
      Object.assign(input, { type: 'range', min: def.min, max: def.max, step: def.step });
      input.value = c.p[def.key];
      const out = document.createElement('output');
      out.textContent = c.p[def.key];
      input.oninput = () => { c.p[def.key] = +input.value; out.textContent = input.value; changed(); };
      name.append(out);
    }
    label.append(name, input);
    box.append(label);
  }
}

/** Allinea l'interfaccia allo stato. */
function sync() {
  const c = conf();
  for (const b of $('scenes').children) {
    b.setAttribute('aria-pressed', b.dataset.id === state.scene);
    b.querySelector('span').textContent = `${state.scenes[b.dataset.id].duration}s`;
  }
  for (const b of $('formats').children) b.setAttribute('aria-pressed', b.dataset.id === state.format);
  $('words').value = state.words;
  $('upper').checked = state.upper;
  $('accent').value = state.accent;
  $('light').checked = state.light;
  $('fps').value = state.fps;
  $('cell').value = c.cell;
  $('duration').value = c.duration;
  $('speed').value = c.speed;
  $('cellOut').textContent = `${c.cell}px`;
  $('durOut').textContent = `${c.duration}s`;
  $('speedOut').textContent = c.speed;
  $('ramp').value = c.ramp;
  $('seed').value = c.seed;
  $('sceneTitle').textContent = `Pezzo: ${scene().name}`;
  document.documentElement.style.setProperty('--accent', state.accent);
  buildParams();
  changed();
}

$('words').oninput = (e) => { state.words = e.target.value; clearMasks(); changed(); };
$('upper').onchange = (e) => { state.upper = e.target.checked; changed(); };
$('accent').oninput = (e) => { state.accent = e.target.value; document.documentElement.style.setProperty('--accent', state.accent); changed(); };
$('light').onchange = (e) => { state.light = e.target.checked; changed(); };
$('fps').onchange = (e) => { state.fps = +e.target.value; changed(); };
for (const [id, out, unit] of [['cell', 'cellOut', 'px'], ['duration', 'durOut', 's'], ['speed', 'speedOut', '']]) {
  $(id).oninput = (e) => {
    conf()[id] = +e.target.value;
    $(out).textContent = e.target.value + unit;
    if (id === 'duration') $('scenes').querySelector(`[data-id="${state.scene}"] span`).textContent = `${e.target.value}s`;
    changed();
  };
}
$('ramp').onchange = (e) => { conf().ramp = e.target.value; changed(); };
$('seed').onchange = (e) => { conf().seed = Math.max(0, Math.min(99999, Math.round(+e.target.value) || 0)); sync(); };
$('vary').onclick = () => { conf().seed = Math.floor(Math.random() * 100000); sync(); };
$('reset').onclick = () => { state.scenes[state.scene] = sceneDefaults(scene()); sync(); };

$('play').onclick = () => { playing = !playing; $('play').textContent = playing ? 'Pausa' : 'Play'; };
$('scrub').oninput = (e) => {
  t = +e.target.value;
  if (playing) $('play').click();
  dirty = true;
};

// ---- file per SOLID ----
async function useFile(file) {
  if (!file) return;
  try {
    status('carico…');
    source = await loadSource(file);
    $('sourceName').textContent = file.name;
    $('clearSource').disabled = false;
    pick('solid');
    status('pronto');
  } catch (err) {
    status(err.message);
  }
}
$('file').onchange = (e) => { useFile(e.target.files[0]); e.target.value = ''; };
$('clearSource').onclick = () => {
  source = null;
  $('sourceName').textContent = 'Trascina qui immagine, video o .obj';
  $('clearSource').disabled = true;
  dirty = true;
};
addEventListener('dragover', (e) => { e.preventDefault(); $('drop').classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
addEventListener('drop', (e) => {
  e.preventDefault();
  $('drop').classList.remove('over');
  useFile(e.dataTransfer.files[0]);
});

// ---- export ----
const fileName = (id, format) => {
  const n = String(SCENES.findIndex((s) => s.id === id) + 1).padStart(2, '0');
  const { w, h } = FORMATS[format];
  return `${n}-${id}-${w}x${h}`;
};

const record = (id, format, signal, onProgress) =>
  recordMp4({
    canvas,
    duration: state.scenes[id].duration,
    fps: state.fps,
    renderFrame: (u) => frame(u, id, format),
    signal,
    onProgress,
  });

async function exportJobs(jobs) {
  if (busy) return;
  busy = new AbortController();
  const { signal } = busy;
  $('mp4').disabled = $('all').disabled = $('png').disabled = true;
  $('cancel').hidden = $('progress').hidden = false;
  try {
    // con più file si sceglie una cartella, se il browser lo permette
    let dir = null;
    if (jobs.length > 1 && window.showDirectoryPicker) dir = await window.showDirectoryPicker({ mode: 'readwrite' });
    while (painting) await new Promise((r) => setTimeout(r, 10));
    for (let i = 0; i < jobs.length && !signal.aborted; i++) {
      const [id, format] = jobs[i];
      const name = `${fileName(id, format)}.mp4`;
      status(`${i + 1}/${jobs.length} ${name}`);
      const blob = await record(id, format, signal, (k) => { $('progress').value = (i + k) / jobs.length; });
      if (!blob) break;
      if (dir) {
        const writer = await (await dir.getFileHandle(name, { create: true })).createWritable();
        await writer.write(blob);
        await writer.close();
      } else download(blob, name);
    }
    status(signal.aborted ? 'annullato' : 'export finito');
  } catch (err) {
    status(err.name === 'AbortError' ? 'annullato' : `errore: ${err.message}`);
    console.error(err);
  }
  busy = null;
  dirty = true;
  $('mp4').disabled = $('all').disabled = $('png').disabled = false;
  $('cancel').hidden = $('progress').hidden = true;
}

$('mp4').onclick = () => exportJobs([[state.scene, state.format]]);
$('all').onclick = () => exportJobs(SCENES.flatMap((s) => Object.keys(FORMATS).map((f) => [s.id, f])));
$('cancel').onclick = () => busy?.abort();
$('png').onclick = () => { if (!busy) { paint(t); savePng(canvas, `${fileName(state.scene, state.format)}.png`); } };

$('savePreset').onclick = () =>
  download(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), `preset-${state.scene}.json`);
$('loadPreset').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    Object.assign(state, sanitize(merge(defaults(), JSON.parse(await file.text()))));
    clearMasks();
    sync();
    status('preset caricato');
  } catch {
    status('preset non valido');
  }
};

addEventListener('keydown', (e) => {
  if (e.target.closest('textarea, input, select, button') || e.metaKey || e.ctrlKey) return;
  if (e.code === 'Space') { e.preventDefault(); $('play').click(); }
  else if (e.key === 'r') $('vary').click();
  else if (e.key === 's') $('png').click();
  else if (+e.key >= 1 && +e.key <= SCENES.length) pick(SCENES[+e.key - 1].id);
});

// Il font va caricato prima di disegnare i glifi.
await Promise.all([document.fonts.load(`600 20px ${FONT}`), document.fonts.load(`600 20px ${FONT}`, 'ŁŐ')]).catch(() => {});
sync();
requestAnimationFrame(tick);

// usato per i test
window.tool = {
  state,
  SCENES,
  sync,
  async show(id, format, u) {
    playing = false;
    state.scene = id;
    state.format = format;
    t = u;
    sync();
    while (painting) await new Promise((r) => setTimeout(r, 10));
    await frame(u);
    return canvas.toDataURL('image/png');
  },
  record: (id, format) => record(id, format),
};
