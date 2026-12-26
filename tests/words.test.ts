import { describe, expect, it } from 'vitest'
import { splits, syllables } from '../src/engine/typeset'
import { splitPhrase } from '../src/engine/words'

describe('splitPhrase', () => {
  it('unisce le parole brevissime alla seguente', () => {
    expect(splitPhrase('il codice è design')).toEqual(['il codice', 'è design'])
    expect(splitPhrase('e io di te')).toEqual(['e io di te'])
    expect(splitPhrase('forma e la materia')).toEqual(['forma', 'e la materia'])
  })

  it('una breve in coda si appoggia alla precedente', () => {
    expect(splitPhrase('dimmi chi è')).toEqual(['dimmi', 'chi è'])
    expect(splitPhrase('sempre tu')).toEqual(['sempre tu'])
  })

  it('una breve da sola resta', () => {
    expect(splitPhrase('è')).toEqual(['è'])
    expect(splitPhrase('  no ')).toEqual(['no'])
  })

  it('tiene gli accenti e abbassa le maiuscole', () => {
    expect(splitPhrase('PERCHÉ Città lunedì')).toEqual(['perché', 'città', 'lunedì'])
    // e + accento combinante
    expect(splitPhrase('perche\u0301')).toEqual(['perché'])
  })

  it('toglie la punteggiatura ai bordi, non quella interna', () => {
    expect(splitPhrase('«ciao», disse: "l\'acqua"... sci-fi!')).toEqual(['ciao', 'disse', 'l’acqua', 'sci-fi!'])
    expect(splitPhrase('rock & roll')).toEqual(['rock', '& roll'])
    expect(splitPhrase('mare — cielo')).toEqual(['mare', 'cielo'])
  })

  it('riporta alla lettera base ciò che il font non ha', () => {
    expect(splitPhrase('Łódź dvořák')).toEqual(['lódz', 'dvorák'])
  })

  it('niente di utile = nessuna parola', () => {
    for (const nothing of ['', ' \t\n\r\u00a0', '🌊🔥', '👩‍👩‍👧', '...', 'مرحبا', 'שלום עולם', '\u200f\u202e\u0000', '漢字'])
      expect(splitPhrase(nothing)).toEqual([])
  })

  it('emoji, tab e testo da destra a sinistra non sporcano il resto', () => {
    expect(splitPhrase('onda🌊\tcalma\n\u202emare مرحبا')).toEqual(['onda', 'calma', 'mare'])
  })

  it('limita quantità e lunghezza', () => {
    const long = splitPhrase('a'.repeat(5000))
    expect(long).toHaveLength(1)
    expect(long[0].length).toBeLessThanOrEqual(28)
    const many = splitPhrase('parola '.repeat(700))
    expect(many).toHaveLength(40)
    for (const w of splitPhrase('a b '.repeat(1200))) expect(w.length).toBeLessThanOrEqual(28)
  })

  it('non lascia mai una breve sola in mezzo ad altre parole', () => {
    for (const phrase of ['a volte è così', 'io e te', 'o la va o la spacca', 'chi va là', 'un di qui su'])
      for (const w of splitPhrase(phrase)) expect(w.replace(/[^\p{L}]/gu, '').length).toBeGreaterThan(2)
  })
})

describe('a capo', () => {
  it('divide in sillabe', () => {
    const cases: Record<string, string[]> = {
      // le vocali vicine restano unite: si legge lo stesso
      straordinariamente: ['straor', 'di', 'na', 'ria', 'men', 'te'],
      design: ['de', 'sign'],
      perché: ['per', 'ché'],
      acqua: ['ac', 'qua'],
      finestra: ['fi', 'ne', 'stra'],
      montagna: ['mon', 'ta', 'gna'],
      rosso: ['ros', 'so'],
      mare: ['ma', 're'],
      è: ['è'],
      brr: ['brr'],
    }
    for (const [word, parts] of Object.entries(cases)) expect(syllables(word)).toEqual(parts)
  })

  it('non perde e non aggiunge lettere, qualunque sia il numero di righe', () => {
    for (const text of ['è', 'no', 'il codice', 'e la materia', 'straordinariamente', 'l’acqua', 'sci-fi', 'x'.repeat(28), 'ab'.repeat(14)])
      for (const { rows } of splits(text, 5)) {
        expect(rows.join('').replace(/ /g, '')).toBe(text.replace(/ /g, ''))
        expect(rows.length).toBeLessThanOrEqual(5)
        expect(rows.every((r) => r.trim() === r && r.length > 0)).toBe(true)
      }
  })

  it('con uno spazio a disposizione va a capo lì', () => {
    expect(splits('il codice', 5).find((s) => s.rows.length === 2)?.rows).toEqual(['il', 'codice'])
    expect(splits('è design', 5).find((s) => s.rows.length === 2)?.rows).toEqual(['è', 'design'])
  })
})
