// Spaced repetition with five Leitner boxes, for items and for the rules they practise. Pure functions: the store
// injects `leitnerUpdate`, the session code reads boxes and due days. Node-runnable (see
// src/core/content/schema.ts). See docs/PROGRESS.md, section "Spaced repetition".
import { OUTCOME_POLICY } from '../checker/policy.ts'
import type { Seed } from '../generators/types.ts'
import { addDays } from './day.ts'
import type { Day } from './day.ts'
import type { ItemProgress, RuleProgress } from './schema.ts'
import type { AnswerUpdate, LearningState } from './store.ts'

export const MAX_BOX = 5
/** An item in this box or higher counts as mastered. */
export const MASTERED_BOX = 4

/** Days from the last answer until an item or rule in each box is due again; box 1 is due the same day. */
export const LEITNER_INTERVALS: Readonly<Record<number, number>> = { 1: 0, 2: 1, 3: 2, 4: 4, 5: 7 }

/** The day an item or rule in `box` answered on `today` is due again. */
export function dueDay(box: number, today: Day): Day {
  const interval = LEITNER_INTERVALS[box]
  if (interval === undefined) throw new Error(`not a Leitner box: ${box}`)
  return addDays(today, interval)
}

/** True when an item or rule with this progress is due on `today`. */
export function isDue(progress: { due: Day }, today: Day): boolean {
  return progress.due <= today
}

/**
 * Applies one first-attempt answer; a repeat record leaves every box as it is. The item moves up one box when correct and back to box 1 on any mistake.
 * A correct answer after the second tip (`hints: 2`) is not known yet: the item stays in its box and its rules are
 * left unchanged, as after a mistake without a diagnosis; it is not counted as wrong either.
 * Every rule the item practises or the checker diagnosed is updated: a diagnosed rule goes back to box 1; on a
 * correct answer a rule moves up one box at most once per local day; a mistake without a diagnosis of the rule
 * says nothing about it and leaves it unchanged.
 */
export const leitnerUpdate: AnswerUpdate = (state, record, today) => {
  if (record.repeat === true) return state
  const mistake = OUTCOME_POLICY[record.outcome].countsAsMistake
  const helped = !mistake && record.hints === 2
  const previous = state.items[record.itemKey]
  // An unseen item starts in box 1, so a first correct answer puts it in box 2.
  const box = mistake ? 1 : helped ? (previous?.box ?? 1) : Math.min(MAX_BOX, (previous?.box ?? 1) + 1)
  const item: ItemProgress = {
    box,
    due: dueDay(box, today),
    last: today,
    seen: (previous?.seen ?? 0) + 1,
    wrong: (previous?.wrong ?? 0) + (mistake ? 1 : 0),
  }

  const rules: LearningState['rules'] = { ...state.rules }
  const broken = new Set(record.brokenRules)
  for (const ruleId of new Set([...record.rules, ...record.brokenRules])) {
    const updated = updateRule(rules[ruleId], broken.has(ruleId), mistake || helped, today)
    if (updated !== undefined) rules[ruleId] = updated
  }
  return { items: { ...state.items, [record.itemKey]: item }, rules }
}

function updateRule(
  previous: RuleProgress | undefined,
  broken: boolean,
  mistake: boolean,
  today: Day,
): RuleProgress | undefined {
  if (broken) {
    return { box: 1, due: dueDay(1, today), last: today, wrong: (previous?.wrong ?? 0) + 1, right: previous?.right ?? 0 }
  }
  if (mistake) return previous
  const right = (previous?.right ?? 0) + 1
  // `last` is the day the box last changed, so a rule missed or promoted today stays where it is until tomorrow.
  if (previous !== undefined && previous.last === today) return { ...previous, right }
  const box = Math.min(MAX_BOX, (previous?.box ?? 1) + 1)
  return { box, due: dueDay(box, today), last: today, wrong: previous?.wrong ?? 0, right }
}

export interface Mastery {
  /** Distinct seeds (by key) in box `MASTERED_BOX` or higher. */
  mastered: number
  /** Distinct seeds (by key). */
  total: number
  /** `mastered / total`, 0 for no seeds. */
  share: number
}

/** Mastery of the given seeds, of one topic when `topic` is set. Seeds of several exercises are counted once per key. */
export function masteryOf(seeds: Iterable<Seed>, progress: Pick<LearningState, 'items'>, topic?: string): Mastery {
  const keys = new Set<string>()
  for (const seed of seeds) {
    if (topic === undefined || seed.topic === topic) keys.add(seed.key)
  }
  let mastered = 0
  for (const key of keys) {
    if ((progress.items[key]?.box ?? 0) >= MASTERED_BOX) mastered++
  }
  return { mastered, total: keys.size, share: keys.size === 0 ? 0 : mastered / keys.size }
}

export interface Progress {
  /** Distinct seeds (by key) with a stored item, whatever its box. */
  practised: number
  /** Distinct seeds (by key). */
  total: number
  /** Average over the distinct seeds of `boxProgress`, 0 for no seeds. */
  share: number
}

/** How far one item is: unseen and box 1 are 0, every box higher adds a quarter, box 5 is 1. */
export function boxProgress(box: number | undefined): number {
  if (box === undefined) return 0
  return (box - 1) / (MAX_BOX - 1)
}

/**
 * Progress of the given seeds, of one topic when `topic` is set: every box counts, so each correct answer moves it.
 * Seeds of several exercises are counted once per key.
 */
export function progressOf(seeds: Iterable<Seed>, progress: Pick<LearningState, 'items'>, topic?: string): Progress {
  const keys = new Set<string>()
  for (const seed of seeds) {
    if (topic === undefined || seed.topic === topic) keys.add(seed.key)
  }
  let practised = 0
  let sum = 0
  for (const key of keys) {
    const item = progress.items[key]
    if (item === undefined) continue
    practised++
    sum += boxProgress(item.box)
  }
  return { practised, total: keys.size, share: keys.size === 0 ? 0 : sum / keys.size }
}
