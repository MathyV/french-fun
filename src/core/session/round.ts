// The round reducer: answering a step, retyping an almost-right answer, going on, and the end-of-round summary.
// Pure functions on an immutable Round. Node-runnable. See docs/SESSION.md.
import { checkAnswer, INTERACTION_XP, OUTCOME_POLICY } from '../checker/index.ts'
import { checkItemAnswer, typedAnswer } from '../generators/answer.ts'
import type { OutcomeKind, ScoredInteraction } from '../checker/index.ts'
import type { Item, ItemKey } from '../generators/index.ts'
import { appendTyped } from '../progress/index.ts'
import type { AnswerRecord } from '../progress/index.ts'
import { HINT_XP_FACTOR, removedOptions } from './hints.ts'
import { typedByDraw } from './mode.ts'
import type { AnswerOutcome, HintLevel, MatchStep, Response, Round, RoundSummary, SingleStep, Step } from './types.ts'

/** A first-answer mistake comes back this many steps later. */
export const REQUEUE_DISTANCE = 3

/** What judging a response yields, before XP and first-attempt bookkeeping. */
type Judged = Pick<AnswerOutcome, 'given' | 'kind' | 'diagnosedRules' | 'check' | 'chosen'>

export interface AnswerResult {
  round: Round
  /** One outcome for a single step; one per pair, in the order of the step's items, for a match step. */
  outcomes: AnswerOutcome[]
  /** Progress records to store: one per outcome, a repeat's record only adds XP (`repeat`). */
  records: AnswerRecord[]
}

/** XP of one answer: round(baseXp x outcome factor x interaction weight x tip factor). */
export function answerXp(baseXp: number, kind: OutcomeKind, interaction: ScoredInteraction, hints: HintLevel = 0): number {
  return Math.round(baseXp * OUTCOME_POLICY[kind].xpFactor * INTERACTION_XP[interaction] * HINT_XP_FACTOR[hints])
}

/**
 * Judges a response to the current step. A single step moves to `retype` when the outcome's policy asks for it,
 * otherwise to `feedback`. A match step is answered once, with a right side for every item: each pair is `exact`
 * or `wrong`, and the step moves to `feedback`. A first-answer mistake inserts a step again REQUEUE_DISTANCE steps
 * later, once per item: the same single step, or the item's choice step for a wrong pair. Throws when the round is
 * not in `ask` or the response does not fit the step.
 */
export function answer(round: Round, response: Response, baseXp: number): AnswerResult {
  if (round.phase !== 'ask') throw new Error(`cannot answer in phase "${round.phase}"`)
  const step = currentStep(round)
  return step.kind === 'match' ? answerPairs(round, step, response, baseXp) : answerSingle(round, step, response, baseXp)
}

function answerSingle(round: Round, step: SingleStep, response: Response, baseXp: number): AnswerResult {
  const { item, interaction } = step
  let judged: Judged
  if (interaction === 'type') {
    if (response.kind !== 'text') throw new Error(`a typed step needs a text response, got "${response.kind}"`)
    const given = typedAnswer(item, response.text)
    const { result: check, kind } = checkItemAnswer(item, given)
    const diagnosedRules = check.kind === 'diagnosis' || check.kind === 'accent' ? check.rules : []
    judged = { given, kind, diagnosedRules, check }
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

  const { outcome, record } = conclude(round, item, interaction, judged, baseXp, round.hints)
  const requeued = requeue(round, [{ outcome, step }])
  const attempted = new Set([...round.attempted, item.key])
  let { steps } = requeued
  let { typedHistory } = round
  if (record.typed !== undefined) {
    typedHistory = appendTyped(typedHistory, record.typed.correct)
    steps = replan(steps, round.index, attempted, typedHistory)
  }
  const next: Round = {
    ...round,
    ...requeued,
    steps,
    phase: OUTCOME_POLICY[outcome.kind].retype ? 'retype' : 'feedback',
    outcomes: [...round.outcomes, outcome],
    attempted,
    typedHistory,
  }
  return { round: next, outcomes: [outcome], records: [record] }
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
  const judgedPairs = step.items.map((item, index) => {
    const right = given.get(item.key)
    if (right === undefined) throw new Error(`item "${item.key}" has no pair`)
    const kind = item.pair?.right === right ? 'exact' : 'wrong'
    return { ...conclude(round, item, 'match', { given: right, kind, diagnosedRules: [] }, baseXp, 0), step: step.retries[index] }
  })
  const outcomes = judgedPairs.map((judged) => judged.outcome)
  const next: Round = {
    ...round,
    ...requeue(round, judgedPairs),
    phase: 'feedback',
    outcomes: [...round.outcomes, ...outcomes],
    attempted: new Set([...round.attempted, ...step.items.map((item) => item.key)]),
  }
  return { round: next, outcomes, records: judgedPairs.map((judged) => judged.record) }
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
 * Decides again, for the new typing history, the mode of every mixed step after `index` whose item has not been
 * answered yet; a repeat keeps the mode it was asked with. A step whose mode stays the same is kept as it is.
 */
function replan(steps: readonly Step[], index: number, attempted: ReadonlySet<string>, typedHistory: readonly boolean[]): readonly Step[] {
  return steps.map((step, at) => {
    if (at <= index || step.kind !== 'single' || step.mix === undefined || attempted.has(step.item.key)) return step
    const { item, mix } = step
    const typed = typedByDraw(mix.draw, mix.box, typedHistory)
    if (typed === (step.interaction === 'type')) return step
    return typed
      ? { kind: 'single', item, interaction: 'type', mix }
      : { kind: 'single', item, interaction: mix.recognise.interaction, options: mix.recognise.options, mix }
  })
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
  baseXp: number,
  hints: HintLevel,
): { outcome: AnswerOutcome; record: AnswerRecord } {
  const firstAttempt = !round.attempted.has(item.key)
  const outcome: AnswerOutcome = {
    itemKey: item.key,
    interaction,
    ...judged,
    xp: answerXp(baseXp, judged.kind, interaction, hints),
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
    ...(firstAttempt && interaction === 'type'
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
  if (step.kind !== 'single') throw new Error('a match step is never retyped')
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

/** Correct first answers, items answered, XP earned and spent on tips, and the rules broken in the round so far. */
export function summary(round: Round): RoundSummary {
  const first = round.outcomes.filter((outcome) => outcome.firstAttempt)
  const weakRules = new Set<string>()
  for (const outcome of round.outcomes) for (const rule of outcome.diagnosedRules) weakRules.add(rule)
  return {
    correct: first.filter((outcome) => !OUTCOME_POLICY[outcome.kind].countsAsMistake).length,
    total: new Set<ItemKey>(first.map((outcome) => outcome.itemKey)).size,
    xp: round.outcomes.reduce((sum, outcome) => sum + outcome.xp, 0),
    spent: round.spent,
    weakRules: [...weakRules],
  }
}
