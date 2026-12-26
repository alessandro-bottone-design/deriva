import type { FormatId } from './types'

export const FORMATS: Record<FormatId, { w: number; h: number; label: string }> = {
  v: { w: 2160, h: 3840, label: 'verticale' },
  h: { w: 3840, h: 2160, label: 'orizzontale' },
}
