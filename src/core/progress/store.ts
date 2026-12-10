// The progress store: loads the documents of docs/PROGRESS.md on first use, applies answers and round ends, saves
// after every change and reports every storage failure to its subscribers. Values it returns are replaced, never
// mutated, so a caller can compare them by identity; callers must not mutate them either.
import * as v from 'valibot'
import type { OutcomeKind } from '../checker/policy.ts'
import { badgeAnswer, badgeRoundEnd } from './badges.ts'
import type { RoundEnd } from './badges.ts'
import { buy, changeOutfit, markSeen } from './coco.ts'
import type { OutfitChange } from './coco.ts'
import { addDailyXp } from './daily.ts'
import { localDay } from './day.ts'
import type { Day } from './day.ts'
import {
  exerciseFamilyOf,
  QUEST_REWARD_XP,
  questAnswer,
  questCompleted,
  questOptions,
  questRoundEnd,
  todayQuest,
} from './quest.ts'
import type { QuestContext } from './quest.ts'
import { appendTyped, GLOBAL_DOC, proefwerkDoc } from './schema.ts'
import type { GlobalProgress, ProefwerkProgress, Settings } from './schema.ts'
import { loadDoc, saveDoc } from './storage.ts'
import type { KeyValueStorage, StorageNotice, VersionedDoc } from './storage.ts'

/** One checked answer of a round. */
export interface AnswerRecord {
  itemKey: string
  outcome: OutcomeKind
  /** XP earned for this answer, already scaled by the outcome and the interaction. */
  xp: number
  /** Rule ids the item practises. */
  rules: readonly string[]
  /** Rule ids the checker diagnosed as broken in this answer. */
  brokenRules: readonly string[]
  /** A further answer to an item already answered in the round: it adds XP and changes no Leitner box. */
  repeat?: true
  /**
   * Tips bought before the answer. After the second tip a correct answer does not count as known: the item's box
   * does not rise (leitner.ts).
   */
  hints?: 1 | 2
  /**
   * Set for an item's first answer in a round when it was typed (in a type or listen step): the exercise it was
   * asked in and whether it was exact or an alternative. It goes into the exercise's typing history.
   */
  typed?: { exerciseId: string; correct: boolean }
}

/** The spaced-repetition part of a proefwerk's progress. */
export type LearningState = Pick<ProefwerkProgress, 'items' | 'rules'>

/** Pure spaced-repetition update for one answer (the Leitner rules). Must return new objects, not mutate. */
export type AnswerUpdate = (state: LearningState, record: AnswerRecord, today: Day) => LearningState

export type StoreEvent = { type: 'changed' } | { type: 'notice'; notice: StorageNotice }

export interface ProgressStore {
  global(): GlobalProgress
  /** Progress of one proefwerk; `pwKey` is `<schoolyear>/<proefwerk id>`. */
  proefwerk(pwKey: string): ProefwerkProgress
  /**
   * Records an answer given in `context.exerciseId`; `context` also lists the proefwerk's exercises and the rules
   * "Mijn fouten" can offer, for choosing today's quest. Completing the quest adds its reward.
   */
  recordAnswer(pwKey: string, record: AnswerRecord, context: QuestContext): void
  /**
   * Counts a play of the exercise, counts the round toward today's quest (adding its reward when that completes
   * it), keeps the round's end time and awards the badges the round earned. `exerciseId` is null for a round of one
   * rule over several exercises ("Oefen dit"), which counts as no exercise's play.
   */
  recordRoundEnd(pwKey: string, exerciseId: string | null, end: RoundEnd): void
  /**
   * Pays for a tip: subtracts `amount` from the global total XP and from the proefwerk's XP, each at most down to 0.
   * Throws for an amount that is not a non-negative whole number.
   */
  spendXp(pwKey: string, amount: number): void
  updateSettings(patch: Partial<Settings>): void
  /** Changes what Coco wears; throws for an item that is not unlocked (coco.ts, `changeOutfit`). */
  changeOutfit(change: OutfitChange): void
  /**
   * Buys the shop item `id` for its price in total XP; throws for an item not for sale, already bought or too
   * expensive (coco.ts, `buy`). The XP of the proefwerken stays: the shop is global.
   */
  buy(id: string): void
  /**
   * Records that the student tapped the wardrobe item `id`, so it no longer shows as new; throws for an item not
   * earned with XP or a badge or not unlocked (coco.ts, `markSeen`).
   */
  markSeen(id: string): void
  /** Every notice of this session so far, oldest first, including those raised before anyone subscribed. */
  notices(): readonly StorageNotice[]
  /**
   * Re-reads a storage key another tab changed (the browser `storage` event). A key the store has not loaded is
   * ignored; `null` (the other tab cleared the storage) re-reads every loaded key.
   */
  reload(key: string | null): void
  subscribe(listener: (event: StoreEvent) => void): () => void
}

/** `exercises` with one more first typed answer in the history of `typed.exerciseId`. */
function withTyped(
  exercises: ProefwerkProgress['exercises'],
  typed: NonNullable<AnswerRecord['typed']>,
  today: Day,
): ProefwerkProgress['exercises'] {
  const stored = exercises[typed.exerciseId]
  return {
    ...exercises,
    [typed.exerciseId]: { plays: stored?.plays ?? 0, last: today, typed: appendTyped(stored?.typed ?? [], typed.correct) },
  }
}

/** The global total XP raised by `xp`, with the highest total ever kept along. */
function addTotalXp(global: GlobalProgress, xp: number): Pick<GlobalProgress, 'totalXp' | 'bestXp'> {
  const totalXp = global.totalXp + xp
  return { totalXp, bestXp: Math.max(global.bestXp, totalXp) }
}

interface Entry<T> {
  doc: VersionedDoc<T>
  value: T
  /** False when the stored original could not be backed up: it is never overwritten this session. */
  writable: boolean
  /** The skipped save of a read-only key has been reported. */
  skipReported: boolean
  /** The last write failed and was reported; the next failure is reported again only after a success. */
  saveFailing: boolean
}

/**
 * Creates the store. `storage` is null when the browser offers none. `applyAnswer` is the spaced-repetition
 * update (leitner.ts); the store itself keeps XP, the daily goal and the streak (daily.ts), the badges
 * (badges.ts) and the daily quest (quest.ts).
 */
export function createProgressStore(
  storage: KeyValueStorage | null,
  clock: () => Date,
  applyAnswer: AnswerUpdate,
): ProgressStore {
  const listeners = new Set<(event: StoreEvent) => void>()
  const raised: StorageNotice[] = []
  const proefwerken = new Map<string, Entry<ProefwerkProgress>>()
  // Set to false by the first `unavailable` notice (below for a null storage), which is reported once.
  let available = true

  function emit(event: StoreEvent): void {
    if (event.type === 'notice') raised.push(event.notice)
    for (const listener of [...listeners]) listener(event)
  }

  function notice(n: StorageNotice): void {
    if (n.kind === 'unavailable') {
      if (!available) return
      available = false
    }
    emit({ type: 'notice', notice: n })
  }

  function load<T>(doc: VersionedDoc<T>): Entry<T> {
    const entry: Entry<T> = { doc, value: doc.empty(), writable: true, skipReported: false, saveFailing: false }
    if (storage === null || !available) return entry
    const result = loadDoc(storage, doc, clock())
    entry.value = result.value
    entry.writable = result.writable
    for (const n of result.notices) notice(n)
    return entry
  }

  /** Validates `next` before it replaces the entry's value: an invalid value is a bug and throws. */
  function commit<T>(entry: Entry<T>, next: T): void {
    entry.value = v.parse(entry.doc.schema, next)
  }

  function save<T>(entry: Entry<T>): void {
    if (storage === null || !available) return
    if (!entry.writable) {
      if (!entry.skipReported) {
        entry.skipReported = true
        notice({ kind: 'save-failed', key: entry.doc.key })
      }
      return
    }
    const failure = saveDoc(storage, entry.doc, entry.value)
    if (failure === null) {
      entry.saveFailing = false
    } else if (!entry.saveFailing) {
      entry.saveFailing = true
      notice(failure)
    }
  }

  function proefwerkEntry(pwKey: string): Entry<ProefwerkProgress> {
    let entry = proefwerken.get(pwKey)
    if (entry === undefined) {
      entry = load(proefwerkDoc(pwKey))
      proefwerken.set(pwKey, entry)
    }
    return entry
  }

  function reloadEntry<T>(entry: Entry<T>): void {
    const fresh = load(entry.doc)
    // Storage that just became unavailable has nothing to offer: keep what this session holds.
    if (!available) return
    entry.value = fresh.value
    entry.writable = fresh.writable
    entry.skipReported = false
    entry.saveFailing = false
  }

  if (storage === null) notice({ kind: 'unavailable' })
  const globalEntry = load(GLOBAL_DOC)

  return {
    global: () => globalEntry.value,
    proefwerk: (pwKey) => proefwerkEntry(pwKey).value,

    recordAnswer(pwKey, record, context) {
      if (!Number.isFinite(record.xp) || record.xp < 0) throw new Error(`invalid xp ${record.xp}`)
      const entry = proefwerkEntry(pwKey)
      const today = localDay(clock())
      const before = todayQuest(globalEntry.value.quest, today, questOptions(pwKey, context, entry.value))
      const quest = before === null ? null : questAnswer(before, record, exerciseFamilyOf(context))
      const xp = record.xp + (questCompleted(before, quest) ? QUEST_REWARD_XP : 0)
      const { items, rules } = applyAnswer({ items: entry.value.items, rules: entry.value.rules }, record, today)
      const nextGlobal = {
        ...globalEntry.value,
        ...addTotalXp(globalEntry.value, xp),
        ...addDailyXp(globalEntry.value, xp, today),
        badges: badgeAnswer(globalEntry.value.badges, record.outcome, record.repeat === true),
        quest: quest ?? globalEntry.value.quest,
      }
      const exercises = record.typed === undefined ? entry.value.exercises : withTyped(entry.value.exercises, record.typed, today)
      commit(entry, { ...entry.value, xp: entry.value.xp + xp, items, rules, exercises })
      commit(globalEntry, nextGlobal)
      save(entry)
      save(globalEntry)
      emit({ type: 'changed' })
    },

    recordRoundEnd(pwKey, exerciseId, end) {
      const entry = proefwerkEntry(pwKey)
      const now = clock()
      const today = localDay(now)
      const before = todayQuest(globalEntry.value.quest, today, questOptions(pwKey, end, entry.value))
      const quest = before === null ? null : questRoundEnd(before, pwKey, exerciseId, end.kind, end.perfect)
      const reward = questCompleted(before, quest) ? QUEST_REWARD_XP : 0
      let nextProefwerk = { ...entry.value, xp: entry.value.xp + reward }
      if (exerciseId !== null) {
        const stored = entry.value.exercises[exerciseId]
        const exercises = {
          ...entry.value.exercises,
          [exerciseId]: { plays: (stored?.plays ?? 0) + 1, last: today, typed: stored?.typed ?? [] },
        }
        nextProefwerk = { ...nextProefwerk, exercises }
      }
      const rewarded = {
        ...globalEntry.value,
        ...addTotalXp(globalEntry.value, reward),
        ...(reward > 0 ? addDailyXp(globalEntry.value, reward, today) : {}),
        quest: quest ?? globalEntry.value.quest,
      }
      const badges = badgeRoundEnd(rewarded, pwKey, nextProefwerk, end, now, today)
      commit(entry, nextProefwerk)
      commit(globalEntry, { ...rewarded, badges })
      save(entry)
      save(globalEntry)
      emit({ type: 'changed' })
    },

    spendXp(pwKey, amount) {
      if (!Number.isInteger(amount) || amount < 0) throw new Error(`invalid xp amount ${amount}`)
      const entry = proefwerkEntry(pwKey)
      commit(entry, { ...entry.value, xp: Math.max(0, entry.value.xp - amount) })
      commit(globalEntry, { ...globalEntry.value, totalXp: Math.max(0, globalEntry.value.totalXp - amount) })
      save(entry)
      save(globalEntry)
      emit({ type: 'changed' })
    },

    updateSettings(patch) {
      commit(globalEntry, { ...globalEntry.value, settings: { ...globalEntry.value.settings, ...patch } })
      save(globalEntry)
      emit({ type: 'changed' })
    },

    buy(id) {
      commit(globalEntry, { ...globalEntry.value, ...buy(globalEntry.value, id) })
      save(globalEntry)
      emit({ type: 'changed' })
    },

    markSeen(id) {
      const global = globalEntry.value
      if (global.seenUnlocks.includes(id)) return
      commit(globalEntry, { ...global, seenUnlocks: markSeen(global.seenUnlocks, id, global) })
      save(globalEntry)
      emit({ type: 'changed' })
    },

    changeOutfit(change) {
      commit(globalEntry, { ...globalEntry.value, coco: changeOutfit(globalEntry.value.coco, change, globalEntry.value) })
      save(globalEntry)
      emit({ type: 'changed' })
    },

    notices: () => raised,

    reload(key) {
      if (storage === null || !available) return
      const entries: Entry<unknown>[] = [globalEntry, ...proefwerken.values()]
      const matching = entries.filter((entry) => key === null || entry.doc.key === key)
      if (matching.length === 0) return
      for (const entry of matching) reloadEntry(entry)
      emit({ type: 'changed' })
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
