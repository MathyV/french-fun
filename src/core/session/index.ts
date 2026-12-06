// Public API of the practice session: seed selection (docs/PROGRESS.md) and the round (docs/SESSION.md).
export { buildOptions, buildRound, chooseInteraction, CHOICE_DISTRACTORS, MATCH_PAIRS } from './build.ts'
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
} from './types.ts'
