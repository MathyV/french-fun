// Feeds the generic checker from the conjugation engine: the correct form and its alternatives, and as candidates
// the forms with one rule reversed (ruleVariants), the forms with the verb of another person (je m'amuses) and the
// forms with two rules reversed together (je me ai levé).
import { PERSONS } from '../content/schema.ts'
import type { Person, Verb } from '../content/schema.ts'
import {
  conjugate,
  CONJUGATION_RULES,
  FLIPPABLE_RULES,
  HELPER_VERBS,
  joinParts,
  personOf,
  ruleVariants,
  subjectAgreement,
} from '../engine/index.ts'
import type { Conjugation, ConjugationRequest, ConjugationRuleId, HelperVerbId, Part, Subject } from '../engine/index.ts'
import { allowsElision, initialSound } from '../engine/sound.ts'
import { checkAnswer } from './check.ts'
import type { Candidate, CheckResult } from './check.ts'

export interface ConjugationCandidate extends Candidate {
  rules: readonly ConjugationRuleId[]
  /**
   * The derivation behind the wrong form. For engine variants it is the wrong form itself, with the flipped steps
   * marked. For `person-form` it is the correct conjugation for the person whose verb form the student wrote
   * (tu t'amuses for je m'amuses), so its text differs from the candidate's.
   */
  conjugation: Conjugation
  /** Facts for the explanation. `person-form` sets `person`: the présent key of the student's verb form. */
  facts: Readonly<Record<string, string>>
}

/** A check result together with the correct answer, whose `steps` explain how it is derived. */
export type ConjugationCheck = CheckResult<ConjugationCandidate> & { correct: Conjugation }

/**
 * The plausible wrong forms for a conjugation request: every single-rule variant, then the person forms (see
 * personForms), then every combination of two single-rule variants. A form equal to an accepted answer or to an
 * earlier candidate is left out, so each form is explained by the fewest rules and an engine variant wins over a
 * person form with the same text. The request must not contain `flip`.
 */
export function conjugationCandidates(verbs: readonly Verb[], request: ConjugationRequest): ConjugationCandidate[] {
  const correct = conjugate(verbs, request)
  const singles = ruleVariants(verbs, request)
  const seen = new Set([correct.text, ...correct.alternatives])
  const candidates: ConjugationCandidate[] = []
  const add = (candidate: ConjugationCandidate): void => {
    if (seen.has(candidate.text)) return
    seen.add(candidate.text)
    candidates.push(candidate)
  }
  for (const variant of singles) {
    add({ text: variant.conjugation.text, rules: [variant.rule], conjugation: variant.conjugation, facts: {} })
  }
  for (const candidate of personForms(verbs, request, correct)) add(candidate)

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
      const conjugation = conjugate(verbs, { ...request, flip: [a, b] })
      add({ text: conjugation.text, rules: [a, b], conjugation, facts: {} })
    }
  }
  return candidates
}

const FINITE_ROLES: ReadonlySet<Part['role']> = new Set(['verb', 'auxiliary', 'helper'])

/** The full form of an elided word that can stand before the finite verb. */
const UNELIDED: Readonly<Record<string, string>> = { "j'": 'je', "n'": 'ne', "m'": 'me', "t'": 'te', "s'": 'se' }
const ELIDABLE: ReadonlySet<string> = new Set(['je', 'ne', 'me', 'te', 'se'])

/**
 * The correct answer with its finite verb (the présent form, the auxiliary of the passé composé, or aller/venir)
 * replaced by the form of each other person, rule `person-form`: je m'amuses, nous mangez, elle ont mangé. The
 * subject, the reflexive pronoun, the negation and the participle agreement stay those of the requested subject;
 * the word before the finite verb is elided again for the new form (j'ont). Persons are the présent keys, so
 * elle and on have no person form il, and a form equal to the correct one (je/il mange) is dropped by the caller.
 * The persons come nearest first (see byNearness), so where two persons share a form (ils mange: je and il), the
 * caller keeps the nearer one.
 */
function personForms(verbs: readonly Verb[], request: ConjugationRequest, correct: Conjugation): ConjugationCandidate[] {
  const finiteIndex = correct.parts.findIndex((part) => FINITE_ROLES.has(part.role))
  if (finiteIndex < 1) throw new Error(`conjugation "${correct.text}" has no finite verb after the subject`)
  const finiteRole = correct.parts[finiteIndex].role
  const aspiratedH = finiteVerb(verbs, request, correct).aspiratedH === true
  const own = personOf(request.subject.pronoun)
  const gender = request.tense === 'passe-compose' ? subjectAgreement(request.subject).gender : undefined
  const candidates: ConjugationCandidate[] = []
  for (const person of byNearness(own)) {
    const other = conjugate(verbs, { ...request, subject: representative(person, gender) })
    const form = other.parts.find((part) => part.role === finiteRole)
    if (form === undefined) throw new Error(`conjugation "${other.text}" has no ${finiteRole}`)
    const parts = correct.parts.map((part, i) => (i === finiteIndex ? { ...part, text: form.text } : part))
    const before = parts[finiteIndex - 1]
    const word = UNELIDED[before.text] ?? before.text
    if (ELIDABLE.has(word)) {
      const elided = allowsElision(initialSound(form.text, aspiratedH))
      parts[finiteIndex - 1] = { ...before, text: elided ? `${word[0]}'` : word }
    }
    candidates.push({
      text: joinParts(parts),
      rules: [CONJUGATION_RULES.personForm],
      conjugation: other,
      facts: { person },
    })
  }
  return candidates
}

/**
 * The other persons, nearest to `own` first: the same grammatical person in the other number (je, nous), then
 * the same number (je, tu, il), then the rest, each group in the order of PERSONS.
 */
function byNearness(own: Person): Person[] {
  const index = PERSONS.indexOf(own)
  const rank = (person: Person): number => {
    const i = PERSONS.indexOf(person)
    if (i % 3 === index % 3) return 0
    if (Math.floor(i / 3) === Math.floor(index / 3)) return 1
    return 2
  }
  return PERSONS.filter((person) => person !== own).sort((a, b) => rank(a) - rank(b))
}

/** The verb whose form is the finite verb: the verb itself in the présent, otherwise the helper verb. */
function finiteVerb(verbs: readonly Verb[], request: ConjugationRequest, correct: Conjugation): Verb {
  let id: HelperVerbId
  switch (request.tense) {
    case 'present':
      return request.verb
    case 'futur-proche':
      id = 'aller'
      break
    case 'passe-recent':
      id = 'venir'
      break
    case 'passe-compose': {
      const auxiliary = correct.steps.find((s) => s.part === 'auxiliary' && s.facts.auxiliary !== undefined)
      const value = auxiliary?.facts.auxiliary
      if (value !== 'avoir' && value !== 'etre') throw new Error(`conjugation "${correct.text}" has no auxiliary step`)
      id = value
      break
    }
  }
  const helper = verbs.find((candidate) => candidate.id === id)
  if (helper === undefined) throw new Error(`helper verb "${id}" (${HELPER_VERBS[id]}) is missing from the verbs data`)
  return helper
}

/** A subject that takes the given person's form; only its finite verb is used, so gender and number need only be valid. */
function representative(person: Person, gender: Subject['gender']): Subject {
  switch (person) {
    case 'je':
    case 'tu':
    case 'nous':
      return { pronoun: person, gender }
    case 'vous':
      return { pronoun: person, gender, number: 'pl' }
    case 'il':
    case 'ils':
      return { pronoun: person }
  }
}

/** Checks a typed answer to a conjugation request. */
export function checkConjugation(verbs: readonly Verb[], request: ConjugationRequest, answer: string): ConjugationCheck {
  const correct = conjugate(verbs, request)
  const candidates = conjugationCandidates(verbs, request)
  const result = checkAnswer({ expected: correct.text, alternatives: correct.alternatives, candidates }, answer)
  return { ...result, correct }
}
