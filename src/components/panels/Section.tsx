import type * as React from 'react'

export function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="border-b border-line p-2 last:border-b-0 lg:p-3">
      <header className="mb-2 flex items-baseline justify-between gap-1">
        <h2 className="text-sm">{title}</h2>
        {note && <span className="truncate text-muted">{note}</span>}
      </header>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  )
}

export function Field({ label, value, htmlFor, children }: { label: string; value?: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between gap-1">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-muted">
            {label}
          </label>
        ) : (
          <span className="text-muted">{label}</span>
        )}
        {value !== undefined && <span className="tabular-nums">{value}</span>}
      </div>
      {children}
    </div>
  )
}
