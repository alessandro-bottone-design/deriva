import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

/** Controllo segmentato a scelta singola. Una voce resta sempre attiva. */
function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      aria-label={label}
      value={String(value)}
      onValueChange={(next) => {
        const found = options.find((o) => String(o.value) === next)
        if (found) onChange(found.value)
      }}
      className={cn('flex border border-line', className)}
    >
      {options.map((o) => (
        <ToggleGroupPrimitive.Item
          key={o.value}
          value={String(o.value)}
          className="h-4 max-lg:h-5 min-w-0 flex-1 border-l border-line px-1 whitespace-nowrap text-muted first:border-l-0 hover:text-fg focus-visible:relative data-[state=on]:bg-fg data-[state=on]:font-bold data-[state=on]:text-bg"
        >
          {o.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  )
}

export { Segmented }
