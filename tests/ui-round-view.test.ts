import { describe, expect, it } from 'vitest'
import { verdictPhrase } from '../src/ui/feedback/messages.ts'
import type { Rule } from '../src/core/content/schema.ts'
import { mulberry32 } from '../src/core/generators/index.ts'
import type { Item, ReadingPassage } from '../src/core/generators/index.ts'
import { currentStep } from '../src/core/session/index.ts'
import {
  answerLang,
  listenText,
  matchResponse,
  matchScore,
  playAnswer,
  playHint,
  playListening,
  playNext,
  playRetype,
  questCatalogue,
  questContext,
  roundProgress,
  roundSize,
  rulesById,
  sortResponse,
  sortRuleCards,
  sortScore,
  startPlay,
  startRound,
  stepAnnouncement,
  stepView,
  stepXp,
  type Play,
} from '../src/ui/round-view.ts'
import { EMPTY_PROGRESS, exercise, GENDER_GROUPS, genderItem, leverItem, prepared, progressWith, vocabItem } from './support/session-items.ts'

const RULES = rulesById(
  ['noun-gender', 'stem-acheter', 'person-form', 'elision-reflexive'].map(
    (id): Rule => ({ id, title: `Regel ${id}`, summary: `Uitleg ${id}.`, examples: [{ fr: 'exemple', nl: 'voorbeeld' }] }),
  ),
)
const TODAY = '2026-12-06'
const words = ['bonnet', 'gant', 'echarpe', 'pull', 'jupe'].map((id, i) => vocabItem(id, `un ${id}`, `woord ${i}`))

function play(items: readonly Item[], interactions: Parameters<typeof prepared>[1], topic: string | null = null): Play {
  return startPlay(startRound({ prepared: prepared(items, interactions), progress: EMPTY_PROGRESS, today: TODAY, rng: mulberry32(4), topic, onlyTyping: false }))
}

function correctOption(p: Play): number {
  const view = stepView(p)
  if (view.kind !== 'single') throw new Error('expected a single step')
  const step = currentStep(p.round)
  if (step.kind !== 'single' || step.options === undefined) throw new Error('expected options')
  return step.options.findIndex((option) => option.correct)
}

describe('roundSize and rulesById', () => {
  it('reads itemsPerRound from the config, 10 by default', () => {
    expect(roundSize(exercise(['choice']))).toBe(10)
    expect(roundSize({ ...exercise(['choice']), config: { itemsPerRound: 6 } })).toBe(6)
  })

  it('maps rule cards by id', () => {
    expect(RULES.get('noun-gender')?.title).toBe('Regel noun-gender')
  })
})

describe('startRound', () => {
  it('selects at most itemsPerRound seeds and builds the round', () => {
    const round = startRound({ prepared: prepared(words, ['choice']), progress: EMPTY_PROGRESS, today: TODAY, rng: mulberry32(1), topic: null, onlyTyping: false })
    expect(round.steps).toHaveLength(5)
    expect(round.phase).toBe('ask')
  })

  it('filters on the topic; no fitting seed gives a round without steps', () => {
    const round = startRound({ prepared: prepared(words, ['choice']), progress: EMPTY_PROGRESS, today: TODAY, rng: mulberry32(1), topic: 'landen', onlyTyping: false })
    expect(round.steps).toHaveLength(0)
    expect(round.phase).toBe('done')
  })

  it('types every item that can be typed with "Alleen typen"', () => {
    const round = startRound({ prepared: prepared(words, ['choice', 'type']), progress: EMPTY_PROGRESS, today: TODAY, rng: mulberry32(1), topic: null, onlyTyping: true })
    expect(round.steps.map((step) => (step.kind === 'single' ? step.interaction : step.kind))).toEqual(Array(5).fill('type'))
  })
})

describe('stepView and the play functions', () => {
  it('shows French options of a Dutch to French choice, then colours them after the answer', () => {
    let p = play(words.slice(0, 1), ['choice'])
    const view = stepView(p)
    expect(view).toMatchObject({ kind: 'single', interaction: 'choice', answered: false, selected: undefined, correctIndex: undefined, filled: null })
    expect(stepAnnouncement(p)).toBe('')
    if (view.kind !== 'single') throw new Error('single')
    expect(view.options.every((option) => option.lang === 'fr')).toBe(true)

    const index = correctOption(p)
    const result = playAnswer(p, { kind: 'option', index }, 10, RULES)
    p = result.play
    expect(result.records).toEqual([{ itemKey: 'vocab:bonnet', outcome: 'exact', xp: 10, rules: ['noun-gender'], brokenRules: [] }])
    expect(stepView(p)).toMatchObject({ answered: true, selected: index, correctIndex: index, filled: null })
    expect(p.feedback?.verdict).toBe('goed')
    expect(stepAnnouncement(p)).toBe(verdictPhrase('goed', 0))
    expect(stepXp(p)).toBe(10)
    expect(roundProgress(p.round)).toEqual({ current: 1, total: 1, done: 1 })

    p = playNext(p)
    expect(p.round.phase).toBe('done')
    expect(stepAnnouncement(p)).toBe('')
    expect(p.feedback).toBeNull()
  })

  it("fills the gap with the student's answer: struck through next to the correct one when wrong", () => {
    const gap: Item = { ...vocabItem('uk', 'au', 'naar'), prompt: { kind: 'gap', before: 'Je vais ', after: 'Royaume-Uni.' } }
    let p = play([gap], ['type'])
    expect(stepView(p)).toMatchObject({ filled: null })
    p = playAnswer(p, { kind: 'text', text: 'en' }, 10, RULES).play
    expect(stepView(p)).toMatchObject({
      filled: { kind: 'wrong', given: [{ text: 'en', mark: true }], correct: [{ text: 'au', mark: true }] },
    })

    p = play([gap], ['type'])
    p = playAnswer(p, { kind: 'text', text: 'au' }, 10, RULES).play
    expect(stepView(p)).toMatchObject({ filled: { kind: 'right', text: 'au' } })

    p = play([gap], ['choice'])
    const index = correctOption(p) === 0 ? 1 : 0
    const view = stepView(p)
    if (view.kind !== 'single') throw new Error('single')
    const chosen = view.options[index]?.text
    p = playAnswer(p, { kind: 'option', index }, 10, RULES).play
    expect(stepView(p)).toMatchObject({ filled: { kind: 'wrong', given: [{ text: chosen, mark: true }], correct: [{ text: 'au' }] } })
  })

  it('handles retype: a rejected text marks the play, the correct one goes to feedback', () => {
    const lever = leverItem()
    let p = play([{ ...lever, check: { expected: 'je me lève' } }], ['type'])
    expect(stepView(p)).toMatchObject({ kind: 'single', interaction: 'type', options: [] })
    p = playAnswer(p, { kind: 'text', text: 'je me leve' }, 10, RULES).play
    expect(p.round.phase).toBe('retype')
    expect(p.feedback?.verdict).toBe('bijna')
    expect(stepXp(p)).toBe(8)
    p = playRetype(p, 'je me leve')
    expect(p).toMatchObject({ retypeRejected: true, round: { phase: 'retype' } })
    p = playRetype(p, 'je me lève')
    expect(p).toMatchObject({ retypeRejected: false, round: { phase: 'feedback' } })
  })

  it('buys both tips of a typed step: the explanation, then the start of the answer', () => {
    let p = play([leverItem()], ['type'])
    expect(stepView(p)).toMatchObject({ hints: 0, masked: null, removed: [] })
    const first = playHint(p, 10, RULES)
    expect(first.cost).toBe(8)
    p = first.play
    expect(p.explanation?.cards.map((card) => card.ruleId)).toEqual(['stem-acheter', 'person-form'])
    expect(stepView(p)).toMatchObject({ hints: 1, masked: null })
    const second = playHint(p, 10, RULES)
    expect(second.cost).toBe(7)
    p = second.play
    expect(stepView(p)).toMatchObject({ hints: 2, masked: 'j_ m_ lè__' })
    expect(p.explanation).not.toBeNull()
    const result = playAnswer(p, { kind: 'text', text: 'je me lève' }, 10, RULES)
    expect(result.records[0]).toMatchObject({ outcome: 'exact', xp: 0, hints: 2 })
    expect(playNext(result.play).explanation).toBeNull()
  })

  it('strikes out options with the second tip of a choice step', () => {
    let p = play(words.slice(0, 1), ['choice'])
    p = playHint(playHint(p, 10, RULES).play, 10, RULES).play
    const view = stepView(p)
    if (view.kind !== 'single') throw new Error('single')
    expect(view.removed).toHaveLength(2)
    expect(view.removed).not.toContain(correctOption(p))
  })

  it('shows the answer prefix and judges the whole answer, also when retyped', () => {
    const lever = leverItem()
    let p = play([{ ...lever, check: { expected: 'je me lève' }, answerPrefix: 'je' }], ['type'])
    expect(stepView(p)).toMatchObject({ kind: 'single', interaction: 'type', answerPrefix: 'je' })
    p = playAnswer(p, { kind: 'text', text: 'me leve' }, 10, RULES).play
    expect(p.round.outcomes[0].given).toBe('je me leve')
    expect(p.feedback).toMatchObject({ verdict: 'bijna', correct: 'je me lève' })
    expect(stepView(p)).toMatchObject({ answerPrefix: 'je' })
    p = playRetype(p, 'me lève')
    expect(p).toMatchObject({ retypeRejected: false, round: { phase: 'feedback' } })
  })

  it("carries the item's French for speech", () => {
    const lever = leverItem()
    const p = play([{ ...lever, french: 'je me lève' }], ['type'])
    expect(stepView(p)).toMatchObject({ kind: 'single', french: 'je me lève' })
  })

  it('has no answer prefix for an item without one', () => {
    expect(stepView(play(words.slice(0, 1), ['choice']))).toMatchObject({ answerPrefix: undefined })
  })

  it('checks the pairs of a match step at once and shows each result by left side', () => {
    const p = play(words.slice(0, 4), ['choice', 'match'])
    const view = stepView(p)
    if (view.kind !== 'match') throw new Error('expected a match step')
    expect(view).toMatchObject({ results: null, answered: false, leftLang: undefined, rightLang: 'fr' })
    expect([...view.left].sort()).toEqual(['woord 0', 'woord 1', 'woord 2', 'woord 3'])
    const index = (word: string) => view.left.indexOf(word)

    // The student swaps bonnet and gant and gets the other two right.
    const pairs = [
      { leftIndex: index('woord 0'), right: 'un gant' },
      { leftIndex: index('woord 1'), right: 'un bonnet' },
      { leftIndex: index('woord 2'), right: 'un echarpe' },
      { leftIndex: index('woord 3'), right: 'un pull' },
    ]
    const response = matchResponse(p, pairs)
    expect(response).toEqual({
      kind: 'pairs',
      pairs: pairs.map(({ leftIndex, right }) => ({ itemKey: words.find((w) => w.pair?.left === view.left[leftIndex])?.key, right })),
    })
    const answered = playAnswer(p, response, 10, RULES)
    expect(answered.records).toHaveLength(4)
    const after = answered.play
    expect(after.round.phase).toBe('feedback')
    expect(after.feedback).toBeNull()
    const results = stepView(after)
    if (results.kind !== 'match' || results.results === null) throw new Error('expected match results')
    expect(results.answered).toBe(true)
    expect(results.results[index('woord 0')]).toEqual({ given: 'un gant', correct: 'un bonnet', ok: false })
    expect(results.results[index('woord 3')]).toEqual({ given: 'un pull', correct: 'un pull', ok: true })
    expect(matchScore(after)).toEqual({ correct: 2, pairs: 4 })
    expect(stepAnnouncement(after)).toBe('2 van de 4 paren goed.')
    expect(stepXp(after)).toBe(10)
    expect(roundProgress(after.round).total).toBe(3)
    expect(() => matchResponse(p, [{ leftIndex: 7, right: 'un gant' }])).toThrow(/does not exist/)
  })

  it('checks the cards of a sort step at once and shows each result by card, with the rule cards of the wrong ones', () => {
    const items = [
      genderItem('bonnet', 'un bonnet', 'muts'),
      { ...genderItem('jupe', 'une jupe', 'rok'), why: 'Jupe is vrouwelijk.' },
      genderItem('gant', 'un gant', 'handschoen'),
      genderItem('robe', 'une robe', 'jurk'),
    ]
    const p = play(items, ['choice', 'sort'])
    const view = stepView(p)
    if (view.kind !== 'sort') throw new Error('expected a sort step')
    expect([...view.cards].sort()).toEqual(['bonnet', 'gant', 'jupe', 'robe'])
    expect(view).toMatchObject({ groups: GENDER_GROUPS, results: null, cardLang: 'fr', answered: false })

    // Every card goes to un, so jupe and robe are wrong.
    const placements = view.cards.map((_, card) => ({ card, group: 'm' }))
    const step = currentStep(p.round)
    if (step.kind !== 'sort') throw new Error('expected a sort step')
    const response = sortResponse(p, placements)
    expect(response).toEqual({ kind: 'groups', placements: step.items.map((item) => ({ itemKey: item.key, group: 'm' })) })
    const { play: after, records } = playAnswer(p, response, 10, RULES)
    expect(records).toHaveLength(4)
    expect(after.feedback).toBeNull()
    const results = stepView(after)
    if (results.kind !== 'sort' || results.results === null) throw new Error('expected sort results')
    const byCard = new Map(view.cards.map((card, index) => [card, results.results?.[index]]))
    expect(byCard.get('bonnet')).toEqual({ group: 'm', correct: 'un (mannelijk)', ok: true, why: undefined })
    expect(byCard.get('jupe')).toEqual({ group: 'm', correct: 'une (vrouwelijk)', ok: false, why: 'Jupe is vrouwelijk.' })
    expect(byCard.get('robe')).toEqual({ group: 'm', correct: 'une (vrouwelijk)', ok: false, why: undefined })
    expect(sortScore(after)).toEqual({ correct: 2, cards: 4 })
    expect(stepAnnouncement(after)).toBe('2 van de 4 kaarten in de juiste groep.')
    expect(stepXp(after)).toBe(10)
    expect(sortRuleCards(after, RULES).map((rule) => rule.id)).toEqual(['noun-gender'])
    expect(() => sortRuleCards(after, new Map())).toThrow(/has no rule card/)
    expect(() => sortResponse(p, [{ card: 9, group: 'm' }])).toThrow(/does not exist/)
    expect(() => sortScore(p)).toThrow()
  })

  it('asks typing for items from box 3 on', () => {
    const progress = progressWith({ 'vocab:bonnet': 3, 'vocab:gant': 3 })
    const p = startPlay(startRound({ prepared: prepared(words.slice(0, 2), ['choice', 'type']), progress, today: TODAY, rng: mulberry32(4), topic: null, onlyTyping: false }))
    expect(stepView(p)).toMatchObject({ kind: 'single', interaction: 'type' })
  })

  it('counts a requeued step in the progress total', () => {
    const answered = playAnswer(play(words.slice(0, 2), ['type']), { kind: 'text', text: 'iets anders' }, 10, RULES).play
    expect(roundProgress(answered.round)).toEqual({ current: 1, total: 3, done: 1 })
  })
})

describe('listen steps', () => {
  const LISTEN = ['choice', 'type', 'listen'] as const
  const items = ['a', 'b'].map((id) => vocabItem(id, `un ${id}`, id, LISTEN))
  /** Items in box 5 and a draw of 0.1: listen steps while the round can listen. */
  const listenPlay = (canListen: boolean): Play =>
    startPlay(
      startRound({
        prepared: prepared(items, LISTEN),
        progress: progressWith(Object.fromEntries(items.map((item) => [item.key, 5]))),
        today: TODAY,
        rng: () => 0.1,
        topic: null,
        onlyTyping: false,
        canListen,
      }),
    )

  it('reads the French of a listen step waiting for its answer, and nothing for another step or once answered', () => {
    const p = listenPlay(true)
    expect(stepView(p)).toMatchObject({ kind: 'single', interaction: 'listen', french: 'un a' })
    expect(listenText(p)).toBe('un a')
    expect(listenText(listenPlay(false))).toBeNull()
    const answered = playAnswer(p, { kind: 'text', text: 'un a' }, 10, RULES).play
    expect(answered.feedback?.verdict).toBe('goed')
    expect(listenText(answered)).toBeNull()
    expect(listenText(playNext(answered))).toBe('un b')
  })

  it('shows the second tip of a listen step as for a typed one', () => {
    const hinted = playHint(playHint(listenPlay(true), 10, RULES).play, 10, RULES).play
    expect(stepView(hinted)).toMatchObject({ masked: 'u_ a' })
  })

  it('types the listen steps once the round can no longer listen, and keeps the play when nothing changes', () => {
    const p = listenPlay(true)
    expect(playListening(p, true)).toBe(p)
    const muted = playListening(p, false)
    expect(stepView(muted)).toMatchObject({ interaction: 'type' })
    expect(listenText(muted)).toBeNull()
  })
})

describe('answerLang', () => {
  it('is French for answers in French and undefined for Dutch answers and theory', () => {
    expect(answerLang({ kind: 'translate', from: 'nl', text: 'muts' })).toBe('fr')
    expect(answerLang({ kind: 'translate', from: 'fr', text: 'un bonnet' })).toBeUndefined()
    expect(answerLang({ kind: 'gap', before: 'Je vais ', after: '.' })).toBe('fr')
    expect(answerLang({ kind: 'question', text: 'Waar of niet waar?' })).toBeUndefined()
    expect(answerLang({ kind: 'reply', text: 'Et toi ?', nl: 'En jij?', situation: 'Over de personages praten' })).toBe('fr')
    const text: ReadingPassage = { id: 'affiche', kind: 'poster', title: 'Le chat', sections: [{ paragraphs: ['Un chat.'] }] }
    expect(answerLang({ kind: 'reading', text, question: 'Welk dier?', answerLang: 'fr' })).toBe('fr')
    expect(answerLang({ kind: 'reading', text, question: 'Welk dier?', answerLang: 'nl' })).toBeUndefined()
  })
})

describe('questCatalogue and questContext', () => {
  const typed = prepared([vocabItem('echarpe', 'écharpe', 'sjaal')], ['choice', 'type'])
  const theory = {
    ...prepared([vocabItem('echarpe', 'écharpe', 'sjaal')], ['choice']),
    exercise: { ...exercise(['choice']), id: 'quiz', generator: 'theory' as const },
  }
  const cards = [{ id: 'noun-gender' }, { id: 'zonder-items' }]

  it('lists every exercise with its family and whether it can ask to type, and the rule cards items practise', () => {
    expect(questCatalogue([typed, theory], cards)).toEqual({
      exercises: [
        { id: 'woorden', family: 'woordenschat', typed: true },
        { id: 'quiz', family: 'theorie', typed: false },
      ],
      ruleIds: ['noun-gender'],
    })
  })

  it('takes the exercise of the step answered', () => {
    const answered = playAnswer(play(words, ['choice']), { kind: 'option', index: 0 }, 10, RULES).play
    expect(questContext(answered, [typed, theory], cards)).toEqual({ exerciseId: 'woorden', ...questCatalogue([typed, theory], cards) })
  })
})
