// pulizia delle parole digitate: minuscolo, solo glifi presenti nel font, lunghezze limitate.

const UNSUPPORTED = /[^ -~\u00a1-\u00ac\u00ae-\u024f\u0370-\u03ff\u0400-\u045f\u1e00-\u1ef9\u2013\u2014\u2018-\u201d\u2026\u20ac]/g
const MAX_WORDS = 64
const MAX_LENGTH = 48

export function normalizeWords(raw: string): string[] {
  const out: string[] = []
  for (const line of raw.split('\n')) {
    const word = line
      .normalize('NFC')
      .toLocaleLowerCase('it')
      .replace(/\t/g, ' ')
      .replace(UNSUPPORTED, '')
      .replace(/ +/g, ' ')
      .trim()
      .slice(0, MAX_LENGTH)
      .trim()
    if (word) out.push(word)
    if (out.length === MAX_WORDS) break
  }
  return out
}

/** righe per le scritte giganti: le parole lunghissime vanno a capo, le frasi lunghe si compattano. */
export function displayLines(text: string, maxChars = 12, maxLines = 5): string[] {
  let width = maxChars
  for (;;) {
    const lines: string[] = []
    for (const token of text.split(/\s+/).filter(Boolean)) {
      const size = token.length > width ? Math.ceil(token.length / Math.ceil(token.length / width)) : width
      for (let i = 0; i < token.length; i += size) {
        const part = token.slice(i, i + size)
        const last = lines.length - 1
        // si uniscono righe solo quando sono troppe
        if (i === 0 && width > maxChars && last >= 0 && lines[last].length + 1 + part.length <= width) lines[last] += ` ${part}`
        else lines.push(part)
      }
    }
    if (lines.length <= maxLines) return lines
    width += 2
  }
}
