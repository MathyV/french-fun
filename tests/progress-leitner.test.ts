// Leitner update of items and rules, due days, progress and mastery, on a fixed day.
import { describe, expect, it } from 'vitest'
import type { OutcomeKind } from '../src/core/checker/policy.ts'
import type { Seed } from '../src/core/generators/types.ts'
import {
  boxProgress,
  createProgressStore,
  dueDay,
  isDue,
  LEITNER_INTERVALS,
  leitnerUpdate,
  masteryOf,
  progressOf,
} from '../src/core/progress/index.ts'
import type { AnswerRecord, ItemProgress, LearningState, RuleProgress } from '../src/core/progress/index.ts'
import type { QuestContext } from '../src/core/progress/index.ts'
/** An answer's exercise, the only one of its proefwerk: today's quest (2026-10-12) is then "foutloos". */
const QUEST: QuestContext = { exerciseId: 'woordenschat', exercises: [{ id: 'woordenschat', family: null, typed: false }], ruleIds: [] }
import { FakeStorage } from './progress-fake-storage.ts'

const TODAY = '2026-10-12'
const KEY = 'vocab:echarpe:nl-fr'
const EMPTY: LearningState = { items: {}, rules: {} }

function record(outcome: OutcomeKind, rules: string[] = [], brokenRules: string[] = []): AnswerRecord {
  return { itemKey: KEY, outcome, xp: 0, rules, brokenRules }
}

function item(box: number, extra: Partial<ItemProgress> = {}): ItemProgress {
  return { box, due: '2026-10-01', last: '2026-10-01', seen: 3, wrong: 1, ...extra }
}

function rule(box: number, extra: Partial<RuleProgress> = {}): RuleProgress {
  return { box, due: '2026-10-01', last: '2026-10-01', wrong: 1, right: 2, ...extra }
}

describe('intervals and due days', () => {
  it('uses 0/1/2/4/7 days for boxes 1 to 5', () => {
    expect(LEITNER_INTERVALS).toEqual({ 1: 0, 2: 1, 3: 2, 4: 4, 5: 7 })
    expect([1, 2, 3, 4, 5].map((box) => dueDay(box, TODAY))).toEqual([
      '2026-10-12',
      '2026-10-13',
      '2026-10-14',
      '2026-10-16',
      '2026-10-19',
    ])
  })

  it('counts local calendar days across a month end', () => {
    expect(dueDay(5, '2026-12-25')).toBe('2027-01-01')
  })

  it('rejects a box outside 1 to 5', () => {
    expect(() => dueDay(0, TODAY)).toThrow(/Leitner box/)
    expect(() => dueDay(6, TODAY)).toThrow(/Leitner box/)
  })

  it('is due on and after the due day', () => {
    expect(isDue({ due: '2026-10-11' }, TODAY)).toBe(true)
    expect(isDue({ due: TODAY }, TODAY)).toBe(true)
    expect(isDue({ due: '2026-10-13' }, TODAY)).toBe(false)
  })
})

describe('items', () => {
  it('puts an unseen item answered correctly in box 2, due tomorrow', () => {
    const next = leitnerUpdate(EMPTY, record('exact'), TODAY)
    expect(next.items[KEY]).toEqual({ box: 2, due: '2026-10-13', last: TODAY, seen: 1, wrong: 0 })
  })

  it('puts an unseen item answered wrongly in box 1, due today', () => {
    const next = leitnerUpdate(EMPTY, record('wrong'), TODAY)
    expect(next.items[KEY]).toEqual({ box: 1, due: TODAY, last: TODAY, seen: 1, wrong: 1 })
  })

  it.each(['exact', 'alternative'] as const)('moves up one box on %s', (outcome) => {
    const next = leitnerUpdate({ items: { [KEY]: item(3) }, rules: {} }, record(outcome), TODAY)
    expect(next.items[KEY]).toEqual({ box: 4, due: '2026-10-16', last: TODAY, seen: 4, wrong: 1 })
  })

  it('stays in box 5 when correct', () => {
    const next = leitnerUpdate({ items: { [KEY]: item(5) }, rules: {} }, record('exact'), TODAY)
    expect(next.items[KEY]).toMatchObject({ box: 5, due: '2026-10-19' })
  })

  it.each(['accent', 'article', 'diagnosis', 'typo', 'wrong'] as const)('goes back to box 1 on %s', (outcome) => {
    const next = leitnerUpdate({ items: { [KEY]: item(4) }, rules: {} }, record(outcome), TODAY)
    expect(next.items[KEY]).toEqual({ box: 1, due: TODAY, last: TODAY, seen: 4, wrong: 2 })
  })

  it('leaves other items and the input state unchanged', () => {
    const other = item(3)
    const state: LearningState = { items: { 'vocab:pull:nl-fr': other }, rules: {} }
    const next = leitnerUpdate(state, record('exact'), TODAY)
    expect(next.items['vocab:pull:nl-fr']).toBe(other)
    expect(state.items[KEY]).toBeUndefined()
  })
})

describe('answers after tips', () => {
  it('counts a correct answer after the first tip as known', () => {
    const state: LearningState = { items: { [KEY]: item(2) }, rules: { r: rule(2) } }
    const next = leitnerUpdate(state, { ...record('exact', ['r']), hints: 1 }, TODAY)
    expect(next.items[KEY]).toMatchObject({ box: 3, seen: 4, wrong: 1 })
    expect(next.rules.r).toMatchObject({ box: 3, right: 3 })
  })

  it('keeps the box of an item answered correctly after the second tip, and leaves its rules', () => {
    const state: LearningState = { items: { [KEY]: item(3) }, rules: { r: rule(2) } }
    const next = leitnerUpdate(state, { ...record('exact', ['r']), hints: 2 }, TODAY)
    expect(next.items[KEY]).toEqual({ box: 3, due: dueDay(3, TODAY), last: TODAY, seen: 4, wrong: 1 })
    expect(next.rules.r).toEqual(rule(2))
    expect(leitnerUpdate(EMPTY, { ...record('exact'), hints: 2 }, TODAY).items[KEY]).toMatchObject({ box: 1, due: TODAY })
  })

  it('handles a mistake after the second tip as any mistake', () => {
    const state: LearningState = { items: { [KEY]: item(3) }, rules: {} }
    expect(leitnerUpdate(state, { ...record('wrong'), hints: 2 }, TODAY).items[KEY]).toMatchObject({ box: 1, wrong: 2 })
  })
})

describe('repeat records', () => {
  it('change no item and no rule', () => {
    const state: LearningState = { items: { [KEY]: item(3) }, rules: { r: rule(2) } }
    expect(leitnerUpdate(state, { ...record('diagnosis', ['r'], ['r']), repeat: true }, TODAY)).toBe(state)
    expect(leitnerUpdate(state, { ...record('exact', ['r']), repeat: true }, TODAY)).toBe(state)
  })

  it('add their XP to the store and leave the boxes', () => {
    const store = createProgressStore(new FakeStorage(), () => new Date(`${TODAY}T12:00:00`), leitnerUpdate)
    store.recordAnswer('2026-2027/p1', { ...record('exact', ['r']), xp: 10 }, QUEST)
    const before = store.proefwerk('2026-2027/p1')
    store.recordAnswer('2026-2027/p1', { ...record('diagnosis', ['r'], ['r']), xp: 4, repeat: true }, QUEST)
    const after = store.proefwerk('2026-2027/p1')
    expect(after.xp).toBe(14)
    expect(store.global().totalXp).toBe(14)
    expect(after.items).toEqual(before.items)
    expect(after.rules).toEqual(before.rules)
  })
})

describe('rules', () => {
  it('moves a rule up one box on a correct answer and counts it right', () => {
    const state: LearningState = { items: {}, rules: { 'noun-gender': rule(2) } }
    const next = leitnerUpdate(state, record('exact', ['noun-gender']), TODAY)
    expect(next.rules['noun-gender']).toEqual({ box: 3, due: '2026-10-14', last: TODAY, wrong: 1, right: 3 })
  })

  it('starts an unseen rule answered correctly in box 2', () => {
    const next = leitnerUpdate(EMPTY, record('exact', ['noun-gender']), TODAY)
    expect(next.rules['noun-gender']).toEqual({ box: 2, due: '2026-10-13', last: TODAY, wrong: 0, right: 1 })
  })

  it('moves a rule up at most once per local day', () => {
    let state: LearningState = { items: {}, rules: { 'noun-gender': rule(2) } }
    state = leitnerUpdate(state, record('exact', ['noun-gender']), TODAY)
    state = leitnerUpdate(state, record('exact', ['noun-gender']), TODAY)
    expect(state.rules['noun-gender']).toMatchObject({ box: 3, right: 4 })
    state = leitnerUpdate(state, record('exact', ['noun-gender']), '2026-10-13')
    expect(state.rules['noun-gender']).toMatchObject({ box: 4, last: '2026-10-13', right: 5 })
  })

  it('puts a diagnosed rule in box 1 and counts it wrong', () => {
    const state: LearningState = { items: {}, rules: { 'noun-gender': rule(4) } }
    const next = leitnerUpdate(state, record('diagnosis', ['noun-gender'], ['noun-gender']), TODAY)
    expect(next.rules['noun-gender']).toEqual({ box: 1, due: TODAY, last: TODAY, wrong: 2, right: 2 })
  })

  it('puts the rules of an accent mistake with a diagnosis in box 1', () => {
    const next = leitnerUpdate(EMPTY, record('accent', ['elision-article'], ['elision-article']), TODAY)
    expect(next.rules['elision-article']).toEqual({ box: 1, due: TODAY, last: TODAY, wrong: 1, right: 0 })
  })

  it('does not promote a rule missed earlier today', () => {
    let state: LearningState = { items: {}, rules: { 'noun-gender': rule(3) } }
    state = leitnerUpdate(state, record('diagnosis', ['noun-gender'], ['noun-gender']), TODAY)
    state = leitnerUpdate(state, record('exact', ['noun-gender']), TODAY)
    expect(state.rules['noun-gender']).toMatchObject({ box: 1, wrong: 2, right: 3 })
  })

  it('also records a diagnosed rule the item does not list', () => {
    const next = leitnerUpdate(EMPTY, record('diagnosis', ['article-definite'], ['person-form']), TODAY)
    expect(next.rules['person-form']).toMatchObject({ box: 1, wrong: 1 })
    expect(next.rules['article-definite']).toBeUndefined()
  })

  it.each(['typo', 'wrong', 'accent', 'article'] as const)('leaves rules unchanged on %s without a diagnosis', (outcome) => {
    const known = rule(3)
    const state: LearningState = { items: {}, rules: { 'noun-gender': known } }
    const next = leitnerUpdate(state, record(outcome, ['noun-gender', 'elision-article']), TODAY)
    expect(next.rules['noun-gender']).toBe(known)
    expect(next.rules['elision-article']).toBeUndefined()
  })

  it('leaves the undiagnosed rules of a diagnosis unchanged', () => {
    const known = rule(3)
    const state: LearningState = { items: {}, rules: { 'elision-article': known } }
    const next = leitnerUpdate(state, record('diagnosis', ['noun-gender', 'elision-article'], ['noun-gender']), TODAY)
    expect(next.rules['elision-article']).toBe(known)
    expect(next.rules['noun-gender']).toMatchObject({ box: 1 })
  })
})

describe('in the store', () => {
  it('produces progress that passes the stored schema', () => {
    const store = createProgressStore(new FakeStorage(), () => new Date(2026, 9, 12, 14, 0), leitnerUpdate)
    store.recordAnswer('2026-2027/proefwerk-1', record('exact', ['noun-gender']), QUEST)
    store.recordAnswer('2026-2027/proefwerk-1', record('diagnosis', ['noun-gender'], ['person-form']), QUEST)
    const progress = store.proefwerk('2026-2027/proefwerk-1')
    expect(progress.items[KEY]).toMatchObject({ box: 1, seen: 2, wrong: 1 })
    expect(progress.rules['noun-gender']).toMatchObject({ box: 2, right: 1 })
    expect(progress.rules['person-form']).toMatchObject({ box: 1, wrong: 1 })
    expect(store.notices()).toEqual([])
  })
})

describe('masteryOf', () => {
  const seeds: Seed[] = [
    { key: 'a', topic: 'kleding', rules: [] },
    { key: 'b', topic: 'kleding', rules: [] },
    { key: 'c', topic: 'kleding', rules: [] },
    { key: 'd', topic: 'landen', rules: [] },
    // The same item from a second exercise counts once.
    { key: 'a', topic: 'kleding', rules: [] },
  ]
  const progress = { items: { a: item(4), b: item(3), d: item(5) } }

  it('counts distinct seeds in box 4 or higher', () => {
    expect(masteryOf(seeds, progress)).toEqual({ mastered: 2, total: 4, share: 0.5 })
  })

  it('limits to one topic', () => {
    expect(masteryOf(seeds, progress, 'kleding')).toEqual({ mastered: 1, total: 3, share: 1 / 3 })
  })

  it('is 0 without seeds', () => {
    expect(masteryOf([], progress, 'kleding')).toEqual({ mastered: 0, total: 0, share: 0 })
  })
})

describe('boxProgress', () => {
  it('counts every box above the first as a quarter', () => {
    expect([undefined, 1, 2, 3, 4, 5].map(boxProgress)).toEqual([0, 0, 0.25, 0.5, 0.75, 1])
  })
})

describe('progressOf', () => {
  const seeds: Seed[] = [
    { key: 'a', topic: 'kleding', rules: [] },
    { key: 'b', topic: 'kleding', rules: [] },
    { key: 'c', topic: 'kleding', rules: [] },
    { key: 'd', topic: 'landen', rules: [] },
    // The same item from a second exercise counts once.
    { key: 'a', topic: 'kleding', rules: [] },
  ]
  // a: 0.75, b: 0.5, c: unseen, d: 1; e is stored but no seed of these.
  const progress = { items: { a: item(4), b: item(3), d: item(5), e: item(5) } }

  it('averages the box progress over the distinct seeds', () => {
    expect(progressOf(seeds, progress)).toEqual({ practised: 3, total: 4, share: 2.25 / 4 })
  })

  it('limits to one topic', () => {
    expect(progressOf(seeds, progress, 'kleding')).toEqual({ practised: 2, total: 3, share: 1.25 / 3 })
  })

  it('moves with a first correct answer but not with an item in box 1', () => {
    expect(progressOf(seeds, { items: { c: item(1) } }).share).toBe(0)
    expect(progressOf(seeds, { items: { c: item(2) } }).share).toBe(0.25 / 4)
  })

  it('is 0 without seeds', () => {
    expect(progressOf([], progress, 'kleding')).toEqual({ practised: 0, total: 0, share: 0 })
  })
})
