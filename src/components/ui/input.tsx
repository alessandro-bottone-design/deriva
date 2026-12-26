import type * as React from 'react'

function Input({ className = '', ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      className={`h-6 w-full min-w-0 bg-surface px-3 text-ellipsis placeholder:text-muted hover:bg-line narrow:text-touch pointer-coarse:text-touch ${className}`}
      {...props}
    />
  )
}

export { Input }
