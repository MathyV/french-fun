// Public API of the practice session: seed selection (docs/PROGRESS.md) and the round (docs/SESSION.md).
export { buildOptions, buildRound, CHOICE_DISTRACTORS, MATCH_PAIRS, planStep } from './build.ts'
export type { RoundSettings } from './build.ts'
export {
  fittingInteractions,
  recognitionOf,
  STRUGGLE_MIN_BOX,
  TYPE_SHARE_BY_BOX,
  TYPED_ACCURACY_GOOD,
  TYPED_ACCURACY_POOR,
  TYPED_HISTORY_MIN,
  typedByDraw,
  typeShare,
  typingFactor,
} from './mode.ts'
export { answer, answerXp, currentStep, next, REQUEUE_DISTANCE, retype, summary } from './round.ts'
export type { AnswerResult } from './round.ts'
export { selectSeeds } from './select.ts'
export type { SelectRequest } from './select.ts'
export type {
  AnswerOutcome,
  MatchStep,
  Option,
  PairResponse,
  Phase,
  Response,
  Round,
  RoundSummary,
  SingleInteraction,
  SingleStep,
  Step,
  StepMix,
} from './types.ts'
