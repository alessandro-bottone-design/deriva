import { Pause, Play } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Studio } from '../engine/types'
import { Button } from './ui/button'

const TICKS = 49

function Ruler({ className }: { className: string }) {
  return (
    <div className="flex h-full items-end justify-between">
      {Array.from({ length: TICKS }, (_, i) => (
        <span key={i} className={`w-px ${className} ${i % 12 === 0 ? 'h-4' : i % 4 === 0 ? 'h-2' : 'h-1'}`} />
      ))}
    </div>
  )
}

/** Play, righello del loop e tempo. Si aggiorna dal motore senza ridisegnare react. */
export function Transport({
  studio,
  duration,
  playing,
  disabled,
  onToggle,
  onPlaying,
}: {
  studio: Studio | null
  duration: number
  playing: boolean
  disabled: boolean
  onToggle: () => void
  onPlaying: (playing: boolean) => void
}) {
  const range = useRef<HTMLInputElement>(null)
  const done = useRef<HTMLDivElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const position = useRef(0)

  const show = (t: number) => {
    position.current = t
    if (range.current) {
      range.current.value = String(t)
      range.current.setAttribute('aria-valuetext', `${(t * duration).toFixed(1)} secondi di ${duration}`)
    }
    if (done.current) done.current.style.clipPath = `inset(0 ${100 - t * 100}% 0 0)`
    if (time.current) time.current.textContent = (t * duration).toFixed(1).padStart(4, '0')
  }

  useEffect(() => {
    show(position.current)
    return studio?.onTick((t, isPlaying) => {
      show(t)
      onPlaying(isPlaying)
    })
  }, [studio, duration, onPlaying])

  return (
    <div className="flex items-center gap-2 border-t border-line p-2">
      <Button size="icon" disabled={disabled} onClick={onToggle} aria-keyshortcuts="Space" aria-label={playing ? 'pausa' : 'riproduci'}>
        {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
      </Button>
      <div className="relative h-4 min-w-0 flex-1 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-fg">
        <Ruler className="bg-edge" />
        <div ref={done} className="absolute inset-0 [clip-path:inset(0_100%_0_0)]">
          <Ruler className="bg-fg" />
        </div>
        <input
          ref={range}
          type="range"
          min={0}
          max={0.999}
          step={0.001}
          defaultValue={0}
          disabled={disabled}
          aria-label="posizione nel loop"
          onChange={(e) => {
            const t = Number(e.target.value)
            studio?.seek(t)
            show(t)
            onPlaying(false)
          }}
          className="absolute inset-0 size-full cursor-ew-resize opacity-0"
        />
      </div>
      <p className="whitespace-nowrap tabular-nums">
        <span ref={time}>00.0</span>
        <span className="text-muted"> / {duration.toFixed(1).padStart(4, '0')} s</span>
      </p>
    </div>
  )
}
