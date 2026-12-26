import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'

/** Scelta singola a celle affiancate. Una voce resta sempre attiva. */
function Segmented<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  disabled?: boolean
  onChange: (value: T) => void
}) {
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      aria-label={label}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        const found = options.find((o) => o.value === next)
        if (found) onChange(found.value)
      }}
      className="flex h-6 shrink-0"
    >
      {options.map((o) => (
        <ToggleGroupPrimitive.Item
          key={o.value}
          value={o.value}
          className="min-w-0 flex-1 bg-surface text-muted select-none hover:text-fg disabled:pointer-events-none disabled:opacity-40 data-[state=on]:bg-line data-[state=on]:font-bold data-[state=on]:text-fg"
        >
          {o.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  )
}

export { Segmented }
