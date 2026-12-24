import { FolderOpen, Save } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '../ui/button'
import { Section } from './Section'

export function Presets({ disabled, onSave, onLoad }: { disabled: boolean; onSave: () => void; onLoad: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <Section title="preset">
      <input
        ref={input}
        type="file"
        hidden
        accept=".json,application/json"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onLoad(file)
        }}
      />
      <div className="grid grid-cols-2 gap-1">
        <Button disabled={disabled} onClick={onSave}>
          <Save aria-hidden />
          salva
        </Button>
        <Button disabled={disabled} onClick={() => input.current?.click()}>
          <FolderOpen aria-hidden />
          carica
        </Button>
      </div>
    </Section>
  )
}
