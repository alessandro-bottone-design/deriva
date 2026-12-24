import { Slider as SliderPrimitive } from 'radix-ui'
import type * as React from 'react'
import { cn } from '@/lib/utils'

/** Cursore a un solo valore: binario a filo, maniglia a blocco come un cursore da terminale. */
function Slider({ className, label, ...props }: React.ComponentProps<typeof SliderPrimitive.Root> & { label: string }) {
  return (
    <SliderPrimitive.Root className={cn('relative flex h-3 w-full touch-none items-center select-none', className)} {...props}>
      <SliderPrimitive.Track className="relative h-px grow bg-line">
        <SliderPrimitive.Range className="absolute h-px bg-fg" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb aria-label={label} className="relative block h-2 w-1 cursor-grab bg-fg before:absolute before:-inset-1 active:cursor-grabbing" />
    </SliderPrimitive.Root>
  )
}

export { Slider }
