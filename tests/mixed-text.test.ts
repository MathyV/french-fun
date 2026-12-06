// Dutch text with French words marked between asterisks.
import { describe, expect, it } from 'vitest'
import { fr, frenchParts, markupIssue, plainText, textParts } from '../src/core/content/mixed-text.ts'

describe('mixed text', () => {
  it('splits a text into its Dutch and French parts', () => {
    expect(textParts('Jij schreef de vorm van *tu*. Bij *je* hoort *amuse*.')).toEqual([
      { text: 'Jij schreef de vorm van ', fr: false },
      { text: 'tu', fr: true },
      { text: '. Bij ', fr: false },
      { text: 'je', fr: true },
      { text: ' hoort ', fr: false },
      { text: 'amuse', fr: true },
      { text: '.', fr: false },
    ])
    expect(textParts('*au Royaume-Uni*')).toEqual([{ text: 'au Royaume-Uni', fr: true }])
    expect(textParts('Geen Frans.')).toEqual([{ text: 'Geen Frans.', fr: false }])
    expect(frenchParts('*Mexique* is een uitzondering: *le Mexique*.')).toEqual(['Mexique', 'le Mexique'])
    expect(plainText('Bij *je* hoort *amuse*.')).toBe('Bij je hoort amuse.')
  })

  it('reports and refuses broken markup', () => {
    expect(markupIssue('Bij *je* hoort *amuse*.')).toBeNull()
    expect(markupIssue('Bij *je hoort amuse.')).toMatch(/not closed/)
    expect(markupIssue('Een lege ** markering.')).toMatch(/empty/)
    expect(markupIssue('Bij * je* hoort.')).toMatch(/whitespace/)
    expect(markupIssue('Bij *je * hoort.')).toMatch(/whitespace/)
    expect(() => textParts('Bij *je hoort.')).toThrow(/broken French markup/)
  })

  it('marks French words for a generated sentence, and refuses what it cannot mark', () => {
    expect(fr("j'habite")).toBe("*j'habite*")
    expect(`Bij ${fr('je')} hoort ${fr('amuse')}.`).toBe('Bij *je* hoort *amuse*.')
    for (const bad of ['', ' je', 'je ', 'a*b']) expect(() => fr(bad), JSON.stringify(bad)).toThrow()
  })
})
