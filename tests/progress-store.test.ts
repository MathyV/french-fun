// The progress store on top of fake storages: recording answers and rounds, saving, every notice path,
// reloading a key another tab changed, and subscriptions.
import { describe, expect, it } from 'vitest'
import { createProgressStore, GLOBAL_DOC_VERSION, GLOBAL_KEY, PROEFWERK_DOC_VERSION, progressKey } from '../src/core/progress/index.ts'
import type {
  AnswerRecord,
  AnswerUpdate,
  ProgressStore,
  RoundEnd,
  StorageNotice,
  StoreEvent,
} from '../src/core/progress/index.ts'
import type { QuestContext } from '../src/core/progress/index.ts'
/** An answer's exercise, the only one of its proefwerk: today's quest (2026-10-12) is then "foutloos". */
const QUEST: QuestContext = { exerciseId: 'woordenschat', exercises: [{ id: 'woordenschat', family: null, typed: false }], ruleIds: [] }
import { FakeStorage } from './progress-fake-storage.ts'

const PW = '2026-2027/proefwerk-1'
const PW_KEY = progressKey(PW)
const clock = () => new Date(2026, 9, 12, 14, 0)

/** A round end that earns no badge apart from the first round. */
const END: RoundEnd = { perfect: false, kind: 'exercise', exercises: [], ruleIds: [], seeds: [] }

const NO_BADGES = { earned: {}, run: { current: 0, best: 0 }, corrected: 0, rounds: 0, perfectRounds: 0, roundEnds: [] }

const ANSWER: AnswerRecord = {
  itemKey: 'vocab:echarpe:nl-fr',
  outcome: 'exact',
  xp: 10,
  rules: ['noun-gender'],
  brokenRules: [],
}

/** Stand-in for the Leitner update: records its calls and puts the item in box 2, due tomorrow. */
function fakeUpdate(calls: { record: AnswerRecord; today: string }[] = []): AnswerUpdate {
  return (state, record, today) => {
    calls.push({ record, today })
    const previous = state.items[record.itemKey]
    const item = { box: 2, due: '2026-10-13', last: today, seen: (previous?.seen ?? 0) + 1, wrong: 0 }
    return { items: { ...state.items, [record.itemKey]: item }, rules: state.rules }
  }
}

function envelope(version: number, data: unknown): string {
  return JSON.stringify({ version, data })
}

function stored(storage: FakeStorage, key: string): unknown {
  const raw = storage.data.get(key)
  return raw === undefined ? undefined : JSON.parse(raw)
}

function record(store: ProgressStore): StoreEvent[] {
  const events: StoreEvent[] = []
  store.subscribe((event) => events.push(event))
  return events
}

describe('createProgressStore', () => {
  it('starts empty on an empty storage, without notices', () => {
    const store = createProgressStore(new FakeStorage(), clock, fakeUpdate())
    expect(store.global()).toEqual({
      totalXp: 0,
      bestXp: 0,
      settings: { muted: false, autoSpeak: true, onlyTyping: false },
      daily: null,
      streak: { current: 0, best: 0, last: null },
      badges: NO_BADGES,
      quest: null,
      coco: { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje', background: null, title: null },
      bought: [],
      seenUnlocks: [],
    })
    expect(store.proefwerk(PW)).toEqual({ xp: 0, items: {}, rules: {}, exercises: {} })
    expect(store.notices()).toEqual([])
  })

  it('loads version 1 documents through the migrations', () => {
    const storage = new FakeStorage({
      [GLOBAL_KEY]: envelope(1, { totalXp: 50, settings: { muted: true, autoSpeak: false } }),
      [PW_KEY]: envelope(1, {
        xp: 20,
        items: {},
        rules: {},
        exercises: { woordenschat: { plays: 2, last: '2026-10-01' } },
      }),
    })
    const store = createProgressStore(storage, clock, fakeUpdate())
    expect(store.global()).toEqual({
      totalXp: 50,
      bestXp: 50,
      settings: { muted: true, autoSpeak: false, onlyTyping: false },
      daily: null,
      streak: { current: 0, best: 0, last: null },
      badges: NO_BADGES,
      quest: null,
      coco: { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje', background: null, title: null },
      bought: [],
      seenUnlocks: ['sjaal'],
    })
    expect(store.proefwerk(PW).exercises).toEqual({ woordenschat: { plays: 2, last: '2026-10-01', typed: [] } })
    expect(store.notices()).toEqual([])
  })

  it('resets a version 1 document that does not match the version 1 shape', () => {
    const storage = new FakeStorage({ [PW_KEY]: envelope(1, { xp: 1, items: {}, rules: {}, exercises: { a: { plays: 1 } } }) })
    const store = createProgressStore(storage, clock, fakeUpdate())
    expect(store.proefwerk(PW).xp).toBe(0)
    expect(store.notices()).toMatchObject([{ kind: 'reset', key: PW_KEY, reason: 'migration-failed' }])
  })

  it('rejects a malformed proefwerk key', () => {
    const store = createProgressStore(new FakeStorage(), clock, fakeUpdate())
    expect(() => store.proefwerk('proefwerk-1')).toThrow(/not a proefwerk key/)
  })
})

describe('recordAnswer', () => {
  it('applies the injected update with the local day, adds XP to the proefwerk and the total, and saves', () => {
    const storage = new FakeStorage()
    const calls: { record: AnswerRecord; today: string }[] = []
    const store = createProgressStore(storage, clock, fakeUpdate(calls))
    const events = record(store)
    store.recordAnswer(PW, ANSWER, QUEST)
    store.recordAnswer(PW, { ...ANSWER, xp: 5 }, QUEST)

    expect(calls.map((c) => c.today)).toEqual(['2026-10-12', '2026-10-12'])
    expect(store.proefwerk(PW).xp).toBe(15)
    expect(store.proefwerk(PW).items[ANSWER.itemKey]).toEqual({
      box: 2,
      due: '2026-10-13',
      last: '2026-10-12',
      seen: 2,
      wrong: 0,
    })
    expect(store.global().totalXp).toBe(15)
    expect(stored(storage, PW_KEY)).toEqual({ version: PROEFWERK_DOC_VERSION, data: store.proefwerk(PW) })
    expect(stored(storage, GLOBAL_KEY)).toEqual({ version: GLOBAL_DOC_VERSION, data: store.global() })
    expect(events).toEqual([{ type: 'changed' }, { type: 'changed' }])
  })

  it('replaces values instead of mutating them', () => {
    const store = createProgressStore(new FakeStorage(), clock, fakeUpdate())
    const before = store.proefwerk(PW)
    store.recordAnswer(PW, ANSWER, QUEST)
    expect(store.proefwerk(PW)).not.toBe(before)
    expect(before.xp).toBe(0)
  })

  it('throws on an update that produces invalid progress and keeps the previous value', () => {
    const storage = new FakeStorage()
    const broken: AnswerUpdate = (state) => ({
      ...state,
      items: { x: { box: 9, due: 'soon', last: '', seen: -1, wrong: 0 } },
    })
    const store = createProgressStore(storage, clock, broken)
    expect(() => store.recordAnswer(PW, ANSWER, QUEST)).toThrow()
    expect(store.proefwerk(PW)).toEqual({ xp: 0, items: {}, rules: {}, exercises: {} })
    expect(store.global().totalXp).toBe(0)
    expect(storage.data.size).toBe(0)
  })

  it("keeps the last ten first typed answers in the exercise's history, creating the entry without a play", () => {
    const store = createProgressStore(new FakeStorage(), clock, fakeUpdate())
    const results = [false, false, true, true, true, true, true, true, true, true, false]
    for (const correct of results) store.recordAnswer(PW, { ...ANSWER, typed: { exerciseId: 'woordenschat', correct } }, QUEST)
    store.recordAnswer(PW, ANSWER, QUEST)
    expect(store.proefwerk(PW).exercises).toEqual({ woordenschat: { plays: 0, last: '2026-10-12', typed: results.slice(1) } })
    store.recordRoundEnd(PW, 'woordenschat', END)
    expect(store.proefwerk(PW).exercises.woordenschat).toEqual({ plays: 1, last: '2026-10-12', typed: results.slice(1) })
  })

  it('throws on negative XP', () => {
    const store = createProgressStore(new FakeStorage(), clock, fakeUpdate())
    expect(() => store.recordAnswer(PW, { ...ANSWER, xp: -1 }, QUEST)).toThrow(/invalid xp/)
  })
})

describe('spendXp', () => {
  it('subtracts a tip from the total and the proefwerk, each at most down to 0, and saves', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, clock, fakeUpdate())
    store.recordAnswer('2026-2027/proefwerk-2', { ...ANSWER, xp: 20 }, QUEST)
    store.recordAnswer(PW, { ...ANSWER, xp: 5 }, QUEST)
    const events: StoreEvent[] = []
    store.subscribe((event) => events.push(event))
    store.spendXp(PW, 8)
    expect(store.global().totalXp).toBe(17)
    expect(store.proefwerk(PW).xp).toBe(0)
    expect(store.proefwerk('2026-2027/proefwerk-2').xp).toBe(20)
    expect(stored(storage, GLOBAL_KEY)).toMatchObject({ data: { totalXp: 17 } })
    expect(stored(storage, PW_KEY)).toMatchObject({ data: { xp: 0 } })
    expect(events).toEqual([{ type: 'changed' }])
    store.spendXp(PW, 30)
    expect(store.global().totalXp).toBe(0)
  })

  it('throws on an amount that is not a whole non-negative number', () => {
    const store = createProgressStore(new FakeStorage(), clock, fakeUpdate())
    expect(() => store.spendXp(PW, -1)).toThrow(/invalid xp amount/)
    expect(() => store.spendXp(PW, 1.5)).toThrow(/invalid xp amount/)
  })
})

describe('recordRoundEnd and updateSettings', () => {
  it('counts plays per exercise with the local day', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, clock, fakeUpdate())
    store.recordRoundEnd(PW, 'woordenschat', END)
    store.recordRoundEnd(PW, 'woordenschat', END)
    store.recordRoundEnd(PW, 'vervoegen', END)
    expect(store.proefwerk(PW).exercises).toEqual({
      woordenschat: { plays: 2, last: '2026-10-12', typed: [] },
      vervoegen: { plays: 1, last: '2026-10-12', typed: [] },
    })
    expect(stored(storage, PW_KEY)).toEqual({ version: PROEFWERK_DOC_VERSION, data: store.proefwerk(PW) })
  })

  it('counts no play for a rule round, but keeps its end time', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, clock, fakeUpdate())
    store.recordRoundEnd(PW, 'woordenschat', END)
    const before = store.proefwerk(PW)
    store.recordRoundEnd(PW, null, { ...END, kind: 'rule' })
    expect(store.proefwerk(PW)).toEqual(before)
    expect(store.global().badges.roundEnds).toHaveLength(2)
  })

  it('changes and saves settings', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, clock, fakeUpdate())
    const events = record(store)
    store.updateSettings({ muted: true })
    store.updateSettings({ onlyTyping: true })
    expect(store.global().settings).toEqual({ muted: true, autoSpeak: true, onlyTyping: true })
    expect(stored(storage, GLOBAL_KEY)).toEqual({ version: GLOBAL_DOC_VERSION, data: store.global() })
    expect(events).toEqual([{ type: 'changed' }, { type: 'changed' }])
  })
})

describe('notices', () => {
  it('keeps a reset of the global document for subscribers that come later', () => {
    const storage = new FakeStorage({ [GLOBAL_KEY]: 'not json' })
    const store = createProgressStore(storage, clock, fakeUpdate())
    const backupKey = `french-fun/backup/${GLOBAL_KEY}`
    expect(store.notices()).toEqual([{ kind: 'reset', key: GLOBAL_KEY, backupKey, reason: 'unparsable' }])
    expect(JSON.parse(storage.data.get(backupKey) ?? '').raw).toBe('not json')
  })

  it('emits a reset of a proefwerk document when it is first used, and then saves over the original', () => {
    const storage = new FakeStorage({ [PW_KEY]: envelope(PROEFWERK_DOC_VERSION + 1, { xp: 1 }) })
    const store = createProgressStore(storage, clock, fakeUpdate())
    const events = record(store)
    expect(store.proefwerk(PW).xp).toBe(0)
    const notice: StorageNotice = {
      kind: 'reset',
      key: PW_KEY,
      backupKey: `french-fun/backup/${PW_KEY}`,
      reason: 'newer-version',
    }
    expect(events).toEqual([{ type: 'notice', notice }])
    store.recordRoundEnd(PW, 'woordenschat', END)
    expect(stored(storage, PW_KEY)).toEqual({ version: PROEFWERK_DOC_VERSION, data: store.proefwerk(PW) })
    expect(JSON.parse(storage.data.get(notice.backupKey ?? '') ?? '').raw).toBe(envelope(PROEFWERK_DOC_VERSION + 1, { xp: 1 }))
  })

  it('never overwrites an original that could not be backed up, and reports the skipped save once', () => {
    const storage = new FakeStorage({ [PW_KEY]: '{broken' })
    storage.failWrites.add('backup')
    const store = createProgressStore(storage, clock, fakeUpdate())
    const events = record(store)
    store.recordAnswer(PW, ANSWER, QUEST)
    store.recordAnswer(PW, ANSWER, QUEST)

    expect(store.notices()).toEqual([
      { kind: 'backup-failed', key: PW_KEY },
      { kind: 'save-failed', key: PW_KEY },
    ])
    expect(events.filter((e) => e.type === 'notice')).toHaveLength(2)
    expect(storage.data.get(PW_KEY)).toBe('{broken')
    // The session goes on in memory, and other keys are still saved.
    expect(store.proefwerk(PW).xp).toBe(20)
    expect(stored(storage, GLOBAL_KEY)).toEqual({ version: GLOBAL_DOC_VERSION, data: store.global() })
  })

  it('reports a failing save once until a save succeeds again', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, clock, fakeUpdate())
    storage.failWrites.add(PW_KEY)
    store.recordRoundEnd(PW, 'woordenschat', END)
    store.recordRoundEnd(PW, 'woordenschat', END)
    expect(store.notices()).toEqual([{ kind: 'save-failed', key: PW_KEY }])

    storage.failWrites.clear()
    store.recordRoundEnd(PW, 'woordenschat', END)
    expect(stored(storage, PW_KEY)).toEqual({ version: PROEFWERK_DOC_VERSION, data: store.proefwerk(PW) })
    storage.failWrites.add(PW_KEY)
    store.recordRoundEnd(PW, 'woordenschat', END)
    expect(store.notices()).toEqual([
      { kind: 'save-failed', key: PW_KEY },
      { kind: 'save-failed', key: PW_KEY },
    ])
    expect(store.proefwerk(PW).exercises.woordenschat.plays).toBe(4)
  })

  it('works in memory with one unavailable notice when there is no storage', () => {
    const store = createProgressStore(null, clock, fakeUpdate())
    store.recordAnswer(PW, ANSWER, QUEST)
    store.updateSettings({ autoSpeak: false })
    expect(store.proefwerk(PW).xp).toBe(10)
    expect(store.global().settings.autoSpeak).toBe(false)
    expect(store.notices()).toEqual([{ kind: 'unavailable' }])
  })

  it('works in memory with one unavailable notice when reading throws', () => {
    const storage = new FakeStorage()
    storage.failReads = true
    const store = createProgressStore(storage, clock, fakeUpdate())
    store.recordAnswer(PW, ANSWER, QUEST)
    store.recordAnswer('2025-2026/proefwerk-4', ANSWER, QUEST)
    expect(store.global().totalXp).toBe(20)
    expect(store.notices()).toEqual([{ kind: 'unavailable' }])
    expect(storage.data.size).toBe(0)
  })
})

describe('reload', () => {
  it('re-reads a key another tab changed and emits changed', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, clock, fakeUpdate())
    store.proefwerk(PW)
    const events = record(store)
    storage.data.set(PW_KEY, envelope(PROEFWERK_DOC_VERSION, { xp: 99, items: {}, rules: {}, exercises: {} }))
    store.reload(PW_KEY)
    expect(store.proefwerk(PW).xp).toBe(99)
    expect(events).toEqual([{ type: 'changed' }])
  })

  it('ignores keys it has not loaded', () => {
    const store = createProgressStore(new FakeStorage(), clock, fakeUpdate())
    const events = record(store)
    store.reload(PW_KEY)
    store.reload('french-fun/backup/x')
    store.reload('other-app')
    expect(events).toEqual([])
  })

  it('re-reads every loaded key on null (the other tab cleared the storage)', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, clock, fakeUpdate())
    store.recordAnswer(PW, ANSWER, QUEST)
    storage.data.clear()
    store.reload(null)
    expect(store.global().totalXp).toBe(0)
    expect(store.proefwerk(PW).xp).toBe(0)
  })

  it('reports a reset when the other tab wrote something unreadable', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, clock, fakeUpdate())
    storage.data.set(GLOBAL_KEY, '{')
    store.reload(GLOBAL_KEY)
    expect(store.notices()).toMatchObject([{ kind: 'reset', key: GLOBAL_KEY, reason: 'unparsable' }])
  })

  it('makes a read-only key writable again once the other tab fixed it', () => {
    const storage = new FakeStorage({ [PW_KEY]: '{broken' })
    storage.failWrites.add('backup')
    const store = createProgressStore(storage, clock, fakeUpdate())
    store.proefwerk(PW)
    storage.data.set(PW_KEY, envelope(PROEFWERK_DOC_VERSION, { xp: 3, items: {}, rules: {}, exercises: {} }))
    store.reload(PW_KEY)
    store.recordRoundEnd(PW, 'woordenschat', END)
    expect(stored(storage, PW_KEY)).toEqual({ version: PROEFWERK_DOC_VERSION, data: store.proefwerk(PW) })
    expect(store.proefwerk(PW).xp).toBe(3)
  })

  it('keeps the session values when storage became unavailable', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, clock, fakeUpdate())
    store.recordAnswer(PW, ANSWER, QUEST)
    storage.failReads = true
    store.reload(null)
    expect(store.global().totalXp).toBe(10)
    expect(store.proefwerk(PW).xp).toBe(10)
    expect(store.notices()).toEqual([{ kind: 'unavailable' }])
  })
})

describe('subscribe', () => {
  it('returns an unsubscribe function', () => {
    const store = createProgressStore(new FakeStorage(), clock, fakeUpdate())
    const events: StoreEvent[] = []
    const unsubscribe = store.subscribe((event) => events.push(event))
    store.recordRoundEnd(PW, 'woordenschat', END)
    unsubscribe()
    store.recordRoundEnd(PW, 'woordenschat', END)
    expect(events).toEqual([{ type: 'changed' }])
  })
})
