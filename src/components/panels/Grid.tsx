import { Dices } from 'lucide-react'
import { useState } from 'react'
import type { RampId, SceneConfig } from '../../engine/types'
import { RAMPS } from '../../scenes'
import { LIMITS } from '../../state/defaults'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Select } from '../ui/select'
import { Slider } from '../ui/slider'
import { Segmented } from '../ui/toggle-group'
import { Field, Section } from './Section'

const ramps = Object.entries(RAMPS).map(([value, chars]) => ({ value, label: value, hint: chars.trim() }))

function Seed({ value, onChange }: { value: number; onChange: (seed: number) => void }) {
  // il valore si conferma con invio o uscendo dal campo
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const n = Number(draft)
    if (draft?.trim() && Number.isFinite(n)) onChange(Math.min(LIMITS.seed.max, Math.max(LIMITS.seed.min, Math.round(n))))
    setDraft(null)
  }
  return (
    <Input
      id="seed"
      type="number"
      inputMode="numeric"
      min={LIMITS.seed.min}
      max={LIMITS.seed.max}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  )
}

export function GridPanel({ config, onChange, onVary }: { config: SceneConfig; onChange: (patch: Partial<SceneConfig>) => void; onVary: () => void }) {
  return (
    <Section title="griglia e tempo">
      <Field label="cella in pixel">
        <Segmented label="cella in pixel" value={config.cell} options={LIMITS.cell.map((c) => ({ value: c as number, label: String(c) }))} onChange={(cell) => onChange({ cell })} />
      </Field>
      <Field label="durata" value={`${config.duration} s`}>
        <Slider label="durata in secondi" min={LIMITS.duration.min} max={LIMITS.duration.max} step={1} value={[config.duration]} onValueChange={([duration]) => onChange({ duration })} />
      </Field>
      <Field label="cicli per loop">
        <Segmented label="cicli per loop" value={config.speed} options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} onChange={(speed) => onChange({ speed })} />
      </Field>
      <Field label="caratteri" htmlFor="ramp">
        <Select id="ramp" value={config.ramp} options={ramps} onChange={(ramp) => onChange({ ramp: ramp as RampId })} />
      </Field>
      <Field label="seed" htmlFor="seed">
        <div className="flex gap-1">
          <Seed value={config.seed} onChange={(seed) => onChange({ seed })} />
          <Button onClick={onVary} aria-keyshortcuts="r">
            <Dices aria-hidden />
            variazione
            <kbd className="text-muted">r</kbd>
          </Button>
        </div>
      </Field>
    </Section>
  )
}
