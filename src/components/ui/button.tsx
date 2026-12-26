import type * as React from 'react'

const LOOKS = {
  /** il gesto principale: una lastra piena */
  solid:
    'bg-fg font-bold text-bg hover:bg-peak active:bg-bg active:text-fg data-held:bg-bg data-held:text-fg focus-visible:-outline-offset-8 focus-visible:outline-current',
  /** una cella che si preme */
  cell: 'bg-surface text-fg hover:bg-line active:bg-fg active:text-bg aria-disabled:pointer-events-none aria-disabled:text-muted',
}

function Button({ look = 'cell', className = '', ...props }: React.ComponentProps<'button'> & { look?: keyof typeof LOOKS }) {
  return <button type="button" className={`relative select-none ${LOOKS[look]} ${className}`} {...props} />
}

export { Button }
