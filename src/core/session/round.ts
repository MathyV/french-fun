// The round reducer: answering a step, retyping an almost-right answer, going on, and the end-of-round summary.
// Pure functions on an immutable Round. Node-runnable. See docs/SESSION.md.
import { checkAnswer, INTERACTION_XP, OUTCOME_POLICY } from '../checker/index.ts'
import { checkItemAnswer } from '../generators/answer.ts'
import type { OutcomeKind, ScoredInteraction } from '../checker/index.ts'
import type { Item, ItemKey } from '../generators/index.ts'
import type { AnswerRecord } from '../progress/index.ts'
import type { AnswerOutcome, Response, Round, RoundSummary, Step } from './types.ts'

/** A first-answer mistake comes back this many steps later. */
export const REQUEUE_DISTANCE = 3

/** What judging a response yields, before XP and first-attempt bookkeeping. */
type Judged = Pick<AnswerOutcome, 'given' | 'kind' | 'diagnosedRules' | 'check' | 'chosen' | 'hint'>

export interface AnswerResult {
  round: Round
  outcome: AnswerOutcome
  /** Progress records to store: one per answer, a repeat's record only adds XP (`repeat`). */
  records: AnswerRecord[]
}

/** XP of one answer: round(baseXp x outcome factor x interaction weight). */
export function answerXp(baseXp: number, kind: OutcomeKind, interaction: ScoredInteraction): number {
  return Math.round(baseXp * OUTCOME_POLICY[kind].xpFactor * INTERACTION_XP[interaction])
}

/**
 * Judges a response to the current step. A single step moves to `retype` when the outcome's policy asks for it,
 * otherwise to `feedback`. In a match step each response is one pair; a wrong pair stays in `ask` so the student
 * tries again, and the step moves to `feedback` once every pair is connected. A first-answer mistake on a single
 * step inserts the step again REQUEUE_DISTANCE steps later, once per item. Throws when the round is not in `ask`
 * or the response does not fit the step.
 */
export function answer(round: Round, response: Response, baseXp: number): AnswerResult {
  if (round.phase !== 'ask') throw new Error(`cannot answer in phase "${round.phase}"`)
  const step = currentStep(round)
  return step.kind === 'match' ? answerPair(round, step, response, baseXp) : answerSingle(round, step, response, baseXp)
}

function answerSingle(round: Round, step: Extract<Step, { kind: 'single' }>, response: Response, baseXp: number): AnswerResult {
  const { item, interaction } = step
  let judged: Judged
  if (interaction === 'type') {
    if (response.kind !== 'text') throw new Error(`a typed step needs a text response, got "${response.kind}"`)
    const { result: check, hint } = checkItemAnswer(item, response.text)
    const diagnosedRules = check.kind === 'diagnosis' || check.kind === 'accent' ? check.rules : []
    judged = { given: response.text, kind: check.kind, diagnosedRules, check, ...(hint === null ? {} : { hint }) }
  } else {
    if (response.kind !== 'option') throw new Error(`a ${interaction} step needs an option response, got "${response.kind}"`)
    const option = step.options?.[response.index]
    if (option === undefined) throw new Error(`option ${response.index} does not exist for item "${item.key}"`)
    if (option.correct) {
      judged = { given: option.text, kind: 'exact', diagnosedRules: [] }
    } else {
      const rules = option.distractor?.rules ?? []
      judged = { given: option.text, kind: rules.length > 0 ? 'diagnosis' : 'wrong', diagnosedRules: rules, chosen: option.distractor }
    }
  }

  const { outcome, records } = conclude(round, item, interaction, judged, baseXp)
  let steps = round.steps
  let requeued = round.requeued
  if (outcome.firstAttempt && OUTCOME_POLICY[outcome.kind].countsAsMistake && !requeued.has(item.key)) {
    const at = Math.min(round.index + REQUEUE_DISTANCE, steps.length)
    steps = [...steps.slice(0, at), step, ...steps.slice(at)]
    requeued = new Set([...requeued, item.key])
  }
  const next: Round = {
    ...round,
    steps,
    requeued,
    phase: OUTCOME_POLICY[outcome.kind].retype ? 'retype' : 'feedback',
    outcomes: [...round.outcomes, outcome],
    attempted: new Set([...round.attempted, item.key]),
  }
  return { round: next, outcome, records }
}

function answerPair(round: Round, step: Extract<Step, { kind: 'match' }>, response: Response, baseXp: number): AnswerResult {
  if (response.kind !== 'pair') throw new Error(`a match step needs a pair response, got "${response.kind}"`)
  const item = step.items.find((candidate) => candidate.key === response.itemKey)
  if (item === undefined) throw new Error(`item "${response.itemKey}" is not in this match step`)
  if (round.matched.has(item.key)) throw new Error(`item "${item.key}" is already matched`)
  if (!step.right.includes(response.right)) throw new Error(`"${response.right}" is not a right side of this match step`)
  const correct = item.pair?.right === response.right
  const { outcome, records } = conclude(
    round,
    item,
    'match',
    { given: response.right, kind: correct ? 'exact' : 'wrong', diagnosedRules: [] },
    baseXp,
  )
  const matched = correct ? new Set([...round.matched, item.key]) : round.matched
  const next: Round = {
    ...round,
    matched,
    phase: matched.size === step.items.length ? 'feedback' : 'ask',
    outcomes: [...round.outcomes, outcome],
    attempted: new Set([...round.attempted, item.key]),
  }
  return { round: next, outcome, records }
}

function conclude(
  round: Round,
  item: Item,
  interaction: ScoredInteraction,
  judged: Judged,
  baseXp: number,
): { outcome: AnswerOutcome; records: AnswerRecord[] } {
  const firstAttempt = !round.attempted.has(item.key)
  const outcome: AnswerOutcome = {
    itemKey: item.key,
    interaction,
    ...judged,
    xp: answerXp(baseXp, judged.kind, interaction),
    firstAttempt,
  }
  const record: AnswerRecord = {
    itemKey: item.key,
    outcome: outcome.kind,
    xp: outcome.xp,
    rules: item.rules,
    brokenRules: outcome.diagnosedRules,
    ...(firstAttempt ? {} : { repeat: true as const }),
  }
  return { outcome, records: [record] }
}

/**
 * Checks the retyped correct answer in phase `retype`. Only an exact answer or an accepted alternative is
 * accepted; then the round moves to `feedback`. Otherwise it stays in `retype`. Retyping earns no XP.
 */
export function retype(round: Round, text: string): { round: Round; accepted: boolean } {
  if (round.phase !== 'retype') throw new Error(`cannot retype in phase "${round.phase}"`)
  const step = currentStep(round)
  if (step.kind !== 'single') throw new Error('a match step is never retyped')
  const { kind } = checkAnswer(step.item.check, text)
  const accepted = kind === 'exact' || kind === 'alternative'
  return { round: accepted ? { ...round, phase: 'feedback' } : round, accepted }
}

/** Goes on from `feedback` to the next step, or to `done` after the last one. */
export function next(round: Round): Round {
  if (round.phase !== 'feedback') throw new Error(`cannot go on in phase "${round.phase}"`)
  const index = round.index + 1
  return { ...round, index, phase: index >= round.steps.length ? 'done' : 'ask', matched: new Set() }
}

/** The step the student is on. Throws when the round is done. */
export function currentStep(round: Round): Step {
  const step = round.steps[round.index]
  if (step === undefined) throw new Error('the round is done')
  return step
}

/** Correct first answers, items answered, XP earned and the rules broken in the round so far. */
export function summary(round: Round): RoundSummary {
  const first = round.outcomes.filter((outcome) => outcome.firstAttempt)
  const weakRules = new Set<string>()
  for (const outcome of round.outcomes) for (const rule of outcome.diagnosedRules) weakRules.add(rule)
  return {
    correct: first.filter((outcome) => !OUTCOME_POLICY[outcome.kind].countsAsMistake).length,
    total: new Set<ItemKey>(first.map((outcome) => outcome.itemKey)).size,
    xp: round.outcomes.reduce((sum, outcome) => sum + outcome.xp, 0),
    weakRules: [...weakRules],
  }
}
