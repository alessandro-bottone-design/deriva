import { Dices } from 'lucide-react'
import { useState } from 'react'
import { PIXELS } from '../../engine/formats'
import type { SceneConfig } from '../../engine/types'
import { LIMITS } from '../../state/defaults'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Slider } from '../ui/slider'
import { Segmented } from '../ui/toggle-group'
import { Field, Section } from './Section'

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

export function MotionPanel({ config, onChange, onVary }: { config: SceneConfig; onChange: (patch: Partial<SceneConfig>) => void; onVary: () => void }) {
  return (
    <Section title="movimento e griglia">
      <Field label="movimento" value={config.motion.toFixed(2)}>
        <Slider
          label="movimento, da a scatti a fluido"
          min={LIMITS.motion.min}
          max={LIMITS.motion.max}
          step={LIMITS.motion.step}
          value={[config.motion]}
          onValueChange={([motion]) => onChange({ motion })}
        />
        <div aria-hidden className="flex justify-between gap-1 text-muted">
          <span>a scatti</span>
          <span>fluido</span>
        </div>
      </Field>
      <Field label="pixel">
        <Segmented label="pixel" value={config.pixel} options={PIXELS.map((p) => ({ value: p, label: String(p) }))} onChange={(pixel) => onChange({ pixel })} />
      </Field>
      <Field label="durata" value={`${config.duration} s`}>
        <Slider label="durata in secondi" min={LIMITS.duration.min} max={LIMITS.duration.max} step={1} value={[config.duration]} onValueChange={([duration]) => onChange({ duration })} />
      </Field>
      <Field label="cicli per loop">
        <Segmented label="cicli per loop" value={config.speed} options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} onChange={(speed) => onChange({ speed })} />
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
