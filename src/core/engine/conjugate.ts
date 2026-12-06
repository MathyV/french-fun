// Conjugation engine: builds the answer for a verb, tense and subject together with the derivation that
// produced it. A caller can flip the decision of single rules to get the plausible wrong forms a student may
// write, which is how the answer checker diagnoses mistakes. See docs/ENGINE.md.
import { TENSES } from '../content/schema.ts'
import type { Person, PresentForms, Tense, Verb } from '../content/schema.ts'
import { joinParts, step } from './derivation.ts'
import type { DerivationStep, Part, PartRole, StepReason } from './derivation.ts'
import { presentForm, verbName } from './present.ts'
import { CONJUGATION_RULES, FLIPPABLE_RULES } from './rules.ts'
import type { ConjugationRuleId } from './rules.ts'
import { allowsElision, initialSound } from './sound.ts'
import { checkSubject, personOf, subjectAgreement } from './subject.ts'
import type { Subject, SubjectAgreement } from './subject.ts'

export const NEGATION_WORDS = ['pas', 'jamais', 'plus'] as const
export type NegationWord = (typeof NEGATION_WORDS)[number]

/** Fixed verb ids of the helper verbs in verbs.json, with the infinitive each id must have. */
export const HELPER_VERBS = {
  aller: 'aller',
  venir: 'venir',
  avoir: 'avoir',
  etre: 'être',
} as const
export type HelperVerbId = keyof typeof HELPER_VERBS

export interface ConjugationRequest {
  verb: Verb
  tense: Tense
  subject: Subject
  /** Negate with ne ... pas, ne ... jamais or ne ... plus. */
  negation?: NegationWord
  /** Rules whose decision is reversed, to build a plausible wrong form. Each must occur in the derivation. */
  flip?: readonly ConjugationRuleId[]
}

export interface Conjugation {
  verbId: string
  tense: Tense
  subject: Subject
  negation: NegationWord | null
  /** The full answer in lower case, e.g. `je ne me suis pas levée`. */
  text: string
  /** The words of `text` in order, each with its role. */
  parts: readonly Part[]
  /** The rule applications that produced the answer, in order. */
  steps: readonly DerivationStep<ConjugationRuleId>[]
  /**
   * The verb is a pronominal verb with a direct object in the passé composé, where the participle does not agree
   * (elle s'est brossé les dents). Generators can leave these items out.
   */
  agreementException: boolean
  /** Other spellings that are also correct French (je paye next to je paie). */
  alternatives: readonly string[]
  /** The rules flipped on request; empty for the correct answer. */
  flipped: readonly ConjugationRuleId[]
}

export interface RuleVariant {
  /** The flipped rule. */
  rule: ConjugationRuleId
  /** The answer with only this rule's decision reversed. */
  conjugation: Conjugation
}

interface Token {
  role: PartRole
  text: string
  /** The word starts with an aspirated h, which blocks elision before it. */
  aspiratedH: boolean
}

const REFLEXIVE: Record<Person, string> = { je: 'me', tu: 'te', il: 'se', nous: 'nous', vous: 'vous', ils: 'se' }

/** Articles that negation turns into de (pas de, jamais de), which the engine does not derive. */
const INDEFINITE_ARTICLE = /^(un|une|des|du|de|d')(\s|')/

/**
 * Conjugates a verb. `verbs` is the proefwerk's verb list, which must hold the helper verbs the tense needs
 * (aller, venir, avoir, etre). Throws on invalid input instead of guessing.
 */
export function conjugate(verbs: readonly Verb[], request: ConjugationRequest): Conjugation {
  const result = build(verbs, request)
  const payer = result.steps.find((s) => s.rule === CONJUGATION_RULES.stemPayer && s.applied && !s.flipped)
  if (payer === undefined || !request.verb.infinitive.endsWith('ayer')) return result
  // Verbs in -ayer may keep the y: je paie and je paye are both correct.
  const keepY = build(verbs, { ...request, flip: [...(request.flip ?? []), CONJUGATION_RULES.stemPayer] })
  return { ...result, alternatives: [keepY.text] }
}

/**
 * For every flippable rule in the derivation of the correct answer, the answer with that one rule reversed.
 * Variants that equal the correct answer or one of its alternatives are left out.
 */
export function ruleVariants(verbs: readonly Verb[], request: ConjugationRequest): RuleVariant[] {
  if (request.flip !== undefined && request.flip.length > 0) {
    throw new Error('ruleVariants starts from the correct answer; pass a request without flip')
  }
  const correct = conjugate(verbs, request)
  const accepted = new Set([correct.text, ...correct.alternatives])
  const rules = [...new Set(correct.steps.map((s) => s.rule))].filter((rule) => FLIPPABLE_RULES.has(rule))
  const variants: RuleVariant[] = []
  for (const rule of rules) {
    const conjugation = build(verbs, { ...request, flip: [rule] })
    if (!accepted.has(conjugation.text)) variants.push({ rule, conjugation })
  }
  return variants
}

function build(verbs: readonly Verb[], request: ConjugationRequest): Conjugation {
  const { verb, tense, subject } = request
  const negation = request.negation ?? null
  checkSubject(subject)
  if (!(TENSES as readonly string[]).includes(tense)) {
    throw new Error(`unknown tense "${tense}"; expected one of ${TENSES.join(', ')}`)
  }
  if (!verb.tenses.includes(tense)) {
    throw new Error(`verb "${verb.id}" is not practised in tense "${tense}"; verbs.json lists ${verb.tenses.join(', ')}`)
  }
  if (negation !== null && !(NEGATION_WORDS as readonly string[]).includes(negation)) {
    throw new Error(`unknown negation "${negation}"; expected one of ${NEGATION_WORDS.join(', ')}`)
  }
  const flip: ReadonlySet<ConjugationRuleId> = new Set(request.flip ?? [])
  for (const rule of flip) {
    if (!FLIPPABLE_RULES.has(rule)) throw new Error(`rule "${rule}" cannot be flipped`)
  }
  if (flip.has(CONJUGATION_RULES.negationCompound) && flip.has(CONJUGATION_RULES.negationBeforeAuxiliary)) {
    throw new Error(
      `rules "${CONJUGATION_RULES.negationCompound}" and "${CONJUGATION_RULES.negationBeforeAuxiliary}" each move the negation word to another place and cannot be flipped together`,
    )
  }
  if (verb.directObject !== undefined && !verb.pronominal) {
    throw new Error(`verb "${verb.id}" has a direct object but is not pronominal`)
  }
  if (negation !== null && verb.directObject !== undefined && INDEFINITE_ARTICLE.test(verb.directObject)) {
    throw new Error(
      `verb "${verb.id}": negation would change the article of "${verb.directObject}" to de, which the engine does not derive`,
    )
  }

  const steps: DerivationStep<ConjugationRuleId>[] = []
  const person = personOf(subject.pronoun)
  // The passé composé needs the subject's gender and number, whatever the auxiliary, so a missing one fails early.
  const agreement = tense === 'passe-compose' ? subjectAgreement(subject) : undefined
  const mainAspiratedH = verb.aspiratedH === true
  steps.push(step(CONJUGATION_RULES.subjectPerson, 'subject', subject.pronoun, person, true, 'subject', false))

  let finite: Token
  let nonFinite: Token | undefined
  let de: Token | undefined
  switch (tense) {
    case 'present':
      finite = { role: 'verb', text: presentForm(verb, person, flip, steps), aspiratedH: mainAspiratedH }
      break
    case 'futur-proche':
    case 'passe-recent': {
      const id = tense === 'futur-proche' ? 'aller' : 'venir'
      const helper = helperVerb(verbs, id)
      const form = helper.present[person]
      const rule = tense === 'futur-proche' ? CONJUGATION_RULES.futurProche : CONJUGATION_RULES.passeRecent
      steps.push(step(rule, 'helper', helper.verb.infinitive, form, true, 'tense', false, { person, infinitive: verb.infinitive }))
      finite = { role: 'helper', text: form, aspiratedH: helper.verb.aspiratedH === true }
      nonFinite = { role: 'infinitive', text: verb.infinitive, aspiratedH: mainAspiratedH }
      if (tense === 'passe-recent') de = { role: 'de', text: 'de', aspiratedH: false }
      break
    }
    case 'passe-compose': {
      if (agreement === undefined) throw new Error('passé composé without subject agreement')
      const pc = passeCompose(verbs, verb, person, agreement, flip, steps)
      finite = pc.auxiliary
      nonFinite = pc.participle
      break
    }
  }

  let reflexive: Token | undefined
  if (verb.pronominal) {
    const pronoun = REFLEXIVE[person]
    const omitted = flip.has(CONJUGATION_RULES.reflexivePronoun)
    steps.push(
      step(CONJUGATION_RULES.reflexivePronoun, 'reflexive', subject.pronoun, omitted ? '' : pronoun, !omitted, 'pronominal', omitted),
    )
    if (!omitted) {
      let text = pronoun
      if (tense === 'futur-proche' || tense === 'passe-recent') {
        const flipped = flip.has(CONJUGATION_RULES.reflexiveInfinitive)
        text = flipped ? 'se' : pronoun
        steps.push(
          step(CONJUGATION_RULES.reflexiveInfinitive, 'reflexive', pronoun, text, !flipped, 'tense', flipped, {
            infinitive: verb.infinitive,
          }),
        )
      }
      reflexive = { role: 'reflexive', text, aspiratedH: false }
    }
  }

  const reflexiveBeforeFinite = reflexive !== undefined && (tense === 'present' || tense === 'passe-compose')
  let ne: Token | undefined
  let negationWord: Token | undefined
  let negationAfterNonFinite = false
  let negationBeforeFinite = false
  let reflexiveBeforeNe = false
  if (negation !== null) {
    ne = { role: 'ne', text: 'ne', aspiratedH: false }
    negationWord = { role: 'negation', text: negation, aspiratedH: false }
    if (tense === 'present') {
      steps.push(step(CONJUGATION_RULES.negation, 'negation', negation, `ne ... ${negation}`, true, 'tense', false))
    } else {
      // The negation word has one place: each placement rule applies only while the other one leaves the word
      // next to the helper, so a flipped placement leaves out the other rule's step.
      negationAfterNonFinite = flip.has(CONJUGATION_RULES.negationCompound)
      negationBeforeFinite = flip.has(CONJUGATION_RULES.negationBeforeAuxiliary)
      const facts = { around: finite.text }
      if (!negationBeforeFinite) {
        const after = negationAfterNonFinite
        steps.push(step(CONJUGATION_RULES.negationCompound, 'negation', negation, `ne ... ${negation}`, !after, 'tense', after, facts))
      }
      if (!negationAfterNonFinite) {
        const before = negationBeforeFinite
        const output = before ? `${negation} ${finite.text}` : `${finite.text} ${negation}`
        steps.push(step(CONJUGATION_RULES.negationBeforeAuxiliary, 'negation', negation, output, !before, 'tense', before, facts))
      }
    }
    if (reflexiveBeforeFinite) {
      reflexiveBeforeNe = flip.has(CONJUGATION_RULES.negationReflexive)
      steps.push(
        step(CONJUGATION_RULES.negationReflexive, 'ne', 'ne', 'ne', !reflexiveBeforeNe, 'pronominal', reflexiveBeforeNe),
      )
    }
  }

  const tokens: Token[] = [{ role: 'subject', text: subject.pronoun, aspiratedH: false }]
  if (reflexiveBeforeFinite && reflexive !== undefined) {
    if (ne === undefined) tokens.push(reflexive)
    else if (reflexiveBeforeNe) tokens.push(reflexive, ne)
    else tokens.push(ne, reflexive)
  } else if (ne !== undefined) {
    tokens.push(ne)
  }
  if (negationWord !== undefined && negationBeforeFinite) tokens.push(negationWord)
  tokens.push(finite)
  if (negationWord !== undefined && !negationAfterNonFinite && !negationBeforeFinite) tokens.push(negationWord)
  if (de !== undefined) tokens.push(de)
  if (reflexive !== undefined && !reflexiveBeforeFinite) tokens.push(reflexive)
  if (nonFinite !== undefined) tokens.push(nonFinite)
  if (negationWord !== undefined && negationAfterNonFinite) tokens.push(negationWord)
  if (verb.directObject !== undefined) tokens.push({ role: 'directObject', text: verb.directObject, aspiratedH: false })

  steps.push(...elide(tokens, flip))

  for (const rule of flip) {
    if (!steps.some((s) => s.rule === rule && s.flipped)) {
      throw new Error(`rule "${rule}" does not occur in the derivation of ${verb.id} (${tense}, ${subject.pronoun})`)
    }
  }

  const parts: Part[] = tokens.map((token) => ({ role: token.role, text: token.text }))
  return {
    verbId: verb.id,
    tense,
    subject: { ...subject },
    negation,
    text: joinParts(parts),
    parts,
    steps,
    agreementException: tense === 'passe-compose' && verb.directObject !== undefined,
    alternatives: [],
    flipped: [...flip],
  }
}

function passeCompose(
  verbs: readonly Verb[],
  verb: Verb,
  person: Person,
  agreement: SubjectAgreement,
  flip: ReadonlySet<ConjugationRuleId>,
  steps: DerivationStep<ConjugationRuleId>[],
): { auxiliary: Token; participle: Token } {
  const auxRule = verb.pronominal
    ? CONJUGATION_RULES.auxiliaryPronominal
    : verb.auxiliary === 'etre'
      ? CONJUGATION_RULES.auxiliaryEtre
      : CONJUGATION_RULES.auxiliaryAvoir
  const expected = verb.pronominal ? 'etre' : verb.auxiliary
  const auxFlipped = flip.has(auxRule)
  const auxId = auxFlipped ? (expected === 'etre' ? 'avoir' : 'etre') : expected
  steps.push(
    step(auxRule, 'auxiliary', verb.infinitive, HELPER_VERBS[auxId], !auxFlipped, verb.pronominal ? 'pronominal' : 'verb-data', auxFlipped, {
      auxiliary: auxId,
      verb: verbName(verb),
    }),
  )
  const helper = helperVerb(verbs, auxId)
  const auxForm = helper.present[person]
  steps.push(step(CONJUGATION_RULES.passeCompose, 'auxiliary', helper.verb.infinitive, auxForm, true, 'tense', false, { person }))
  steps.push(step(CONJUGATION_RULES.participle, 'participle', verb.infinitive, verb.participle, true, 'verb-data', false))

  let rule: ConjugationRuleId
  let because: StepReason
  let agrees: boolean
  if (auxId === 'etre' && verb.directObject !== undefined) {
    rule = CONJUGATION_RULES.noAgreementDirectObject
    because = 'direct-object'
    agrees = flip.has(rule)
  } else if (auxId === 'etre') {
    rule = CONJUGATION_RULES.agreementEtre
    because = 'subject'
    agrees = !flip.has(rule)
  } else {
    rule = CONJUGATION_RULES.noAgreementAvoir
    because = 'avoir'
    agrees = flip.has(rule)
  }
  const ending = agrees ? agreementEnding(verb.participle, agreement) : ''
  const participle = verb.participle + ending
  steps.push(
    step(rule, 'participle', verb.participle, participle, !flip.has(rule), because, flip.has(rule), {
      gender: agreement.gender,
      number: agreement.number,
      genderSource: agreement.genderSource,
      numberSource: agreement.numberSource,
      ending,
      ...(verb.directObject === undefined ? {} : { directObject: verb.directObject }),
    }),
  )
  return {
    auxiliary: { role: 'auxiliary', text: auxForm, aspiratedH: helper.verb.aspiratedH === true },
    participle: { role: 'participle', text: participle, aspiratedH: verb.aspiratedH === true },
  }
}

/** Agreement ending of a participle: e for feminine, s for plural, except after a masculine participle in -s or -x (pris). */
function agreementEnding(participle: string, agreement: SubjectAgreement): string {
  const feminine = agreement.gender === 'f' ? 'e' : ''
  if (agreement.number === 'sg') return feminine
  if (feminine === '' && /[sx]$/.test(participle)) return ''
  return `${feminine}s`
}

function helperVerb(verbs: readonly Verb[], id: HelperVerbId): { verb: Verb; present: PresentForms } {
  const infinitive = HELPER_VERBS[id]
  const verb = verbs.find((candidate) => candidate.id === id)
  if (verb === undefined) throw new Error(`helper verb "${id}" (${infinitive}) is missing from the verbs data`)
  if (verb.infinitive !== infinitive) {
    throw new Error(`verb id "${id}" is reserved for the helper verb ${infinitive}, got "${verb.infinitive}"`)
  }
  if (verb.present === undefined) throw new Error(`helper verb "${id}" (${infinitive}) has no présent forms`)
  return { verb, present: verb.present }
}

const ELISION: Partial<Record<PartRole, { words: ReadonlySet<string>; rule: ConjugationRuleId }>> = {
  subject: { words: new Set(['je']), rule: CONJUGATION_RULES.elisionJe },
  ne: { words: new Set(['ne']), rule: CONJUGATION_RULES.elisionNe },
  reflexive: { words: new Set(['me', 'te', 'se']), rule: CONJUGATION_RULES.elisionReflexive },
  de: { words: new Set(['de']), rule: CONJUGATION_RULES.elisionDe },
}

/** Elides je, ne, me/te/se and de before a vowel or mute h, right to left so each word sees its final neighbour. */
function elide(tokens: Token[], flip: ReadonlySet<ConjugationRuleId>): DerivationStep<ConjugationRuleId>[] {
  const steps: DerivationStep<ConjugationRuleId>[] = []
  for (let i = tokens.length - 2; i >= 0; i--) {
    const token = tokens[i]
    const elision = ELISION[token.role]
    if (elision === undefined || !elision.words.has(token.text)) continue
    const next = tokens[i + 1]
    const sound = initialSound(next.text, next.aspiratedH)
    const flipped = flip.has(elision.rule)
    const applied = allowsElision(sound) !== flipped
    const output = applied ? `${token.text[0]}'` : token.text
    steps.unshift(step(elision.rule, token.role, token.text, output, applied, sound, flipped, { next: next.text }))
    tokens[i] = { ...token, text: output }
  }
  return steps
}
