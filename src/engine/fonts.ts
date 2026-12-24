// jetbrains mono, pesi 400 e 700. va caricato prima di disegnare glifi e maschere.
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/700.css'
import { FONT_FAMILY } from './palette'

// un carattere per ogni sottoinsieme del font, così vengono scaricati tutti
const SAMPLE = 'aàŁőαжѣạ€—'

export async function loadFonts(): Promise<void> {
  const all = Promise.all([400, 700].map((w) => document.fonts.load(`${w} 32px ${FONT_FAMILY}`, SAMPLE)))
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('font')), 10000))
  // senza font si continua con il monospace di sistema
  await Promise.race([all, timeout]).catch(() => console.warn('jetbrains mono non caricato'))
}
