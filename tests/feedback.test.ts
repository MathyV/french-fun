import { describe, expect, it } from 'vitest'
import type { Rule } from '../src/core/content/schema.ts'
import {
  ACCENT_AND_CASE_NOTE,
  ACCENT_NOTE,
  ARTICLE_AND_ACCENT_AND_CASE_NOTE,
  ARTICLE_AND_ACCENT_NOTE,
  ARTICLE_AND_CASE_NOTE,
  ARTICLE_NOTE,
  buildFeedback,
  CASE_NOTE,
  TYPO_NOTE,
  wordDiff,
} from '../src/core/feedback/index.ts'
import { mulberry32, prepareExercise } from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import { answer, buildRound } from '../src/core/session/index.ts'
import type { AnswerOutcome, Response, Round } from '../src/core/session/index.ts'
import { ALL_PROEFWERKEN } from './support/real-content.ts'
import { EMPTY_PROGRESS, leverItem, prepared, seedsOf, vocabItem } from './support/session-items.ts'

function card(id: string, title: string, summary: string): Rule {
  return { id, title, summary, examples: [{ fr: 'exemple', nl: 'voorbeeld' }] }
}

const CARDS: ReadonlyMap<string, Rule> = new Map(
  [
    card('stem-acheter', 'Werkwoorden als acheter', 'Bij acheter wordt e een è in je, tu, il en ils.'),
    card('person-form', 'De juiste persoon', 'Elke persoon heeft een eigen vorm van het werkwoord.'),
    card('elision-reflexive', 'Me wordt m’', 'Voor een klinker wordt me m’.'),
    card('noun-gender', 'Mannelijk of vrouwelijk', 'Leer elk woord met zijn lidwoord.'),
    card('article-required', 'Frans houdt van lidwoorden', 'Het Frans zet bijna altijd een lidwoord.'),
  ].map((rule) => [rule.id, rule]),
)

function outcomeOf(item: Item, response: Response, interactions: Item['interactions'] = item.interactions): AnswerOutcome {
  const p = prepared([item], interactions)
  const round: Round = buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(2))
  return answer(round, response, 10).outcomes[0]
}

function typed(item: Item, text: string): AnswerOutcome {
  return outcomeOf(item, { kind: 'text', text }, ['type'])
}

describe('buildFeedback: typed answers', () => {
  const lever = leverItem()

  it('goed: no marks, the derivation steps with a card and no rule cards', () => {
    const feedback = buildFeedback(lever, typed(lever, 'Je me lève'), CARDS)
    expect(feedback).toMatchObject({
      verdict: 'goed',
      given: 'je me lève',
      correct: 'je me lève',
      highlight: { given: [{ text: 'je me lève', mark: false }], correct: [{ text: 'je me lève', mark: false }] },
      explanation: [],
      steps: [
        { ruleId: 'stem-acheter', title: 'Werkwoorden als acheter', from: 'lev', to: 'lèv' },
        { ruleId: 'elision-reflexive', title: 'Me wordt m’', from: 'me', to: 'me' },
      ],
    })
    expect(feedback.cards).toEqual([])
    expect(feedback.note).toBeUndefined()
  })

  it('bijna for an accent error: the accent marked, the accent note and the accent rule explained', () => {
    const feedback = buildFeedback(lever, typed(lever, 'je me leve'), CARDS)
    expect(feedback.verdict).toBe('bijna')
    expect(feedback.note).toBe(ACCENT_NOTE)
    expect(feedback.highlight).toEqual({
      given: [
        { text: 'je me l', mark: false },
        { text: 'e', mark: true },
        { text: 've', mark: false },
      ],
      correct: [
        { text: 'je me l', mark: false },
        { text: 'è', mark: true },
        { text: 've', mark: false },
      ],
    })
    expect(feedback.explanation).toEqual(['*se lever* is van het type *acheter*: bij *je* wordt de *e* een *è*, dus *lève*.'])
    expect(feedback.cards[0].id).toBe('stem-acheter')
  })

  it('fout for a person-form diagnosis names the person whose form it is', () => {
    const feedback = buildFeedback(lever, typed(lever, 'je me lèves'), CARDS)
    expect(feedback.verdict).toBe('fout')
    expect(feedback.explanation).toEqual(['Jij schreef de vorm van *tu*.', 'Bij *je* hoort *lève*.'])
    expect(feedback.highlight).toEqual({
      given: [
        { text: 'je me ', mark: false },
        { text: 'lèves', mark: true },
      ],
      correct: [
        { text: 'je me ', mark: false },
        { text: 'lève', mark: true },
      ],
    })
    expect(feedback.note).toBeUndefined()
  })

  it('bijna for a typo, with the spelling note', () => {
    const echarpe = vocabItem('echarpe', 'une écharpe', 'sjaal', ['type'])
    const feedback = buildFeedback(echarpe, typed(echarpe, 'une écharpr'), CARDS)
    expect(feedback).toMatchObject({ verdict: 'bijna', note: TYPO_NOTE, explanation: [] })
    expect(feedback.highlight.given).toEqual([
      { text: 'une ', mark: false },
      { text: 'écharpr', mark: true },
    ])
  })

  it('fout for a wrong answer still shows how the answer is derived', () => {
    const feedback = buildFeedback(lever, typed(lever, 'il dort'), CARDS)
    expect(feedback.verdict).toBe('fout')
    expect(feedback.explanation).toEqual([])
    expect(feedback.steps).toHaveLength(2)
    expect(feedback.highlight.given).toEqual([{ text: 'il dort', mark: true }])
  })

  it('a missing article is bijna, diagnosed as article-required, with a note that names accent and case errors in the bare word too', () => {
    const item: Item = {
      ...vocabItem('echarpe', 'une écharpe', 'sjaal', ['type']),
      withoutArticle: ['écharpe'],
      why: 'Een sjaal is une écharpe.',
    }
    const exact = buildFeedback(item, typed(item, 'écharpe'), CARDS)
    // Without the article step in its derivation, the item gets the card's summary.
    expect(exact).toMatchObject({
      verdict: 'bijna',
      note: ARTICLE_NOTE,
      explanation: ['Het Frans zet bijna altijd een lidwoord.', 'Een sjaal is une écharpe.'],
    })
    expect(exact.cards.map((c) => c.id)).toEqual(['article-required'])
    expect(buildFeedback(item, typed(item, 'echarpe'), CARDS).note).toBe(ARTICLE_AND_ACCENT_NOTE)
    const name: Item = { ...vocabItem('nord', 'la gare du Nord', 'noordstation', ['type']), withoutArticle: ['écart Nord'] }
    expect(buildFeedback(name, typed(name, 'écart nord'), CARDS).note).toBe(ARTICLE_AND_CASE_NOTE)
    expect(buildFeedback(name, typed(name, 'ecart nord'), CARDS).note).toBe(ARTICLE_AND_ACCENT_AND_CASE_NOTE)
  })

  it('shows the matched alternative as written in the content', () => {
    const item: Item = { ...vocabItem('foulard', 'une écharpe', 'sjaal', ['type']), check: { expected: 'une écharpe', alternatives: ['un foulard'] } }
    expect(buildFeedback(item, typed(item, 'Un foulard'), CARDS)).toMatchObject({ verdict: 'goed', correct: 'un foulard' })
  })

  it('throws when a diagnosed rule has no rule card (D7)', () => {
    const cards = new Map(CARDS)
    cards.delete('person-form')
    expect(() => buildFeedback(lever, typed(lever, 'je me lèves'), cards)).toThrow(/"person-form".*no rule card/)
  })

  it('throws when the outcome belongs to another item', () => {
    expect(() => buildFeedback(vocabItem('a', 'un a', 'a'), typed(lever, 'je me lève'), CARDS)).toThrow(/outcome of/)
  })
})

describe('buildFeedback: choice and match', () => {
  const bonnet = vocabItem('bonnet', 'un bonnet', 'muts')
  const pickText = (text: string): AnswerOutcome => {
    const p = prepared([bonnet], ['choice'])
    const round = buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(2))
    const step = round.steps[0]
    if (step.kind !== 'single') throw new Error('expected single')
    const index = step.options?.findIndex((option) => option.text === text) ?? -1
    return answer(round, { kind: 'option', index }, 10).outcomes[0]
  }

  it('fout for a diagnosed distractor explains its rule', () => {
    const feedback = buildFeedback(bonnet, pickText('x-un bonnet'), CARDS)
    expect(feedback).toMatchObject({ verdict: 'fout', given: 'x-un bonnet', correct: 'un bonnet', explanation: ['Leer elk woord met zijn lidwoord.'] })
    expect(feedback.highlight.given).toEqual([
      { text: 'x-un', mark: true },
      { text: ' bonnet', mark: false },
    ])
  })

  it('fout for an unrelated distractor shows its meaning', () => {
    expect(buildFeedback(bonnet, pickText('y-un bonnet'), CARDS).explanation).toEqual(['*y-un bonnet* = iets anders dan muts.'])
  })

  it('does not add a full stop to the meaning of a sentence that has its own', () => {
    const item: Item = {
      ...bonnet,
      distractors: [{ text: 'Je viens de France.', rules: [], gloss: { fr: 'Je viens de France.', nl: 'Ik kom uit Frankrijk.' } }],
    }
    const p = prepared([item], ['choice'])
    const round = buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(2))
    const step = round.steps[0]
    if (step.kind !== 'single') throw new Error('expected single')
    const index = step.options?.findIndex((option) => option.text === 'Je viens de France.') ?? -1
    const outcome = answer(round, { kind: 'option', index }, 10).outcomes[0]
    expect(buildFeedback(item, outcome, CARDS).explanation).toEqual(['*Je viens de France.* = Ik kom uit Frankrijk.'])
  })

  it('adds the item explanation (theory why)', () => {
    const item: Item = { ...bonnet, why: 'Een muts draag je op je hoofd.' }
    expect(buildFeedback(item, pickText('un bonnet'), CARDS)).toMatchObject({ verdict: 'goed', explanation: ['Een muts draag je op je hoofd.'] })
  })

  it('compares a wrong pair with the right side of the item', () => {
    const outcome: AnswerOutcome = { itemKey: bonnet.key, interaction: 'match', given: 'un gant', kind: 'wrong', xp: 0, diagnosedRules: [], firstAttempt: true, hints: 0, bonus: 0, combo: 1 }
    expect(buildFeedback(bonnet, outcome, CARDS)).toMatchObject({ verdict: 'fout', given: 'un gant', correct: 'un bonnet' })
  })
})

describe('wordDiff', () => {
  it('treats an elided word as a word of its own and ignores case', () => {
    expect(wordDiff("J'ai mangé", 'je ai mangé')).toEqual([
      { text: "J'", mark: true },
      { text: 'ai mangé', mark: false },
    ])
  })

  it('joins neighbouring marked words with the space between them', () => {
    expect(wordDiff('ne pas se lever', 'se lever')).toEqual([
      { text: 'ne pas', mark: true },
      { text: ' se lever', mark: false },
    ])
  })
})

describe('buildFeedback: the note of an accent outcome names what differs', () => {
  const belge = vocabItem('belge', 'un Belge', 'een Belg', ['type'])
  const note = (text: string) => {
    const outcome = outcomeOf(belge, { kind: 'text', text }, ['type'])
    expect(outcome.kind).toBe('accent')
    return buildFeedback(belge, outcome, CARDS).note
  }

  it('names the capital when only a capital is wrong', () => {
    expect(note('un belge')).toBe(CASE_NOTE)
    expect(CASE_NOTE).toBe('Op het proefwerk telt dit als fout. Let op de hoofdletter!')
  })

  it('names the accents when only accents are wrong', () => {
    const lever = leverItem()
    expect(buildFeedback(lever, typed(lever, 'je me leve'), CARDS).note).toBe(ACCENT_NOTE)
  })

  it('names both when accents and capitals are wrong', () => {
    expect(note('un bélge')).toBe(ACCENT_AND_CASE_NOTE)
  })
})

describe('buildFeedback: the rule applied to the item', () => {
  const content = ALL_PROEFWERKEN.find((p) => p.entry.id === 'proefwerk-1')
  if (content === undefined) throw new Error('proefwerk-1 is missing')
  const exercise = content.exercises.find((e) => e.id === 'voorzetsels')
  if (exercise === undefined) throw new Error('exercise voorzetsels is missing')
  const preparedExercise = prepareExercise(content, exercise)
  const rules = new Map(content.rules.map((rule) => [rule.id, rule]))

  function placeItem(place: string, direction: 'to' | 'from'): Item {
    const seed = preparedExercise.seeds.find((s) => s.key.includes(`:${place}:`) && s.key.includes(`:${direction}`))
    if (seed === undefined) throw new Error(`no seed for ${place} ${direction}`)
    return preparedExercise.build(seed.key, mulberry32(1))
  }

  it('Royaume-Uni with en: the -e rule applied to Royaume-Uni instead of the card summary, the card behind Meer uitleg', () => {
    const item = placeItem('royaume-uni', 'to')
    const feedback = buildFeedback(item, typed(item, 'en'), rules)
    expect(feedback.verdict).toBe('fout')
    expect(feedback.explanation[0]).toBe('*Royaume-Uni* eindigt niet op *-e*, dus het is mannelijk: *au Royaume-Uni*.')
    expect(feedback.explanation).not.toContain(rules.get('country-gender-e')?.summary)
    expect(feedback.cards.map((card) => card.id)).toEqual(['country-gender-e'])
  })

  const vocabExercises = content.exercises.filter((e) => e.generator === 'vocab').map((e) => prepareExercise(content, e))

  function vocabItemOf(key: string): Item {
    for (const p of vocabExercises) {
      if (p.seeds.some((seed) => seed.key === key)) return p.build(key, mulberry32(1))
    }
    throw new Error(`no vocab item ${key}`)
  }

  it('a country without its article: why French needs one where Dutch has none', () => {
    const item = vocabItemOf('vocab:belgique:nl-fr')
    const feedback = buildFeedback(item, typed(item, 'Belgique'), rules)
    expect(feedback).toMatchObject({ verdict: 'bijna', note: ARTICLE_NOTE })
    expect(feedback.explanation).toEqual([
      '*Belgique* krijgt in het Frans een lidwoord, ook al zegt het Nederlands gewoon België: *la Belgique*.',
    ])
    expect(feedback.cards.map((c) => c.id)).toEqual(['article-required'])
  })

  it('les for a Dutch plural without article: wrong, with why des', () => {
    const item = vocabItemOf('vocab:gant:nl-fr:pl')
    const feedback = buildFeedback(item, typed(item, 'les gants'), rules)
    expect(feedback.verdict).toBe('fout')
    expect(feedback.explanation).toEqual([
      'Het Nederlands zegt gewoon handschoenen, zonder lidwoord, en dan wordt het in het Frans *des gants*. *les gants* betekent de handschoenen.',
    ])
    expect(feedback.cards.map((c) => c.id)).toEqual(['plural-des-les'])
  })

  it('des for a plural shown with de: wrong, with why les', () => {
    const item = vocabItemOf('vocab:previsions:nl-fr')
    expect(item.prompt).toMatchObject({ text: 'de weersvoorspellingen' })
    const feedback = buildFeedback(item, typed(item, 'des prévisions'), rules)
    expect(feedback.verdict).toBe('fout')
    expect(feedback.explanation).toEqual([
      'Het Nederlands zet er een lidwoord voor, en dan wordt het in het Frans *les prévisions*. *des prévisions* gebruik je als het Nederlands geen lidwoord heeft.',
    ])
  })

  it('names the engine codes of place steps in Dutch', () => {
    const item = placeItem('royaume-uni', 'to')
    const steps = buildFeedback(item, typed(item, 'en'), rules).steps.map(({ from, to }) => `${from} → ${to}`)
    expect(steps).toEqual(['Royaume-Uni → land', 'Royaume-Uni → mannelijk', 'mannelijk → mannelijk', 'Royaume-Uni → au'])
  })

  it('Mexique with en: the exception applied to Mexique', () => {
    const item = placeItem('mexique', 'to')
    const feedback = buildFeedback(item, typed(item, 'en'), rules)
    expect(feedback.explanation[0]).toBe('*Mexique* eindigt op *-e*, maar is een uitzondering: *le Mexique*, dus *au Mexique*.')
  })
})
