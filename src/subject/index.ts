// il soggetto comune a tutti i pezzi: forma generata, parole o file dell'utente.
import { textMask } from '../engine/textmask'
import { frac, smooth } from '../engine/noise'
import { displayLines } from '../engine/words'
import type { ShapeId, SubjectId } from '../engine/types'
import type { SceneSource } from '../scenes/types'
import { renderMesh } from './mesh'
import { renderShape } from './shapes'

export interface SubjectInput {
  id: SubjectId
  shape: ShapeId
  words: string[]
  source: SceneSource | null
  seed: number
  t: number
}

export function sampleSubject(s: SubjectInput, cols: number, rows: number): Float32Array {
  cols = Math.max(1, cols | 0)
  rows = Math.max(1, rows | 0)
  if (s.id === 'forma') return renderShape(s.shape, cols, rows, s.t, s.seed)
  if (s.id === 'file') {
    if (s.source?.mesh) return renderMesh(s.source.mesh, cols, rows, s.t)
    if (s.source?.sample) return s.source.sample(cols, rows, 1)
    // senza file si mostra la forma, così il pezzo non resta vuoto
    return renderShape(s.shape, cols, rows, s.t, s.seed)
  }
  const out = new Float32Array(cols * rows).fill(-1)
  if (s.id === 'parole') {
    const list = s.words.length ? s.words : ['ascii']
    const word = list[Math.floor(s.t * list.length) % list.length]
    // in un riquadro alto le lettere diventano aste: la scritta sta in un riquadro più basso, al centro
    const bh = Math.min(rows, Math.max(1, Math.round(cols * 0.9)))
    const top = (rows - bh) >> 1
    const tall = bh / cols
    const lines = displayLines(word, tall > 1.1 ? 5 : tall > 0.8 ? 7 : 12, 5)
    const mask = textMask(lines, cols, bh, 1, { fill: 0.9, stretch: true, gap: 0.14 })
    // la parola ha un leggero rilievo di luce che scorre
    const u = frac(s.t * list.length)
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < cols; x++) {
        const v = mask[y * cols + x]
        if (v > 0.35) out[(y + top) * cols + x] = v * (0.65 + 0.35 * smooth(0, 0.5, frac((x + y) / (cols + rows) - u)))
      }
    }
  }
  return out
}
