// Badges: the definitions, the counters kept per answer, the evaluation at the end of a round, the views the UI
// shows, and the store recording them in the global document.
import { describe, expect, it } from 'vitest'
import type { Seed } from '../src/core/generators/types.ts'
import {
  BADGES,
  badgeAnswer,
  badgeKey,
  badgeRoundEnd,
  badgeViews,
  createProgressStore,
  GLOBAL_DOC,
  GLOBAL_KEY,
  HOUR_MS,
  loadDoc,
  lowestTopicShare,
  newBadges,
  ROUNDS_IN_HOUR,
  roundsWithinHour,
} from '../src/core/progress/index.ts'
import type {
  AnswerRecord,
  BadgeProgress,
  BadgeStats,
  GlobalProgress,
  ProefwerkProgress,
  RoundEnd,
} from '../src/core/progress/index.ts'
import type { QuestContext } from '../src/core/progress/index.ts'
/** An answer's exercise, the only one of its proefwerk: today's quest (2026-10-12) is then "foutloos". */
const QUEST: QuestContext = { exerciseId: 'woordenschat', exercises: [{ id: 'woordenschat', family: null, typed: false }], ruleIds: [] }
import { FakeStorage } from './progress-fake-storage.ts'

const PW = '2026-2027/proefwerk-1'
const TODAY = '2026-10-12'
const NOW = new Date(2026, 9, 12, 14, 0)

function badges(patch: Partial<BadgeProgress> = {}): BadgeProgress {
  return { earned: {}, run: { current: 0, best: 0 }, corrected: 0, roundEnds: [], ...patch }
}

function global(patch: Partial<GlobalProgress> = {}): GlobalProgress {
  return { ...GLOBAL_DOC.empty(), ...patch }
}

function proefwerk(patch: Partial<ProefwerkProgress> = {}): ProefwerkProgress {
  return { xp: 0, items: {}, rules: {}, exercises: {}, ...patch }
}

const END: RoundEnd = { perfect: false, kind: 'exercise', exercises: [], ruleIds: [], seeds: [] }

function stats(patch: Partial<BadgeStats> = {}): BadgeStats {
  return {
    totalXp: 0,
    bestDailyStreak: 0,
    bestRun: 0,
    corrected: 0,
    roundEnds: [],
    perfectRound: false,
    proefwerk: { allExercisesPlayed: false, lowestTopicShare: 0 },
    ...patch,
  }
}

function earnedBy(s: BadgeStats): string[] {
  return BADGES.filter((badge) => badge.earned(s)).map((badge) => badge.id)
}

describe('badge definitions', () => {
  it('have unique kebab-case ids, a Dutch name of one to four words and one sentence of description', () => {
    expect(new Set(BADGES.map((badge) => badge.id)).size).toBe(BADGES.length)
    for (const badge of BADGES) {
      expect(badge.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      expect(badge.name.split(' ').length).toBeLessThanOrEqual(4)
      expect(badge.description).toMatch(/^[^.]+\.$/)
      expect(badge.icon).not.toBe('')
    }
  })

  it('earns nothing from nothing', () => {
    expect(earnedBy(stats())).toEqual([])
  })

  it.each([
    ['eerste-ronde', stats({ roundEnds: [1] })],
    ['foutloze-ronde', stats({ perfectRound: true })],
    ['alles-geprobeerd', stats({ proefwerk: { allExercisesPlayed: true, lowestTopicShare: 0 } })],
    ['proefwerk-pro', stats({ proefwerk: { allExercisesPlayed: false, lowestTopicShare: 0.25 } })],
    ['zeven-dagen', stats({ bestDailyStreak: 7 })],
    ['foutenjager', stats({ corrected: 20 })],
  ])('earns %s exactly at its threshold', (id, s) => {
    expect(earnedBy(s)).toEqual([id])
  })

  it('earns the runs of correct answers at 10 and 25', () => {
    expect(earnedBy(stats({ bestRun: 9 }))).toEqual([])
    expect(earnedBy(stats({ bestRun: 10 }))).toEqual(['tien-op-rij'])
    expect(earnedBy(stats({ bestRun: 24 }))).toEqual(['tien-op-rij'])
    expect(earnedBy(stats({ bestRun: 25 }))).toEqual(['tien-op-rij', 'vijfentwintig-op-rij'])
  })

  it('earns the XP badges at 100, 500 and 1000 XP', () => {
    expect(earnedBy(stats({ totalXp: 99.5 }))).toEqual([])
    expect(earnedBy(stats({ totalXp: 100 }))).toEqual(['xp-100'])
    expect(earnedBy(stats({ totalXp: 999 }))).toEqual(['xp-100', 'xp-500'])
    expect(earnedBy(stats({ totalXp: 1000 }))).toEqual(['xp-100', 'xp-500', 'xp-1000'])
  })

  it('stays short of the thresholds just below them', () => {
    expect(earnedBy(stats({ bestDailyStreak: 6, corrected: 19, proefwerk: { allExercisesPlayed: false, lowestTopicShare: 0.24 } }))).toEqual([])
  })
})

describe('roundsWithinHour', () => {
  const start = NOW.getTime()
  const ends = (gapMinutes: number) => Array.from({ length: ROUNDS_IN_HOUR }, (_, i) => start + i * gapMinutes * 60_000)

  it('needs five round ends at most one hour apart', () => {
    expect(roundsWithinHour(ends(15))).toBe(true)
    expect(roundsWithinHour(ends(16))).toBe(false)
    expect(roundsWithinHour(ends(1).slice(1))).toBe(false)
    expect(roundsWithinHour([start, start + HOUR_MS / 2, start + HOUR_MS / 2, start + HOUR_MS, start + HOUR_MS])).toBe(true)
  })

  it('looks at the last five only, and not at a clock that went back', () => {
    expect(roundsWithinHour([0, ...ends(10)])).toBe(true)
    expect(roundsWithinHour([start, start - 1, start - 2, start - 3, start - 4])).toBe(false)
  })
})

describe('badgeAnswer', () => {
  it('counts correct answers in a row and keeps the longest run', () => {
    let state = badges()
    for (const outcome of ['exact', 'alternative', 'exact', 'typo', 'exact'] as const) state = badgeAnswer(state, outcome, false)
    expect(state.run).toEqual({ current: 1, best: 3 })
  })

  it('ends the run on every outcome that counts as a mistake', () => {
    for (const outcome of ['accent', 'article', 'diagnosis', 'typo', 'wrong'] as const) {
      expect(badgeAnswer(badges({ run: { current: 4, best: 4 } }), outcome, false).run).toEqual({ current: 0, best: 4 })
    }
  })

  it('counts a repeat answered correctly as a corrected mistake, and nothing else', () => {
    expect(badgeAnswer(badges(), 'exact', true).corrected).toBe(1)
    expect(badgeAnswer(badges(), 'alternative', true).corrected).toBe(1)
    expect(badgeAnswer(badges(), 'wrong', true).corrected).toBe(0)
    expect(badgeAnswer(badges(), 'exact', false).corrected).toBe(0)
  })
})

describe('lowestTopicShare', () => {
  const seeds: Seed[] = [
    { key: 'a', topic: 'x', rules: [] },
    { key: 'b', topic: 'x', rules: [] },
    { key: 'c', topic: 'y', rules: [] },
  ]
  const item = (box: number) => ({ box, due: TODAY, last: TODAY, seen: 1, wrong: 0 })

  it('is the progress of the weakest topic', () => {
    expect(lowestTopicShare(seeds, { items: { a: item(5), b: item(5), c: item(3) } })).toBe(0.5)
    expect(lowestTopicShare(seeds, { items: { a: item(5), b: item(1), c: item(5) } })).toBe(0.5)
    expect(lowestTopicShare(seeds, { items: {} })).toBe(0)
  })

  it('is 0 without seeds', () => {
    expect(lowestTopicShare([], { items: {} })).toBe(0)
  })
})

describe('badgeRoundEnd', () => {
  it('keeps the last five round end times and earns the first round on today', () => {
    const before = global({ badges: badges({ roundEnds: [1, 2, 3, 4, 5] }) })
    const after = badgeRoundEnd(before, PW, proefwerk(), END, NOW, TODAY)
    expect(after.roundEnds).toEqual([2, 3, 4, 5, NOW.getTime()])
    expect(after.earned).toEqual({ 'eerste-ronde': TODAY })
  })

  it('reads XP, the daily streak and the counters from the global progress', () => {
    const before = global({
      totalXp: 120,
      streak: { current: 7, best: 7, last: TODAY },
      badges: badges({ run: { current: 0, best: 12 }, corrected: 20 }),
    })
    const after = badgeRoundEnd(before, PW, proefwerk(), { ...END, perfect: true }, NOW, TODAY)
    expect(Object.keys(after.earned).sort()).toEqual(
      ['eerste-ronde', 'foutenjager', 'foutloze-ronde', 'tien-op-rij', 'xp-100', 'zeven-dagen'].sort(),
    )
  })

  it('never takes an earned badge away nor changes its day', () => {
    const before = global({ badges: badges({ earned: { 'xp-100': '2026-09-01', 'eerste-ronde': '2026-09-01' } }) })
    expect(badgeRoundEnd(before, PW, proefwerk(), END, NOW, TODAY).earned).toEqual(before.badges.earned)
  })

  it('earns "alles geprobeerd" once every exercise of the proefwerk has a finished round', () => {
    const end = { ...END, exercises: [{ id: 'a', family: null, typed: false }, { id: 'b', family: null, typed: false }] }
    const played = (ids: string[]) =>
      proefwerk({ exercises: Object.fromEntries(ids.map((id) => [id, { plays: 1, last: TODAY, typed: [] }])) })
    expect(badgeRoundEnd(global(), PW, played(['a']), end, NOW, TODAY).earned['alles-geprobeerd']).toBeUndefined()
    expect(badgeRoundEnd(global(), PW, played(['a', 'b']), end, NOW, TODAY).earned['alles-geprobeerd']).toBe(TODAY)
    expect(badgeRoundEnd(global(), PW, played([]), END, NOW, TODAY).earned['alles-geprobeerd']).toBeUndefined()
  })

  it('earns the mastery badge of the proefwerk of the round only', () => {
    const seeds: Seed[] = [{ key: 'a', topic: 'x', rules: [] }]
    const progress = proefwerk({ items: { a: { box: 2, due: TODAY, last: TODAY, seen: 1, wrong: 0 } } })
    const earned = badgeRoundEnd(global(), PW, progress, { ...END, seeds }, NOW, TODAY).earned
    expect(earned[`proefwerk-pro:${PW}`]).toBe(TODAY)
    expect(Object.keys(earned).filter((key) => key.startsWith('proefwerk-pro'))).toHaveLength(1)
  })
})

describe('badge views', () => {
  it('lists every badge, with the mastery badge of the given proefwerk', () => {
    const views = badgeViews({ 'xp-100': '2026-09-01', 'proefwerk-pro:2026-2027/proefwerk-2': TODAY }, PW)
    expect(views.map((view) => view.key)).toEqual(BADGES.map((badge) => badgeKey(badge, PW)))
    expect(views.find((view) => view.key === 'xp-100')?.earnedOn).toBe('2026-09-01')
    expect(views.find((view) => view.key === `proefwerk-pro:${PW}`)?.earnedOn).toBeNull()
  })

  it('newBadges lists what was earned in between, in the order of the definitions', () => {
    const before = { 'eerste-ronde': '2026-09-01' }
    const after = { ...before, 'xp-100': TODAY, 'foutloze-ronde': TODAY }
    expect(newBadges(before, after, PW).map((view) => view.key)).toEqual(['foutloze-ronde', 'xp-100'])
    expect(newBadges(after, after, PW)).toEqual([])
  })
})

describe('the store and badges', () => {
  const ANSWER: AnswerRecord = { itemKey: 'k', outcome: 'exact', xp: 10, rules: [], brokenRules: [] }
  const identity = (state: Pick<ProefwerkProgress, 'items' | 'rules'>) => state

  it('counts runs and corrections per answer and awards badges at the round end, then saves them', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, () => NOW, identity)
    for (let i = 0; i < 10; i++) store.recordAnswer(PW, ANSWER, QUEST)
    store.recordAnswer(PW, { ...ANSWER, outcome: 'wrong', xp: 0 }, QUEST)
    store.recordAnswer(PW, { ...ANSWER, repeat: true }, QUEST)
    expect(store.global().badges).toMatchObject({ run: { current: 1, best: 10 }, corrected: 1, earned: {} })

    store.recordRoundEnd(PW, 'woordenschat', { perfect: false, kind: 'exercise', ...QUEST, seeds: [] })
    const earned = store.global().badges.earned
    expect(Object.keys(earned).sort()).toEqual(['alles-geprobeerd', 'eerste-ronde', 'tien-op-rij', 'xp-100'])
    expect(store.global().badges.roundEnds).toEqual([NOW.getTime()])
    expect(JSON.parse(storage.data.get(GLOBAL_KEY) ?? '').data).toEqual(store.global())
  })

  it('awards badges at the end of a rule round, which counts no exercise as played', () => {
    const store = createProgressStore(new FakeStorage(), () => NOW, identity)
    store.recordAnswer(PW, ANSWER, QUEST)
    store.recordRoundEnd(PW, null, { perfect: true, kind: 'rule', exercises: QUEST.exercises, ruleIds: [], seeds: [] })
    expect(Object.keys(store.global().badges.earned).sort()).toEqual(['eerste-ronde', 'foutloze-ronde'])
    expect(store.proefwerk(PW).exercises).toEqual({})
  })

  it('migrates a version 3 document to empty badges', () => {
    const v3 = {
      totalXp: 300,
      settings: { muted: false, autoSpeak: true, onlyTyping: false },
      daily: { day: TODAY, xp: 20 },
      streak: { current: 2, best: 9, last: TODAY },
    }
    const result = loadDoc(new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 3, data: v3 }) }), GLOBAL_DOC, NOW)
    expect(result.notices).toEqual([])
    expect(result.value).toEqual({ ...v3, bestXp: 300, badges: badges(), quest: null, coco: { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje' } })
  })

  it('rejects stored badge counters that cannot be', () => {
    const doc = (patch: Partial<BadgeProgress>) =>
      new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: GLOBAL_DOC.version, data: global({ badges: badges(patch) }) }) })
    for (const patch of [
      { run: { current: 3, best: 2 } },
      { roundEnds: [1, 2, 3, 4, 5, 6] },
      { earned: { 'xp-100': 'gisteren' } },
      { corrected: -1 },
    ]) {
      expect(loadDoc(doc(patch), GLOBAL_DOC, NOW).notices).toMatchObject([{ kind: 'reset', reason: 'invalid' }])
    }
  })
})
