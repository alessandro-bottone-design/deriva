import type * as React from 'react'
import { cn } from '@/lib/utils'

function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return <input className={cn('h-5 w-full min-w-0 border border-line bg-bg px-2 hover:border-edge', className)} {...props} />
}

export { Input }
