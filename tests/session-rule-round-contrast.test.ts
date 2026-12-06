// Contrast items in rule rounds, on hand-built exercises: the share, the choice of contrast seeds and the order.
import { describe, expect, it } from 'vitest'
import type { Item, PreparedExercise } from '../src/core/generators/index.ts'
import { mulberry32 } from '../src/core/generators/index.ts'
import type { ProefwerkProgress } from '../src/core/progress/index.ts'
import { buildRuleRound, contrastPools } from '../src/core/session/index.ts'
import type { Round } from '../src/core/session/index.ts'
import { EMPTY_PROGRESS, prepared } from './support/session-items.ts'

const TODAY = '2026-12-06'

function gapItem(id: string, rules: readonly string[], expected: string, topic: string): Item {
  return {
    key: `prep:${id}`,
    topic,
    exerciseId: 'woorden',
    prompt: { kind: 'gap', before: 'Je viens ', after: ' Canada.' },
    check: { expected },
    derivation: [],
    rules,
    distractors: [],
    french: expected,
    interactions: ['type'],
  }
}

function items(prefix: string, count: number, rules: readonly string[], expected: string, topic = 'landen'): Item[] {
  return Array.from({ length: count }, (_, i) => gapItem(`${prefix}${i}`, rules, expected, topic))
}

function exerciseOf(list: readonly Item[]): PreparedExercise {
  return prepared(list, ['type'])
}

function built(round: Round): Item[] {
  return round.steps.map((step) => {
    if (step.kind !== 'single') throw new Error('a rule round has no match step')
    return step.item
  })
}

function duRound(
  exercises: readonly PreparedExercise[],
  seed: number,
  related: readonly string[] = [],
  progress: ProefwerkProgress = EMPTY_PROGRESS,
): Item[] {
  return built(buildRuleRound({ exercises, ruleId: 'du', related, progress, today: TODAY, rng: mulberry32(seed) }))
}

const isContrast = (item: Item) => !item.rules.includes('du')
const keysOf = (list: readonly Item[]) => list.map((item) => item.key)

describe('buildRuleRound with contrast items', () => {
  const full = exerciseOf([
    ...items('du', 20, ['du'], 'du'),
    ...items('au', 20, ['au'], 'au'),
    ...items('samedu', 5, ['de'], 'du'),
    ...items('de', 20, ['de'], 'de'),
  ])

  it('asks 6 items of the rule and 4 contrast items with another answer in a full round, spread out', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const round = duRound([full], seed)
      expect(round.length).toBe(10)
      expect(round.filter(isContrast).length).toBe(4)
      for (const item of round.filter(isContrast)) expect(item.check.expected).not.toBe('du')
      for (let i = 1; i < round.length; i++) expect(isContrast(round[i - 1]) && isContrast(round[i])).toBe(false)
      expect(new Set(keysOf(round)).size).toBe(10)
    }
  })

  it('takes contrast of a related rule first', () => {
    for (const seed of [1, 2, 3]) {
      for (const item of duRound([full], seed, ['au']).filter(isContrast)) expect(item.rules).toEqual(['au'])
    }
  })

  it('fills up with competing seeds in the topics of the rule, not with seeds of other topics or without rules', () => {
    const near = items('near', 10, ['en'], 'en')
    const exercise = exerciseOf([
      ...items('du', 20, ['du'], 'du'),
      ...items('rel', 1, ['au'], 'au', 'kleding'),
      ...items('far', 10, ['de'], 'de', 'kleding'),
      ...items('none', 10, [], 'en'),
      ...near,
    ])
    const pools = contrastPools([exercise], 'du', ['au'])
    expect(pools.related.flatMap((pool) => pool.seeds.map((seed) => seed.key))).toEqual(['prep:rel0'])
    expect(pools.competing.flatMap((pool) => pool.seeds.map((seed) => seed.key))).toEqual(keysOf(near))
    for (const seed of [1, 2, 3]) {
      const contrast = keysOf(duRound([exercise], seed, ['au']).filter(isContrast))
      expect(contrast.length).toBe(4)
      expect(contrast).toContain('prep:rel0')
      for (const key of contrast) expect(['prep:rel0', ...keysOf(near)]).toContain(key)
    }
  })

  it('asks only items of the rule when no contrast item has another answer', () => {
    const exercise = exerciseOf([...items('du', 20, ['du'], 'du'), ...items('same', 10, ['de'], 'du')])
    for (const seed of [1, 2]) {
      const round = duRound([exercise], seed)
      expect(round.length).toBe(10)
      expect(round.filter(isContrast)).toEqual([])
    }
  })

  it('fills missing contrast with items of the rule', () => {
    const round = duRound([exerciseOf([...items('du', 20, ['du'], 'du'), ...items('au', 1, ['au'], 'au')])], 1)
    expect(round.length).toBe(10)
    expect(round.filter(isContrast).length).toBe(1)
  })

  it('keeps at least 1.5 items of the rule per contrast item when the rule has few items', () => {
    const round = duRound([exerciseOf([...items('du', 3, ['du'], 'du'), ...items('au', 20, ['au'], 'au')])], 1)
    expect(round.filter((item) => !isContrast(item)).length).toBe(3)
    expect(round.filter(isContrast).length).toBe(2)
    expect(duRound([exerciseOf([...items('du', 1, ['du'], 'du'), ...items('au', 20, ['au'], 'au')])], 1).length).toBe(1)
  })

  it('asks due items first, of the rule and of the contrast', () => {
    const due = { box: 2, due: '2026-12-01', last: '2026-11-30', seen: 3, wrong: 1 }
    const progress: ProefwerkProgress = { ...EMPTY_PROGRESS, items: { 'prep:du7': due, 'prep:au13': due } }
    for (const seed of [1, 2, 3, 4]) {
      const keys = keysOf(duRound([full], seed, [], progress))
      expect(keys).toContain('prep:du7')
      expect(keys).toContain('prep:au13')
    }
  })
})
