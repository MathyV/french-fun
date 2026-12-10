// Badges: the definitions, the counters kept per answer, the evaluation at the end of a round, the views the UI
// shows, and the store recording them in the global document.
import { describe, expect, it } from 'vitest'
import type { Seed } from '../src/core/generators/types.ts'
import {
  BADGES,
  badgeAnswer,
  badgeKey,
  badgeRoundEnd,
  badgeStats,
  badgeViews,
  createProgressStore,
  GLOBAL_DOC,
  GLOBAL_KEY,
  HOUR_MS,
  levelOf,
  loadDoc,
  lowestTopicShare,
  newBadges,
  ROUNDS_IN_HOUR,
  roundsWithinHour,
} from '../src/core/progress/index.ts'
import type {
  AnswerRecord,
  BadgeLevel,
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
  return { earned: {}, run: { current: 0, best: 0 }, corrected: 0, rounds: 0, perfectRounds: 0, roundEnds: [], ...patch }
}

/** A stored badge level. */
function at(level: number, day = TODAY): BadgeLevel {
  return { level, day }
}

/** The level of every badge reached, by key. */
function levels(earned: Readonly<Record<string, BadgeLevel>>): Record<string, number> {
  return Object.fromEntries(Object.entries(earned).map(([key, stored]) => [key, stored.level]))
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
    bestXp: 0,
    bestDailyStreak: 0,
    bestRun: 0,
    corrected: 0,
    rounds: 0,
    perfectRounds: 0,
    roundEnds: [],
    proefwerk: { allExercisesPlayed: false, lowestTopicShare: 0 },
    ...patch,
  }
}

/** The level every badge reaches under `s`, for the badges above level 0. */
function reached(s: BadgeStats): Record<string, number> {
  return Object.fromEntries(BADGES.map((badge) => [badge.id, levelOf(badge, badge.value(s))]).filter(([, level]) => level !== 0))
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

  it('have one level, or five rising ones', () => {
    for (const badge of BADGES) {
      expect([1, 5]).toContain(badge.levels.length)
      for (let i = 1; i < badge.levels.length; i++) expect(badge.levels[i]).toBeGreaterThan(badge.levels[i - 1])
    }
  })

  it('reach nothing from nothing', () => {
    expect(reached(stats())).toEqual({})
  })

  it.each([
    ['rondes', (n: number) => stats({ rounds: n }), [1, 10, 25, 50, 100]],
    ['foutloze-rondes', (n: number) => stats({ perfectRounds: n }), [1, 5, 10, 25, 50]],
    ['juist-op-rij', (n: number) => stats({ bestRun: n }), [10, 25, 50, 100, 200]],
    ['dagen-op-rij', (n: number) => stats({ bestDailyStreak: n }), [3, 7, 14, 30, 60]],
    ['foutenjager', (n: number) => stats({ corrected: n }), [20, 50, 100, 250, 500]],
    ['xp', (n: number) => stats({ bestXp: n }), [100, 500, 1000, 2500, 5000]],
    [
      'proefwerk-pro',
      (n: number) => stats({ proefwerk: { allExercisesPlayed: false, lowestTopicShare: n } }),
      [0.25, 0.5, 0.7, 0.85, 1],
    ],
  ] as const)('reaches every level of %s exactly at its threshold', (id, of, thresholds) => {
    thresholds.forEach((threshold, index) => {
      expect(reached(of(threshold)), `${id} at ${threshold}`).toEqual({ [id]: index + 1 })
      expect(reached(of(threshold * 0.99))[id] ?? 0, `${id} below ${threshold}`).toBe(index)
    })
    expect(reached(of(thresholds[4] * 10))).toEqual({ [id]: 5 })
  })

  it('reaches the badges earned once at their condition', () => {
    expect(reached(stats({ proefwerk: { allExercisesPlayed: true, lowestTopicShare: 0 } }))).toEqual({ 'alles-geprobeerd': 1 })
    const hour = Array.from({ length: ROUNDS_IN_HOUR }, (_, i) => i * 60_000)
    expect(reached(stats({ roundEnds: hour }))).toEqual({ 'vijf-per-uur': 1 })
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
  it('counts the round, keeps the last five round end times and raises the rounds badge on today', () => {
    const before = global({ badges: badges({ rounds: 5, roundEnds: [1, 2, 3, 4, 5] }) })
    const after = badgeRoundEnd(before, PW, proefwerk(), END, NOW, TODAY)
    expect(after.roundEnds).toEqual([2, 3, 4, 5, NOW.getTime()])
    expect(after).toMatchObject({ rounds: 6, perfectRounds: 0 })
    expect(after.earned).toEqual({ rondes: at(1) })
  })

  it('counts a perfect round, and at least the plays of the proefwerk as rounds', () => {
    const played = proefwerk({ exercises: { a: { plays: 7, last: TODAY, typed: [] }, b: { plays: 4, last: TODAY, typed: [] } } })
    const after = badgeRoundEnd(global({ badges: badges({ rounds: 2 }) }), PW, played, { ...END, perfect: true }, NOW, TODAY)
    expect(after).toMatchObject({ rounds: 11, perfectRounds: 1 })
    expect(levels(after.earned)).toEqual({ rondes: 2, 'foutloze-rondes': 1 })
  })

  it('reads XP, the daily streak and the counters from the global progress', () => {
    const before = global({
      bestXp: 520,
      streak: { current: 7, best: 7, last: TODAY },
      badges: badges({ run: { current: 0, best: 30 }, corrected: 20 }),
    })
    const after = badgeRoundEnd(before, PW, proefwerk(), END, NOW, TODAY)
    expect(levels(after.earned)).toEqual({ rondes: 1, 'juist-op-rij': 2, 'dagen-op-rij': 2, foutenjager: 1, xp: 2 })
  })

  it('raises a level on today and never lowers one nor changes the day of one that stays', () => {
    const before = global({ bestXp: 600, badges: badges({ rounds: 3, earned: { xp: at(1, '2026-09-01'), rondes: at(3, '2026-09-01') } }) })
    const after = badgeRoundEnd(before, PW, proefwerk(), END, NOW, TODAY)
    expect(after.earned).toEqual({ xp: at(2), rondes: at(3, '2026-09-01') })
  })

  it('earns "alles geprobeerd" once every exercise of the proefwerk has a finished round', () => {
    const end = { ...END, exercises: [{ id: 'a', family: null, typed: false }, { id: 'b', family: null, typed: false }] }
    const played = (ids: string[]) =>
      proefwerk({ exercises: Object.fromEntries(ids.map((id) => [id, { plays: 1, last: TODAY, typed: [] }])) })
    expect(badgeRoundEnd(global(), PW, played(['a']), end, NOW, TODAY).earned['alles-geprobeerd']).toBeUndefined()
    expect(badgeRoundEnd(global(), PW, played(['a', 'b']), end, NOW, TODAY).earned['alles-geprobeerd']).toEqual(at(1))
    expect(badgeRoundEnd(global(), PW, played([]), END, NOW, TODAY).earned['alles-geprobeerd']).toBeUndefined()
  })

  it('raises the mastery badge of the proefwerk of the round only, by its weakest topic', () => {
    const seeds: Seed[] = [{ key: 'a', topic: 'x', rules: [] }, { key: 'b', topic: 'y', rules: [] }]
    const item = (box: number) => ({ box, due: TODAY, last: TODAY, seen: 1, wrong: 0 })
    const progress = proefwerk({ items: { a: item(2), b: item(5) } })
    const earned = badgeRoundEnd(global(), PW, progress, { ...END, seeds }, NOW, TODAY).earned
    expect(earned[`proefwerk-pro:${PW}`]).toEqual(at(1))
    expect(Object.keys(earned).filter((key) => key.startsWith('proefwerk-pro'))).toHaveLength(1)
    const strong = proefwerk({ items: { a: item(5), b: item(5) } })
    expect(badgeRoundEnd(global(), PW, strong, { ...END, seeds }, NOW, TODAY).earned[`proefwerk-pro:${PW}`]).toEqual(at(5))
  })
})

describe('badge views', () => {
  it('lists every badge, with the mastery badge of the given proefwerk', () => {
    const earned = { xp: at(1, '2026-09-01'), 'proefwerk-pro:2026-2027/proefwerk-2': at(1) }
    const views = badgeViews(earned, stats({ bestXp: 137.5 }), PW)
    expect(views.map((view) => view.key)).toEqual(BADGES.map((badge) => badgeKey(badge, PW)))
    expect(views.find((view) => view.key === `proefwerk-pro:${PW}`)?.earnedOn).toBeNull()
    expect(views.find((view) => view.key === 'xp')).toMatchObject({
      levelCount: 5,
      level: 1,
      levelName: 'brons',
      earnedOn: '2026-09-01',
      next: { name: 'zilver', goal: '500 XP', value: '137', target: '500' },
    })
  })

  it('shows the first level of a locked counting badge, nothing more at the highest and no levels for one earned once', () => {
    const views = badgeViews({ 'juist-op-rij': at(5), 'vijf-per-uur': at(1) }, stats({ bestRun: 240, rounds: 0 }), PW)
    const view = (key: string) => views.find((candidate) => candidate.key === key)
    expect(view('rondes')).toMatchObject({ level: 0, levelName: null, earnedOn: null, next: { name: 'brons', goal: '1 ronde uitgespeeld', value: '0', target: '1' } })
    expect(view('juist-op-rij')).toMatchObject({ level: 5, levelName: 'diamant', next: null })
    expect(view('vijf-per-uur')).toMatchObject({ levelCount: 1, level: 1, levelName: null, earnedOn: TODAY, next: null })
  })

  it('shows the mastery progress in percent', () => {
    const views = badgeViews({}, stats({ proefwerk: { allExercisesPlayed: false, lowestTopicShare: 0.375 } }), PW)
    expect(views.find((view) => view.key === `proefwerk-pro:${PW}`)?.next).toEqual({
      name: 'brons',
      goal: 'elk onderwerp op minstens 25%',
      value: '37%',
      target: '25%',
    })
  })

  it('newBadges lists the badges whose level rose, with the level reached, in the order of the definitions', () => {
    const before = { rondes: at(1, '2026-09-01'), 'juist-op-rij': at(1, '2026-09-01') }
    const after = { ...before, xp: at(1), 'foutloze-rondes': at(1), 'juist-op-rij': at(3), 'vijf-per-uur': at(1) }
    expect(newBadges(before, after, PW)).toEqual([
      { key: 'foutloze-rondes', icon: '⭐', title: 'Foutloze rondes (brons)' },
      { key: 'juist-op-rij', icon: '🎯', title: 'Juist op rij (goud)' },
      { key: 'vijf-per-uur', icon: '⏱️', title: '5 rondes per uur' },
      { key: 'xp', icon: '⚡', title: 'XP (brons)' },
    ])
    expect(newBadges(after, after, PW)).toEqual([])
  })

  it('badgeStats reads the counters and the proefwerk of the home', () => {
    const progress = proefwerk({ exercises: { a: { plays: 1, last: TODAY, typed: [] } } })
    const g = global({ bestXp: 40, streak: { current: 1, best: 4, last: TODAY }, badges: badges({ rounds: 3, perfectRounds: 2, corrected: 5, run: { current: 1, best: 9 } }) })
    expect(badgeStats(g, progress, ['a'], [])).toEqual(
      stats({ bestXp: 40, bestDailyStreak: 4, bestRun: 9, corrected: 5, rounds: 3, perfectRounds: 2, proefwerk: { allExercisesPlayed: true, lowestTopicShare: 0 } }),
    )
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
    expect(store.global().badges).toMatchObject({ run: { current: 1, best: 10 }, corrected: 1, rounds: 0, earned: {} })

    store.recordRoundEnd(PW, 'woordenschat', { perfect: false, kind: 'exercise', ...QUEST, seeds: [] })
    expect(levels(store.global().badges.earned)).toEqual({ 'alles-geprobeerd': 1, rondes: 1, 'juist-op-rij': 1, xp: 1 })
    expect(store.global().badges).toMatchObject({ rounds: 1, perfectRounds: 0, roundEnds: [NOW.getTime()] })
    expect(JSON.parse(storage.data.get(GLOBAL_KEY) ?? '').data).toEqual(store.global())
  })

  it('awards badges at the end of a rule round, which counts no exercise as played', () => {
    const store = createProgressStore(new FakeStorage(), () => NOW, identity)
    store.recordAnswer(PW, ANSWER, QUEST)
    store.recordRoundEnd(PW, null, { perfect: true, kind: 'rule', exercises: QUEST.exercises, ruleIds: [], seeds: [] })
    expect(levels(store.global().badges.earned)).toEqual({ rondes: 1, 'foutloze-rondes': 1 })
    expect(store.global().badges).toMatchObject({ rounds: 1, perfectRounds: 1 })
    expect(store.proefwerk(PW).exercises).toEqual({})
  })

  it('migrates a version 3 document to empty badges, then to the levels its stats reach on its last day', () => {
    const v3 = {
      totalXp: 300,
      settings: { muted: false, autoSpeak: true, onlyTyping: false },
      daily: { day: TODAY, xp: 20 },
      streak: { current: 2, best: 9, last: TODAY },
    }
    const result = loadDoc(new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 3, data: v3 }) }), GLOBAL_DOC, NOW)
    expect(result.notices).toEqual([])
    expect(result.value).toEqual({ ...v3, bestXp: 300, badges: { ...badges(), earned: { 'dagen-op-rij': at(2), xp: at(1) } }, quest: null, coco: { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje', background: null, title: null }, bought: [], seenUnlocks: ['kroon', 'zonnebril', 'sjaal', 'zonnig'] })
  })

  it('rejects stored badge counters that cannot be', () => {
    const doc = (patch: Partial<BadgeProgress>) =>
      new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: GLOBAL_DOC.version, data: global({ badges: badges(patch) }) }) })
    const patches: Partial<BadgeProgress>[] = [
      { run: { current: 3, best: 2 } },
      { roundEnds: [1, 2, 3, 4, 5, 6] },
      { earned: { xp: { level: 1, day: 'gisteren' } } },
      { earned: { xp: at(6) } },
      { earned: { xp: at(0) } },
      { earned: { 'vijf-per-uur': at(2) } },
      { earned: { 'xp-100': at(1) } },
      { earned: { 'proefwerk-pro': at(1) } },
      { earned: { [`xp:${PW}`]: at(1) } },
      { corrected: -1 },
      { rounds: 2, roundEnds: [1, 2, 3] },
      { rounds: 2, perfectRounds: 3 },
    ]
    for (const patch of patches) {
      expect(loadDoc(doc(patch), GLOBAL_DOC, NOW).notices).toMatchObject([{ kind: 'reset', reason: 'invalid' }])
    }
  })
})

describe('migration of the global document to version 7', () => {
  interface V6Badges {
    earned: Record<string, string>
    run: { current: number; best: number }
    corrected: number
    roundEnds: number[]
  }
  interface V6 {
    totalXp: number
    bestXp: number
    settings: { muted: boolean; autoSpeak: boolean; onlyTyping: boolean }
    daily: { day: string; xp: number } | null
    streak: { current: number; best: number; last: string | null }
    badges: V6Badges
    quest: null
    coco: Record<string, string | null>
  }
  const v6: V6 = {
    totalXp: 600,
    bestXp: 600,
    settings: { muted: false, autoSpeak: true, onlyTyping: false },
    daily: { day: '2026-10-10', xp: 30 },
    streak: { current: 0, best: 0, last: null },
    badges: { earned: {}, run: { current: 0, best: 0 }, corrected: 0, roundEnds: [] },
    quest: null,
    coco: { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje' },
  }
  const load = (data: unknown) =>
    loadDoc(new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 6, data }) }), GLOBAL_DOC, NOW)
  const withBadges = (patch: Partial<V6Badges>, global: Partial<V6> = {}) =>
    load({ ...v6, ...global, badges: { ...v6.badges, ...patch } })

  it('maps every earned badge to the level it stands for, with its day', () => {
    const earned = {
      'eerste-ronde': '2026-10-01',
      'tien-op-rij': '2026-10-02',
      'vijfentwintig-op-rij': '2026-10-03',
      'vijf-per-uur': '2026-10-04',
      'alles-geprobeerd': '2026-10-04',
      'zeven-dagen': '2026-10-05',
      foutenjager: '2026-10-06',
      'xp-100': '2026-10-01',
      'xp-500': '2026-10-07',
      [`proefwerk-pro:${PW}`]: '2026-10-08',
    }
    const result = withBadges({ earned, run: { current: 0, best: 25 }, corrected: 20 }, { streak: { current: 0, best: 7, last: null } })
    expect(result.notices).toEqual([])
    expect(result.value.badges.earned).toEqual({
      rondes: at(1, '2026-10-01'),
      'juist-op-rij': at(2, '2026-10-03'),
      'vijf-per-uur': at(1, '2026-10-04'),
      'alles-geprobeerd': at(1, '2026-10-04'),
      'dagen-op-rij': at(2, '2026-10-05'),
      foutenjager: at(1, '2026-10-06'),
      xp: at(2, '2026-10-07'),
      [`proefwerk-pro:${PW}`]: at(1, '2026-10-08'),
    })
    expect(result.value.badges).toMatchObject({ rounds: 1, perfectRounds: 0 })
  })

  it('starts "Foutloze rondes" at brons with one perfect round', () => {
    const result = withBadges({ earned: { 'eerste-ronde': '2026-10-01', 'foutloze-ronde': '2026-10-01' } })
    expect(result.value.badges).toMatchObject({ rounds: 1, perfectRounds: 1, earned: { 'foutloze-rondes': at(1, '2026-10-01') } })
  })

  it('counts at least the kept round ends as rounds', () => {
    const result = withBadges({ earned: { 'eerste-ronde': '2026-10-01' }, roundEnds: [1, 2, 3] })
    expect(result.value.badges.rounds).toBe(3)
  })

  it('takes the stats where they reach a higher level than the earned badges, on the last day the document knows', () => {
    const result = withBadges(
      { earned: { 'xp-500': '2026-10-07', 'tien-op-rij': '2026-10-02' }, run: { current: 0, best: 60 }, corrected: 55 },
      { bestXp: 1200, totalXp: 1100, streak: { current: 3, best: 3, last: '2026-10-10' } },
    )
    expect(result.value.badges.earned).toEqual({
      xp: at(3, '2026-10-10'),
      'juist-op-rij': at(3, '2026-10-10'),
      foutenjager: at(2, '2026-10-10'),
      'dagen-op-rij': at(1, '2026-10-10'),
    })
  })

  it('leaves a level its stats reach for the next finished round when the document knows no day', () => {
    const result = withBadges({}, { daily: null, bestXp: 150, totalXp: 150 })
    expect(result.notices).toEqual([])
    expect(result.value.badges.earned).toEqual({})
  })

  it('fails on a badge it does not know, keeping the document in the backup', () => {
    expect(withBadges({ earned: { vliegen: '2026-10-01' } }).notices).toMatchObject([{ kind: 'reset', reason: 'migration-failed' }])
  })
})
