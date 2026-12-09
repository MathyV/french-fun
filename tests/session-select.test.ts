// Seed selection for a round: each tier, the cap on unseen seeds, short pools and filters, on a fixed day with a
// seeded rng.
import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../src/core/generators/rng.ts'
import type { Seed } from '../src/core/generators/types.ts'
import type { ItemProgress, LearningState, RuleProgress } from '../src/core/progress/index.ts'
import { selectSeeds } from '../src/core/session/index.ts'
import type { SelectRequest } from '../src/core/session/index.ts'

const TODAY = '2026-10-12'

function seed(key: string, topic = 'kleding', rules: string[] = []): Seed {
  return { key, topic, rules }
}

function item(box: number, due: string, last = '2026-10-01'): ItemProgress {
  return { box, due, last, seen: 1, wrong: 0 }
}

function rule(box: number, wrong: number): RuleProgress {
  return { box, due: TODAY, last: '2026-10-01', wrong, right: 0 }
}

function select(seeds: Seed[], progress: LearningState, n: number, filter?: SelectRequest['filter']): string[] {
  return selectSeeds({ seeds, progress, today: TODAY, rng: mulberry32(7), n, filter }).map((s) => s.key)
}

const sorted = (keys: string[]) => [...keys].sort()

describe('selectSeeds', () => {
  it('takes due seeds first, lowest box and then most overdue', () => {
    const seeds = ['d1', 'd2', 'd3', 'd4', 'later'].map((key) => seed(key))
    const progress: LearningState = {
      items: {
        d1: item(3, '2026-10-01'),
        d2: item(1, '2026-10-11'),
        d3: item(1, '2026-10-05'),
        d4: item(2, TODAY),
        later: item(1, '2026-10-13'),
      },
      rules: {},
    }
    expect(sorted(select(seeds, progress, 2))).toEqual(['d2', 'd3'])
    expect(sorted(select(seeds, progress, 3))).toEqual(['d2', 'd3', 'd4'])
    expect(sorted(select(seeds, progress, 4))).toEqual(['d1', 'd2', 'd3', 'd4'])
  })

  it('then seen seeds that train a weak rule', () => {
    const seeds = [seed('due'), seed('weak', 'kleding', ['noun-gender']), seed('fine', 'kleding', ['elision-article'])]
    const progress: LearningState = {
      items: { due: item(5, TODAY), weak: item(4, '2026-10-20'), fine: item(1, '2026-10-13') },
      // A rule in box 2 without a mistake, or in box 3 with mistakes, is not weak.
      rules: { 'noun-gender': rule(2, 1), 'elision-article': rule(3, 4) },
    }
    expect(sorted(select(seeds, progress, 2))).toEqual(['due', 'weak'])
  })

  it('does not count a rule in box 2 without mistakes as weak', () => {
    const seeds = [seed('a', 'kleding', ['noun-gender']), seed('b')]
    const progress: LearningState = {
      items: { a: item(4, '2026-10-20'), b: item(1, '2026-10-13') },
      rules: { 'noun-gender': rule(2, 0) },
    }
    expect(select(seeds, progress, 1)).toEqual(['b'])
  })

  it('then unseen seeds, at most half of the round, those training a weak rule first', () => {
    const seeds = [
      ...['n1', 'n2', 'n3', 'n4'].map((key) => seed(key)),
      seed('n5', 'kleding', ['noun-gender']),
      seed('old', 'kleding'),
      seed('older', 'kleding'),
      seed('box3', 'kleding'),
    ]
    const progress: LearningState = {
      items: {
        old: item(2, '2026-10-13', '2026-10-05'),
        older: item(2, '2026-10-13', '2026-10-01'),
        box3: item(3, '2026-10-14', '2026-09-01'),
      },
      rules: { 'noun-gender': rule(1, 1) },
    }
    // n = 3: two unseen (ceil(3 / 2)), the weak one among them, and one seen seed of the lowest box answered longest ago.
    const keys = select(seeds, progress, 3)
    expect(keys).toHaveLength(3)
    expect(keys).toContain('n5')
    expect(keys).toContain('older')
    expect(keys.filter((key) => key.startsWith('n'))).toHaveLength(2)
    // n = 6: three unseen, then the not-due seeds by box and age.
    const six = select(seeds, progress, 6)
    expect(six.filter((key) => key.startsWith('n'))).toHaveLength(3)
    expect(six).toEqual(expect.arrayContaining(['n5', 'old', 'older', 'box3']))
  })

  it('keeps round(n * 0.3) slots for unseen seeds when due seeds would fill the round', () => {
    const due = Array.from({ length: 12 }, (_, i) => seed(`due${i}`))
    const fresh = ['n1', 'n2', 'n3', 'n4'].map((key) => seed(key))
    const progress: LearningState = {
      items: Object.fromEntries(due.map((s) => [s.key, item(1, TODAY)])),
      rules: {},
    }
    const keys = select([...due, ...fresh], progress, 10)
    expect(keys.filter((key) => key.startsWith('n'))).toHaveLength(3)
    expect(keys.filter((key) => key.startsWith('due'))).toHaveLength(7)
    const request = { seeds: [...due, ...fresh], progress, today: TODAY, rng: mulberry32(7), n: 10 }
    const all = selectSeeds({ ...request, reserveUnseen: false })
    expect(all.every((s) => s.key.startsWith('due'))).toBe(true)
    // Fewer unseen seeds than the share free fewer slots.
    expect(select([...due, fresh[0]], progress, 10).filter((key) => key.startsWith('n'))).toEqual(['n1'])
  })

  it('takes at most round(n * 0.3) seen seeds of a weak rule', () => {
    const weak = Array.from({ length: 8 }, (_, i) => seed(`weak${i}`, 'kleding', ['noun-gender']))
    const fresh = Array.from({ length: 8 }, (_, i) => seed(`n${i}`))
    const progress: LearningState = {
      items: Object.fromEntries(weak.map((s) => [s.key, item(2, '2026-10-13')])),
      rules: { 'noun-gender': rule(1, 1) },
    }
    // Three weak, five unseen (ceil(10 / 2)), then the other seen seeds: here the remaining weak ones.
    const keys = select([...weak, ...fresh], progress, 10)
    expect(keys.filter((key) => key.startsWith('n'))).toHaveLength(5)
    expect(keys.filter((key) => key.startsWith('weak'))).toHaveLength(5)
  })

  it('fills a round with unseen seeds once nothing else is left', () => {
    const seeds = ['a', 'b', 'c', 'd', 'e', 'f'].map((key) => seed(key))
    expect(select(seeds, { items: {}, rules: {} }, 5)).toHaveLength(5)
  })

  it('returns the whole pool when it is smaller than the round', () => {
    const seeds = [seed('a'), seed('b'), seed('a')]
    const progress: LearningState = { items: { a: item(2, '2026-10-20'), b: item(1, TODAY) }, rules: {} }
    expect(sorted(select(seeds, progress, 10))).toEqual(['a', 'b'])
    expect(select([], progress, 10)).toEqual([])
    expect(select(seeds, progress, 0)).toEqual([])
  })

  it('filters by topic and by rule', () => {
    const seeds = [
      seed('k1', 'kleding', ['noun-gender']),
      seed('k2', 'kleding', ['article-definite']),
      seed('l1', 'landen', ['noun-gender']),
    ]
    const progress: LearningState = {
      items: { k1: item(1, TODAY), k2: item(1, TODAY), l1: item(1, TODAY) },
      rules: {},
    }
    expect(sorted(select(seeds, progress, 10, { topic: 'kleding' }))).toEqual(['k1', 'k2'])
    expect(sorted(select(seeds, progress, 10, { rule: 'noun-gender' }))).toEqual(['k1', 'l1'])
    expect(select(seeds, progress, 10, { topic: 'landen', rule: 'article-definite' })).toEqual([])
  })

  it('is deterministic for a seed and shuffles the result', () => {
    const seeds = Array.from({ length: 12 }, (_, i) => seed(`s${i}`))
    const items = Object.fromEntries(seeds.map((s) => [s.key, item(1, TODAY)]))
    const progress: LearningState = { items, rules: {} }
    const run = (rngSeed: number) =>
      selectSeeds({ seeds, progress, today: TODAY, rng: mulberry32(rngSeed), n: 12 }).map((s) => s.key)
    expect(run(1)).toEqual(run(1))
    expect(sorted(run(1))).toEqual(sorted(seeds.map((s) => s.key)))
    expect(run(1)).not.toEqual(seeds.map((s) => s.key))
  })

  it('breaks ties at random', () => {
    const seeds = Array.from({ length: 12 }, (_, i) => seed(`s${i}`))
    const items = Object.fromEntries(seeds.map((s) => [s.key, item(1, TODAY)]))
    const picks = new Set<string>()
    for (let rngSeed = 0; rngSeed < 10; rngSeed++) {
      const keys = selectSeeds({ seeds, progress: { items, rules: {} }, today: TODAY, rng: mulberry32(rngSeed), n: 3 })
      picks.add(sorted(keys.map((s) => s.key)).join())
    }
    expect(picks.size).toBeGreaterThan(1)
  })

  it('rejects a negative or fractional n', () => {
    expect(() => select([], { items: {}, rules: {} }, -1)).toThrow(/non-negative integer/)
    expect(() => select([], { items: {}, rules: {} }, 1.5)).toThrow(/non-negative integer/)
  })
})
