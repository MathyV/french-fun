// The daily XP goal and the daily streak: adding XP, day boundaries, gaps of days, the status shown today, what a
// round did, and the store keeping both across answers and days.
import { describe, expect, it } from 'vitest'
import {
  addDailyXp,
  createProgressStore,
  DAILY_GOAL_XP,
  dailyStatus,
  GLOBAL_DOC,
  GLOBAL_DOC_VERSION,
  GLOBAL_KEY,
  loadDoc,
  roundDaily,
} from '../src/core/progress/index.ts'
import type { AnswerRecord, AnswerUpdate, DailyState } from '../src/core/progress/index.ts'
import type { QuestContext } from '../src/core/progress/index.ts'
/** An answer's exercise, the only one of its proefwerk: today's quest (2026-10-12) is then "foutloos". */
const QUEST: QuestContext = { exerciseId: 'woordenschat', exercises: [{ id: 'woordenschat', family: null, typed: false }], ruleIds: [] }
import { FakeStorage } from './progress-fake-storage.ts'

const GOAL = 50
const EMPTY: DailyState = { daily: null, streak: { current: 0, best: 0, last: null } }

/** Adds each [day, xp] in turn. */
function play(start: DailyState, answers: readonly [string, number][]): DailyState {
  return answers.reduce((state, [day, xp]) => addDailyXp(state, xp, day, GOAL), start)
}

describe('addDailyXp', () => {
  it('adds XP to today and starts a streak of 1 when the goal is reached', () => {
    const half = addDailyXp(EMPTY, 30, '2026-10-12', GOAL)
    expect(half).toEqual({ daily: { day: '2026-10-12', xp: 30 }, streak: EMPTY.streak })
    const full = addDailyXp(half, 20, '2026-10-12', GOAL)
    expect(full).toEqual({ daily: { day: '2026-10-12', xp: 50 }, streak: { current: 1, best: 1, last: '2026-10-12' } })
  })

  it('counts a day once, however much more XP it earns', () => {
    const state = play(EMPTY, [['2026-10-12', 60], ['2026-10-12', 60], ['2026-10-12', 0]])
    expect(state).toEqual({ daily: { day: '2026-10-12', xp: 120 }, streak: { current: 1, best: 1, last: '2026-10-12' } })
  })

  it('starts the XP of a new day at 0', () => {
    const state = play(EMPTY, [['2026-10-12', 40], ['2026-10-13', 15]])
    expect(state.daily).toEqual({ day: '2026-10-13', xp: 15 })
    expect(state.streak.current).toBe(0)
  })

  it('grows the streak on consecutive days, across a month and a year boundary', () => {
    const state = play(EMPTY, [['2026-12-30', 50], ['2026-12-31', 50], ['2027-01-01', 50]])
    expect(state.streak).toEqual({ current: 3, best: 3, last: '2027-01-01' })
  })

  it('starts again at 1 after a gap of a day, keeping the best', () => {
    const three = play(EMPTY, [['2026-10-10', 50], ['2026-10-11', 50], ['2026-10-12', 50]])
    const after = play(three, [['2026-10-14', 50]])
    expect(after.streak).toEqual({ current: 1, best: 3, last: '2026-10-14' })
  })

  it('starts again at 1 after a gap of many days', () => {
    const one = play(EMPTY, [['2026-10-10', 50]])
    expect(play(one, [['2026-11-20', 50]]).streak).toEqual({ current: 1, best: 1, last: '2026-11-20' })
  })

  it('does not count a day whose XP stays below the goal, which breaks the streak', () => {
    const state = play(EMPTY, [['2026-10-10', 50], ['2026-10-11', 49], ['2026-10-12', 50]])
    expect(state.streak).toEqual({ current: 1, best: 1, last: '2026-10-12' })
  })

  it('leaves the streak alone when the clock went back to before the last counted day', () => {
    const state = play(EMPTY, [['2026-10-12', 50]])
    expect(play(state, [['2026-10-11', 50]]).streak).toEqual(state.streak)
  })

  it('uses DAILY_GOAL_XP by default', () => {
    expect(addDailyXp(EMPTY, DAILY_GOAL_XP - 1, '2026-10-12').streak.current).toBe(0)
    expect(addDailyXp(EMPTY, DAILY_GOAL_XP, '2026-10-12').streak.current).toBe(1)
  })

  it('throws on negative or non-finite XP', () => {
    expect(() => addDailyXp(EMPTY, -1, '2026-10-12')).toThrow()
    expect(() => addDailyXp(EMPTY, Number.NaN, '2026-10-12')).toThrow()
  })
})

describe('dailyStatus', () => {
  const twoDays = play(EMPTY, [['2026-10-11', 50], ['2026-10-12', 70]])

  it('shows today\'s XP and the streak on the day it was counted', () => {
    expect(dailyStatus(twoDays, '2026-10-12', GOAL)).toEqual({ xp: 70, goal: GOAL, reached: true, streak: 2, best: 2 })
  })

  it('keeps the streak the next day, before the goal is reached', () => {
    expect(dailyStatus(twoDays, '2026-10-13', GOAL)).toEqual({ xp: 0, goal: GOAL, reached: false, streak: 2, best: 2 })
  })

  it('shows the streak as lost once a whole day went by without the goal', () => {
    expect(dailyStatus(twoDays, '2026-10-14', GOAL)).toEqual({ xp: 0, goal: GOAL, reached: false, streak: 0, best: 2 })
  })

  it('is empty before the first answer', () => {
    expect(dailyStatus(EMPTY, '2026-10-12')).toEqual({ xp: 0, goal: DAILY_GOAL_XP, reached: false, streak: 0, best: 0 })
  })
})

describe('roundDaily', () => {
  it('signals the round that reached the goal', () => {
    const before = play(EMPTY, [['2026-10-11', 50], ['2026-10-12', 20]])
    const after = play(before, [['2026-10-12', 40]])
    expect(roundDaily(before, after, '2026-10-12', GOAL)).toEqual({ goalReachedThisRound: true, streak: 2, newBest: true })
  })

  it('does not signal a round after the goal was already reached', () => {
    const before = play(EMPTY, [['2026-10-12', 50]])
    const after = play(before, [['2026-10-12', 40]])
    expect(roundDaily(before, after, '2026-10-12', GOAL)).toEqual({ goalReachedThisRound: false, streak: 1, newBest: false })
  })

  it('does not signal a round that stays below the goal', () => {
    const after = play(EMPTY, [['2026-10-12', 40]])
    expect(roundDaily(EMPTY, after, '2026-10-12', GOAL).goalReachedThisRound).toBe(false)
  })

  it('signals a round across midnight that reached the goal of the new day', () => {
    const before = play(EMPTY, [['2026-10-11', 50]])
    const after = play(before, [['2026-10-11', 10], ['2026-10-12', 50]])
    expect(roundDaily(before, after, '2026-10-12', GOAL)).toEqual({ goalReachedThisRound: true, streak: 2, newBest: true })
  })

  it('is no new best when the streak only matches an earlier one', () => {
    const before = play(EMPTY, [['2026-10-01', 50], ['2026-10-05', 0]])
    const after = play(before, [['2026-10-05', 50]])
    expect(roundDaily(before, after, '2026-10-05', GOAL)).toEqual({ goalReachedThisRound: true, streak: 1, newBest: false })
  })
})

describe('the store keeps the daily goal and the streak', () => {
  const record: AnswerRecord = { itemKey: 'vocab:echarpe:nl-fr', outcome: 'exact', xp: 40, rules: [], brokenRules: [] }
  const keep: AnswerUpdate = (state) => state

  it('adds every answer\'s XP to the day of the clock and saves it', () => {
    let now = new Date(2026, 9, 12, 23, 59)
    const storage = new FakeStorage()
    const store = createProgressStore(storage, () => now, keep)
    store.recordAnswer('2026-2027/proefwerk-1', record, QUEST)
    store.recordAnswer('2026-2027/proefwerk-1', record, QUEST)
    expect(store.global().daily).toEqual({ day: '2026-10-12', xp: 80 })
    expect(store.global().streak).toEqual({ current: 1, best: 1, last: '2026-10-12' })
    now = new Date(2026, 9, 13, 0, 1)
    store.recordAnswer('2026-2027/proefwerk-2', record, QUEST)
    expect(store.global().daily).toEqual({ day: '2026-10-13', xp: 40 })
    store.recordAnswer('2026-2027/proefwerk-2', record, QUEST)
    expect(store.global().streak).toEqual({ current: 2, best: 2, last: '2026-10-13' })
    expect(JSON.parse(storage.data.get(GLOBAL_KEY) ?? 'null')).toEqual({ version: GLOBAL_DOC_VERSION, data: store.global() })
  })
})

describe('migration of the global document to version 3', () => {
  it('adds no daily XP and an empty streak', () => {
    const storage = new FakeStorage({
      [GLOBAL_KEY]: JSON.stringify({ version: 2, data: { totalXp: 90, settings: { muted: false, autoSpeak: true, onlyTyping: true } } }),
    })
    const result = loadDoc(storage, GLOBAL_DOC, new Date(2026, 9, 12))
    expect(result.notices).toEqual([])
    expect(result.value).toEqual({
      totalXp: 90,
      bestXp: 90,
      settings: { muted: false, autoSpeak: true, onlyTyping: true },
      daily: null,
      streak: { current: 0, best: 0, last: null },
      badges: { earned: {}, run: { current: 0, best: 0 }, corrected: 0, rounds: 0, perfectRounds: 0, roundEnds: [] },
      quest: null,
      coco: { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje', background: null, title: null },
      bought: [],
      seenUnlocks: ['sjaal'],
    })
  })

  it('resets a version 2 document that does not match the version 2 shape', () => {
    const storage = new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 2, data: { totalXp: 90, settings: { muted: false } } }) })
    const result = loadDoc(storage, GLOBAL_DOC, new Date(2026, 9, 12))
    expect(result.notices).toMatchObject([{ kind: 'reset', reason: 'migration-failed' }])
  })

  it('rejects a streak whose best is below the current one, or whose last day does not match its length', () => {
    const doc = (streak: unknown) =>
      new FakeStorage({
        [GLOBAL_KEY]: JSON.stringify({
          version: GLOBAL_DOC_VERSION,
          data: { ...GLOBAL_DOC.empty(), streak },
        }),
      })
    for (const streak of [
      { current: 3, best: 2, last: '2026-10-12' },
      { current: 1, best: 1, last: null },
      { current: 0, best: 1, last: '2026-10-12' },
    ]) {
      expect(loadDoc(doc(streak), GLOBAL_DOC, new Date(2026, 9, 12)).notices).toMatchObject([{ kind: 'reset', reason: 'invalid' }])
    }
  })
})
