// i caratteri: jetbrains mono per l'interfaccia, quattro font variabili per le parole.
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/700.css'
import anybody from '@fontsource-variable/anybody/files/anybody-latin-standard-normal.woff2?url'
import fraunces from '@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2?url'
import handjet from '@fontsource-variable/handjet/files/handjet-latin-full-normal.woff2?url'
import flex from '@fontsource-variable/roboto-flex/files/roboto-flex-latin-full-normal.woff2?url'
import type { FontId, TypeStyle } from './types'

export const FONT_FAMILY = '"JetBrains Mono"'

/** file di ogni font; stretch = intervallo dell'asse larghezza, solo per chi ce l'ha */
const FILES: Record<FontId, { url: string; stretch?: string }> = {
  anybody: { url: anybody, stretch: '50% 150%' },
  flex: { url: flex, stretch: '25% 151%' },
  fraunces: { url: fraunces },
  handjet: { url: handjet },
}

// quante varianti restano in memoria: bastano per le parole in uso e quelle appena uscite
const MAX_FACES = 8
const FALLBACK = '"Arial Black", Impact, sans-serif'

const files = new Map<FontId, Promise<ArrayBuffer>>()
const faces = new Map<string, { face: FontFace; family: string; ready: Promise<boolean> }>()
let serial = 0

const deadline = (ms: number) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error('font: tempo scaduto')), ms))

/** il font dell'interfaccia. senza, si continua con il monospace di sistema */
export async function loadFonts(): Promise<void> {
  const all = Promise.all([400, 700].map((w) => document.fonts.load(`${w} 32px ${FONT_FAMILY}`, 'aà')))
  await Promise.race([all, deadline(10000)]).catch(() => console.warn('jetbrains mono non caricato'))
}

function file(id: FontId): Promise<ArrayBuffer> {
  let data = files.get(id)
  if (!data) {
    data = fetch(FILES[id].url).then((r) => {
      if (!r.ok) throw new Error(`font ${id}: ${r.status}`)
      return r.arrayBuffer()
    })
    // un errore di rete non deve restare per sempre
    data.catch(() => files.delete(id))
    files.set(id, data)
  }
  return data
}

/** un FontFace per ogni combinazione di assi: peso e larghezza restano liberi dentro ctx.font */
function face(id: FontId, axes: Record<string, number>) {
  const settings = Object.keys(axes)
    .filter((tag) => /^[a-z]{4}$/i.test(tag) && Number.isFinite(axes[tag]))
    .sort()
    .map((tag) => `"${tag}" ${axes[tag]}`)
    .join(', ')
  const key = `${id} ${settings}`
  let entry = faces.get(key)
  if (entry) {
    // torna in fondo alla fila: esce sempre la meno usata
    faces.delete(key)
    faces.set(key, entry)
    return entry
  }
  const family = `deriva-${id}-${serial++}`
  const load = async () => {
    const made = new FontFace(family, await file(id), {
      weight: '100 900',
      ...(FILES[id].stretch && { stretch: FILES[id].stretch }),
      ...(settings && { variationSettings: settings }),
    } as FontFaceDescriptors)
    await made.load()
    return made
  }
  const fresh = { family } as { face: FontFace; family: string; ready: Promise<boolean> }
  fresh.ready = Promise.race([load(), deadline(10000)]).then(
    (made) => {
      if (faces.get(key) !== fresh) return false
      fresh.face = made
      document.fonts.add(made)
      return true
    },
    () => {
      console.warn(`font ${id} non caricato`)
      if (faces.get(key) === fresh) faces.delete(key)
      return false
    },
  )
  faces.set(key, fresh)
  for (const [old, { face: gone }] of faces) {
    if (faces.size <= MAX_FACES) break
    faces.delete(old)
    if (gone) document.fonts.delete(gone)
  }
  entry = fresh
  return entry
}

/** il valore per ctx.font, quando il carattere è pronto. se il file manca si usa un font di sistema */
export async function canvasFont(style: TypeStyle, px: number): Promise<string> {
  const { family, ready } = face(style.font, style.axes)
  const ok = await ready
  const stretch = FILES[style.font].stretch ? `${style.stretch} ` : ''
  return `${Math.round(style.weight)} ${stretch}${px}px ${ok ? `"${family}", ` : ''}${FALLBACK}`
}
