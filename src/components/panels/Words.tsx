import { LIMITS } from '../../state/defaults'
import { Textarea } from '../ui/textarea'
import { Section } from './Section'

export function Words({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <Section title="parole" note="una per riga">
      <Textarea rows={5} spellCheck={false} maxLength={LIMITS.words} aria-label="parole, una per riga" value={value} onChange={(e) => onChange(e.target.value)} />
    </Section>
  )
}
