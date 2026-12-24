import { MotionConfig } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Help } from './components/Help'
import { Export, type Progress } from './components/panels/Export'
import { Color } from './components/panels/Color'
import { MotionPanel } from './components/panels/Motion'
import { Params } from './components/panels/Params'
import { Pieces } from './components/panels/Pieces'
import { Presets } from './components/panels/Presets'
import { Subject } from './components/panels/Subject'
import { Stage } from './components/Stage'
import { Transport } from './components/Transport'
import { Segmented } from './components/ui/toggle-group'
import { FORMATS } from './engine/formats'
import type { ExportJob, FormatId, PngScale, ProjectState, SceneConfig, SceneId, SourceInfo } from './engine/types'
import { download } from './export/download'
import { useShortcuts } from './lib/useShortcuts'
import { useStudio } from './lib/useStudio'
import { SCENES } from './scenes'
import { CATALOG } from './state/catalog'
import { sceneDefaults } from './state/defaults'
import { parsePreset, sanitizeWords } from './state/sanitize'
import { loadState, saveState } from './state/storage'

const FORMAT_IDS = Object.keys(FORMATS) as FormatId[]
const message = (err: unknown) => (err instanceof Error ? err.message : String(err))

export default function App() {
  const [state, setState] = useState<ProjectState>(() => loadState(CATALOG))
  const [status, setStatus] = useState('')
  const [playing, setPlaying] = useState(true)
  const [source, setSource] = useState<SourceInfo | null>(null)
  const [loading, setLoading] = useState(false)
  const [dropping, setDropping] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [series, setSeries] = useState(false)
  const [scale, setScale] = useState<PngScale>(1)
  const abort = useRef<AbortController | null>(null)
  const host = useRef<HTMLDivElement>(null)

  const studio = useStudio(host, state, setStatus)
  const exporting = progress !== null || series
  const scene = SCENES.find((s) => s.id === state.scene) ?? SCENES[0]
  const config = state.scenes[scene.id]
  const format = FORMATS[state.format]

  useEffect(() => saveState(state), [state])

  // chi chiede meno movimento parte in pausa
  useEffect(() => {
    if (studio && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      studio.pause()
      setPlaying(false)
    }
  }, [studio])

  const patch = (next: Partial<ProjectState>) => setState((s) => ({ ...s, ...next }))
  const configure = (change: (c: SceneConfig) => SceneConfig) =>
    setState((s) => ({ ...s, scenes: { ...s.scenes, [s.scene]: change(s.scenes[s.scene]) } }))
  const pick = (id: SceneId) => patch({ scene: id })
  const vary = () => configure((c) => ({ ...c, seed: Math.floor(Math.random() * 100000) }))

  const toggle = () => {
    if (!studio) return
    if (playing) studio.pause()
    else studio.play()
    setPlaying(!playing)
  }

  const png = () => {
    studio?.savePng(scale).then(
      () => setStatus(`png ${scale}x salvato`),
      (err) => setStatus(`errore: ${message(err)}`),
    )
  }

  // saveSeries va chiamata subito, dentro il clic: può aprire la scelta della cartella
  const saveSeries = () => {
    if (!studio || abort.current || series) return
    setSeries(true)
    setStatus('salvo la serie…')
    studio
      .saveSeries(scale)
      .then(
        (result) => setStatus(result === 'done' ? 'serie salvata' : 'serie annullata'),
        (err) => setStatus(`errore: ${message(err)}`),
      )
      .finally(() => setSeries(false))
  }

  const openFile = useCallback(
    async (file: File) => {
      if (!studio || abort.current) return
      setLoading(true)
      setStatus('carico…')
      try {
        setSource(await studio.loadFile(file))
        // il file diventa il soggetto del pezzo aperto
        setState((s) => ({ ...s, scenes: { ...s.scenes, [s.scene]: { ...s.scenes[s.scene], subject: 'file' } } }))
        setStatus('file caricato')
      } catch (err) {
        setStatus(`errore: ${message(err)}`)
      }
      setLoading(false)
    },
    [studio],
  )

  const clearFile = () => {
    studio?.clearFile()
    setSource(null)
    setStatus('file tolto')
  }

  // trascinamento di un file su tutta la pagina
  useEffect(() => {
    const isFile = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const over = (e: DragEvent) => {
      if (!isFile(e)) return
      e.preventDefault()
      setDropping(true)
    }
    const leave = (e: DragEvent) => !e.relatedTarget && setDropping(false)
    const drop = (e: DragEvent) => {
      if (!isFile(e)) return
      e.preventDefault()
      setDropping(false)
      const file = e.dataTransfer?.files[0]
      if (file) void openFile(file)
    }
    addEventListener('dragover', over)
    addEventListener('dragleave', leave)
    addEventListener('drop', drop)
    return () => {
      removeEventListener('dragover', over)
      removeEventListener('dragleave', leave)
      removeEventListener('drop', drop)
    }
  }, [openFile])

  const exportJobs = async (jobs: ExportJob[]) => {
    if (!studio || abort.current || series) return
    const controller = new AbortController()
    abort.current = controller
    setProgress({ ratio: 0, file: '' })
    setStatus('esporto…')
    try {
      const result = await studio.exportMp4(jobs, {
        signal: controller.signal,
        onProgress: (ratio, file) => setProgress({ ratio, file }),
      })
      setStatus(result === 'done' ? 'export finito' : 'export annullato')
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === 'AbortError'
      setStatus(aborted ? 'export annullato' : `errore: ${message(err)}`)
    }
    abort.current = null
    setProgress(null)
  }

  const savePreset = () => {
    download(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), `preset-${state.scene}.json`)
    setStatus('preset salvato')
  }

  const loadPreset = async (file: File) => {
    const next = file.size <= 1_000_000 ? parsePreset(await file.text().catch(() => ''), CATALOG) : null
    if (next) setState(next)
    setStatus(next ? 'preset caricato' : 'errore: preset non valido')
  }

  useShortcuts({ toggle, vary, png, pick: (i) => SCENES[i] && pick(SCENES[i].id) }, !exporting)

  return (
    // chi chiede meno movimento non vede le transizioni di pannelli e finestra
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh flex-col lg:grid lg:h-dvh lg:grid-cols-[264px_minmax(0,1fr)_320px] lg:grid-rows-[56px_auto_minmax(0,1fr)]">
        <header className="col-span-3 flex h-7 shrink-0 items-center gap-3 border-b border-line px-2 lg:px-3">
          <h1 className="text-sm whitespace-nowrap">ascii motion</h1>
          <p role="status" className="min-w-0 flex-1 truncate text-muted">
            {status || (studio ? 'pronto' : 'avvio…')}
          </p>
          <Help />
        </header>

        <main className="flex min-w-0 flex-col border-line max-lg:border-b lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:min-h-0">
          <div inert={exporting} className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-2 inert:opacity-40">
            <Segmented
              label="formato"
              className="w-full sm:w-auto"
              value={state.format}
              options={FORMAT_IDS.map((id) => ({ value: id, label: FORMATS[id].label }))}
              onChange={(next) => patch({ format: next })}
            />
            <p className="text-muted tabular-nums">
              {format.w} × {format.h} px · {state.fps} fps
            </p>
          </div>
          <Stage
            host={host}
            format={state.format}
            label={`anteprima del pezzo ${scene.name}`}
            dropping={dropping}
            message={studio ? null : 'preparo l’anteprima…'}
          />
          <Transport studio={studio} duration={config.duration} playing={playing} disabled={!studio || exporting} onToggle={toggle} onPlaying={setPlaying} />
        </main>

        <nav aria-label="pezzi" inert={exporting} className="border-line max-lg:border-b lg:col-start-1 lg:row-start-2 lg:border-r lg:border-b">
          <Pieces scenes={SCENES} state={state} onPick={pick} />
        </nav>

        <div inert={exporting} className="border-line inert:opacity-40 lg:col-start-3 lg:row-span-2 lg:row-start-2 lg:min-h-0 lg:overflow-y-auto lg:border-l">
          <Color value={state.palette} onChange={(palette) => patch({ palette })} />
          <Subject
            config={config}
            words={state.words}
            source={source}
            loading={loading}
            onChange={(next) => configure((c) => ({ ...c, ...next }))}
            onWords={(words) => patch({ words: sanitizeWords(words) })}
            onFile={openFile}
            onClear={clearFile}
          />
          <Params
            scene={scene}
            config={config}
            onChange={(key, value) => configure((c) => ({ ...c, p: { ...c.p, [key]: value } }))}
            onReset={() => configure(() => sceneDefaults(scene))}
          />
          <MotionPanel config={config} onChange={(next) => configure((c) => ({ ...c, ...next }))} onVary={vary} />
        </div>

        <div className="border-line max-lg:border-t lg:col-start-1 lg:row-start-3 lg:min-h-0 lg:overflow-y-auto lg:border-r">
          <Export
            fps={state.fps}
            progress={progress}
            series={series}
            videos={SCENES.length * FORMAT_IDS.length}
            scale={scale}
            disabled={!studio}
            onFps={(fps) => patch({ fps })}
            onScale={setScale}
            onSeries={saveSeries}
            onMp4={() => exportJobs([{ scene: state.scene, format: state.format }])}
            onAll={() => exportJobs(SCENES.flatMap((s) => FORMAT_IDS.map((f) => ({ scene: s.id, format: f }))))}
            onPng={png}
            onCancel={() => abort.current?.abort()}
          />
          <Presets disabled={exporting} onSave={savePreset} onLoad={loadPreset} />
        </div>
      </div>
    </MotionConfig>
  )
}
