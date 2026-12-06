import { describe, expect, it } from 'vitest'
import {
  addDays,
  MISTAKE_HALF_LIFE_DAYS,
  MISTAKE_MAX_AGE_DAYS,
  MISTAKES_SHOWN,
  mistakeScore,
  rankMistakes,
} from '../src/core/progress/index.ts'
import type { RuleProgress } from '../src/core/progress/index.ts'

const TODAY = '2026-12-06'

function rule(box: number, wrong: number, daysAgo = 0, right = 0): RuleProgress {
  const last = addDays(TODAY, -daysAgo)
  return { box, due: last, last, wrong, right }
}

describe('mistakeScore', () => {
  it('counts the mistakes of a rule in box 1 missed today fully', () => {
    expect(mistakeScore(rule(1, 3), TODAY)).toBe(3)
  })

  it('weighs box 2 half', () => {
    expect(mistakeScore(rule(2, 4), TODAY)).toBe(2)
  })

  it('halves every half-life since the box last changed', () => {
    expect(mistakeScore(rule(1, 4, MISTAKE_HALF_LIFE_DAYS), TODAY)).toBeCloseTo(2)
    expect(mistakeScore(rule(1, 4, 2 * MISTAKE_HALF_LIFE_DAYS), TODAY)).toBeCloseTo(1)
  })

  it('is 0 for a rule never missed, back in box 3 or higher, or untouched for too long', () => {
    expect(mistakeScore(rule(1, 0, 0, 5), TODAY)).toBe(0)
    expect(mistakeScore(rule(3, 6), TODAY)).toBe(0)
    expect(mistakeScore(rule(1, 6, MISTAKE_MAX_AGE_DAYS), TODAY)).toBeGreaterThan(0)
    expect(mistakeScore(rule(1, 6, MISTAKE_MAX_AGE_DAYS + 1), TODAY)).toBe(0)
  })

  it('treats a day after today (another time zone, a changed clock) as today', () => {
    expect(mistakeScore(rule(1, 2, -1), TODAY)).toBe(2)
  })
})

describe('rankMistakes', () => {
  it('ranks by score, then by mistakes, then in the order of the cards, and leaves out what scores 0', () => {
    const rules = {
      a: rule(1, 2, 7), // 1
      b: rule(1, 3), // 3
      c: rule(2, 2), // 1
      d: rule(4, 9), // back on track
      e: rule(2, 4, 7), // 1, more mistakes
    }
    const ranked = rankMistakes(rules, ['a', 'b', 'c', 'd', 'e'], TODAY)
    expect(ranked.map((mistake) => mistake.ruleId)).toEqual(['b', 'e', 'a', 'c'])
    expect(ranked[0]).toEqual({ ruleId: 'b', wrong: 3, box: 1, score: 3 })
  })

  it('only ranks the given rule ids, each once', () => {
    const rules = { a: rule(1, 1), zonder: rule(1, 5) }
    expect(rankMistakes(rules, ['a', 'a', 'onbekend'], TODAY).map((mistake) => mistake.ruleId)).toEqual(['a'])
  })

  it('shows at most MISTAKES_SHOWN rules', () => {
    const ids = Array.from({ length: MISTAKES_SHOWN + 3 }, (_, i) => `r${i}`)
    const rules = Object.fromEntries(ids.map((id, i) => [id, rule(1, i + 1)]))
    const ranked = rankMistakes(rules, ids, TODAY)
    expect(ranked).toHaveLength(MISTAKES_SHOWN)
    expect(ranked[0].ruleId).toBe(ids[ids.length - 1])
  })

  it('is empty without mistakes', () => {
    expect(rankMistakes({}, ['a'], TODAY)).toEqual([])
  })
})
