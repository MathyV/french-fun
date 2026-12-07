// Types of a practice round: its steps, the student's responses and what each answer earned.
// Node-runnable (see src/core/content/schema.ts). See docs/SESSION.md.
import type { CheckResult, OutcomeKind, ScoredInteraction } from '../checker/index.ts'
import type { DiagnosedCandidate, Distractor, Item, ItemKey, SortGroup } from '../generators/index.ts'
import type { Multiplier } from './xp.ts'

/** Interactions of a step with one item. */
export type SingleInteraction = Exclude<ScoredInteraction, 'match' | 'sort'>

/** One option of a choice or true/false step. */
export interface Option {
  text: string
  correct: boolean
  /** The distractor behind a wrong option, with the rules choosing it breaks. */
  distractor?: Distractor
}

/**
 * How a step whose item fits two or more answer modes (typing, listening, building from tiles, recognising) decides
 * between them (docs/SESSION.md, "Typing, tiles or choosing"): `draw` against the shares of `box` for the round's typing
 * history (mixedMode in mode.ts). Every mode's data is built up front, so the round can switch modes.
 */
export interface StepMix {
  /** Uniform draw in [0, 1), fixed when the round is built. */
  draw: number
  /** The item's Leitner box when the round was built. */
  box: number
  /** Whether the step can be typed. */
  type: boolean
  /** Whether the step can be typed from what a French voice reads; it is, when the round can listen (mixedMode). */
  listen: boolean
  /** The recognising step with its options, when the step can be recognised. */
  recognise?: { interaction: 'choice' | 'truefalse'; options: readonly Option[] }
  /** The shuffled tiles, when the step can be built from tiles. */
  tiles?: readonly string[]
}

/**
 * A step with one item; `options` is set for choice and truefalse, `tiles` (the answer's words and the wrong tiles,
 * shuffled) for tiles.
 */
export interface SingleStep {
  kind: 'single'
  item: Item
  interaction: SingleInteraction
  options?: readonly Option[]
  tiles?: readonly string[]
  /** Set when the item fits two or more answer modes, so the round can re-plan the step until it is shown. */
  mix?: StepMix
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

/**
 * A step that sorts the cards of several items into groups at once: `items` in the order their cards are shown,
 * `groups` the groups every item's sort shares. `retries` holds each item's choice step, in the order of `items`:
 * the step asked again later when the item's card went into a wrong group.
 */
export interface SortStep {
  kind: 'sort'
  items: readonly Item[]
  groups: readonly SortGroup[]
  retries: readonly SingleStep[]
}

/** One screen of a round. */
export type Step = SingleStep | MatchStep | SortStep

/** One pair of a match step: the item on the left and the right side the student put next to it. */
export interface PairResponse {
  itemKey: ItemKey
  right: string
}

/** One card of a sort step: the item and the id of the group the student put its card into. */
export interface PlacementResponse {
  itemKey: ItemKey
  group: string
}

/**
 * What the student did: typed a text (also what a listen step read), picked an option by index, put tiles in a row (`order`: indices into the
 * step's tiles, each at most once), put a right side next to every left side of a match step, or put every card of
 * a sort step into a group.
 */
export type Response =
  | { kind: 'text'; text: string }
  | { kind: 'option'; index: number }
  | { kind: 'tiles'; order: readonly number[] }
  | { kind: 'pairs'; pairs: readonly PairResponse[] }
  | { kind: 'groups'; placements: readonly PlacementResponse[] }

/** Tips bought for a step: none, the explanation, or the explanation and part of the answer. */
export type HintLevel = 0 | 1 | 2

/** The result of one answer. */
export interface AnswerOutcome {
  itemKey: ItemKey
  interaction: ScoredInteraction
  /**
   * What the student answered: the typed text (the whole answer with the item's answer prefix, see typedAnswer),
   * the option's text, the sentence the tiles read as (joinTiles), the chosen right side or the label of the chosen
   * group (a mixed text with its French words marked).
   */
  given: string
  kind: OutcomeKind
  /** XP earned, bonuses included (answerXp). */
  xp: number
  /** The part of `xp` the combo and discovery bonus added. */
  bonus: number
  /** The combo factor the answer earned: that of the round's streak after a correct step, 1 otherwise. */
  combo: Multiplier
  /** Rules the answer broke: the checker's rules, those of the chosen distractor or those of the wrong group. */
  diagnosedRules: readonly string[]
  /** The checker's result, for typed answers. */
  check?: CheckResult<DiagnosedCandidate>
  /** The chosen wrong option, for choice and truefalse. */
  chosen?: Distractor
  /** The item's first answer in this round; only first answers change its progress. */
  firstAttempt: boolean
  /** Tips bought for the step before answering; they lower `xp` (HINT_XP_FACTOR). */
  hints: HintLevel
}

/**
 * - `ask`: waiting for an answer (in a match or sort step, for all its pairs or cards at once).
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
  /** Every answer so far, oldest first, including repeats; a match step adds one per pair, a sort step one per card. */
  outcomes: readonly AnswerOutcome[]
  /** Items already inserted again after a first-answer mistake; each is repeated at most once. */
  requeued: ReadonlySet<ItemKey>
  /** Items answered at least once, so a later answer is not a first attempt. */
  attempted: ReadonlySet<ItemKey>
  /**
   * Results of the exercise's last first typed answers, oldest first, the stored ones followed by those of this
   * round (true = exact or alternative). Decides the mode of the mixed steps not shown yet.
   */
  typedHistory: readonly boolean[]
  /** Tips bought for the current step; `next` resets it. */
  hints: HintLevel
  /** XP spent on tips in this round. */
  spent: number
  /** Correct steps in a row, the last answered step included: a step with a mistake or "bijna goed" resets it. */
  streak: number
  /** The exercise's discovery bonus, fixed when the round was built. */
  discovery: Multiplier
  /**
   * A French voice can read the items and sound is on: typed steps of items that fit listen can be listen steps.
   * Changed with setListening.
   */
  canListen: boolean
}

/** End-of-round figures. */
export interface RoundSummary {
  /** First answers that were exact or an alternative. */
  correct: number
  /** Items answered (first answers). */
  total: number
  /** XP of every answer, repeats included. */
  xp: number
  /** The part of `xp` the combo and discovery bonus added. */
  bonus: number
  /** XP spent on tips. */
  spent: number
  /** Rules broken in this round, in the order they were first broken. */
  weakRules: string[]
}
