import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../src/core/generators/index.ts'
import type { ExerciseProgress } from '../src/core/progress/index.ts'
import { answer, answerXp, buildRound, comboMultiplier, discoveryMultipliers, next, summary } from '../src/core/session/index.ts'
import type { XpInput } from '../src/core/session/index.ts'
import { EMPTY_PROGRESS, prepared, seedsOf, vocabItem } from './support/session-items.ts'

const PLAIN: XpInput = { baseXp: 10, kind: 'exact', interaction: 'type', hints: 0, combo: 1, discovery: 1 }

describe('answerXp', () => {
  it('multiplies base, outcome, interaction, tips, combo and discovery, rounded once at the end', () => {
    expect(answerXp(PLAIN)).toEqual({ xp: 15, bonus: 0 })
    expect(answerXp({ ...PLAIN, combo: 1.5 })).toEqual({ xp: 23, bonus: 8 })
    expect(answerXp({ ...PLAIN, combo: 2, discovery: 2 })).toEqual({ xp: 60, bonus: 45 })
    // 10 x 0.5 (bijna) x 1.5 (type) x 0.5 (first tip) x 1.5 = 5.625: rounded once to 6, not 4 x 1.5.
    expect(answerXp({ ...PLAIN, kind: 'typo', hints: 1, discovery: 1.5 })).toEqual({ xp: 6, bonus: 2 })
    expect(answerXp({ ...PLAIN, interaction: 'match', discovery: 1.5 })).toEqual({ xp: 8, bonus: 3 })
  })

  it('gives nothing to a mistake or after the second tip, bonus or not', () => {
    expect(answerXp({ ...PLAIN, kind: 'wrong', discovery: 2 })).toEqual({ xp: 0, bonus: 0 })
    expect(answerXp({ ...PLAIN, hints: 2, combo: 2, discovery: 2 })).toEqual({ xp: 0, bonus: 0 })
  })
})

describe('comboMultiplier', () => {
  it('is x1.5 from 3 correct steps in a row and x2 from 6, capped there', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 50].map(comboMultiplier)).toEqual([1, 1, 1, 1.5, 1.5, 1.5, 2, 2, 2])
  })
})

describe('discoveryMultipliers', () => {
  const played = (last: string, plays = 1): ExerciseProgress => ({ plays, last, typed: [] })
  const TODAY = '2026-12-06'

  it('doubles the XP of exercises never finished, also when a typed answer set their day', () => {
    const bonus = discoveryMultipliers(['a', 'b', 'c'], { b: played('2026-12-06', 0), c: played('2026-12-06') }, TODAY)
    expect([...bonus]).toEqual([
      ['a', 2],
      ['b', 2],
      ['c', 1],
    ])
  })

  it('gives x1.5 to the least recently played third, at least one, when not played for 3 days', () => {
    const progress = {
      a: played('2026-11-01'),
      b: played('2026-11-20'),
      c: played('2026-12-01'),
      d: played('2026-12-02'),
      e: played('2026-12-05'),
      f: played('2026-12-06'),
    }
    const bonus = discoveryMultipliers(['a', 'b', 'c', 'd', 'e', 'f'], progress, TODAY)
    expect(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => bonus.get(id))).toEqual([1.5, 1.5, 1, 1, 1, 1])
    expect(discoveryMultipliers(['a', 'f'], progress, TODAY).get('a')).toBe(1.5)
  })

  it('counts exercises played on the same day as the last of that third, and gives nothing within 3 days', () => {
    const tied = { a: played('2026-11-01'), b: played('2026-11-01'), c: played('2026-12-05'), d: played('2026-12-06') }
    expect([...discoveryMultipliers(['a', 'b', 'c', 'd'], tied, TODAY).values()]).toEqual([1.5, 1.5, 1, 1])
    const recent = { a: played('2026-12-04'), b: played('2026-12-05'), c: played('2026-12-06') }
    expect([...discoveryMultipliers(['a', 'b', 'c'], recent, TODAY).values()]).toEqual([1, 1, 1])
    expect(discoveryMultipliers(['a'], { a: played('2026-12-03') }, TODAY).get('a')).toBe(1.5)
  })

  it('ignores stored exercises the proefwerk no longer has', () => {
    const bonus = discoveryMultipliers(['a', 'b'], { old: played('2026-01-01'), a: played('2026-11-01'), b: played('2026-11-02') }, TODAY)
    expect([...bonus.values()]).toEqual([1.5, 1])
  })
})

describe('bonuses in a round', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => vocabItem(id, `le ${id}${id}${id}${id}${id}`, id, ['type']))
  const p = prepared(items, ['type'])

  it('raises the combo from the third correct step, resets it on bijna goed and keeps the discovery bonus', () => {
    let round = buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(1), { onlyTyping: false, discovery: 1.5 })
    const xps: number[] = []
    const streaks: number[] = []
    for (let i = 0; i < 7; i++) {
      const step = round.steps[round.index]
      if (step.kind !== 'single') throw new Error('expected a single step')
      // The seventh answer has a typo: bijna goed.
      const text = i === 6 ? `${step.item.check.expected.slice(0, -1)}x` : step.item.check.expected
      const result = answer(round, { kind: 'text', text }, 10)
      xps.push(result.outcomes[0].xp)
      streaks.push(result.round.streak)
      round = result.round
      if (round.phase === 'feedback') round = next(round)
    }
    // 15 XP x discovery 1.5 = 22.5 -> 23, then x combo 1.5 = 33.75 -> 34, x2 = 45; the typo: 7.5 x 1.5 = 11.25 -> 11.
    expect(xps).toEqual([23, 23, 34, 34, 34, 45, 11])
    expect(streaks).toEqual([1, 2, 3, 4, 5, 6, 0])
    expect(round.outcomes.map((outcome) => outcome.combo)).toEqual([1, 1, 1.5, 1.5, 1.5, 2, 1])
    expect(summary(round)).toMatchObject({ xp: 204, bonus: 204 - (15 * 6 + 8) })
  })
})
