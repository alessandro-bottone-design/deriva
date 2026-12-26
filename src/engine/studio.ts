// lo studio: p5 possiede canvas e ciclo di disegno, il resto passa da qui.
import p5 from 'p5'
import { download, safeName } from '../export/download'
import { recordMp4 } from '../export/mp4'
import { SCENES, SCENE_MAP } from '../scenes'
import { loadSource, type Source } from '../sources'
import { compose, stepTime } from './compose'
import { loadFonts } from './fonts'
import { FORMATS, snapPixel } from './formats'
import { PALETTES } from './palette'
import { Raster, paint } from './raster'
import { Lru } from './lru'
import { clamp, frac, makeNoise } from './noise'
import { clearMasks } from './textmask'
import type { ExportJob, FormatId, PngScale, ProjectState, SceneConfig, SceneId, SourceInfo, Studio } from './types'
import { normalizeWords } from './words'

type DirectoryPicker = (opts: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>

const finite = (v: number, fallback: number) => (Number.isFinite(v) ? v : fallback)

/** rete di sicurezza: valori fuori scala non devono rompere il disegno */
function safeConf(c: SceneConfig): SceneConfig {
  return {
    ...c,
    pixel: snapPixel(c.pixel),
    duration: clamp(finite(c.duration, 8), 1, 60),
    motion: clamp(finite(c.motion, 0.5)),
    speed: Math.round(clamp(finite(c.speed, 1), 1, 4)),
    seed: Math.round(clamp(finite(c.seed, 0), 0, 99999)),
  }
}

export async function createStudio(host: HTMLElement, initial: ProjectState): Promise<Studio> {
  await loadFonts()

  let state = structuredClone(initial)
  let words = normalizeWords(state.words)
  let source: Source | null = null
  let t = 0
  let playing = true
  let dirty = true
  let destroyed = false
  let loadId = 0
  let exporting: AbortController | null = null
  let painting: Promise<void> | null = null
  let last = performance.now()
  const ticks = new Set<(t: number, playing: boolean) => void>()
  const errors = new Set<(message: string) => void>()

  const trash: Source[] = []
  const rasters = new Lru<string, Raster>(8)
  const noises = new Lru<number, ReturnType<typeof makeNoise>>(16)

  let canvas!: HTMLCanvasElement
  let ctx!: CanvasRenderingContext2D
  let sketch!: p5

  function resize(format: FormatId) {
    const { w, h } = FORMATS[format]
    if (canvas.width !== w || canvas.height !== h) sketch.resizeCanvas(w, h, true)
    // p5 scrive le dimensioni in px: si rimette l'adattamento al contenitore
    Object.assign(canvas.style, { width: '100%', height: '100%', objectFit: 'contain', display: 'block' })
  }

  /** il raster del fotogramma u (0..1) di un pezzo in un formato */
  function raster(u: number, s: ProjectState, list: string[], scene: SceneId, format: FormatId, src: Source | null) {
    const conf = safeConf(s.scenes[scene])
    const { w, h } = FORMATS[format]
    const dot = Math.max(1, Math.round(SCENE_MAP[scene].dot(conf.pixel)))
    const r = rasters.get(`${format}:${dot}`, () => new Raster(w, h, dot))
    compose(r, scene, conf, u, list, noises.get(conf.seed, () => makeNoise(conf.seed)), src)
    return r
  }

  async function seekSource(u: number, s: ProjectState, scene: SceneId, src: Source | null) {
    const conf = safeConf(s.scenes[scene])
    if (conf.subject === 'file' && src?.kind === 'video') await src.seek(frac(stepTime(u, conf) * conf.speed))
  }

  /** disegna sul canvas dell'anteprima */
  async function frame(u: number, s: ProjectState, list: string[], scene: SceneId, format: FormatId, src: Source | null) {
    await seekSource(u, s, scene, src)
    if (destroyed) return
    const r = raster(u, s, list, scene, format, src)
    resize(format)
    paint(ctx, r, PALETTES[s.palette] ?? PALETTES.grigi)
  }

  /** un png alla scala richiesta, su un canvas a parte */
  async function png(s: ProjectState, list: string[], src: Source | null, at: number, scale: PngScale): Promise<Blob> {
    const { scene, format, palette } = s
    await seekSource(at, s, scene, src)
    const r = raster(at, s, list, scene, format, src)
    const out = document.createElement('canvas')
    out.width = r.W * scale
    out.height = r.H * scale
    paint(out.getContext('2d')!, r, PALETTES[palette] ?? PALETTES.grigi, scale)
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('png non creato')
    return blob
  }

  /** cartella scelta dall'utente, null = download singoli */
  async function pickDirectory(): Promise<FileSystemDirectoryHandle | null | 'cancelled'> {
    const picker = (window as unknown as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker
    if (!picker) return null
    try {
      return await picker.call(window, { mode: 'readwrite' })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
      // cartella non disponibile: si scaricano i file uno per uno
      console.warn(err)
      return null
    }
  }

  async function save(dir: FileSystemDirectoryHandle | null, blob: Blob, name: string) {
    if (!dir) return download(blob, name)
    const writer = await (await dir.getFileHandle(name, { create: true })).createWritable()
    await writer.write(blob)
    await writer.close()
  }

  /** un file sostituito si libera solo quando nessuno lo sta più usando */
  function retire(old: Source | null) {
    if (!old) return
    if (exporting) trash.push(old)
    else void (painting ?? Promise.resolve()).then(() => old.dispose())
  }

  const report = (err: unknown) => {
    console.error(err)
    const message = err instanceof Error ? err.message : String(err)
    errors.forEach((cb) => cb(message))
  }

  function tick() {
    if (destroyed || exporting || painting || !(playing || dirty)) return
    // il tempo si misura tra fotogrammi disegnati: un video lento a cercare non rallenta il loop
    const now = performance.now()
    const dt = Math.min(0.25, (now - last) / 1000)
    last = now
    if (playing) t = frac(t + dt / safeConf(state.scenes[state.scene]).duration)
    dirty = false
    const at = t
    painting = frame(at, state, words, state.scene, state.format, source)
      .then(() => ticks.forEach((cb) => cb(at, playing)))
      .catch((err) => {
        playing = false
        report(err)
        ticks.forEach((cb) => cb(at, playing))
      })
      .finally(() => {
        painting = null
      })
  }

  p5.disableFriendlyErrors = true
  await new Promise<void>((resolve) => {
    sketch = new p5((p) => {
      p.setup = () => {
        p.pixelDensity(1)
        const { w, h } = FORMATS[state.format]
        const renderer = p.createCanvas(w, h) as unknown as { elt: HTMLCanvasElement }
        canvas = renderer.elt
        ctx = canvas.getContext('2d')!
        p.frameRate(60)
        resolve()
      }
      p.draw = tick
    }, host)
  })
  resize(state.format)

  const fileName = (scene: SceneId, format: FormatId, ext: string) => {
    const i = SCENES.findIndex((s) => s.id === scene)
    const { w, h } = FORMATS[format]
    return `${String(i + 1).padStart(2, '0')}-${safeName(SCENES[i].name)}-${w}x${h}.${ext}`
  }

  async function runExport(
    jobs: ExportJob[],
    signal: AbortSignal,
    onProgress: (ratio: number, fileName: string) => void,
  ): Promise<'done' | 'cancelled'> {
    // tutto ciò che serve è fotografato adesso: le modifiche durante l'export non contano
    const snapshot = structuredClone(state)
    const list = words
    const src = source

    // la finestra di scelta va aperta subito, finché vale il clic dell'utente
    const dir = jobs.length > 1 ? await pickDirectory() : null
    if (dir === 'cancelled') return 'cancelled'
    await painting

    for (let i = 0; i < jobs.length; i++) {
      if (signal.aborted) return 'cancelled'
      const { scene, format } = jobs[i]
      const name = fileName(scene, format, 'mp4')
      resize(format)
      const blob = await recordMp4({
        canvas,
        duration: safeConf(snapshot.scenes[scene]).duration,
        fps: snapshot.fps === 60 ? 60 : 30,
        renderFrame: (u) => frame(u, snapshot, list, scene, format, src),
        signal,
        onProgress: (k) => onProgress((i + k) / jobs.length, name),
      })
      if (!blob) return 'cancelled'
      await save(dir, blob, name)
    }
    return 'done'
  }

  return {
    setState(next) {
      if (next.scene !== state.scene) t = 0
      if (next.words !== state.words) {
        words = normalizeWords(next.words)
        clearMasks()
      }
      state = structuredClone(next)
      dirty = true
    },
    play() {
      playing = true
      dirty = true
    },
    pause() {
      playing = false
      dirty = true
    },
    seek(u) {
      playing = false
      t = clamp(finite(u, 0), 0, 0.999999)
      dirty = true
    },
    onTick(cb) {
      ticks.add(cb)
      dirty = true
      return () => ticks.delete(cb)
    },
    onError(cb) {
      errors.add(cb)
      return () => errors.delete(cb)
    },
    async loadFile(file): Promise<SourceInfo> {
      const id = ++loadId
      const next = await loadSource(file)
      // nel frattempo è stato scelto un altro file, o lo studio è stato chiuso
      if (id !== loadId || destroyed) {
        next.dispose()
        // se il file più recente è già pronto, è quello che l'interfaccia deve mostrare
        const current = source ?? next
        return { name: current.name, kind: current.kind }
      }
      const old = source
      source = next
      dirty = true
      retire(old)
      return { name: next.name, kind: next.kind }
    },
    clearFile() {
      loadId++
      const old = source
      source = null
      dirty = true
      retire(old)
    },
    async savePng(scale = 1) {
      if (exporting) throw new Error("aspetta la fine dell'export")
      while (painting) await painting
      const { scene, format } = state
      const work = png(state, words, source, t, scale)
      // intanto l'anteprima aspetta
      painting = work.then(() => {}).catch(() => {}).finally(() => (painting = null))
      download(await work, fileName(scene, format, 'png').replace('.png', `-${scale}x.png`))
    },
    async saveSeries(scale = 1, { signal, onProgress } = {}) {
      if (exporting) throw new Error('un export è già in corso')
      const own = new AbortController()
      exporting = own
      const stop = signal ? AbortSignal.any([signal, own.signal]) : own.signal
      sketch.noLoop()
      try {
        const snapshot = structuredClone(state)
        const list = words
        const src = source
        const at = t
        const dir = await pickDirectory()
        if (dir === 'cancelled') return 'cancelled'
        await painting
        const conf = snapshot.scenes[snapshot.scene]
        const first = conf.seed
        for (let i = 0; i < 6; i++) {
          if (stop.aborted) return 'cancelled'
          conf.seed = (first + i) % 100000
          const name = fileName(snapshot.scene, snapshot.format, 'png').replace('.png', `-${scale}x-seed${conf.seed}.png`)
          onProgress?.(i / 6, name)
          // un giro di eventi: la barra si aggiorna e "annulla" risponde
          await new Promise((resolve) => setTimeout(resolve))
          const blob = await png(snapshot, list, src, at, scale)
          if (stop.aborted) return 'cancelled'
          await save(dir, blob, name)
        }
        onProgress?.(1, '')
        return 'done'
      } finally {
        exporting = null
        dirty = true
        trash.splice(0).forEach((s) => s.dispose())
        if (!destroyed) {
          last = performance.now()
          sketch.loop()
        }
      }
    },
    async exportMp4(jobs, { signal, onProgress }) {
      if (exporting) throw new Error('un export è già in corso')
      const own = new AbortController()
      exporting = own
      sketch.noLoop()
      try {
        return await runExport(jobs, AbortSignal.any([signal, own.signal]), onProgress)
      } finally {
        exporting = null
        dirty = true
        trash.splice(0).forEach((s) => s.dispose())
        if (!destroyed) {
          resize(state.format)
          last = performance.now()
          sketch.loop()
        }
      }
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      exporting?.abort()
      ticks.clear()
      errors.clear()
      void sketch.remove()
      canvas.remove()
      source?.dispose()
      source = null
      trash.splice(0).forEach((s) => s.dispose())
      rasters.clear()
      clearMasks()
    },
  }
}
