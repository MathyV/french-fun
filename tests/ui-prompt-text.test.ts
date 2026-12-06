import { describe, expect, it } from 'vitest'
import { gapParts, promptText, subjectLabel } from '../src/ui/interactions/prompt-text.ts'
import type { ReadingPassage } from '../src/core/generators/index.ts'

describe('subjectLabel', () => {
  it('adds the gender cue for je, tu and nous', () => {
    expect(subjectLabel({ pronoun: 'je', gender: 'f' })).toBe('je (meisje)')
    expect(subjectLabel({ pronoun: 'tu', gender: 'm' })).toBe('tu (jongen)')
    expect(subjectLabel({ pronoun: 'nous', gender: 'f' })).toBe('nous (meisjes)')
    expect(subjectLabel({ pronoun: 'nous', gender: 'm' })).toBe('nous (jongens)')
  })

  it('tells one polite person from several for vous', () => {
    expect(subjectLabel({ pronoun: 'vous', number: 'sg' })).toBe('vous (een persoon, beleefd)')
    expect(subjectLabel({ pronoun: 'vous', number: 'pl' })).toBe('vous (meerdere personen)')
    expect(subjectLabel({ pronoun: 'vous', gender: 'f', number: 'sg' })).toBe('vous (een vrouw, beleefd)')
    expect(subjectLabel({ pronoun: 'vous', gender: 'm', number: 'pl' })).toBe('vous (meerdere jongens)')
  })

  it('shows the bare pronoun when it says it all', () => {
    for (const pronoun of ['je', 'il', 'elle', 'on', 'ils', 'elles', 'vous'] as const) {
      expect(subjectLabel({ pronoun })).toBe(pronoun)
    }
  })
})

describe('gapParts', () => {
  const prompt = { kind: 'gap', before: 'Je viens ', after: 'Italie.' } as const

  it('keeps a space after an open gap', () => {
    expect(gapParts(prompt)).toEqual({ before: 'Je viens ', answer: null, after: ' Italie.' })
  })

  it('joins the text to an answer that ends in an apostrophe', () => {
    expect(gapParts(prompt, "d'")).toEqual({ before: 'Je viens ', answer: "d'", after: 'Italie.' })
    expect(gapParts(prompt, 'de')).toEqual({ before: 'Je viens ', answer: 'de', after: ' Italie.' })
  })

  it('adds no space before an empty rest', () => {
    expect(gapParts({ kind: 'gap', before: 'Il habite ', after: '' }, 'au').after).toBe('')
  })

  it('joins a full stop or comma to the gap', () => {
    const prompt = { kind: 'gap', before: 'Il neige. Je porte ', after: '.' } as const
    expect(gapParts(prompt).after).toBe('.')
    expect(gapParts(prompt, 'un bonnet').after).toBe('.')
    expect(gapParts({ kind: 'gap', before: 'Je porte ', after: ', et toi ?' }, 'un pull').after).toBe(', et toi ?')
  })
})

describe('promptText', () => {
  it('builds a translation instruction in either direction with the form cue', () => {
    expect(promptText({ kind: 'translate', from: 'nl', text: 'de actrice', form: 'f' })).toEqual({
      kind: 'translate',
      instruction: 'Vertaal naar het Frans',
      text: 'de actrice',
      lang: 'nl',
      cue: 'vrouwelijk',
    })
    expect(promptText({ kind: 'translate', from: 'fr', text: "l'écharpe" })).toMatchObject({
      instruction: 'Vertaal naar het Nederlands',
      lang: 'fr',
      cue: null,
    })
  })

  it('shows the cues of a translation and then its form in one bracket', () => {
    expect(promptText({ kind: 'translate', from: 'nl', text: 'Chinees', cues: ['taal', 'met lidwoord'] })).toMatchObject({
      text: 'Chinees',
      cue: 'taal, met lidwoord',
    })
    expect(promptText({ kind: 'translate', from: 'nl', text: 'een Chinees', cues: ['persoon'], form: 'm' })).toMatchObject({
      cue: 'persoon, mannelijk',
    })
    expect(promptText({ kind: 'translate', from: 'nl', text: 'een komedie', cues: [] })).toMatchObject({ cue: null })
  })

  it('builds a conjugation instruction with tense, subject and negation', () => {
    expect(
      promptText({
        kind: 'conjugate',
        subject: { pronoun: 'je', gender: 'f' },
        verbLabel: 'se lever',
        verbNl: 'opstaan',
        tense: 'passe-compose',
        negation: 'pas',
      }),
    ).toEqual({
      kind: 'conjugate',
      instruction: 'Vervoeg',
      verb: 'se lever',
      verbNl: 'opstaan',
      tense: 'passé composé',
      subject: 'je (meisje)',
      negation: 'ontkennend met ne ... pas',
      answerForm: 'Met het onderwerp erbij.',
    })
    expect(
      promptText({ kind: 'conjugate', subject: { pronoun: 'il' }, verbLabel: 'aller', verbNl: 'gaan', tense: 'futur-proche', negation: null }),
    ).toMatchObject({ tense: 'futur proche', subject: 'il', negation: null })
  })

  it('fills the gap once answered and keeps the Dutch sentence', () => {
    const gap = { kind: 'gap', before: 'Je vais ', after: 'Belgique.', nl: 'Ik ga naar België.' } as const
    expect(promptText(gap)).toEqual({
      kind: 'gap',
      instruction: 'Vul de zin aan',
      parts: { before: 'Je vais ', answer: null, after: ' Belgique.' },
      nl: 'Ik ga naar België.',
    })
    expect(promptText(gap, 'en')).toMatchObject({ parts: { answer: 'en' } })
  })

  it('shows the Dutch for typing while the answer is typed', () => {
    const gap = { kind: 'gap', before: 'Il neige. Je porte ', after: '.', nl: 'Het sneeuwt. Wat draag je?', nlTyped: 'Het sneeuwt. Ik draag een muts.' } as const
    expect(promptText(gap)).toMatchObject({ nl: 'Het sneeuwt. Wat draag je?' })
    expect(promptText(gap, null, true)).toMatchObject({ nl: 'Het sneeuwt. Ik draag een muts.' })
    expect(promptText({ kind: 'gap', before: 'Je vais ', after: 'Belgique.', nl: 'Ik ga naar België.' }, null, true)).toMatchObject({
      nl: 'Ik ga naar België.',
    })
  })

  it('shows a question as it is', () => {
    expect(promptText({ kind: 'question', text: 'Welk hulpwerkwoord hoort bij aller?' })).toEqual({
      kind: 'question',
      text: 'Welk hulpwerkwoord hoort bij aller?',
    })
  })

  it('asks for the answer to a French question, with its situation and Dutch meaning', () => {
    const reply = { kind: 'reply', text: 'Et toi ?', nl: 'En jij?', situation: 'Over de personages praten' } as const
    expect(promptText(reply)).toEqual({
      kind: 'reply',
      instruction: 'Wat antwoord je?',
      situation: 'Over de personages praten',
      text: 'Et toi ?',
      nl: 'En jij?',
    })
  })

  it('shows a reading question under its text', () => {
    const passage: ReadingPassage = { id: 'affiche', kind: 'poster', title: 'Le chat', sections: [{ paragraphs: ['Un chat.'] }] }
    expect(promptText({ kind: 'reading', text: passage, question: 'Welk dier?', answerLang: 'nl' })).toEqual({
      kind: 'reading',
      instruction: 'Lees de tekst en beantwoord de vraag.',
      passage,
      question: 'Welk dier?',
    })
  })
})
