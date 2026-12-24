import type { FormatId } from './types'

export const FORMATS: Record<FormatId, { w: number; h: number; label: string }> = {
  h: { w: 1920, h: 1080, label: '16:9' },
  v: { w: 1080, h: 1920, label: '9:16' },
  p: { w: 1080, h: 1350, label: '4:5' },
}

/** altezze di cella ammesse (multipli di 8) */
export const CELLS = [8, 16, 24, 32] as const
export const snapCell = (v: number): number =>
  CELLS.reduce((best, c) => (Math.abs(c - v) < Math.abs(best - v) ? c : best), 16 as number)
