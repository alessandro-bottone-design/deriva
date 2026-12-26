import { Slider as SliderPrimitive } from 'radix-ui'
import type * as React from 'react'

/** Cursore a un solo valore grande quanto la cella: si riempie, e il nome ci sta scritto dentro. */
function Slider({ className = '', label, valueText, ...props }: React.ComponentProps<typeof SliderPrimitive.Root> & { label: string; valueText: string }) {
  return (
    <SliderPrimitive.Root
      className={`relative isolate flex h-6 w-full cursor-ew-resize touch-none items-stretch bg-surface select-none has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-fg ${className}`}
      {...props}
    >
      <SliderPrimitive.Track className="relative -z-1 grow">
        <SliderPrimitive.Range className="absolute h-full bg-line" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb aria-label={label} aria-valuetext={valueText} className="block h-6 w-1 bg-fg outline-none" />
      {/* bianco in differenza: resta leggibile anche quando la maniglia ci passa sopra */}
      <span aria-hidden className="pointer-events-none absolute top-2 left-3 text-peak mix-blend-difference">
        {label}
      </span>
    </SliderPrimitive.Root>
  )
}

export { Slider }
