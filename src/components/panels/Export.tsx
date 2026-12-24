import { Film, Image, Images, Layers, X } from 'lucide-react'
import type { PngScale } from '../../engine/types'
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
  series,
  videos,
  scale,
  disabled,
  onFps,
  onScale,
  onMp4,
  onAll,
  onPng,
  onSeries,
  onCancel,
}: {
  fps: 30 | 60
  progress: Progress | null
  /** vero mentre si salvano le varianti */
  series: boolean
  /** quanti video produce "tutti" */
  videos: number
  scale: PngScale
  disabled: boolean
  onFps: (fps: 30 | 60) => void
  onScale: (scale: PngScale) => void
  onMp4: () => void
  onAll: () => void
  onPng: () => void
  onSeries: () => void
  onCancel: () => void
}) {
  const busy = progress !== null
  const percent = Math.round((progress?.ratio ?? 0) * 100)
  const filled = Math.round((progress?.ratio ?? 0) * BAR)
  return (
    <Section title="esporta">
      {series ? (
        <p className="text-muted">salvo le 6 varianti…</p>
      ) : busy ? (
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
              tutti i {videos} video
            </Button>
          </div>
          <Field label="scala del png">
            <Segmented label="scala del png" value={scale} options={([1, 2, 4] as const).map((n) => ({ value: n, label: `${n}x` }))} onChange={onScale} />
          </Field>
          <div className="flex flex-col gap-1">
            <Button disabled={disabled} onClick={onPng} aria-keyshortcuts="s">
              <Image aria-hidden />
              png fotogramma
              <kbd className="text-muted">s</kbd>
            </Button>
            <Button disabled={disabled} onClick={onSeries}>
              <Images aria-hidden />
              serie di 6 varianti
            </Button>
          </div>
        </>
      )}
    </Section>
  )
}
