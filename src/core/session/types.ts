// Types of a practice round: its steps, the student's responses and what each answer earned.
// Node-runnable (see src/core/content/schema.ts). See docs/SESSION.md.
import type { CheckResult, OutcomeKind, ScoredInteraction } from '../checker/index.ts'
import type { DiagnosedCandidate, Distractor, Item, ItemKey } from '../generators/index.ts'

/** Interactions of a step with one item. */
export type SingleInteraction = Exclude<ScoredInteraction, 'match'>

/** One option of a choice or true/false step. */
export interface Option {
  text: string
  correct: boolean
  /** The distractor behind a wrong option, with the rules choosing it breaks. */
  distractor?: Distractor
}

/** A step with one item; `options` is set for choice and truefalse. */
export interface SingleStep {
  kind: 'single'
  item: Item
  interaction: SingleInteraction
  options?: readonly Option[]
}

/**
 * A step that asks the pairs of several items at once: `items` in their order on the left, `right` the shuffled
 * right sides. `retries` holds each item's choice step, in the order of `items`: the step asked again later when
 * the item's pair was wrong.
 */
export interface MatchStep {
  kind: 'match'
  items: readonly Item[]
  right: readonly string[]
  retries: readonly SingleStep[]
}

/** One screen of a round. */
export type Step = SingleStep | MatchStep

/** One pair of a match step: the item on the left and the right side the student put next to it. */
export interface PairResponse {
  itemKey: ItemKey
  right: string
}

/**
 * What the student did: typed a text, picked an option by index, or put a right side next to every left side of a
 * match step.
 */
export type Response =
  | { kind: 'text'; text: string }
  | { kind: 'option'; index: number }
  | { kind: 'pairs'; pairs: readonly PairResponse[] }

/** The result of one answer. */
export interface AnswerOutcome {
  itemKey: ItemKey
  interaction: ScoredInteraction
  /** What the student answered: the typed text, the option's text or the chosen right side. */
  given: string
  kind: OutcomeKind
  xp: number
  /** Rules the answer broke: the checker's rules, or those of the chosen distractor. */
  diagnosedRules: readonly string[]
  /** The checker's result, for typed answers. */
  check?: CheckResult<DiagnosedCandidate>
  /** The chosen wrong option, for choice and truefalse. */
  chosen?: Distractor
  /** Dutch hint of the item for this typed answer, such as a missing article (checkItemAnswer). */
  hint?: string
  /** The item's first answer in this round; only first answers change its progress. */
  firstAttempt: boolean
}

/**
 * - `ask`: waiting for an answer (in a match step, for all its pairs at once).
 * - `retype`: the answer was almost right; the student types the correct answer before going on.
 * - `feedback`: the answer is judged; `next` goes on.
 * - `done`: every step is answered.
 */
export type Phase = 'ask' | 'feedback' | 'retype' | 'done'

/** State of a round. Never mutated: the functions in round.ts return a new Round. */
export interface Round {
  steps: readonly Step[]
  index: number
  phase: Phase
  /** Every answer so far, oldest first, including repeats; a match step adds one per pair. */
  outcomes: readonly AnswerOutcome[]
  /** Items already inserted again after a first-answer mistake; each is repeated at most once. */
  requeued: ReadonlySet<ItemKey>
  /** Items answered at least once, so a later answer is not a first attempt. */
  attempted: ReadonlySet<ItemKey>
}

/** End-of-round figures. */
export interface RoundSummary {
  /** First answers that were exact or an alternative. */
  correct: number
  /** Items answered (first answers). */
  total: number
  /** XP of every answer, repeats included. */
  xp: number
  /** Rules broken in this round, in the order they were first broken. */
  weakRules: string[]
}
