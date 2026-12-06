// Public API of the answer checker. See docs/CHECKER.md.
export { checkAnswer } from './check.ts'
export type { Candidate, CheckRequest, CheckResult } from './check.ts'
export { checkConjugation, conjugationCandidates } from './conjugation.ts'
export type { ConjugationCandidate, ConjugationCheck } from './conjugation.ts'
export { checkPreposition, prepositionCandidates } from './preposition.ts'
export type {
  PrepositionCandidate,
  PrepositionCheck,
  PrepositionCheckOptions,
  PrepositionTarget,
} from './preposition.ts'
export { damerauLevenshtein } from './distance.ts'
export { accentDiff, CIRCUMFLEX_TENSES, normalise, significantAccentDiff, stripAccents } from './normalise.ts'
export type { AccentDiff, CircumflexTense, DiffKind } from './normalise.ts'
export { INTERACTION_XP, maxTypoDistance, OUTCOME_KINDS, OUTCOME_POLICY } from './policy.ts'
export type { OutcomeKind, OutcomePolicy, ScoredInteraction } from './policy.ts'
