// The answer checker fed by the preposition engine: the preposition rows of the diagnosis table in
// docs/FEEDBACK-AND-EXPLANATIONS.md section 2, checked as the preposition alone and as the whole phrase.
import { describe, expect, it } from 'vitest'
import { parseProefwerk } from '../src/core/content/validate.ts'
import type { VocabItem } from '../src/core/content/schema.ts'
import { checkPreposition, prepositionCandidates } from '../src/core/checker/index.ts'
import type { PlacePrepositionRequest } from '../src/core/engine/index.ts'
import metaText from './fixtures/engine/meta.json?raw'
import vocabText from './fixtures/engine/vocab.json?raw'

const vocab: readonly VocabItem[] = parseProefwerk(
  { id: 'engine-test', title: 'Engine', schoolyear: '2026-2027', visible: false, current: false },
  new Map([
    ['meta.json', metaText],
    ['vocab.json', vocabText],
  ]),
).vocab

function req(id: string, direction: 'to' | 'from'): PlacePrepositionRequest {
  const place = vocab.find((item) => item.id === id)
  if (place === undefined) throw new Error(`fixture has no item "${id}"`)
  return { place, direction }
}

const rows = [
  { id: 'belgique', direction: 'to', wrong: 'au', phrase: 'au Belgique', correct: 'en', rule: 'country-gender-e' },
  { id: 'mexique', direction: 'to', wrong: 'en', phrase: 'en Mexique', correct: 'au', rule: 'country-gender-exceptions' },
  { id: 'portugal', direction: 'to', wrong: 'à', phrase: 'à Portugal', correct: 'au', rule: 'prep-country-vs-city' },
  { id: 'bresil', direction: 'from', wrong: 'de', phrase: 'de Brésil', correct: 'du', rule: 'prep-du-masculine' },
] as const

describe('diagnosis table', () => {
  for (const row of rows) {
    it(`"${row.phrase}" as preposition`, () => {
      const result = checkPreposition(req(row.id, row.direction), row.wrong)
      expect(result).toMatchObject({ kind: 'diagnosis', rules: [row.rule] })
      expect(result.correct.text).toBe(row.correct)
    })

    it(`"${row.phrase}" as phrase`, () => {
      const result = checkPreposition(req(row.id, row.direction), row.phrase, { target: 'phrase' })
      expect(result).toMatchObject({ kind: 'diagnosis', rules: [row.rule] })
      expect(result.correct.phrase).toBe(`${row.correct} ${result.correct.parts[1].text}`)
    })
  }

  it('diagnoses "a Portugal" typed without the accent like "à Portugal"', () => {
    const result = checkPreposition(req('portugal', 'to'), 'a Portugal', { target: 'phrase' })
    expect(result).toMatchObject({ kind: 'diagnosis', rules: ['prep-country-vs-city'] })
  })
})

describe('correct answers', () => {
  it('accepts the preposition and the phrase', () => {
    expect(checkPreposition(req('belgique', 'to'), 'En').kind).toBe('exact')
    expect(checkPreposition(req('pays-bas', 'to'), 'aux Pays-Bas', { target: 'phrase' }).kind).toBe('exact')
  })

  it('reports "au" for the plural Pays-Bas as a diagnosis with the plural rule', () => {
    const result = checkPreposition(req('pays-bas', 'to'), 'au')
    expect(result.kind).toBe('diagnosis')
    if (result.kind !== 'diagnosis') return
    expect(result.rules).toEqual(['country-plural'])
  })

  it('marks "aux" for the singular Portugal as wrong: one letter is no typo', () => {
    expect(checkPreposition(req('portugal', 'to'), 'aux').kind).toBe('wrong')
  })
})

describe('prepositionCandidates', () => {
  it('uses the text of the chosen target', () => {
    const request = req('portugal', 'to')
    expect(prepositionCandidates(request).map((c) => c.text)).toContain('à')
    expect(prepositionCandidates(request, { target: 'phrase' }).map((c) => c.text)).toContain('à Portugal')
  })

  it('rejects an unknown target', () => {
    expect(() => checkPreposition(req('portugal', 'to'), 'au', { target: 'x' as 'phrase' })).toThrow(/unknown target/)
  })
})
