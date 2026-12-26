import { MAX_SECONDS, type StudioStatus } from '../engine/types'
import { Button } from './ui/button'

const clock = (seconds: number) => {
  const s = Math.floor(seconds)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/** rec, poi stop con il tempo che riempie la cella fino al limite, poi il salvataggio. */
export function Rec({ status, disabled, onPress }: { status: StudioStatus | null; disabled: boolean; onPress: () => void }) {
  const recording = status?.recording
  const saving = status?.saving ?? false
  return (
    <Button
      aria-disabled={disabled || saving}
      aria-label={recording ? `stop, si ferma da solo a ${MAX_SECONDS} secondi` : undefined}
      aria-describedby={disabled ? 'stato' : undefined}
      aria-keyshortcuts="r"
      onClick={onPress}
      className="isolate flex shrink-0 flex-col-reverse justify-between overflow-hidden px-2 pt-2 pb-3 text-left wide:h-6 wide:flex-row wide:items-center wide:px-3 wide:py-0"
    >
      {recording && <span aria-hidden className="absolute inset-y-0 left-0 -z-1 bg-line" style={{ width: `${(recording.seconds / MAX_SECONDS) * 100}%` }} />}
      <span className={recording ? 'font-bold' : undefined}>{saving ? 'salvo il video…' : recording ? 'stop' : 'rec'}</span>
      {recording && (
        <span aria-hidden>
          {clock(Math.min(recording.seconds, MAX_SECONDS))} / {clock(MAX_SECONDS)}
        </span>
      )}
    </Button>
  )
}
