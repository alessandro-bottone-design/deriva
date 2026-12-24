import { Film, Image, Layers, X } from 'lucide-react'
import { Button } from '../ui/button'
import { Segmented } from '../ui/toggle-group'
import { Field, Section } from './Section'

export interface Progress {
  ratio: number
  file: string
}

const BAR = 20

export function Export({
  fps,
  progress,
  disabled,
  onFps,
  onMp4,
  onAll,
  onPng,
  onCancel,
}: {
  fps: 30 | 60
  progress: Progress | null
  disabled: boolean
  onFps: (fps: 30 | 60) => void
  onMp4: () => void
  onAll: () => void
  onPng: () => void
  onCancel: () => void
}) {
  const busy = progress !== null
  const percent = Math.round((progress?.ratio ?? 0) * 100)
  const filled = Math.round((progress?.ratio ?? 0) * BAR)
  return (
    <Section title="esporta">
      {busy ? (
        <div className="flex flex-col gap-1">
          <p className="truncate text-muted">{progress.file || 'preparo…'}</p>
          <div role="progressbar" aria-label="avanzamento export" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="flex justify-between gap-1">
            <span aria-hidden className="overflow-hidden whitespace-nowrap">
              {'#'.repeat(filled)}
              <span className="text-edge">{'·'.repeat(BAR - filled)}</span>
            </span>
            <span className="tabular-nums">{percent}%</span>
          </div>
          <Button onClick={onCancel}>
            <X aria-hidden />
            annulla
          </Button>
        </div>
      ) : (
        <>
          <Field label="fotogrammi al secondo">
            <Segmented label="fotogrammi al secondo" value={fps} options={[{ value: 30, label: '30' }, { value: 60, label: '60' }]} onChange={onFps} />
          </Field>
          <div className="flex flex-col gap-1">
            <Button variant="default" disabled={disabled} onClick={onMp4}>
              <Film aria-hidden />
              mp4 di questo pezzo
            </Button>
            <Button disabled={disabled} onClick={onAll}>
              <Layers aria-hidden />
              tutti i 15 video
            </Button>
            <Button disabled={disabled} onClick={onPng} aria-keyshortcuts="s">
              <Image aria-hidden />
              png fotogramma
              <kbd className="text-muted">s</kbd>
            </Button>
          </div>
        </>
      )}
    </Section>
  )
}
