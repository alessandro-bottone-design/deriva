import type * as React from 'react'
import { cn } from '@/lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea className={cn('block w-full resize-y border border-line bg-surface px-2 py-1 text-sm hover:border-edge', className)} {...props} />
}

export { Textarea }
