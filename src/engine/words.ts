// dalla frase digitata alle parole che entrano in scena una alla volta.

const MAX_WORDS = 40
const MAX_LENGTH = 28
// una parola fino a due lettere non regge lo schermo da sola: si unisce alla seguente
const SHORT = 2

// glifi che tutti e quattro i font possiedono
const UNSUPPORTED = /[^ -~\u00a1-\u00ac\u00ae-\u00ff\u0131\u0152\u0153\u2013\u2019\u20ac]/g
// lettere fuori dal font che non si scompongono in base + accento
const PLAIN: Record<string, string> = { ł: 'l', đ: 'd', ħ: 'h', ŧ: 't', ŋ: 'n', ə: 'e', '‘': '’', "'": '’', '`': '’', '—': '–', '‐': '-', '‑': '-' }
// ai bordi di una parola restano solo lettere, cifre e i segni che si reggono da soli
const EDGES = /^[^\p{L}\p{N}!?&+#@%€]+|[^\p{L}\p{N}!?&+#@%€]+$/gu

const letters = (word: string): number => word.replace(/[^\p{L}\p{N}]/gu, '').length

function clean(token: string): string {
  let out = ''
  for (const raw of token) {
    const c = PLAIN[raw] ?? raw
    // ž diventa z, à resta à
    out += c.replace(UNSUPPORTED, (g) => g.normalize('NFD')[0].replace(UNSUPPORTED, ''))
  }
  return out.replace(EDGES, '').slice(0, MAX_LENGTH).replace(EDGES, '')
}

/** testo libero -> parole pulite, minuscole. le brevissime viaggiano insieme alla seguente: "è design" */
export function splitPhrase(phrase: string): string[] {
  const tokens = phrase
    // oltre non si arriverebbe comunque a leggere
    .slice(0, 5000)
    .normalize('NFC')
    .toLocaleLowerCase('it')
    .split(/\s+/)

  const out: string[] = []
  let held = ''
  for (const token of tokens) {
    if (out.length === MAX_WORDS) break
    const word = clean(token)
    if (!word) continue
    held = held ? `${held} ${word}` : word
    if (letters(word) > SHORT || letters(held) > SHORT * 2) {
      out.push(held)
      held = ''
    }
  }
  if (held && out.length < MAX_WORDS) {
    // in coda non c'è una parola seguente: si torna indietro
    const last = out.at(-1)
    if (last && letters(held) <= SHORT && last.length + held.length < MAX_LENGTH) out[out.length - 1] = `${last} ${held}`
    else out.push(held)
  }
  return out
}
