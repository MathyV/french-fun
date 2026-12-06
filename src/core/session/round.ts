// The round reducer: answering a step, retyping an almost-right answer, going on, and the end-of-round summary.
// Pure functions on an immutable Round. Node-runnable. See docs/SESSION.md.
import { checkAnswer, OUTCOME_POLICY } from '../checker/index.ts'
import { checkItemAnswer, typedAnswer } from '../generators/answer.ts'
import { sortGroup } from '../generators/sort.ts'
import type { ScoredInteraction } from '../checker/index.ts'
import type { Item, ItemKey } from '../generators/index.ts'
import { appendTyped } from '../progress/index.ts'
import type { AnswerRecord } from '../progress/index.ts'
import { joinTiles } from '../generators/index.ts'
import { mixedStep } from './build.ts'
import { removedOptions } from './hints.ts'
import type { AnswerOutcome, HintLevel, MatchStep, Response, Round, RoundSummary, SingleStep, SortStep, Step } from './types.ts'
import { answerXp, comboMultiplier } from './xp.ts'
import type { Multiplier } from './xp.ts'

/** A first-answer mistake comes back this many steps later. */
export const REQUEUE_DISTANCE = 3

/** What judging a response yields, before XP and first-attempt bookkeeping. */
type Judged = Pick<AnswerOutcome, 'given' | 'kind' | 'diagnosedRules' | 'check' | 'chosen'>

export interface AnswerResult {
  round: Round
  /** One outcome for a single step; one per pair or card, in the order of the step's items, for a match or sort step. */
  outcomes: AnswerOutcome[]
  /** Progress records to store: one per outcome, a repeat's record only adds XP (`repeat`). */
  records: AnswerRecord[]
}

/** The round's streak after a step whose answers are all right (`correct`) or not, and the combo it earns. */
function nextStreak(round: Round, correct: boolean): { streak: number; combo: Multiplier } {
  const streak = correct ? round.streak + 1 : 0
  return { streak, combo: correct ? comboMultiplier(streak) : 1 }
}

/**
 * Judges a response to the current step. A single step moves to `retype` when the outcome's policy asks for it,
 * otherwise to `feedback`. A match step is answered once, with a right side for every item: each pair is `exact`
 * or `wrong`. A sort step is answered once, with a group for every item: each card is `exact` in its own group,
 * otherwise a `diagnosis` of the rules the item's sort names for the chosen group. Both move to `feedback`. A
 * first-answer mistake inserts a step again REQUEUE_DISTANCE steps later, once per item: the same single step, or the
 * item's choice step for a wrong pair or card. Throws when the round is not in `ask` or the response does not fit
 * the step.
 */
export function answer(round: Round, response: Response, baseXp: number): AnswerResult {
  if (round.phase !== 'ask') throw new Error(`cannot answer in phase "${round.phase}"`)
  const step = currentStep(round)
  switch (step.kind) {
    case 'match':
      return answerPairs(round, step, response, baseXp)
    case 'sort':
      return answerGroups(round, step, response, baseXp)
    case 'single':
      return answerSingle(round, step, response, baseXp)
  }
}

function answerSingle(round: Round, step: SingleStep, response: Response, baseXp: number): AnswerResult {
  const { item, interaction } = step
  let judged: Judged
  if (interaction === 'type' || interaction === 'listen') {
    if (response.kind !== 'text') throw new Error(`a ${interaction} step needs a text response, got "${response.kind}"`)
    const given = typedAnswer(item, response.text)
    const { result: check, kind } = checkItemAnswer(item, given)
    const diagnosedRules = check.kind === 'diagnosis' || check.kind === 'accent' ? check.rules : []
    judged = { given, kind, diagnosedRules, check }
  } else if (interaction === 'tiles') {
    if (response.kind !== 'tiles') throw new Error(`a tiles step needs a tiles response, got "${response.kind}"`)
    judged = judgeTiles(item, tilesAnswer(step, response.order))
  } else {
    if (response.kind !== 'option') throw new Error(`a ${interaction} step needs an option response, got "${response.kind}"`)
    const option = step.options?.[response.index]
    if (option === undefined) throw new Error(`option ${response.index} does not exist for item "${item.key}"`)
    if (round.hints === 2 && removedOptions(step).includes(response.index)) {
      throw new Error(`option ${response.index} of item "${item.key}" was struck out by a tip`)
    }
    if (option.correct) {
      judged = { given: option.text, kind: 'exact', diagnosedRules: [] }
    } else {
      const rules = option.distractor?.rules ?? []
      judged = { given: option.text, kind: rules.length > 0 ? 'diagnosis' : 'wrong', diagnosedRules: rules, chosen: option.distractor }
    }
  }

  const { streak, combo } = nextStreak(round, !OUTCOME_POLICY[judged.kind].countsAsMistake)
  const { outcome, record } = conclude(round, item, interaction, judged, { baseXp, hints: round.hints, combo })
  const requeued = requeue(round, [{ outcome, step }])
  const attempted = new Set([...round.attempted, item.key])
  let { steps } = requeued
  let { typedHistory } = round
  if (record.typed !== undefined) {
    typedHistory = appendTyped(typedHistory, record.typed.correct)
    steps = replan(steps, round.index + 1, attempted, typedHistory, round.canListen)
  }
  const next: Round = {
    ...round,
    ...requeued,
    steps,
    phase: OUTCOME_POLICY[outcome.kind].retype ? 'retype' : 'feedback',
    outcomes: [...round.outcomes, outcome],
    attempted,
    typedHistory,
    streak,
  }
  return { round: next, outcomes: [outcome], records: [record] }
}

/**
 * The sentence the tiles at `order` read as, in that order. Throws when the order is empty, repeats a tile or names
 * one the step does not have.
 */
function tilesAnswer(step: SingleStep, order: readonly number[]): string {
  const tiles = step.tiles
  if (tiles === undefined) throw new Error(`the tiles step of item "${step.item.key}" has no tiles`)
  if (order.length === 0) throw new Error('a tiles answer needs at least one tile')
  if (new Set(order).size !== order.length) throw new Error('a tiles answer uses a tile more than once')
  return joinTiles(
    order.map((index) => {
      const tile = tiles[index]
      if (tile === undefined) throw new Error(`tile ${index} does not exist for item "${step.item.key}"`)
      return tile
    }),
  )
}

/**
 * Judges a sentence built from tiles with the checker, as a typed answer: an accepted answer is right and a wrong
 * form with a known rule (a misplaced negation, the wrong auxiliary) is diagnosed. Any other outcome is `wrong`:
 * the student typed nothing, so an accent or spelling slip can only be a wrong tile, and there is nothing to retype.
 */
function judgeTiles(item: Item, given: string): Judged {
  const { result: check, kind } = checkItemAnswer(item, given)
  if (kind === 'exact' || kind === 'alternative') return { given, kind, diagnosedRules: [], check }
  if (check.kind === 'diagnosis') return { given, kind: 'diagnosis', diagnosedRules: check.rules, check }
  return { given, kind: 'wrong', diagnosedRules: [] }
}

function answerPairs(round: Round, step: MatchStep, response: Response, baseXp: number): AnswerResult {
  if (response.kind !== 'pairs') throw new Error(`a match step needs a pairs response, got "${response.kind}"`)
  const given = new Map<ItemKey, string>()
  for (const pair of response.pairs) {
    if (!step.items.some((item) => item.key === pair.itemKey)) throw new Error(`item "${pair.itemKey}" is not in this match step`)
    if (given.has(pair.itemKey)) throw new Error(`item "${pair.itemKey}" has more than one pair`)
    if (!step.right.includes(pair.right)) throw new Error(`"${pair.right}" is not a right side of this match step`)
    if ([...given.values()].includes(pair.right)) throw new Error(`"${pair.right}" is used in more than one pair`)
    given.set(pair.itemKey, pair.right)
  }
  const judged = step.items.map((item): Judged => {
    const right = given.get(item.key)
    if (right === undefined) throw new Error(`item "${item.key}" has no pair`)
    return { given: right, kind: item.pair?.right === right ? 'exact' : 'wrong', diagnosedRules: [] }
  })
  return concludeAll(round, step, 'match', judged, baseXp)
}

function answerGroups(round: Round, step: SortStep, response: Response, baseXp: number): AnswerResult {
  if (response.kind !== 'groups') throw new Error(`a sort step needs a groups response, got "${response.kind}"`)
  const given = new Map<ItemKey, string>()
  for (const placement of response.placements) {
    if (!step.items.some((item) => item.key === placement.itemKey)) throw new Error(`item "${placement.itemKey}" is not in this sort step`)
    if (given.has(placement.itemKey)) throw new Error(`item "${placement.itemKey}" is placed more than once`)
    if (!step.groups.some((group) => group.id === placement.group)) throw new Error(`"${placement.group}" is not a group of this sort step`)
    given.set(placement.itemKey, placement.group)
  }
  const judged = step.items.map((item): Judged => {
    const group = given.get(item.key)
    if (group === undefined) throw new Error(`item "${item.key}" is in no group`)
    const sort = item.sort
    if (sort === undefined) throw new Error(`item "${item.key}" is in a sort step but has no sort`)
    const label = sortGroup(sort, group).label
    if (group === sort.group) return { given: label, kind: 'exact', diagnosedRules: [] }
    const rules = sort.wrong[group] ?? []
    return { given: label, kind: rules.length > 0 ? 'diagnosis' : 'wrong', diagnosedRules: rules }
  })
  return concludeAll(round, step, 'sort', judged, baseXp)
}

/**
 * Concludes every item of a match or sort step at once, in the order of its items, and moves to `feedback`. Such a
 * step offers no tips, and it is one step of the streak: correct only when every pair or card is right.
 */
function concludeAll(
  round: Round,
  step: MatchStep | SortStep,
  interaction: 'match' | 'sort',
  judged: readonly Judged[],
  baseXp: number,
): AnswerResult {
  const { streak, combo } = nextStreak(round, judged.every((one) => one.kind === 'exact'))
  const concluded = step.items.map((item, index) => ({
    ...conclude(round, item, interaction, judged[index], { baseXp, hints: 0, combo }),
    step: step.retries[index],
  }))
  const outcomes = concluded.map((c) => c.outcome)
  const next: Round = {
    ...round,
    ...requeue(round, concluded),
    phase: 'feedback',
    outcomes: [...round.outcomes, ...outcomes],
    attempted: new Set([...round.attempted, ...step.items.map((item) => item.key)]),
    streak,
  }
  return { round: next, outcomes, records: concluded.map((c) => c.record) }
}

/**
 * Inserts the step of every first-answer mistake REQUEUE_DISTANCE steps after the current one (at the end when
 * fewer steps follow), in the given order, each item at most once per round.
 */
function requeue(round: Round, answered: readonly { outcome: AnswerOutcome; step: SingleStep | undefined }[]): Pick<Round, 'steps' | 'requeued'> {
  const again: SingleStep[] = []
  const requeued = new Set(round.requeued)
  for (const { outcome, step } of answered) {
    if (!outcome.firstAttempt || !OUTCOME_POLICY[outcome.kind].countsAsMistake || requeued.has(outcome.itemKey)) continue
    if (step === undefined) throw new Error(`no step to ask item "${outcome.itemKey}" again`)
    again.push(step)
    requeued.add(outcome.itemKey)
  }
  if (again.length === 0) return { steps: round.steps, requeued: round.requeued }
  const at = Math.min(round.index + REQUEUE_DISTANCE, round.steps.length)
  return { steps: [...round.steps.slice(0, at), ...again, ...round.steps.slice(at)], requeued }
}

/**
 * Decides again, for the typing history and whether the round can listen, the mode of every mixed step from `from`
 * on whose item has not been answered yet; a repeat keeps the mode it was asked with, except that a listen step is
 * typed when the round cannot listen. A step whose mode stays the same is kept as it is.
 */
function replan(
  steps: readonly Step[],
  from: number,
  attempted: ReadonlySet<string>,
  typedHistory: readonly boolean[],
  canListen: boolean,
): readonly Step[] {
  return steps.map((step, at) => {
    if (at < from || step.kind !== 'single') return step
    if (step.interaction === 'listen' && !canListen) return { ...step, interaction: 'type' }
    if (step.mix === undefined || attempted.has(step.item.key)) return step
    const planned = mixedStep(step.item, step.mix, typedHistory, canListen)
    return planned.interaction === step.interaction ? step : planned
  })
}

/**
 * The round once a French voice can read the items and sound is on (`canListen`), or no longer: the steps not shown
 * yet are planned again (replan), and a listen step on screen and not answered yet is typed when the round can no
 * longer listen. A typed step on screen stays typed, so the step does not change under the student's hands.
 */
export function setListening(round: Round, canListen: boolean): Round {
  if (round.canListen === canListen) return round
  let steps = replan(round.steps, round.index + 1, round.attempted, round.typedHistory, canListen)
  const current = round.steps[round.index]
  if (round.phase === 'ask' && !canListen && current?.kind === 'single' && current.interaction === 'listen') {
    steps = steps.map((step, at) => (at === round.index ? { ...current, interaction: 'type' } : step))
  }
  return { ...round, steps, canListen }
}

/**
 * Whether an answer shows the student does not know the item yet: a mistake, or a correct answer after the second
 * tip, which gave away part of it. Such a typed first answer counts as not correct in the typing history.
 */
export function notKnown(outcome: Pick<AnswerOutcome, 'kind' | 'hints'>): boolean {
  return OUTCOME_POLICY[outcome.kind].countsAsMistake || outcome.hints === 2
}

function conclude(
  round: Round,
  item: Item,
  interaction: ScoredInteraction,
  judged: Judged,
  { baseXp, hints, combo }: { baseXp: number; hints: HintLevel; combo: Multiplier },
): { outcome: AnswerOutcome; record: AnswerRecord } {
  const firstAttempt = !round.attempted.has(item.key)
  const { xp, bonus } = answerXp({ baseXp, kind: judged.kind, interaction, hints, combo, discovery: round.discovery })
  const outcome: AnswerOutcome = {
    itemKey: item.key,
    interaction,
    ...judged,
    xp,
    bonus,
    combo,
    firstAttempt,
    hints,
  }
  const record: AnswerRecord = {
    itemKey: item.key,
    outcome: outcome.kind,
    xp: outcome.xp,
    rules: item.rules,
    brokenRules: outcome.diagnosedRules,
    ...(firstAttempt ? {} : { repeat: true as const }),
    ...(hints === 0 ? {} : { hints }),
    ...(firstAttempt && (interaction === 'type' || interaction === 'listen')
      ? { typed: { exerciseId: item.exerciseId, correct: !notKnown(outcome) } }
      : {}),
  }
  return { outcome, record }
}

/**
 * Checks the retyped correct answer in phase `retype`, after the item's answer prefix as when answering. Only an exact answer or an accepted alternative is
 * accepted; then the round moves to `feedback`. Otherwise it stays in `retype`. Retyping earns no XP.
 */
export function retype(round: Round, text: string): { round: Round; accepted: boolean } {
  if (round.phase !== 'retype') throw new Error(`cannot retype in phase "${round.phase}"`)
  const step = currentStep(round)
  if (step.kind !== 'single') throw new Error(`a ${step.kind} step is never retyped`)
  const { kind } = checkAnswer(step.item.check, typedAnswer(step.item, text))
  const accepted = kind === 'exact' || kind === 'alternative'
  return { round: accepted ? { ...round, phase: 'feedback' } : round, accepted }
}

/** Goes on from `feedback` to the next step, or to `done` after the last one. */
export function next(round: Round): Round {
  if (round.phase !== 'feedback') throw new Error(`cannot go on in phase "${round.phase}"`)
  const index = round.index + 1
  return { ...round, index, phase: index >= round.steps.length ? 'done' : 'ask', hints: 0 }
}

/** The step the student is on. Throws when the round is done. */
export function currentStep(round: Round): Step {
  const step = round.steps[round.index]
  if (step === undefined) throw new Error('the round is done')
  return step
}

/**
 * Correct first answers, items answered, XP earned (and the part of it from bonuses) and spent on tips, and the
 * rules broken in the round so far.
 */
export function summary(round: Round): RoundSummary {
  const first = round.outcomes.filter((outcome) => outcome.firstAttempt)
  const weakRules = new Set<string>()
  for (const outcome of round.outcomes) for (const rule of outcome.diagnosedRules) weakRules.add(rule)
  return {
    correct: first.filter((outcome) => !OUTCOME_POLICY[outcome.kind].countsAsMistake).length,
    total: new Set<ItemKey>(first.map((outcome) => outcome.itemKey)).size,
    xp: round.outcomes.reduce((sum, outcome) => sum + outcome.xp, 0),
    bonus: round.outcomes.reduce((sum, outcome) => sum + outcome.bonus, 0),
    spent: round.spent,
    weakRules: [...weakRules],
  }
}
