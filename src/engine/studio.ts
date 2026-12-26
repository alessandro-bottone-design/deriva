// lo studio: canvas, ciclo di disegno, mouse e registrazione. la parte visiva sta in composition.ts.
import { download } from '../export/download'
import { createRecorder, type Recorder } from '../export/recorder'
import { SYSTEMS } from '../systems'
import { createClock } from './clock'
import { createComposition, type Composition } from './composition'
import { loadFonts } from './fonts'
import { FORMATS } from './formats'
import { Gl } from './gl'
import { createPointer } from './pointer'
import { makeRecipe } from './recipe'
import { MAX_SECONDS, STEP, type FormatId, type ProjectState, type Recipe, type Studio, type StudioStatus } from './types'
import { splitPhrase } from './words'

const FPS = 60
/** in pausa niente si muove: una composizione o una parola nuova avanzano di nascosto di tanto, poi si mostrano */
const SETTLE = 150
const SETTLE_PER_FRAME = 8
/** una parola entra in scena quando si smette di scrivere, non a ogni lettera */
const TYPING_MS = 400
/** un fotogramma è lento sotto i 40 al secondo. dopo due secondi di soli fotogrammi lenti si scende a metà */
const SLOW_MS = 25
const SLOW_LIMIT = 2000

interface Session {
  format: FormatId
  stop: boolean
  /** studio chiuso durante il rec: il file non serve più */
  discard: boolean
  frames: number
  done: Promise<void>
}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

export async function createStudio(host: HTMLElement, initial: ProjectState): Promise<Studio> {
  await loadFonts()

  const canvas = document.createElement('canvas')
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', objectFit: 'contain' })
  let gl = new Gl(canvas)
  const input = createPointer(canvas)
  const clock = createClock()
  const stop = new AbortController()

  let state = { ...initial }
  let recipe = makeRecipe(state.seed)
  let comp: Composition | null = null
  let phrase = ''
  let typedAt = 0
  let paused = false
  let lost = false
  let destroyed = false
  let saving = false
  let session: Session | null = null
  /** passi ancora da fare di nascosto, in pausa */
  let settle = 0
  let dirty = true
  /** la ricetta che non parte: senza, lo stesso errore tornerebbe sessanta volte al secondo */
  let broken: Recipe | null = null
  // telefoni e tablet partono già a metà: il 4k intero non lo mostrerebbero comunque
  const small = matchMedia('(pointer: coarse)').matches
  let half = small

  const statuses = new Set<(status: StudioStatus) => void>()
  const errors = new Set<(message: string) => void>()

  const status = (): StudioStatus => ({
    system: recipe.system,
    paused,
    recording: session && !saving ? { seconds: session.frames / FPS } : null,
    saving,
  })
  const emit = () => {
    const now = status()
    statuses.forEach((cb) => cb(now))
  }
  const report = (message: string, err?: unknown) => {
    if (err) console.error(err)
    errors.forEach((cb) => cb(message))
  }

  /** durante il rec il formato resta quello di partenza */
  const format = (): FormatId => session?.format ?? state.format

  function drop(): void {
    comp?.dispose()
    comp = null
  }

  /** porta canvas e composizione allo stato richiesto */
  function sync(): void {
    // poteva essere pesante solo la composizione di prima: una seconda possibilità, poi si resta a metà
    if (half && !small && drops < 2 && comp && comp.recipe !== recipe) half = false
    const { w, h } = FORMATS[format()]
    const k = half && !session ? 0.5 : 1
    if (canvas.width !== w * k || canvas.height !== h * k) {
      canvas.width = w * k
      canvas.height = h * k
      dirty = true
    }
    if (comp?.recipe !== recipe || comp.format !== format()) {
      drop()
      comp = createComposition(gl, {
        recipe,
        def: SYSTEMS[recipe.system],
        format: format(),
        aspect: w / h,
        words: splitPhrase(state.phrase),
      })
      phrase = state.phrase
      settle = SETTLE
      dirty = true
    } else if (phrase !== state.phrase && performance.now() - typedAt > TYPING_MS) {
      phrase = state.phrase
      comp.setWords(splitPhrase(phrase))
      settle = SETTLE
    }
  }

  function advance(steps: number): void {
    for (let i = 0; i < steps; i++) {
      input.step()
      comp!.step(state.chaos, input.pointer)
    }
    if (steps) dirty = true
  }

  function draw(): void {
    if (!dirty) return
    comp!.draw(null)
    dirty = false
  }

  // ---- anteprima ----

  let seen = 0
  let slow = 0
  let drops = 0
  /** se lo schermo resta indietro a lungo l'anteprima scende a metà risoluzione */
  function watchSpeed(now: number): void {
    const dt = now - seen
    seen = now
    // i salti lunghi sono schede nascoste o shader che si compilano, non lentezza
    if (half || dt > 250) return
    slow = Math.max(0, slow + (dt > SLOW_MS ? dt : -dt))
    if (slow > SLOW_LIMIT) {
      half = true
      drops++
      slow = 0
    }
  }

  /** in pausa si disegna solo se è cambiato qualcosa, e solo a cose fatte */
  function idle(): void {
    sync()
    const n = Math.min(settle, SETTLE_PER_FRAME)
    settle -= n
    advance(n)
    // non ci si ferma con una parola a metà
    if (!settle && n && comp!.changing) settle = 1
    if (!settle) draw()
  }

  let raf = 0
  function tick(now: number): void {
    raf = requestAnimationFrame(tick)
    // la registrazione ha il suo ciclo
    if (lost || session || broken === recipe) return
    try {
      if (paused) {
        clock.reset()
        return idle()
      }
      sync()
      settle = 0
      watchSpeed(now)
      advance(clock.steps(now))
      draw()
    } catch (err) {
      fail(err)
    }
  }

  function fail(err: unknown): void {
    drop()
    // con il contesto perso gli errori sono solo una conseguenza: si riparte da capo al ritorno
    if (gl.raw.isContextLost()) return
    broken = recipe
    report('questa composizione non parte: prova a generarne un’altra', err)
  }

  // ---- registrazione ----

  /** un passo = un fotogramma: se il computer fatica rallenta l'anteprima, non il video */
  async function record(s: Session, started: () => void): Promise<void> {
    const name = `deriva-${recipe.system}-${recipe.seed}`
    let recorder: Recorder | null = null
    try {
      try {
        sync()
        dirty = true
        draw()
      } catch (err) {
        return fail(err)
      }
      recorder = await createRecorder(canvas, FPS)
      started()
      let due = performance.now()
      while (!s.stop && s.frames < MAX_SECONDS * FPS) {
        try {
          if (paused) {
            idle()
            await nextFrame()
            due = performance.now()
            continue
          }
          sync()
          settle = 0
          advance(1)
          draw()
        } catch (err) {
          // il video fin qui è buono: si chiude e si salva
          fail(err)
          break
        }
        if (gl.raw.isContextLost()) break
        await recorder.add()
        s.frames++
        if (s.frames % 6 === 0) emit()
        // mai più veloce del vero, così i gesti restano a tempo. il ritardo invece non si recupera
        due = Math.max(due + STEP * 1000, performance.now() - STEP * 1000)
        while (!s.stop && performance.now() < due - 4) await nextFrame()
      }
      if (s.discard || !s.frames) return await recorder.cancel()
      saving = true
      emit()
      const { w, h } = FORMATS[format()]
      download(await recorder.stop(), `${name}-${w}x${h}.mp4`)
    } catch (err) {
      await recorder?.cancel().catch(() => {})
      if (!s.discard) report(err instanceof Error ? err.message : 'il video non si è salvato', err)
    } finally {
      session = null
      saving = false
      dirty = true
      clock.reset()
      started()
      if (!destroyed) emit()
    }
  }

  // ---- contesto grafico ----

  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      lost = true
      drop()
      if (session) {
        session.stop = true
        report('la scheda grafica si è fermata: salvo il video fino a qui')
      }
    },
    { signal: stop.signal },
  )
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      gl = new Gl(canvas)
      lost = false
      broken = null
      dirty = true
      clock.reset()
    },
    { signal: stop.signal },
  )

  host.append(canvas)
  raf = requestAnimationFrame(tick)

  return {
    setState(next) {
      const { seed } = state
      if (next.phrase !== state.phrase) typedAt = performance.now()
      state = { ...next }
      if (next.seed === seed) return
      recipe = makeRecipe(next.seed)
      emit()
    },
    setPaused(next) {
      if (paused === next) return
      paused = next
      emit()
    },
    async startRecording() {
      if (session || destroyed) return
      if (lost) return report('la scheda grafica non risponde: riprova tra un attimo')
      if (broken === recipe) return report('non c’è niente da registrare: prova a generare un’altra composizione')
      const s: Session = { format: state.format, stop: false, discard: false, frames: 0, done: Promise.resolve() }
      session = s
      emit()
      await new Promise<void>((resolve) => {
        s.done = record(s, resolve)
      })
    },
    async stopRecording() {
      if (!session) return
      session.stop = true
      await session.done
    },
    onStatus(cb) {
      statuses.add(cb)
      cb(status())
      return () => statuses.delete(cb)
    },
    onError(cb) {
      errors.add(cb)
      return () => errors.delete(cb)
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      cancelAnimationFrame(raf)
      if (session) Object.assign(session, { stop: true, discard: true })
      stop.abort()
      input.dispose()
      statuses.clear()
      errors.clear()
      drop()
      canvas.remove()
      // i contesti webgl sono pochi per pagina: non si aspetta il garbage collector
      gl.raw.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
