import type { CSSProperties, RefObject } from 'react'
import type { FormatId, SystemId } from '../engine/types'

const RATIO: Record<FormatId, CSSProperties> = {
  v: { '--w': 9, '--h': 16 } as CSSProperties,
  h: { '--w': 16, '--h': 9 } as CSSProperties,
}

export function Stage({ host, format, system }: { host: RefObject<HTMLDivElement | null>; format: FormatId; system: SystemId | undefined }) {
  return (
    <main className="grid min-h-28 min-w-0 flex-1 p-2 wide:relative wide:min-h-0 wide:p-4 wide:before:absolute wide:before:inset-y-0 wide:before:left-0 wide:before:w-px wide:before:bg-line">
      <div className="relative [container-type:size]">
        <div
          ref={host}
          role="img"
          aria-label={system ? `visual in movimento, sistema ${system}` : 'visual in preparazione'}
          className="visual touch-none overflow-hidden bg-surface [&_canvas]:block [&_canvas]:!size-full"
          style={RATIO[format]}
        />
      </div>
    </main>
  )
}
