// The daily quest: the choice per day, the counting of every quest, the reward paid once by the store, the view of
// the home and the migration of the global document to version 5.
import { describe, expect, it } from 'vitest'
import {
  addDays,
  chooseQuest,
  createProgressStore,
  exerciseFamily,
  GLOBAL_DOC,
  GLOBAL_KEY,
  loadDoc,
  QUEST_IDS,
  QUEST_REWARD_XP,
  questAnswer,
  questCompleted,
  questDefinition,
  questIndex,
  questRoundEnd,
  QUESTS,
  questView,
  roundQuest,
  STALE_AFTER_DAYS,
  staleExercise,
  todayQuest,
} from '../src/core/progress/index.ts'
import type {
  AnswerRecord,
  ExerciseInfo,
  QuestAnswer,
  QuestContext,
  QuestId,
  QuestOptions,
  QuestProgress,
} from '../src/core/progress/index.ts'
import { FakeStorage } from './progress-fake-storage.ts'

const PW = '2026-2027/proefwerk-1'
const TODAY = '2026-10-12'

/** One exercise of every family, all of them typed. */
const ALL: ExerciseInfo[] = [
  { id: 'woorden', family: 'woordenschat', typed: true },
  { id: 'vervoegen', family: 'werkwoorden', typed: true },
  { id: 'spreken', family: 'spreken', typed: true },
  { id: 'theorie', family: 'theorie', typed: true },
  { id: 'voorzetsels', family: null, typed: true },
]

function options(patch: Partial<QuestOptions> = {}): QuestOptions {
  return { pwKey: PW, exercises: ALL, ruleIds: ['elision-je'], progress: { exercises: {}, rules: {} }, ...patch }
}

/** The first day from TODAY on whose quest of the day is `id`. */
function dayOf(id: QuestId): string {
  let day = TODAY
  while (QUESTS[questIndex(day)].id !== id) day = addDays(day, 1)
  return day
}

function quest(id: QuestId, patch: Partial<QuestProgress> = {}): QuestProgress {
  return { day: TODAY, id, target: null, count: 0, run: 0, played: [], done: false, ...patch }
}

const RIGHT: QuestAnswer = { outcome: 'exact', xp: 10 }
const WRONG: QuestAnswer = { outcome: 'wrong', xp: 0 }

function answers(start: QuestProgress, list: readonly QuestAnswer[], family: ExerciseInfo['family'] = null): QuestProgress {
  return list.reduce((state, answer) => questAnswer(state, answer, family), start)
}

describe('the quests', () => {
  it('are at least 8, with unique ids in the stored order', () => {
    expect(QUESTS.length).toBeGreaterThanOrEqual(8)
    expect(QUESTS.map((definition) => definition.id)).toEqual([...QUEST_IDS])
  })

  it('have a Dutch task with their goal, an icon and a goal of at least 1', () => {
    for (const definition of QUESTS) {
      expect(definition.icon).not.toBe('')
      expect(definition.goal).toBeGreaterThanOrEqual(1)
      expect(definition.text('Theorie-quiz')).toMatch(/^[A-Z]/)
      if (definition.goal > 1) expect(definition.text(null)).toContain(String(definition.goal))
    }
  })

  it('groups the generators into families', () => {
    expect(exerciseFamily('vocab')).toBe('woordenschat')
    expect(exerciseFamily('phrases')).toBe('spreken')
    expect(exerciseFamily('conjugation')).toBe('werkwoorden')
    expect(exerciseFamily('theory')).toBe('theorie')
    expect(exerciseFamily('theory-auto')).toBe('theorie')
    expect(exerciseFamily('preposition')).toBeNull()
  })
})

describe('choosing the quest of the day', () => {
  it('goes through the quests in order, one per day, the same for every call', () => {
    const ids = Array.from({ length: QUESTS.length * 2 }, (_, n) => chooseQuest(addDays(TODAY, n), options())?.id)
    const start = questIndex(TODAY)
    const expected = Array.from({ length: QUESTS.length * 2 }, (_, n) => QUESTS[(start + n) % QUESTS.length].id)
    // Nothing went wrong and nothing waits to come back to, so "fouten" and "herhalen" pass their day to the next quest.
    expect(ids).toEqual(expected.map((id) => (id === 'herhalen' ? 'xp-theorie' : id === 'fouten' ? 'rondes' : id)))
    expect(chooseQuest(TODAY, options())).toEqual(chooseQuest(TODAY, options()))
  })

  it('starts the quest with nothing counted', () => {
    expect(chooseQuest(dayOf('rondes'), options())).toEqual({
      day: dayOf('rondes'),
      id: 'rondes',
      target: null,
      count: 0,
      run: 0,
      played: [],
      done: false,
    })
  })

  it('skips an XP quest for a family the proefwerk has no exercise of', () => {
    const exercises = ALL.filter((exercise) => exercise.family !== 'theorie')
    expect(chooseQuest(dayOf('xp-theorie'), options({ exercises }))?.id).toBe(QUESTS[(questIndex(dayOf('xp-theorie')) + 1) % QUESTS.length].id)
  })

  it('skips the typing quest when no exercise asks to type, and "oefeningen" with fewer than 3 exercises', () => {
    const untyped = ALL.map((exercise) => ({ ...exercise, typed: false }))
    expect(chooseQuest(dayOf('typen'), options({ exercises: untyped }))?.id).toBe('foutloos')
    expect(chooseQuest(dayOf('oefeningen'), options({ exercises: ALL.slice(0, 2) }))?.id).toBe('xp-woordenschat')
  })

  it('names the exercise practised longest ago, at least a week back, for "herhalen"', () => {
    const day = dayOf('herhalen')
    const progress = {
      woorden: { plays: 2, last: addDays(day, -STALE_AFTER_DAYS), typed: [] },
      vervoegen: { plays: 1, last: addDays(day, -20), typed: [] },
      spreken: { plays: 1, last: addDays(day, -2), typed: [] },
    }
    expect(staleExercise(options({ progress: { exercises: progress, rules: {} } }), day)).toBe('vervoegen')
    expect(chooseQuest(day, options({ progress: { exercises: progress, rules: {} } }))).toMatchObject({ id: 'herhalen', target: { pwKey: PW, exerciseId: 'vervoegen' } })
  })

  it('does not send the student back to an exercise practised less than a week ago or never', () => {
    const day = dayOf('herhalen')
    const progress = { woorden: { plays: 2, last: addDays(day, 1 - STALE_AFTER_DAYS), typed: [] } }
    expect(staleExercise(options({ progress: { exercises: progress, rules: {} } }), day)).toBeNull()
    expect(chooseQuest(day, options({ progress: { exercises: progress, rules: {} } }))?.id).toBe('xp-theorie')
  })

  it('asks to practise a rule of "Mijn fouten" when it lists one that can be practised', () => {
    const day = dayOf('fouten')
    const missed = { box: 1, due: day, last: day, wrong: 2, right: 0 }
    expect(chooseQuest(day, options({ progress: { exercises: {}, rules: { 'elision-je': missed } } }))?.id).toBe('fouten')
    // A rule without items to practise has no "Oefen dit".
    expect(chooseQuest(day, options({ ruleIds: [], progress: { exercises: {}, rules: { 'elision-je': missed } } }))?.id).toBe('rondes')
  })

  it('has no quest for a proefwerk without exercises', () => {
    expect(chooseQuest(TODAY, options({ exercises: [] }))).toBeNull()
  })

  it('keeps the stored quest of today, and chooses anew on another day', () => {
    const stored = quest('rondes', { count: 2 })
    expect(todayQuest(stored, TODAY, options())).toBe(stored)
    expect(todayQuest(stored, addDays(TODAY, 1), options())).toEqual(chooseQuest(addDays(TODAY, 1), options()))
    expect(todayQuest(null, TODAY, options())).toEqual(chooseQuest(TODAY, options()))
  })
})

describe('counting', () => {
  it('"oefeningen" counts distinct exercises finished, per proefwerk', () => {
    let state = quest('oefeningen')
    state = questRoundEnd(state, PW, 'woorden', 'exercise', false)
    state = questRoundEnd(state, PW, 'woorden', 'exercise', true)
    expect(state).toMatchObject({ count: 1, played: [`${PW}#woorden`], done: false })
    state = questRoundEnd(state, '2026-2027/proefwerk-2', 'woorden', 'exercise', false)
    state = questRoundEnd(state, PW, 'theorie', 'exercise', false)
    expect(state).toMatchObject({ count: 3, done: true })
  })

  it('"typen" counts first typed answers right without a tip', () => {
    const typed: QuestAnswer = { ...RIGHT, typed: { correct: true } }
    const state = answers(quest('typen'), [
      typed,
      RIGHT,
      { ...typed, hints: 1 },
      { ...WRONG, typed: { correct: false } },
      { outcome: 'accent', xp: 6, typed: { correct: false } },
      typed,
    ])
    expect(state.count).toBe(2)
    expect(answers(state, Array.from({ length: 8 }, () => typed))).toMatchObject({ count: 10, done: true })
  })

  it('"foutloos" is done by a round with every first answer right', () => {
    expect(questRoundEnd(quest('foutloos'), PW, 'woorden', 'exercise', false).done).toBe(false)
    expect(questRoundEnd(quest('foutloos'), PW, 'woorden', 'exercise', true)).toMatchObject({ count: 1, done: true })
  })

  it('"op-rij" counts the longest run of right answers today; a mistake starts over', () => {
    const state = answers(quest('op-rij'), [RIGHT, RIGHT, RIGHT, WRONG, RIGHT])
    expect(state).toMatchObject({ count: 3, run: 1 })
    expect(answers(state, Array.from({ length: 6 }, () => RIGHT))).toMatchObject({ count: 7, run: 7, done: false })
    expect(answers(state, Array.from({ length: 7 }, () => RIGHT))).toMatchObject({ count: 8, done: true })
  })

  it('an XP quest adds the XP of answers in its family only, up to its goal', () => {
    let state = answers(quest('xp-spreken'), [RIGHT, RIGHT], 'spreken')
    state = answers(state, [RIGHT], 'woordenschat')
    expect(state.count).toBe(20)
    state = answers(state, [{ outcome: 'exact', xp: 30 }], 'spreken')
    expect(state).toMatchObject({ count: questDefinition('xp-spreken').goal, done: true })
  })

  it('"rondes" counts finished rounds', () => {
    let state = quest('rondes')
    for (let i = 0; i < 2; i++) state = questRoundEnd(state, PW, 'woorden', 'exercise', false)
    expect(state).toMatchObject({ count: 2, done: false })
    expect(questRoundEnd(state, PW, 'woorden', 'exercise', false)).toMatchObject({ count: 3, done: true })
  })

  it('"fouten" is done by a finished rule round, and a rule round is no round of an exercise', () => {
    expect(questRoundEnd(quest('fouten'), PW, 'woorden', 'exercise', true).done).toBe(false)
    expect(questRoundEnd(quest('fouten'), PW, null, 'rule', false)).toMatchObject({ count: 1, done: true })
    expect(questRoundEnd(quest('oefeningen'), PW, null, 'rule', false)).toMatchObject({ count: 0, played: [] })
    expect(questRoundEnd(quest('rondes'), PW, null, 'rule', false).count).toBe(1)
    expect(questRoundEnd(quest('foutloos'), PW, null, 'rule', true).done).toBe(true)
  })

  it('a mix round counts as a round, not for "fouten" nor as a round of an exercise', () => {
    expect(questRoundEnd(quest('fouten'), PW, null, 'mix', true).done).toBe(false)
    expect(questRoundEnd(quest('oefeningen'), PW, null, 'mix', false).count).toBe(0)
    expect(questRoundEnd(quest('rondes'), PW, null, 'mix', false).count).toBe(1)
    expect(questRoundEnd(quest('foutloos'), PW, null, 'mix', true).done).toBe(true)
    expect(questRoundEnd(quest('herhalen', { target: { pwKey: PW, exerciseId: 'woorden' } }), PW, null, 'mix', true).done).toBe(false)
  })

  it('rejects a round whose kind and exercise disagree', () => {
    expect(() => questRoundEnd(quest('rondes'), PW, null, 'exercise', true)).toThrow(/has no exercise/)
    expect(() => questRoundEnd(quest('rondes'), PW, 'woorden', 'mix', true)).toThrow(/has exercise "woorden"/)
  })

  it('"herhalen" is done by a round of its exercise in its proefwerk', () => {
    const state = quest('herhalen', { target: { pwKey: PW, exerciseId: 'vervoegen' } })
    expect(questRoundEnd(state, PW, 'woorden', 'exercise', true).done).toBe(false)
    expect(questRoundEnd(state, '2026-2027/proefwerk-2', 'vervoegen', 'exercise', true).done).toBe(false)
    expect(questRoundEnd(state, PW, null, 'rule', false).done).toBe(false)
    expect(questRoundEnd(state, PW, 'vervoegen', 'exercise', false).done).toBe(true)
  })

  it('answers and round ends that do not concern the quest change nothing, and a done quest stays as it is', () => {
    const rounds = quest('rondes')
    expect(questAnswer(rounds, RIGHT, 'woordenschat')).toBe(rounds)
    const run = quest('op-rij')
    expect(questRoundEnd(run, PW, 'woorden', 'exercise', true)).toBe(run)
    const done = quest('rondes', { count: 3, done: true })
    expect(questRoundEnd(done, PW, 'woorden', 'exercise', true)).toBe(done)
  })

  it('tells when the quest is completed: once, on the day it was', () => {
    const done = quest('rondes', { count: 3, done: true })
    expect(questCompleted(quest('rondes', { count: 2 }), done)).toBe(true)
    expect(questCompleted(null, done)).toBe(true)
    expect(questCompleted(done, done)).toBe(false)
    expect(questCompleted({ ...done, day: addDays(TODAY, -1) }, done)).toBe(true)
    expect(questCompleted(quest('rondes'), quest('rondes', { count: 1 }))).toBe(false)
    expect(roundQuest(quest('rondes', { count: 2 }), done, TODAY)).toBe(true)
    expect(roundQuest(quest('rondes', { count: 2 }), done, addDays(TODAY, 1))).toBe(false)
  })
})

describe('the store and the quest', () => {
  const EXERCISES: ExerciseInfo[] = [
    { id: 'a', family: 'woordenschat', typed: true },
    { id: 'b', family: 'spreken', typed: true },
    { id: 'c', family: null, typed: false },
  ]
  const context = (exerciseId: string): QuestContext => ({ exerciseId, exercises: EXERCISES, ruleIds: [] })
  const ANSWER: AnswerRecord = { itemKey: 'k', outcome: 'exact', xp: 10, rules: [], brokenRules: [] }
  const identity: Parameters<typeof createProgressStore>[2] = (state) => state
  const END = { perfect: false, kind: 'exercise' as const, exercises: EXERCISES, ruleIds: [], seeds: [] }

  function storeOn(day: string, storage = new FakeStorage()) {
    let now = new Date(`${day}T12:00:00`)
    const store = createProgressStore(storage, () => now, identity)
    return { store, storage, setDay: (next: string) => (now = new Date(`${next}T12:00:00`)) }
  }

  it('fixes the quest of the day at the first answer and pays the reward once, to the total, the day and the proefwerk', () => {
    const day = dayOf('xp-woordenschat')
    const { store, storage } = storeOn(day)
    for (let i = 0; i < 3; i++) store.recordAnswer(PW, ANSWER, context('a'))
    expect(store.global().quest).toMatchObject({ day, id: 'xp-woordenschat', count: 30, done: false })
    store.recordAnswer(PW, ANSWER, context('b'))
    expect(store.global().quest?.count).toBe(30)
    store.recordAnswer(PW, ANSWER, context('a'))
    expect(store.global().quest).toMatchObject({ count: 40, done: true })
    expect(store.global().totalXp).toBe(50 + QUEST_REWARD_XP)
    expect(store.global().daily).toEqual({ day, xp: 50 + QUEST_REWARD_XP })
    expect(store.proefwerk(PW).xp).toBe(50 + QUEST_REWARD_XP)
    store.recordAnswer(PW, ANSWER, context('a'))
    expect(store.global().totalXp).toBe(60 + QUEST_REWARD_XP)
    expect(JSON.parse(storage.data.get(GLOBAL_KEY) ?? '').data).toEqual(store.global())
  })

  it('pays the reward of a quest completed at the round end before the badges are awarded', () => {
    const day = dayOf('foutloos')
    const { store } = storeOn(day)
    for (let i = 0; i < 9; i++) store.recordAnswer(PW, { ...ANSWER, outcome: 'wrong', xp: 9 }, context('c'))
    store.recordRoundEnd(PW, 'c', { ...END, perfect: true })
    expect(store.global().quest).toMatchObject({ id: 'foutloos', done: true })
    expect(store.global().totalXp).toBe(81 + QUEST_REWARD_XP)
    expect(store.global().badges.earned.xp).toEqual({ level: 1, day })
    store.recordRoundEnd(PW, 'c', { ...END, perfect: true })
    expect(store.global().totalXp).toBe(81 + QUEST_REWARD_XP)
  })

  it('counts only what happens today: a new day starts its own quest', () => {
    const day = dayOf('rondes')
    const { store, setDay } = storeOn(day)
    store.recordRoundEnd(PW, 'a', END)
    store.recordRoundEnd(PW, 'a', END)
    expect(store.global().quest).toMatchObject({ day, id: 'rondes', count: 2 })
    setDay(addDays(day, QUESTS.length))
    store.recordRoundEnd(PW, 'a', END)
    expect(store.global().quest).toMatchObject({ day: addDays(day, QUESTS.length), id: 'rondes', count: 1, done: false })
  })

  it('keeps the quest fixed for the day when the state that chose it changes', () => {
    const day = dayOf('herhalen')
    const old = addDays(day, -10)
    const storage = new FakeStorage({
      [`french-fun/progress/${PW}`]: JSON.stringify({
        version: 2,
        data: { xp: 0, items: {}, rules: {}, exercises: { b: { plays: 1, last: old, typed: [] } } },
      }),
    })
    const { store } = storeOn(day, storage)
    store.recordAnswer(PW, { ...ANSWER, typed: { exerciseId: 'b', correct: true } }, context('b'))
    expect(store.global().quest).toMatchObject({ id: 'herhalen', target: { pwKey: PW, exerciseId: 'b' }, done: false })
    store.recordRoundEnd(PW, 'b', END)
    expect(store.global().quest).toMatchObject({ id: 'herhalen', done: true })
    expect(store.global().totalXp).toBe(10 + QUEST_REWARD_XP)
  })

  it('completes "fouten" with a rule round, which counts no exercise as played', () => {
    const day = dayOf('fouten')
    const missed = { box: 1, due: day, last: addDays(day, -1), wrong: 2, right: 0 }
    const storage = new FakeStorage({
      [`french-fun/progress/${PW}`]: JSON.stringify({
        version: 2,
        data: { xp: 0, items: {}, rules: { 'elision-je': missed }, exercises: {} },
      }),
    })
    const { store } = storeOn(day, storage)
    store.recordAnswer(PW, ANSWER, { ...context('a'), ruleIds: ['elision-je'] })
    expect(store.global().quest).toMatchObject({ id: 'fouten', done: false })
    store.recordRoundEnd(PW, null, { ...END, kind: 'rule', ruleIds: ['elision-je'] })
    expect(store.global().quest).toMatchObject({ id: 'fouten', done: true })
    expect(store.global().totalXp).toBe(10 + QUEST_REWARD_XP)
    expect(store.proefwerk(PW).exercises).toEqual({})
  })

  it('rejects an answer whose exercise is not in the context', () => {
    const { store } = storeOn(TODAY)
    expect(() => store.recordAnswer(PW, ANSWER, context('zz'))).toThrow(/not one of the proefwerk's exercises/)
  })
})

describe('the view of the home', () => {
  const titles = new Map([['vervoegen', 'Werkwoorden vervoegen']])

  it('shows the stored quest of today with its progress', () => {
    expect(questView(quest('rondes', { count: 2 }), TODAY, options(), titles)).toEqual({
      icon: '🏁',
      text: 'Speel 3 rondes uit',
      count: 2,
      goal: 3,
      done: false,
      reward: QUEST_REWARD_XP,
    })
  })

  it('shows the quest the day would start, before anything was counted', () => {
    const day = dayOf('typen')
    expect(questView(quest('rondes', { day: addDays(day, -1), count: 3, done: true }), day, options(), titles)).toMatchObject({
      text: 'Typ 10 antwoorden juist zonder tip',
      count: 0,
      done: false,
    })
  })

  it('names the exercise of "herhalen" in its proefwerk, and another proefwerk elsewhere', () => {
    const stored = quest('herhalen', { target: { pwKey: PW, exerciseId: 'vervoegen' } })
    expect(questView(stored, TODAY, options(), titles)?.text).toBe('Speel nog eens een ronde van "Werkwoorden vervoegen"')
    expect(questView(stored, TODAY, options({ pwKey: '2026-2027/proefwerk-2' }), titles)?.text).toBe(
      'Speel nog eens een ronde in je andere proefwerk',
    )
  })

  it('is null for a proefwerk without exercises', () => {
    expect(questView(null, TODAY, options({ exercises: [] }), titles)).toBeNull()
  })
})

describe('migration of the global document to version 5', () => {
  it('adds no quest', () => {
    const v4 = {
      totalXp: 90,
      settings: { muted: false, autoSpeak: true, onlyTyping: true },
      daily: { day: '2026-10-11', xp: 30 },
      streak: { current: 1, best: 1, last: '2026-10-11' },
      badges: { earned: { 'eerste-ronde': '2026-10-11' }, run: { current: 2, best: 2 }, corrected: 0, roundEnds: [] },
    }
    const result = loadDoc(new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 4, data: v4 }) }), GLOBAL_DOC, new Date(2026, 9, 12))
    expect(result.notices).toEqual([])
    const badges = { earned: { rondes: { level: 1, day: '2026-10-11' } }, run: v4.badges.run, corrected: 0, rounds: 1, perfectRounds: 0, roundEnds: [] }
    expect(result.value).toEqual({ ...v4, bestXp: 90, badges, quest: null, coco: { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje', background: null, title: null }, bought: [], seenUnlocks: ['baret', 'sjaal'] })
  })

  it('resets a version 4 document that does not match the version 4 shape', () => {
    const result = loadDoc(
      new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 4, data: { totalXp: 1 } }) }),
      GLOBAL_DOC,
      new Date(2026, 9, 12),
    )
    expect(result.notices).toMatchObject([{ kind: 'reset', reason: 'migration-failed' }])
  })

  it('rejects a stored quest with an unknown id', () => {
    const data = { ...GLOBAL_DOC.empty(), quest: { ...quest('rondes'), id: 'vliegen' } }
    const result = loadDoc(new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: GLOBAL_DOC.version, data }) }), GLOBAL_DOC, new Date(2026, 9, 12))
    expect(result.notices).toMatchObject([{ kind: 'reset', reason: 'invalid' }])
  })
})
