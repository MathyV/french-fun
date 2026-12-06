// Public API of the practice session: seed selection (docs/PROGRESS.md) and the round (docs/SESSION.md).
export { buildOptions, buildRound, CHOICE_DISTRACTORS, MATCH_PAIRS, mixedStep, planStep, shuffleTiles } from './build.ts'
export type { RoundSettings } from './build.ts'
export {
  fittingInteractions,
  LISTEN_MIN_BOX,
  LISTEN_SHARE,
  isChat,
  mixedMode,
  recognitionOf,
  STRUGGLE_MIN_BOX,
  TILES_SHARE_BY_BOX,
  TYPE_SHARE_BY_BOX,
  TYPED_ACCURACY_GOOD,
  TYPED_ACCURACY_POOR,
  TYPED_HISTORY_MIN,
  typedByDraw,
  typeShare,
  typingFactor,
} from './mode.ts'
export { answer, currentStep, next, notKnown, REQUEUE_DISTANCE, retype, setListening, summary } from './round.ts'
export {
  answerRest,
  buyHint,
  fullXp,
  HINT_XP_FACTOR,
  hintCost,
  hintLevels,
  hintOffer,
  maskedAnswer,
  removedOptions,
} from './hints.ts'
export type { HintOffer } from './hints.ts'
export type { MixMode, MixModes } from './mode.ts'
export type { AnswerResult } from './round.ts'
export { buildRuleRound, CONTRAST_SHARE, contrastPools, RULE_ROUND_SIZE, ruleItemCount, ruleSeeds } from './rule-round.ts'
export type { ContrastPools, RuleRoundRequest } from './rule-round.ts'
export { buildMixRound, buildMultiRound, chooseMultiSeeds, MIX_ROUND_SIZE, mixPools, planMultiRound } from './multi-round.ts'
export type { ChosenSeed, ExercisePool, MixRoundRequest, MultiRoundRequest, PoolItem } from './multi-round.ts'
export { selectSeeds } from './select.ts'
export { answerXp, COMBO_HIGH_START, COMBO_START, comboMultiplier, DISCOVERY_REST_DAYS, discoveryMultipliers } from './xp.ts'
export type { AnswerXp, Multiplier, XpInput } from './xp.ts'
export type { SelectRequest } from './select.ts'
export type {
  AnswerOutcome,
  HintLevel,
  MatchStep,
  Option,
  PairResponse,
  PlacementResponse,
  Phase,
  Response,
  Round,
  RoundSummary,
  SingleInteraction,
  SingleStep,
  SortStep,
  Step,
  StepMix,
} from './types.ts'
