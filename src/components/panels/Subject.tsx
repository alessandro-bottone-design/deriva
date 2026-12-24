import { Trash2, Upload } from 'lucide-react'
import { useRef } from 'react'
import type { SceneConfig, ShapeId, SourceInfo, SubjectId } from '../../engine/types'
import { SHAPES, SUBJECTS } from '../../scenes'
import { LIMITS } from '../../state/defaults'
import { Button } from '../ui/button'
import { Select } from '../ui/select'
import { Segmented } from '../ui/toggle-group'
import { Textarea } from '../ui/textarea'
import { Field, Section } from './Section'

const KIND = { image: 'immagine', video: 'video', model: 'modello 3d' }

export function Subject({
  config,
  words,
  source,
  loading,
  onChange,
  onWords,
  onFile,
  onClear,
}: {
  config: SceneConfig
  words: string
  source: SourceInfo | null
  loading: boolean
  onChange: (patch: Partial<SceneConfig>) => void
  onWords: (words: string) => void
  onFile: (file: File) => void
  onClear: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  // senza file il motore disegna la forma: la scelta resta a portata
  const showShape = config.subject === 'forma' || (config.subject === 'file' && !source)
  return (
    <Section title="soggetto">
      <Segmented
        label="soggetto"
        value={config.subject}
        options={SUBJECTS.map((s: SubjectId) => ({ value: s, label: s }))}
        onChange={(subject) => onChange({ subject })}
      />
      {showShape && (
        <Field label="forma" htmlFor="shape">
          <Select id="shape" value={config.shape} options={SHAPES.map((s) => ({ value: s, label: s }))} onChange={(shape) => onChange({ shape: shape as ShapeId })} />
        </Field>
      )}
      <Field label="parole, una per riga" htmlFor="words">
        <Textarea id="words" rows={5} spellCheck={false} maxLength={LIMITS.words} value={words} onChange={(e) => onWords(e.target.value)} />
      </Field>
      <Field label="file" value={source ? KIND[source.kind] : undefined}>
        <p className="border border-dashed border-edge p-2 break-words text-muted" aria-live="polite">
          {loading ? 'carico…' : source ? <span className="text-fg">{source.name}</span> : 'trascina qui immagine, video, .obj, .glb o .gltf'}
        </p>
        <input
          ref={input}
          type="file"
          hidden
          aria-label="file del soggetto"
          accept="image/*,video/*,.obj,.glb,.gltf"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) onFile(file)
          }}
        />
        <div className="grid grid-cols-2 gap-1">
          <Button disabled={loading} onClick={() => input.current?.click()}>
            <Upload aria-hidden />
            scegli file
          </Button>
          <Button disabled={!source || loading} onClick={onClear}>
            <Trash2 aria-hidden />
            togli
          </Button>
        </div>
      </Field>
    </Section>
  )
}
