import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1 border whitespace-nowrap select-none disabled:pointer-events-none disabled:opacity-40',
  {
    variants: {
      variant: {
        default: 'border-fg bg-fg font-bold text-bg hover:border-muted hover:bg-muted',
        outline: 'border-line bg-bg text-fg hover:border-fg',
        ghost: 'border-transparent text-muted hover:text-fg',
      },
      size: { default: 'h-5 px-2', icon: 'size-5' },
    },
    defaultVariants: { variant: 'outline', size: 'default' },
  },
)

function Button({ className, variant, size, ...props }: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button type="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />
}

export { Button }
