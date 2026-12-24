import type { FormatId, PixelSize } from './types'

export const FORMATS: Record<FormatId, { w: number; h: number; label: string }> = {
  h: { w: 1920, h: 1080, label: '16:9' },
  v: { w: 1080, h: 1920, label: '9:16' },
  p: { w: 1080, h: 1350, label: '4:5' },
}

/** moduli ammessi (multipli di 8) */
export const PIXELS: readonly PixelSize[] = [8, 16, 24, 32]
export const snapPixel = (v: number): PixelSize =>
  PIXELS.reduce((best, c) => (Math.abs(c - v) < Math.abs(best - v) ? c : best), 16 as PixelSize)
