import { describe, expect, it } from 'vitest'
import type { Rule } from '../src/core/content/schema.ts'
import { mulberry32 } from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import { currentStep } from '../src/core/session/index.ts'
import {
  answerLang,
  matchScore,
  playAnswer,
  playNext,
  playRetype,
  roundProgress,
  roundSize,
  rulesById,
  startPlay,
  startRound,
  stepView,
  stepXp,
  type Play,
} from '../src/ui/round-view.ts'
import { EMPTY_PROGRESS, exercise, leverItem, prepared, progressWith, vocabItem } from './support/session-items.ts'

const RULES = rulesById(
  ['noun-gender', 'stem-acheter', 'person-form', 'elision-reflexive'].map(
    (id): Rule => ({ id, title: `Regel ${id}`, summary: `Uitleg ${id}.`, examples: [{ fr: 'exemple', nl: 'voorbeeld' }] }),
  ),
)
const TODAY = '2026-12-06'
const words = ['bonnet', 'gant', 'echarpe', 'pull', 'jupe'].map((id, i) => vocabItem(id, `un ${id}`, `woord ${i}`))

function play(items: readonly Item[], interactions: Parameters<typeof prepared>[1], topic: string | null = null): Play {
  return startPlay(startRound({ prepared: prepared(items, interactions), progress: EMPTY_PROGRESS, today: TODAY, rng: mulberry32(4), topic }))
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
    const round = startRound({ prepared: prepared(words, ['choice']), progress: EMPTY_PROGRESS, today: TODAY, rng: mulberry32(1), topic: null })
    expect(round.steps).toHaveLength(5)
    expect(round.phase).toBe('ask')
  })

  it('filters on the topic; no fitting seed gives a round without steps', () => {
    const round = startRound({ prepared: prepared(words, ['choice']), progress: EMPTY_PROGRESS, today: TODAY, rng: mulberry32(1), topic: 'landen' })
    expect(round.steps).toHaveLength(0)
    expect(round.phase).toBe('done')
  })
})

describe('stepView and the play functions', () => {
  it('shows French options of a Dutch to French choice, then colours them after the answer', () => {
    let p = play(words.slice(0, 1), ['choice'])
    const view = stepView(p)
    expect(view).toMatchObject({ kind: 'single', interaction: 'choice', answered: false, selected: undefined, correctIndex: undefined, filled: null })
    if (view.kind !== 'single') throw new Error('single')
    expect(view.options.every((option) => option.lang === 'fr')).toBe(true)

    const index = correctOption(p)
    const result = playAnswer(p, { kind: 'option', index }, 10, RULES)
    p = result.play
    expect(result.records).toEqual([{ itemKey: 'vocab:bonnet', outcome: 'exact', xp: 10, rules: ['noun-gender'], brokenRules: [] }])
    expect(stepView(p)).toMatchObject({ answered: true, selected: index, correctIndex: index, filled: 'un bonnet' })
    expect(p.feedback?.verdict).toBe('goed')
    expect(stepXp(p)).toBe(10)
    expect(roundProgress(p.round)).toEqual({ current: 1, total: 1, done: 1 })

    p = playNext(p)
    expect(p.round.phase).toBe('done')
    expect(p.feedback).toBeNull()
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

  it('plays a match step pair by pair and scores the pairs right the first time', () => {
    let p = play(words.slice(0, 4), ['choice', 'match'])
    const view = stepView(p)
    if (view.kind !== 'match') throw new Error('expected a match step')
    expect(view).toMatchObject({ matched: [], leftLang: undefined, rightLang: 'fr' })
    expect([...view.left].sort()).toEqual(['woord 0', 'woord 1', 'woord 2', 'woord 3'])
    const bonnetIndex = view.left.indexOf('woord 0')
    const lastIndex = view.left.indexOf('woord 3')

    const wrong = playAnswer(p, { kind: 'pair', itemKey: 'vocab:bonnet', right: 'un gant' }, 10, RULES)
    expect(wrong.records).toMatchObject([{ itemKey: 'vocab:bonnet', outcome: 'wrong' }])
    p = wrong.play
    expect(p.lastPair).toEqual({ leftIndex: bonnetIndex, right: 'un gant', ok: false, id: 1 })
    for (const word of words.slice(0, 4)) {
      p = playAnswer(p, { kind: 'pair', itemKey: word.key, right: word.check.expected }, 10, RULES).play
    }
    expect(p.lastPair).toMatchObject({ leftIndex: lastIndex, ok: true, id: 5 })
    expect(stepView(p)).toMatchObject({ kind: 'match', answered: true, matched: [0, 1, 2, 3].map((leftIndex) => expect.objectContaining({ leftIndex })) })
    expect(p.round.phase).toBe('feedback')
    expect(p.feedback).toBeNull()
    expect(matchScore(p)).toEqual({ firstTry: 3, pairs: 4 })
    expect(stepXp(p)).toBe(20)
  })

  it('asks typing for items from box 3 on', () => {
    const progress = progressWith({ 'vocab:bonnet': 3, 'vocab:gant': 3 })
    const p = startPlay(startRound({ prepared: prepared(words.slice(0, 2), ['choice', 'type']), progress, today: TODAY, rng: mulberry32(4), topic: null }))
    expect(stepView(p)).toMatchObject({ kind: 'single', interaction: 'type' })
  })

  it('counts a requeued step in the progress total', () => {
    const answered = playAnswer(play(words.slice(0, 2), ['type']), { kind: 'text', text: 'iets anders' }, 10, RULES).play
    expect(roundProgress(answered.round)).toEqual({ current: 1, total: 3, done: 1 })
  })
})

describe('answerLang', () => {
  it('is French for answers in French and undefined for Dutch answers and theory', () => {
    expect(answerLang({ kind: 'translate', from: 'nl', text: 'muts' })).toBe('fr')
    expect(answerLang({ kind: 'translate', from: 'fr', text: 'un bonnet' })).toBeUndefined()
    expect(answerLang({ kind: 'gap', before: 'Je vais ', after: '.' })).toBe('fr')
    expect(answerLang({ kind: 'question', text: 'Waar of niet waar?' })).toBeUndefined()
  })
})
