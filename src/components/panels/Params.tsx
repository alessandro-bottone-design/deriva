import { RotateCcw } from 'lucide-react'
import { motion } from 'motion/react'
import type { ParamValue, SceneConfig, SceneMeta } from '../../engine/types'
import { Button } from '../ui/button'
import { Select } from '../ui/select'
import { Slider } from '../ui/slider'
import { Switch } from '../ui/switch'
import { Field, Section } from './Section'

export function Params({
  scene,
  config,
  onChange,
  onReset,
}: {
  scene: SceneMeta
  config: SceneConfig
  onChange: (key: string, value: ParamValue) => void
  onReset: () => void
}) {
  return (
    <Section title="pezzo" note={scene.name}>
      <motion.div key={scene.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-2">
        {scene.params.map((def) => {
          const id = `param-${def.key}`
          const value = config.p[def.key] ?? def.def
          if (def.type === 'toggle') {
            return (
              <div key={def.key} className="flex items-center justify-between gap-2">
                <label htmlFor={id} className="text-muted">
                  {def.label}
                </label>
                <Switch id={id} checked={value === true} onCheckedChange={(v) => onChange(def.key, v)} />
              </div>
            )
          }
          if (def.type === 'select') {
            return (
              <Field key={def.key} label={def.label} htmlFor={id}>
                <Select id={id} value={String(value)} options={def.options.map((o) => ({ value: o, label: o }))} onChange={(v) => onChange(def.key, v)} />
              </Field>
            )
          }
          return (
            <Field key={def.key} label={def.label} value={String(value)}>
              <Slider label={def.label} min={def.min} max={def.max} step={def.step} value={[Number(value)]} onValueChange={([v]) => onChange(def.key, v)} />
            </Field>
          )
        })}
      </motion.div>
      <Button onClick={onReset}>
        <RotateCcw aria-hidden />
        ripristina
      </Button>
    </Section>
  )
}
