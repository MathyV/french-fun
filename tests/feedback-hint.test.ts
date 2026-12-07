// The first tip: rule cards worded neutrally, and the general fallback. Hand-built items and cards, and a sweep over
// every item of the real proefwerk-1 content.
import { describe, expect, it } from 'vitest'
import { normalise, stripAccents } from '../src/core/checker/index.ts'
import type { Rule } from '../src/core/content/schema.ts'
import { validateContentTree } from '../src/core/content/validate.ts'
import { hintExplanation, tipGivesAway, TRUE_FALSE_HINT } from '../src/core/feedback/index.ts'
import { mulberry32, prepareExercise } from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import { answerRest } from '../src/core/session/index.ts'
import { leverItem, vocabItem } from './support/session-items.ts'

function card(id: string, title: string, summary: string, examples: string[]): Rule {
  return { id, title, summary, examples: examples.map((fr) => ({ fr, nl: 'vertaling' })) }
}

function cards(...list: Rule[]): ReadonlyMap<string, Rule> {
  return new Map(list.map((rule) => [rule.id, rule]))
}

const allemagne: Item = {
  ...vocabItem('allemagne', 'en', 'Duitsland', ['choice', 'type']),
  key: 'prep:allemagne:to',
  prompt: { kind: 'gap', before: 'Je vais ', after: 'Allemagne.' },
  rules: ['country-gender-e', 'prep-en-feminine'],
  distractors: [{ text: 'au', rules: ['country-gender-e'] }],
  derivation: [
    { rule: 'country-gender-e', part: 'place', input: 'Allemagne', output: 'f', applied: true, because: 'vocab-data', flipped: false, facts: {} },
    { rule: 'prep-en-feminine', part: 'preposition', input: 'Allemagne', output: 'en', applied: true, because: 'feminine', flipped: false, facts: {} },
  ],
}

describe('hintExplanation', () => {
  it('leaves out the card of the rule that yields the answer, and examples about the place asked', () => {
    const rules = cards(
      card('country-gender-e', 'Is een land mannelijk of vrouwelijk?', 'Eindigt het land op -e, dan is het vrouwelijk.', ['la Norvège', "l'Allemagne"]),
      card('prep-en-feminine', 'en voor een vrouwelijk land', 'Ga je naar een vrouwelijk land, dan gebruik je en.', ['Je vais en Suisse.']),
    )
    expect(hintExplanation(allemagne, rules)).toEqual({
      cards: [
        {
          ruleId: 'country-gender-e',
          title: 'Is een land mannelijk of vrouwelijk?',
          summary: 'Eindigt het land op -e, dan is het vrouwelijk.',
          examples: [{ fr: 'la Norvège', nl: 'vertaling' }],
        },
      ],
      general: [],
    })
  })

  it('drops the summary sentences and examples that contain the answer, an option or a form of the verb', () => {
    const item: Item = { ...leverItem(), prompt: { kind: 'conjugate', subject: { pronoun: 'je' }, verbLabel: 'se lever', verbNl: 'opstaan', tense: 'present', negation: null } }
    const rules = cards(
      card('stem-acheter', 'Type acheter: e wordt è', 'Bij werkwoorden zoals lever krijgt de e een accent. Bij nous en vous blijft de e.', ['Tu te lèves tôt.', 'Il achète du pain.']),
      card('person-form', 'Elke persoon heeft zijn eigen vorm', 'Het werkwoord past zich aan bij het onderwerp.', ['Je me lève.', 'Tu te lèves.']),
    )
    const { cards: shown } = hintExplanation(item, rules)
    expect(shown.map((c) => [c.summary, c.examples.map((e) => e.fr)])).toEqual([
      ['Bij nous en vous blijft de e.', ['Il achète du pain.']],
      ['Het werkwoord past zich aan bij het onderwerp.', []],
    ])
  })

  it('keeps the French markup of a summary whole: a French part with a full stop stays in its sentence', () => {
    const item: Item = { ...leverItem(), prompt: { kind: 'conjugate', subject: { pronoun: 'je' }, verbLabel: 'se lever', verbNl: 'opstaan', tense: 'present', negation: null } }
    const summary = 'Zo zeg je het: *Il achète. Elle achète.* Bij *nous* blijft de e. Bij *lever* krijgt de e een accent.'
    const rules = cards(card('stem-acheter', 'Type *acheter*', summary, ['Il achète du pain.']))
    expect(hintExplanation(item, rules).cards.map((c) => [c.title, c.summary])).toEqual([
      ['Type *acheter*', 'Zo zeg je het: *Il achète. Elle achète.* Bij *nous* blijft de e.'],
    ])
  })

  it('leaves out a card whose title names the answer or whose every sentence gives it away', () => {
    const item: Item = { ...vocabItem('maroc', 'mannelijk', 'Is le Maroc mannelijk of vrouwelijk?', ['type']), key: 'theory:maroc', prompt: { kind: 'question', text: 'Is le Maroc mannelijk of vrouwelijk?' }, rules: ['country-gender-e'], distractors: [] }
    const rules = cards(card('country-gender-e', 'Is een land mannelijk of vrouwelijk?', 'Zo kies je.', ['la Norvège']))
    expect(hintExplanation(item, rules)).toEqual({ cards: [], general: ['Het antwoord is één woord van 9 letters.'] })
    const summaryOnly = cards(card('country-gender-e', 'Het geslacht van een land', 'Anders is het mannelijk.', ['la Norvège']))
    expect(hintExplanation(item, summaryOnly).cards).toEqual([])
  })

  it('does not read the Dutch words en and de in a summary as the answer', () => {
    const item: Item = { ...allemagne, derivation: [], rules: ['country-gender-e'] }
    const rules = cards(card('country-gender-e', 'Het geslacht', 'Kijk naar de laatste letter en beslis.', ['la Norvège']))
    expect(hintExplanation(item, rules).cards).toHaveLength(1)
  })

  it('reads the French word en, marked in a summary, as the answer', () => {
    const item: Item = { ...allemagne, derivation: [], rules: ['country-gender-e'] }
    const rules = cards(card('country-gender-e', 'Het geslacht', 'Kijk naar de laatste letter en beslis. Dan kies je *en*.', ['la Norvège']))
    expect(hintExplanation(item, rules).cards[0]?.summary).toBe('Kijk naar de laatste letter en beslis.')
  })

  it("shows the item's own tip instead of any card", () => {
    const rules = cards(card('country-gender-e', 'Het geslacht van een land', 'Kijk naar de laatste letter.', ['la Norvège']))
    const item: Item = { ...allemagne, derivation: [], rules: ['country-gender-e'], tip: 'Kijk goed naar de zin.' }
    expect(hintExplanation(item, rules)).toEqual({ cards: [], general: ['Kijk goed naar de zin.'] })
  })

  it('falls back to the number of words and letters, or for true/false to a neutral sentence', () => {
    const bonnet = { ...vocabItem('bonnet', 'un bonnet', 'muts'), rules: [] }
    expect(hintExplanation(bonnet, cards()).general).toEqual(['Het antwoord bestaat uit 2 woorden, van 2 en 6 letters.'])
    const question: Item = { ...bonnet, check: { expected: 'niet waar' }, fixedOptions: ['waar', 'niet waar'] }
    expect(hintExplanation(question, cards()).general).toEqual([TRUE_FALSE_HINT])
    expect(hintExplanation({ ...bonnet, check: { expected: "j'ai" }, answerPrefix: undefined }, cards()).general).toEqual([
      'Het antwoord is één woord van 3 letters.',
    ])
  })
})

describe('tipGivesAway', () => {
  it('finds the answer as whole words, without accents and case', () => {
    expect(tipGivesAway('Denk aan ETRE.', ['être'], [])).toBe(true)
    expect(tipGivesAway('Denk aan het hulpwerkwoord.', ['être'], [])).toBe(false)
    expect(tipGivesAway('Kijk naar à + le.', ['à + le'], ['à + la'])).toBe(true)
  })

  it('lets a tip name the answer together with every other option', () => {
    expect(tipGivesAway('Avoir of être?', ['être'], ['avoir'])).toBe(false)
    expect(tipGivesAway('Vrouwelijk of meervoud?', ['vrouwelijk'], ['mannelijk', 'meervoud'])).toBe(true)
  })

  it('does not read the Dutch words en and de as the answer', () => {
    expect(tipGivesAway('Kijk naar de letter en beslis.', ['en'], [])).toBe(false)
    expect(tipGivesAway('Kijk naar de letter.', ['de'], [])).toBe(false)
  })

  it('reads the French words en and de, marked in the tip, as the answer', () => {
    expect(tipGivesAway('Je gebruikt *en*, zoals bij een vrouwelijk land.', ['en'], [])).toBe(true)
    expect(tipGivesAway('Kies je *de* of *du*?', ['de'], ['du'])).toBe(false)
    expect(tipGivesAway('Kies je *de* of het andere?', ['de'], ['du'])).toBe(true)
  })
})

const PREFIX = '../content/'
const content = validateContentTree(
  new Map(
    Object.entries(import.meta.glob<string>('../content/**/*.json', { query: '?raw', import: 'default', eager: true })).map(
      ([path, text]) => [path.slice(PREFIX.length), text],
    ),
  ),
).proefwerken.find((candidate) => candidate.entry.schoolyear === '2026-2027' && candidate.entry.id === 'proefwerk-1')

describe('hintExplanation on the real content', () => {
  it('gives every item a tip, and no shown example contains the whole answer', () => {
    if (content === undefined) throw new Error('content/2026-2027/proefwerk-1 is missing')
    const rules = new Map(content.rules.map((rule) => [rule.id, rule]))
    const fold = (text: string) => ` ${stripAccents(normalise(text)).toLowerCase().replace(/[^\p{L}']+/gu, ' ')} `
    let items = 0
    for (const exercise of content.exercises) {
      const prepared = prepareExercise(content, exercise)
      for (const seed of prepared.seeds) {
        const item = prepared.build(seed.key, mulberry32(1))
        const hint = hintExplanation(item, rules)
        expect(hint.cards.length + hint.general.length, item.key).toBeGreaterThan(0)
        const answer = fold(answerRest(item))
        for (const shown of hint.cards) for (const example of shown.examples) expect(fold(example.fr), item.key).not.toContain(answer)
        items++
      }
    }
    expect(items).toBeGreaterThan(100)
  })
})
