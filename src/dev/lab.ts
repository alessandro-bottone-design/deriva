/**
 * banco di prova per i sistemi. solo in sviluppo: http://localhost:8160/lab.html
 *
 *   lab.sheet(specs, { cols, height })        tavola di provini: ogni spec simulato da zero fino a `time`
 *   lab.strip(spec, times, { cols, height })  la stessa composizione in più momenti
 *   lab.one(spec)                             un fotogramma a metà 4k (1080x1920 o 1920x1080) che riempie la pagina
 *   lab.live(spec)                            in tempo reale, con il mouse
 *   lab.perf(spec, seconds)                   ms per fotogramma, cpu + gpu, a 4k
 *
 * spec = {
 *   system,   'flusso' ... se manca lo decide il seed. se c'è, vince sul seed
 *   seed,     1
 *   phrase,   ''  (vuota = astratto puro)
 *   chaos,    0.3
 *   format,   'v' | 'h'
 *   time,     secondi simulati, 8. un passo ogni 1/60 s, nessuno saltato
 *   pointer,  fisso { x, y, vx?, vy?, force? } oppure funzione (time) => lo stesso. y in su, velocità in lati corti al secondo
 *   recipe,   ritocchi alla ricetta, es. { scale: 1, margin: 0, pixel: { amount: 0 } }
 *   raw,      true = la lastra senza finitura: bianco/nero, accento rosso, richiesta di pixel blu
 *   label,    testo in più nella didascalia
 * }
 *
 * tutte le funzioni sono async e si mettono in fila. lab.done torna vero quando la fila è vuota, lab.error dice cosa è
 * andato storto (gli errori compaiono anche nella pagina). i file dei sistemi si leggono una volta sola: dopo una
 * modifica si aspetta un secondo (vite deve accorgersene) e si riapre la pagina, altrimenti si vede la versione vecchia.
 *
 * agent-browser taglia ogni comando a 30 secondi: si lancia senza aspettare (il `; 0` in fondo), poi si aspetta lab.done.
 *
 *   ab() { agent-browser --session NOME "$@"; }
 *   ab set viewport 1720 1100
 *   ab open http://localhost:8160/lab.html
 *   ab eval --stdin <<'JS'
 *   lab.sheet([1, 2, 3, 4, 5, 6].flatMap((seed) => [
 *     { system: 'flusso', seed, time: 12 },
 *     { system: 'flusso', seed, time: 12, phrase: 'deriva', chaos: 0.7 },
 *   ]), { cols: 6, height: 480 }); 0
 *   JS
 *   until [ "$(ab eval 'lab.done')" = true ]; do sleep 2; done
 *   ab eval 'lab.error'
 *   ab screenshot --full /percorso/tavola.png
 *
 * lab.size dice quanto è grande la tavola: se è più larga della finestra, allargare il viewport prima dello screenshot.
 * per vedere i dettagli: `ab set viewport 1720 1100 2` prima di aprire la pagina (provini a doppia densità), oppure
 * `ab set viewport 1080 1920`, lab.one(spec), `ab screenshot fotogramma.png`: un pixel dello screenshot = due del 4k.
 */
import { createClock } from '../engine/clock'
import { createComposition, type Composition } from '../engine/composition'
import { loadFonts } from '../engine/fonts'
import { FORMATS } from '../engine/formats'
import { Gl, type Target } from '../engine/gl'
import { createPointer } from '../engine/pointer'
import { makeRecipe } from '../engine/recipe'
import { STEP, type FormatId, type Pointer, type Recipe, type SystemDef, type SystemId } from '../engine/types'
import { splitPhrase } from '../engine/words'

type Touch = Partial<Pointer>

interface Spec {
  system?: SystemId
  seed?: number
  phrase?: string
  chaos?: number
  format?: FormatId
  time?: number
  pointer?: Touch | ((time: number) => Touch | null)
  recipe?: Partial<Omit<Recipe, 'pixel'>> & { pixel?: Partial<Recipe['pixel']> }
  raw?: boolean
  label?: string
}

interface SheetOptions {
  cols?: number
  /** altezza di ogni provino, in px della pagina */
  height?: number
}

// caricati uno per uno e solo quando servono: un file rotto non ferma gli altri
const files = import.meta.glob<Record<string, SystemDef>>(['../systems/*.ts', '!../systems/index.ts'])

async function loadSystem(id: SystemId): Promise<SystemDef> {
  const load = files[`../systems/${id}.ts`]
  if (!load) throw new Error(`manca src/systems/${id}.ts`)
  const def = (await load())[id]
  if (!def?.create) throw new Error(`src/systems/${id}.ts non esporta ${id}`)
  return def
}

// ---- grafica ----

const canvas = document.createElement('canvas')
let gl: Gl | null = null
function context(): Gl {
  gl ??= new Gl(canvas)
  if (gl.raw.isContextLost()) throw new Error('la scheda grafica ha perso il contesto: ricarica la pagina')
  return gl
}

// media esatta dell'area coperta da ogni pixel del provino: niente righe che si mangiano a vicenda
const REDUCE = `
uniform sampler2D u_image;
uniform bool u_raw;
in vec2 v_uv;
out vec4 color;
void main() {
  vec3 sum = vec3(0.);
  for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {
    vec3 c = textureLod(u_image, v_uv + ((vec2(x, y) + .5) / 8. - .5) / u_size, 0.).rgb;
    sum += u_raw ? mix(mix(vec3(c.r), vec3(1., .1, .1), c.g), vec3(.2, .4, 1.), c.b * .5) : c;
  }
  color = vec4(sum / 64., 1.);
}`

/** aspetta che la scheda grafica abbia finito davvero */
function settle(target: Target | null): void {
  const g = context().raw
  g.bindFramebuffer(g.FRAMEBUFFER, target?.buffer ?? null)
  g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4))
}

/** un giro di eventi, senza i rallentamenti di setTimeout nelle schede nascoste */
const breathe = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(null)
  })

// ---- simulazione ----

const settings = (spec: Spec) => ({ seed: 1, phrase: '', chaos: 0.3, format: 'v' as FormatId, time: 8, ...spec })

function touchAt(spec: Spec, time: number): Pointer | undefined {
  const touch = typeof spec.pointer === 'function' ? spec.pointer(time) : spec.pointer
  return touch ? { x: 0.5, y: 0.5, vx: 0, vy: 0, force: 1, ...touch } : undefined
}

async function compose(spec: Spec): Promise<Composition> {
  const { seed, phrase, format } = settings(spec)
  const base = makeRecipe(seed)
  const recipe: Recipe = {
    ...base,
    ...(spec.system && { system: spec.system }),
    ...spec.recipe,
    pixel: { ...base.pixel, ...spec.recipe?.pixel },
  }
  const def = await loadSystem(recipe.system)
  const { w, h } = FORMATS[format]
  const comp = createComposition(context(), { recipe, def, format, aspect: w / h, words: splitPhrase(phrase) })
  await comp.ready
  return comp
}

async function run(comp: Composition, spec: Spec, time: number): Promise<void> {
  const { chaos } = settings(spec)
  const total = Math.round(time / STEP)
  for (let done = Math.round(comp.frame.time / STEP); done < total; done++) {
    if (comp.pending) await comp.ready
    comp.step(chaos, touchAt(spec, (done + 1) * STEP))
    if (done % 40 === 39) {
      settle(null)
      await breathe()
    }
  }
}

/** disegna a 4k pieno e riduce alla misura chiesta, in un canvas 2d nuovo */
function print(comp: Composition, spec: Spec, height: number): HTMLCanvasElement {
  const { w, h } = FORMATS[comp.format]
  const scope = context().scope()
  let image: Target
  if (spec.raw) image = comp.plate(w, h)
  else {
    image = scope.target(w, h)
    comp.draw(image)
  }
  canvas.height = Math.round(height)
  canvas.width = Math.round((height * w) / h)
  const c = context()
  c.pass(c.program(REDUCE), null, { u_image: image, u_raw: !!spec.raw })
  const out = document.createElement('canvas')
  out.width = canvas.width
  out.height = canvas.height
  out.getContext('2d')!.drawImage(canvas, 0, 0)
  scope.dispose()
  return out
}

// ---- pagina ----

const style = document.createElement('style')
style.textContent = `
  body { margin: 0; background: #444; color: #ddd; font: 11px/1.4 ui-monospace, monospace; }
  .sheet { display: grid; gap: 14px 12px; padding: 12px; width: max-content; }
  .sheet figure { margin: 0; }
  .sheet canvas { display: block; }
  .sheet figcaption { padding-top: 4px; }
  .live { display: block; width: 100vw; height: 100vh; object-fit: contain; }
  .error { color: #ff9b8a; white-space: pre-wrap; margin: 0; padding: 12px; }
`

let stopLive: (() => void) | null = null

function blank(): void {
  stopLive?.()
  stopLive = null
  if (!style.isConnected) document.head.append(style)
  document.body.replaceChildren()
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err))

function complain(err: unknown, into: HTMLElement): void {
  console.error(err)
  const box = document.createElement('pre')
  box.className = 'error'
  box.textContent = message(err)
  into.append(box)
}

function caption(comp: Composition, spec: Spec): string {
  const { recipe, frame } = comp
  const { pixel, type } = recipe
  return [
    spec.label,
    `${recipe.system} · seed ${recipe.seed} · ${frame.time.toFixed(1)}s · caos ${settings(spec).chaos}`,
    `scala ${recipe.scale.toFixed(2)} · pixel ${pixel.mode} ${pixel.cell} ${pixel.amount.toFixed(2)} · ${type.font}`,
  ]
    .filter(Boolean)
    .join('\n')
}

function grid(cols: number, height: number) {
  blank()
  const sheet = document.createElement('div')
  sheet.className = 'sheet'
  sheet.style.gridTemplateColumns = `repeat(${cols}, max-content)`
  document.body.append(sheet)
  const size = () => `${sheet.offsetWidth}x${sheet.offsetHeight}`
  return {
    size,
    add(comp: Composition, spec: Spec) {
      const figure = document.createElement('figure')
      const picture = print(comp, spec, height * devicePixelRatio)
      picture.style.height = `${height}px`
      const text = document.createElement('figcaption')
      text.style.cssText = `width:${picture.width / devicePixelRatio}px;white-space:pre-line`
      text.textContent = caption(comp, spec)
      figure.append(picture, text)
      sheet.append(figure)
      lab.size = size()
    },
    fail(err: unknown) {
      const figure = document.createElement('figure')
      figure.style.width = '260px'
      complain(err, figure)
      sheet.append(figure)
    },
  }
}

// ---- comandi ----

async function sheet(specs: Spec[], { cols = 6, height = 480 }: SheetOptions = {}): Promise<string> {
  const page = grid(cols, height)
  const failed: string[] = []
  for (const spec of specs) {
    let comp: Composition | null = null
    try {
      comp = await compose(spec)
      await run(comp, spec, settings(spec).time)
      page.add(comp, spec)
    } catch (err) {
      failed.push(message(err))
      page.fail(err)
    } finally {
      comp?.dispose()
    }
  }
  if (failed.length) throw new Error(`${failed.length} provini su ${specs.length} non riusciti: ${failed[0]}`)
  return page.size()
}

async function strip(spec: Spec, times: number[], { cols = times.length, height = 480 }: SheetOptions = {}): Promise<string> {
  const page = grid(cols, height)
  const comp = await compose(spec)
  try {
    for (const time of [...times].sort((a, b) => a - b)) {
      await run(comp, spec, time)
      page.add(comp, spec)
    }
  } finally {
    comp.dispose()
  }
  return page.size()
}

async function one(spec: Spec): Promise<string> {
  blank()
  const comp = await compose(spec)
  try {
    await run(comp, spec, settings(spec).time)
    const picture = print(comp, spec, FORMATS[comp.format].h / 2)
    picture.style.display = 'block'
    document.body.append(picture)
    lab.size = `${picture.width}x${picture.height}`
    return lab.size
  } finally {
    comp.dispose()
  }
}

async function live(spec: Spec): Promise<void> {
  blank()
  const { chaos, format } = settings(spec)
  const screen = document.createElement('canvas')
  screen.className = 'live'
  screen.width = FORMATS[format].w
  screen.height = FORMATS[format].h
  document.body.append(screen)
  // il canvas dei provini cambia misura di continuo: qui serve un contesto a parte
  const own = new Gl(screen)
  const shared = gl
  gl = own
  let comp: Composition
  try {
    comp = await compose(spec)
  } finally {
    gl = shared
  }
  const input = createPointer(screen)
  const clock = createClock()
  let raf = 0
  const quit = () => {
    cancelAnimationFrame(raf)
    input.dispose()
    comp.dispose()
    own.raw.getExtension('WEBGL_lose_context')?.loseContext()
  }
  const tick = (now: number) => {
    try {
      const n = clock.steps(now)
      for (let i = 0; i < n; i++) {
        input.step()
        comp.step(chaos, touchAt(spec, comp.frame.time) ?? input.pointer)
      }
      if (n) comp.draw(null)
      raf = requestAnimationFrame(tick)
    } catch (err) {
      quit()
      stopLive = null
      lab.error = message(err)
      complain(err, document.body)
    }
  }
  raf = requestAnimationFrame(tick)
  stopLive = quit
}

async function perf(spec: Spec, seconds = 4): Promise<Record<string, number>> {
  blank()
  const { chaos, format } = settings(spec)
  const comp = await compose(spec)
  const { w, h } = FORMATS[format]
  const scope = context().scope()
  try {
    const target = scope.target(w, h)
    const steps: number[] = []
    const draws: number[] = []
    const frames = Math.round(seconds / STEP)
    // i primi fotogrammi compilano gli shader e non contano
    for (let i = -30; i < frames; i++) {
      const a = performance.now()
      comp.step(chaos, touchAt(spec, comp.frame.time))
      settle(null)
      const b = performance.now()
      comp.draw(target)
      settle(target)
      const c = performance.now()
      if (i >= 0) {
        steps.push(b - a)
        draws.push(c - b)
      }
      if (i % 10 === 0) await breathe()
    }
    const mean = (list: number[]) => list.reduce((x, y) => x + y, 0) / list.length
    const round = (v: number) => Math.round(v * 100) / 100
    const result = {
      media: round(mean(steps) + mean(draws)),
      peggiore: round(Math.max(...steps.map((v, i) => v + draws[i]))),
      passo: round(mean(steps)),
      disegno: round(mean(draws)),
      fotogrammi: frames,
    }
    const box = document.createElement('pre')
    box.style.padding = '12px'
    box.textContent = `${caption(comp, spec)}\n${JSON.stringify(result, null, 2)}`
    document.body.append(box)
    return result
  } finally {
    scope.dispose()
    comp.dispose()
  }
}

// ---- in fila ----

let tail: Promise<unknown> = Promise.resolve()
let waiting = 0

function queued<A extends unknown[], R>(fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return (...args) => {
    waiting++
    lab.done = false
    const job = tail.then(async () => {
      lab.error = null
      await loadFonts()
      try {
        return await fn(...args)
      } catch (err) {
        lab.error = message(err)
        // la tavola mostra già i suoi errori provino per provino
        if (!document.querySelector('.error')) complain(err, document.body)
        throw err
      } finally {
        lab.done = --waiting === 0
      }
    })
    tail = job.catch(() => {})
    return job
  }
}

const lab = {
  /** vero quando non c'è più niente in corso */
  done: true,
  error: null as string | null,
  /** misura dell'ultima tavola, in px della pagina */
  size: '',
  sheet: queued(sheet),
  strip: queued(strip),
  one: queued(one),
  live: queued(live),
  perf: queued(perf),
}

declare global {
  interface Window {
    lab: typeof lab
  }
}
window.lab = lab
