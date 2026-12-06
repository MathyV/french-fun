// Feeds the generic checker from the preposition engine: the correct preposition (or the whole phrase) and as
// candidates the single-rule variants (au Belgique, à Portugal, de Brésil).
import { placePreposition, placePrepositionVariants } from '../engine/index.ts'
import type { PlacePreposition, PlacePrepositionRequest, PrepositionRuleId } from '../engine/index.ts'
import { checkAnswer } from './check.ts'
import type { Candidate, CheckResult } from './check.ts'

/** What the student types: the preposition alone (`au`, for a gap exercise) or the phrase (`aux Pays-Bas`). */
export type PrepositionTarget = 'preposition' | 'phrase'

export interface PrepositionCheckOptions {
  /** Defaults to `preposition`. */
  target?: PrepositionTarget
}

export interface PrepositionCandidate extends Candidate {
  rules: readonly PrepositionRuleId[]
  /** The wrong preposition with its derivation, in which the flipped step is marked. */
  preposition: PlacePreposition
}

/** A check result together with the correct answer, whose `steps` explain how it is derived. */
export type PrepositionCheck = CheckResult<PrepositionCandidate> & { correct: PlacePreposition }

function targetOf(options: PrepositionCheckOptions): 'text' | 'phrase' {
  const target = options.target ?? 'preposition'
  if (target !== 'preposition' && target !== 'phrase') throw new Error(`unknown target "${String(target)}"`)
  return target === 'phrase' ? 'phrase' : 'text'
}

/**
 * The plausible wrong answers for a request: one per single-rule variant, in the checked form. The request must
 * not contain `flip`.
 */
export function prepositionCandidates(
  request: PlacePrepositionRequest,
  options: PrepositionCheckOptions = {},
): PrepositionCandidate[] {
  const key = targetOf(options)
  return placePrepositionVariants(request).map((variant) => ({
    text: variant.preposition[key],
    rules: [variant.rule],
    preposition: variant.preposition,
  }))
}

/** Checks a typed answer to a place preposition request. */
export function checkPreposition(
  request: PlacePrepositionRequest,
  answer: string,
  options: PrepositionCheckOptions = {},
): PrepositionCheck {
  const key = targetOf(options)
  const correct = placePreposition(request)
  const candidates = prepositionCandidates(request, options)
  const result = checkAnswer({ expected: correct[key], alternatives: correct.alternatives, candidates }, answer)
  return { ...result, correct }
}
