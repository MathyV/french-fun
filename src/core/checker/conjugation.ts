// Feeds the generic checker from the conjugation engine: the correct form and its alternatives, and as candidates
// the forms with one rule reversed (ruleVariants) and with two rules reversed together (je me ai levé).
import type { Verb } from '../content/schema.ts'
import { conjugate, FLIPPABLE_RULES, ruleVariants } from '../engine/index.ts'
import type { Conjugation, ConjugationRequest, ConjugationRuleId } from '../engine/index.ts'
import { checkAnswer } from './check.ts'
import type { Candidate, CheckResult } from './check.ts'

export interface ConjugationCandidate extends Candidate {
  rules: readonly ConjugationRuleId[]
  /** The wrong form with its derivation, in which the flipped steps are marked. */
  conjugation: Conjugation
}

/** A check result together with the correct answer, whose `steps` explain how it is derived. */
export type ConjugationCheck = CheckResult<ConjugationCandidate> & { correct: Conjugation }

/**
 * The plausible wrong forms for a conjugation request: every single-rule variant, then every combination of two
 * such rules. A form equal to an accepted answer or to an earlier candidate is left out, so each form is explained
 * by the fewest rules. The request must not contain `flip`.
 */
export function conjugationCandidates(verbs: readonly Verb[], request: ConjugationRequest): ConjugationCandidate[] {
  const correct = conjugate(verbs, request)
  const singles = ruleVariants(verbs, request)
  const seen = new Set([correct.text, ...correct.alternatives])
  const candidates: ConjugationCandidate[] = []
  const add = (rules: readonly ConjugationRuleId[], conjugation: Conjugation): void => {
    if (seen.has(conjugation.text)) return
    seen.add(conjugation.text)
    candidates.push({ text: conjugation.text, rules, conjugation })
  }
  for (const variant of singles) add([variant.rule], variant.conjugation)

  // Two rules combine when each still occurs in the derivation after the other is flipped: flipping the auxiliary
  // replaces the agreement rule, leaving out the reflexive pronoun removes its elision. Rules whose single flip
  // gives an accepted answer (stem-payer for -ayer verbs) are not mistakes and take no part.
  const flippableAfter = new Map(
    singles.map((variant) => [
      variant.rule,
      new Set(variant.conjugation.steps.map((s) => s.rule).filter((rule) => FLIPPABLE_RULES.has(rule))),
    ]),
  )
  const rules = [...flippableAfter.keys()]
  for (let i = 0; i < rules.length; i++) {
    for (let j = i + 1; j < rules.length; j++) {
      const a = rules[i]
      const b = rules[j]
      if (flippableAfter.get(a)?.has(b) !== true || flippableAfter.get(b)?.has(a) !== true) continue
      add([a, b], conjugate(verbs, { ...request, flip: [a, b] }))
    }
  }
  return candidates
}

/** Checks a typed answer to a conjugation request. */
export function checkConjugation(verbs: readonly Verb[], request: ConjugationRequest, answer: string): ConjugationCheck {
  const correct = conjugate(verbs, request)
  const candidates = conjugationCandidates(verbs, request)
  const result = checkAnswer({ expected: correct.text, alternatives: correct.alternatives, candidates }, answer)
  return { ...result, correct }
}
