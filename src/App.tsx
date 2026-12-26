import { useEffect, useRef, useState } from 'react'
import { Rec } from './components/Rec'
import { Stage } from './components/Stage'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { Slider } from './components/ui/slider'
import { Segmented } from './components/ui/toggle-group'
import { FORMATS } from './engine/formats'
import { nextSeed } from './engine/recipe'
import type { FormatId, ProjectState } from './engine/types'
import { canRecord } from './export/recorder'
import { useShortcuts } from './lib/useShortcuts'
import { errorText, useStudio } from './lib/useStudio'
import { formatFor, PHRASE_MAX } from './state/defaults'
import { cleanPhrase, loadState, saveState } from './state/storage'

const FORMAT_OPTIONS = (Object.keys(FORMATS) as FormatId[]).map((id) => ({ value: id, label: FORMATS[id].label }))

export default function App() {
  const [state, setState] = useState<ProjectState>(() => loadState(formatFor(innerWidth, innerHeight)))
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [supported] = useState(canRecord)
  const host = useRef<HTMLDivElement>(null)

  const { studio, status } = useStudio(host, state, (message) => {
    setSaved(false)
    setError(message)
  })
  const saving = status?.saving ?? false
  const busy = saving || Boolean(status?.recording)
  const paused = status?.paused ?? false

  useEffect(() => saveState(state), [state])

  // il video è pronto quando il salvataggio finisce, anche se lo stop è arrivato da solo
  const [wasSaving, setWasSaving] = useState(false)
  if (saving !== wasSaving) {
    setWasSaving(saving)
    setSaved(!saving && !error)
  }
  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(() => setSaved(false), 6000)
    return () => clearTimeout(timer)
  }, [saved])

  // chiudere ora butterebbe via il video
  useEffect(() => {
    if (!busy) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [busy])

  const patch = (next: Partial<ProjectState>) => setState((s) => ({ ...s, ...next }))

  const generate = () => {
    // senza motore il motivo resta scritto
    if (studio) setError('')
    setState((s) => ({ ...s, seed: nextSeed(s.seed) }))
  }

  const pause = () => {
    setSaved(false)
    studio?.setPaused(!paused)
  }

  const record = () => {
    if (!studio || !supported || saving) return
    setError('')
    setSaved(false)
    const recording = Boolean(status?.recording)
    // un visual fermo non si registra
    if (paused && !recording) studio.setPaused(false)
    const work = recording ? studio.stopRecording() : studio.startRecording()
    work.catch((err) => setError(errorText(err)))
  }

  const held = useShortcuts({ generate, record, pause })

  return (
    <div className="flex min-h-dvh flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] wide:h-dvh wide:flex-row-reverse">
      <Stage host={host} format={state.format} system={status?.system} />

      <aside aria-label="controlli" className="flex shrink-0 flex-col divide-y divide-line border-line pb-[env(safe-area-inset-bottom)] narrow:border-t wide:w-28 wide:overflow-y-auto">
        <h1 className="h-6 shrink-0 px-3 py-2 font-bold">deriva</h1>
        <Input
          className="shrink-0"
          aria-label="frase"
          aria-description="nel visual entra una parola alla volta. vuoto: solo forme astratte"
          placeholder="una frase, o niente"
          value={state.phrase}
          maxLength={PHRASE_MAX}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          onChange={(e) => patch({ phrase: cleanPhrase(e.target.value) })}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || (e.key === 'Enter' && !e.nativeEvent.isComposing)) e.currentTarget.blur()
          }}
        />
        <Slider
          className="shrink-0"
          label="caos"
          valueText={`${Math.round(state.chaos * 100)}%`}
          min={0}
          max={1}
          step={0.01}
          value={[state.chaos]}
          onValueChange={([chaos]) => patch({ chaos })}
        />
        <Segmented label="formato" value={state.format} options={FORMAT_OPTIONS} disabled={busy} onChange={(format) => patch({ format })} />
        <div className="grid shrink-0 grid-cols-[2fr_1fr] divide-line narrow:divide-x wide:contents">
          <Button look="solid" aria-keyshortcuts="g" data-held={held || undefined} onClick={generate} className="flex h-12 items-end p-3 text-huge -indent-[2px] wide:h-28 wide:min-h-12 wide:shrink">
            genera
          </Button>
          <Rec status={status} disabled={!studio || !supported} onPress={record} />
        </div>
        <div className="flex min-h-6 flex-row-reverse items-center justify-between gap-2 px-3 wide:flex-1 wide:flex-col wide:items-stretch wide:gap-0 wide:py-2">
          <div id="stato" role="status" className="min-w-0 text-muted narrow:[&>p]:py-1 wide:not-empty:mb-2">
            {error && <p className="wrap-anywhere text-fg">{error}</p>}
            {paused ? (
              <button type="button" onClick={pause} className="text-left hover:text-fg pointer-coarse:min-h-6">
                in pausa, <br className="narrow:hidden" />
                <span className="pointer-coarse:hidden">spazio riprende</span>
                <span className="not-pointer-coarse:hidden">tocca per riprendere</span>
              </button>
            ) : error ? null : saved ? (
              <p>video salvato</p>
            ) : supported ? null : (
              <p>per il rec serve chrome o edge</p>
            )}
          </div>
          <p className="shrink-0 text-muted">
            <span className="sr-only">sistema: </span>
            {status?.system}
          </p>
        </div>
      </aside>
    </div>
  )
}
