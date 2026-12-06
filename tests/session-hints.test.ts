import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import {
  answer,
  buildRound,
  buyHint,
  currentStep,
  hintCost,
  hintLevels,
  hintOffer,
  maskedAnswer,
  next,
  removedOptions,
  summary,
} from '../src/core/session/index.ts'
import type { Round, SingleStep } from '../src/core/session/index.ts'
import { stepResult, nextStreak } from '../src/ui/audio/sounds.ts'
import { EMPTY_PROGRESS, genderItem, leverItem, prepared, seedsOf, vocabItem } from './support/session-items.ts'

const BASE_XP = 10

function single(round: Round): SingleStep {
  const step = currentStep(round)
  if (step.kind !== 'single') throw new Error('expected a single step')
  return step
}

function roundOf(items: readonly Item[], interactions: Parameters<typeof prepared>[1]): Round {
  const p = prepared(items, interactions)
  return buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(1))
}

const echarpe = vocabItem('echarpe', 'une écharpe', 'sjaal', ['type'])

describe('hintCost', () => {
  it('splits the XP of a correct answer without tips in two halves, the first rounded as XP is', () => {
    expect([hintCost(10, 'type', 1), hintCost(10, 'type', 2)]).toEqual([8, 7])
    expect([hintCost(10, 'choice', 1), hintCost(10, 'choice', 2)]).toEqual([5, 5])
    expect([hintCost(10, 'truefalse', 1), hintCost(10, 'truefalse', 2)]).toEqual([3, 2])
    expect([hintCost(8, 'type', 1), hintCost(8, 'type', 2)]).toEqual([6, 6])
  })
})

describe('maskedAnswer', () => {
  it('shows the first half of the letters of every word, at least one, and keeps apostrophes and hyphens', () => {
    expect(maskedAnswer(leverItem())).toBe('j_ m_ lè__')
    expect(maskedAnswer({ ...echarpe, check: { expected: "d'Italie" } })).toBe("d'It____")
    expect(maskedAnswer({ ...echarpe, check: { expected: 'les États-Unis' } })).toBe('l__ État_-____')
    expect(maskedAnswer({ ...echarpe, check: { expected: 'à' } })).toBe('à')
  })

  it('leaves out the answer prefix', () => {
    expect(maskedAnswer({ ...leverItem(), answerPrefix: 'je' })).toBe('m_ lè__')
  })
})

describe('removedOptions and hintLevels', () => {
  it('strikes out half of the wrong options of a choice, least plausible first, keeping one wrong option', () => {
    const round = roundOf([vocabItem('bonnet', 'un bonnet', 'muts', ['choice'])], ['choice'])
    const step = single(round)
    const removed = removedOptions(step).map((index) => step.options?.[index].text)
    expect(removed.sort()).toEqual(['y-un bonnet', 'z-un bonnet'])
    expect(hintLevels(step)).toBe(2)
  })

  it('offers one tip for true/false and for a choice with one wrong option', () => {
    const question: Item = { ...vocabItem('q', 'waar', 'vraag', ['truefalse']), fixedOptions: ['waar', 'niet waar'] }
    expect(hintLevels(single(roundOf([question], ['truefalse'])))).toBe(1)
    const two: Item = { ...vocabItem('r', 'oui', 'ja', ['choice']), distractors: [{ text: 'non', rules: [] }] }
    const step = single(roundOf([two], ['choice']))
    expect(removedOptions(step)).toEqual([])
    expect(hintLevels(step)).toBe(1)
  })

  it('offers one tip for a typed answer the mask would show whole', () => {
    expect(hintLevels(single(roundOf([{ ...echarpe, check: { expected: 'à' } }], ['type'])))).toBe(1)
    expect(hintLevels(single(roundOf([echarpe], ['type'])))).toBe(2)
  })
})

describe('buying tips', () => {
  it('offers the next tip with its cost while asking, and none after the last', () => {
    let round = roundOf([echarpe], ['type'])
    expect(hintOffer(round, BASE_XP, 100)).toEqual({ level: 1, cost: 8, affordable: true })
    expect(hintOffer(round, BASE_XP, 7)).toEqual({ level: 1, cost: 8, affordable: false })
    const first = buyHint(round, BASE_XP)
    expect(first).toMatchObject({ level: 1, cost: 8 })
    round = first.round
    expect(hintOffer(round, BASE_XP, 100)).toEqual({ level: 2, cost: 7, affordable: true })
    round = buyHint(round, BASE_XP).round
    expect(round).toMatchObject({ hints: 2, spent: 15 })
    expect(hintOffer(round, BASE_XP, 100)).toBeNull()
    expect(() => buyHint(round, BASE_XP)).toThrow(/no further tip/)
  })

  it('cannot be bought outside ask', () => {
    const answered = answer(roundOf([echarpe], ['type']), { kind: 'text', text: 'une écharpe' }, BASE_XP).round
    expect(hintOffer(answered, BASE_XP, 100)).toBeNull()
    expect(() => buyHint(answered, BASE_XP)).toThrow(/phase "feedback"/)
  })

  it('halves the XP after the first tip and leaves none after the second', () => {
    const typed = (tips: number, text: string) => {
      let round = roundOf([echarpe], ['type'])
      for (let i = 0; i < tips; i++) round = buyHint(round, BASE_XP).round
      return answer(round, { kind: 'text', text }, BASE_XP)
    }
    expect(typed(1, 'une écharpe').outcomes[0]).toMatchObject({ kind: 'exact', xp: 8, hints: 1 })
    expect(typed(1, 'une echarpe').outcomes[0]).toMatchObject({ kind: 'accent', xp: 4, hints: 1 })
    expect(typed(2, 'une écharpe').outcomes[0]).toMatchObject({ kind: 'exact', xp: 0, hints: 2 })
    expect(typed(1, 'une écharpe').records[0]).toMatchObject({ hints: 1, typed: { correct: true } })
    expect(typed(2, 'une écharpe').records[0]).toMatchObject({ hints: 2, typed: { correct: false } })
    expect(typed(0, 'une écharpe').records[0]).not.toHaveProperty('hints')
  })

  it('keeps the streak on a correct answer after the second tip, without asking the item again', () => {
    const items = ['a', 'b', 'c', 'd'].map((id) => vocabItem(id, `le ${id}${id}${id}`, id, ['type']))
    let round = buyHint(buyHint(roundOf(items, ['type']), BASE_XP).round, BASE_XP).round
    const item = single(round).item
    const result = answer(round, { kind: 'text', text: item.check.expected }, BASE_XP)
    expect(nextStreak(2, stepResult(result.outcomes))).toBe(3)
    round = result.round
    expect(round.steps).toHaveLength(4)
    expect(summary(round)).toMatchObject({ correct: 1, spent: 15, xp: 0 })
    round = next(round)
    expect(round.hints).toBe(0)
  })

  it('keeps struck-out options from being answered', () => {
    let round = roundOf([vocabItem('bonnet', 'un bonnet', 'muts', ['choice'])], ['choice'])
    round = buyHint(buyHint(round, BASE_XP).round, BASE_XP).round
    const [struck] = removedOptions(single(round))
    expect(() => answer(round, { kind: 'option', index: struck }, BASE_XP)).toThrow(/struck out/)
  })

  it('offers no tips on a match step', () => {
    const items = ['a', 'b', 'c', 'd'].map((id) => vocabItem(id, `le ${id}`, id, ['choice', 'match']))
    const round = roundOf(items, ['choice', 'match'])
    expect(currentStep(round).kind).toBe('match')
    expect(hintLevels(currentStep(round))).toBe(0)
    expect(hintOffer(round, BASE_XP, 100)).toBeNull()
    expect(() => buyHint(round, BASE_XP)).toThrow(/match step/)
  })

  it('offers no tips on a sort step', () => {
    const items = ['a', 'b', 'c', 'd'].map((id) => genderItem(id, `un ${id}`, id, ['choice', 'sort']))
    const round = roundOf(items, ['choice', 'sort'])
    expect(currentStep(round).kind).toBe('sort')
    expect(hintLevels(currentStep(round))).toBe(0)
    expect(hintOffer(round, BASE_XP, 100)).toBeNull()
    expect(() => buyHint(round, BASE_XP)).toThrow(/sort step/)
  })
})
