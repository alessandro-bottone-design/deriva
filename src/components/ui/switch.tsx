import { Switch as SwitchPrimitive } from 'radix-ui'
import type * as React from 'react'
import { cn } from '@/lib/utils'

function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root className={cn('group inline-flex h-3 w-6 shrink-0 items-center border border-edge bg-bg data-[state=checked]:border-fg', className)} {...props}>
      <SwitchPrimitive.Thumb className="block h-full w-1/2 bg-edge data-[state=checked]:translate-x-full data-[state=checked]:bg-fg" />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
