import { Trash2, Upload } from 'lucide-react'
import { useRef } from 'react'
import type { SourceInfo } from '../../engine/types'
import { Button } from '../ui/button'
import { Section } from './Section'

const KIND = { image: 'immagine', video: 'video', model: 'modello 3d' }

export function Source({ source, loading, onFile, onClear }: { source: SourceInfo | null; loading: boolean; onFile: (file: File) => void; onClear: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <Section title="file per solido" note={source ? KIND[source.kind] : undefined}>
      <p className="border border-dashed border-edge p-2 break-words text-muted" aria-live="polite">
        {loading ? 'carico…' : source ? <span className="text-fg">{source.name}</span> : 'trascina qui immagine, video, .obj, .glb o .gltf'}
      </p>
      <input
        ref={input}
        type="file"
        hidden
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
    </Section>
  )
}
