import { ToggleGroup } from 'radix-ui'
import { PALETTES } from '../../engine/palette'
import type { PaletteId } from '../../engine/types'
import { Section } from './Section'

const IDS = Object.keys(PALETTES) as PaletteId[]

/** Campioni piatti: sono l'unico colore dell'interfaccia. */
export function Color({ value, onChange }: { value: PaletteId; onChange: (palette: PaletteId) => void }) {
  return (
    <Section title="palette" note={PALETTES[value].name}>
      <ToggleGroup.Root
        type="single"
        aria-label="palette"
        value={value}
        onValueChange={(next) => next && onChange(next as PaletteId)}
        className="grid grid-cols-3 gap-1"
      >
        {IDS.map((id) => (
          <ToggleGroup.Item
            key={id}
            value={id}
            aria-label={PALETTES[id].name}
            title={PALETTES[id].name}
            className="border border-line p-1 hover:border-edge data-[state=on]:border-fg data-[state=on]:bg-fg"
          >
            <span aria-hidden className="flex h-3 border border-edge">
              {[...new Set(PALETTES[id].colors)].map((color, i) => (
                // il fondo occupa metà campione, gli inchiostri si dividono il resto
                <span key={color} className={i === 0 ? 'flex-[2]' : 'flex-1'} style={{ background: color }} />
              ))}
            </span>
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    </Section>
  )
}
