import type * as React from 'react'
import { FORMATS } from '../engine/formats'
import type { FormatId } from '../engine/types'

// segni di taglio agli angoli, come su una tavola di stampa
const MARKS = [
  '-top-px right-full h-px w-2',
  'bottom-full -left-px h-2 w-px',
  '-top-px left-full h-px w-2',
  'bottom-full -right-px h-2 w-px',
  '-bottom-px right-full h-px w-2',
  'top-full -left-px h-2 w-px',
  '-bottom-px left-full h-px w-2',
  'top-full -right-px h-2 w-px',
]

export function Stage({ host, format, label, dropping, message }: { host: React.RefObject<HTMLDivElement | null>; format: FormatId; label: string; dropping: boolean; message: string | null }) {
  const { w, h } = FORMATS[format]
  return (
    <div className="[container-type:inline-size] [--fit:64dvh] max-lg:py-3 lg:min-h-0 lg:flex-1 lg:overflow-hidden lg:[--fit:calc(100cqh-48px)] lg:[container-type:size]">
      <div className="grid place-items-center lg:size-full">
        {/* il riquadro occupa lo spazio massimo senza cambiare proporzioni */}
        <div className="relative w-[min(100cqw-48px,var(--fit)*var(--ratio))]" style={{ '--ratio': w / h, aspectRatio: `${w} / ${h}` } as React.CSSProperties}>
          {MARKS.map((m) => (
            <span key={m} aria-hidden className={`absolute bg-edge ${m}`} />
          ))}
          <div ref={host} role="img" aria-label={label} className="absolute inset-0 overflow-hidden [&_canvas]:block [&_canvas]:!size-full [&_canvas]:object-contain" />
          {message && <p className="absolute inset-0 grid place-items-center p-2 text-center text-muted">{message}</p>}
          {dropping && <p className="absolute inset-0 grid place-items-center border border-dashed border-fg bg-bg/90 p-2 text-center text-sm font-bold">rilascia per usarlo come soggetto</p>}
        </div>
      </div>
    </div>
  )
}
