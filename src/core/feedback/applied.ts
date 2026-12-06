// The rule applied to this item: one short Dutch sentence per diagnosable engine rule, built from the step of that
// rule in the derivation of the correct answer. French words keep their own case, also at the start of a sentence.
// Node-runnable. See docs/FEEDBACK-AND-EXPLANATIONS.md.
import {
  ARTICLE_FLIPPABLE_RULES,
  ARTICLE_RULES,
  CONJUGATION_RULES,
  FLIPPABLE_RULES,
  PREPOSITION_FLIPPABLE_RULES,
  PREPOSITION_RULES,
} from '../engine/index.ts'
import type { DerivationStep, EngineRuleId } from '../engine/index.ts'

const C = CONJUGATION_RULES
const P = PREPOSITION_RULES
const A = ARTICLE_RULES

/** The engine rules a checker can diagnose: every flippable rule of every engine, and the verb form of another person. */
export const DIAGNOSABLE_RULE_IDS: readonly EngineRuleId[] = [
  ...new Set<EngineRuleId>([...FLIPPABLE_RULES, ...PREPOSITION_FLIPPABLE_RULES, ...ARTICLE_FLIPPABLE_RULES, C.personForm]),
]

type Steps = readonly DerivationStep[]
/** Builds the sentence from the rule's step in the correct derivation and the whole derivation. */
type Sentence = (step: DerivationStep, steps: Steps) => string

/**
 * The applied sentence for `rule` on the correct derivation `steps`, or `null` when the rule is no diagnosable
 * engine rule or does not occur in the derivation (a content rule, a theory item).
 */
export function appliedExplanation(rule: string, steps: Steps): string | null {
  const sentence = SENTENCES[rule as EngineRuleId]
  if (sentence === undefined) return null
  // person-form has no step of its own: the subject step carries the person.
  const own = steps.find((s) => s.rule === (rule === C.personForm ? C.subjectPerson : rule))
  if (own === undefined) return null
  try {
    return sentence(own, steps)
  } catch (error) {
    // A generator may keep only part of the derivation (a theory question keeps the steps it asks about).
    if (error instanceof MissingStep) return null
    throw error
  }
}

/** The derivation lacks a step the sentence needs. A missing fact on a step that is there is an engine bug and throws. */
class MissingStep extends Error {}

const GENDER: Readonly<Record<string, string>> = { m: 'mannelijk', f: 'vrouwelijk' }
const NUMBER: Readonly<Record<string, string>> = { sg: 'enkelvoud', pl: 'meervoud' }
const SOUND: Readonly<Record<string, string>> = {
  vowel: 'een klinker',
  'mute-h': 'een stomme h',
  'aspirated-h': 'een aangeblazen h',
  consonant: 'een medeklinker',
}

const STEM: Readonly<Record<string, { type: string; letter: (stem: string) => string; change: (letter: string) => string }>> = {
  [C.stemAcheter]: { type: 'acheter', letter: () => 'e', change: () => 'wordt de e een è' },
  [C.stemRepeter]: { type: 'répéter', letter: () => 'é', change: () => 'wordt de é een è' },
  [C.stemPayer]: { type: 'payer', letter: () => 'y', change: () => 'wordt de y een i' },
  [C.stemAppeler]: { type: 'appeler', letter: (stem) => stem.slice(-1), change: (letter) => `verdubbelt de ${letter}` },
}

const SENTENCES: Readonly<Partial<Record<EngineRuleId, Sentence>>> = {
  // Preposition and article engines: the country.
  [P.countryVsCity]: (s, steps) => `${s.input} is een land en geen stad, dus niet ${fact(s, 'city')} maar ${phrase(steps)}.`,
  [P.countryGenderE]: (_s, steps) => countryGenderSentence(steps),
  [P.countryGenderExceptions]: (_s, steps) => countryGenderSentence(steps),
  [P.countryPlural]: (s, steps) => withPhrase(`${s.input} is meervoud: les ${s.input}`, steps),
  [P.masculineVowel]: (s, steps) => {
    const name = placeName(steps)
    if (s.applied) return `${name} is mannelijk, maar begint met ${SOUND[s.because]}, dus ${phrase(steps)}.`
    return `${name} begint met ${SOUND[s.because]}, en die telt als medeklinker: ${phrase(steps)}.`
  },
  [P.duMasculine]: (s, steps) => `${s.input} is mannelijk: de + le wordt du, dus ${phrase(steps)}.`,
  [P.desPlural]: (s, steps) => `${s.input} is meervoud: de + les wordt des, dus ${phrase(steps)}.`,
  // Elision, shared by all engines.
  [C.elisionDe]: (s) => elision(s),
  [C.elisionJe]: (s) => elision(s),
  [C.elisionNe]: (s) => elision(s),
  [C.elisionReflexive]: (s) => elision(s),
  [A.elisionArticle]: (s) => elision(s),
  // Article engine: the noun.
  [A.nounGender]: (s, steps) => `${s.input} is ${GENDER[s.output]}, dus ${phrase(steps)}.`,
  [A.nounPluralOnly]: (s, steps) => `${s.input} staat altijd in het meervoud, dus ${phrase(steps)}.`,
  // Conjugation engine.
  [C.personForm]: (s, steps) => {
    const form = finiteForm(steps)
    return s.input === s.output ? `Bij ${s.input} hoort ${form}.` : `${s.input} gebruikt de vorm van ${s.output}: ${form}.`
  },
  [C.stemAcheter]: (s, steps) => stemChange(s, steps),
  [C.stemRepeter]: (s, steps) => stemChange(s, steps),
  [C.stemPayer]: (s, steps) => stemChange(s, steps),
  [C.stemAppeler]: (s, steps) => stemChange(s, steps),
  [C.spellingGer]: (_s, steps) => `Bij nous komt er een e na de g, zodat de g zacht blijft: ${presentForm(steps)}.`,
  [C.spellingCer]: (_s, steps) => `Bij nous wordt de c een ç, zodat de c zacht blijft: ${presentForm(steps)}.`,
  [C.reflexivePronoun]: (s, steps) => {
    const subject = stepOf(steps, C.subjectPerson)
    if (subject === undefined) return `${join(reflexive(steps), s.input)} is een wederkerend werkwoord: vergeet ${reflexive(steps)} niet.`
    return `Een wederkerend werkwoord krijgt een voornaamwoord dat bij het onderwerp past: bij ${subject.input} hoort ${s.output}.`
  },
  [C.reflexiveInfinitive]: (s, steps) =>
    `Ook voor de infinitief past het voornaamwoord bij het onderwerp: ${subjectOf(steps)} ... ${join(reflexive(steps), fact(s, 'infinitive'))}.`,
  [C.auxiliaryPronominal]: (s) => `${fact(s, 'verb')} is wederkerend en gebruikt dus être in de passé composé.`,
  [C.auxiliaryEtre]: (s) => `${fact(s, 'verb')} gebruikt être in de passé composé.`,
  [C.auxiliaryAvoir]: (s) => `${fact(s, 'verb')} gebruikt avoir in de passé composé.`,
  [C.agreementEtre]: (s, steps) =>
    `Met être past het deelwoord zich aan bij het onderwerp: ${subjectOf(steps)} is ${GENDER[fact(s, 'gender')]} ${NUMBER[fact(s, 'number')]}, dus ${s.output}.`,
  [C.noAgreementAvoir]: (s) => `Met avoir past het deelwoord zich niet aan bij het onderwerp: ${s.output}.`,
  [C.noAgreementDirectObject]: (s) =>
    `Er volgt een lijdend voorwerp (${fact(s, 'directObject')}), dus het deelwoord past zich niet aan: ${s.output}.`,
  [C.negationCompound]: (s, steps) => `Ne en ${s.input} staan rond ${fact(s, 'around')}, dus ${s.input} komt vóór ${nonFinite(steps)}.`,
  [C.negationBeforeAuxiliary]: (s) => `${s.input} komt na ${fact(s, 'around')}, niet ervoor: ${s.output}.`,
  [C.negationReflexive]: (_s, steps) => `Ne staat vóór het wederkerend voornaamwoord: ${join(lastOutput(steps, 'ne') ?? 'ne', reflexive(steps))}.`,
}

// A diagnosable rule without a sentence fails on loading, so a new flippable engine rule cannot ship without one.
const missing = DIAGNOSABLE_RULE_IDS.filter((rule) => SENTENCES[rule] === undefined)
if (missing.length > 0) throw new Error(`diagnosable rules without an applied sentence: ${missing.join(', ')}`)

/** The gender of a singular country: the -e rule, or the exception when the country is one. */
function countryGenderSentence(steps: Steps): string {
  const exception = required(steps, P.countryGenderExceptions)
  if (exception.applied) return exceptionSentence(exception, steps)
  const rule = required(steps, P.countryGenderE)
  return `${rule.input} ${endingText(rule)}, dus het is ${GENDER[rule.output]}: ${phrase(steps)}.`
}

function exceptionSentence(s: DerivationStep, steps: Steps): string {
  const name = placeName(steps)
  const ending = required(steps, P.countryGenderE)
  const article = s.output === 'f' ? 'la' : 'le'
  return withPhrase(`${name} ${endingText(ending)}, maar is een uitzondering: ${article} ${name}`, steps)
}

function endingText(s: DerivationStep): string {
  return fact(s, 'ending') === 'e' ? 'eindigt op -e' : 'eindigt niet op -e'
}

/** `text` and, when the answer is another phrase than the one `text` ends with, `, dus` and the answer. */
function withPhrase(text: string, steps: Steps): string {
  const answer = phrase(steps)
  return text.endsWith(answer) ? `${text}.` : `${text}, dus ${answer}.`
}

function elision(s: DerivationStep): string {
  const next = fact(s, 'next')
  const sound = SOUND[s.because]
  if (s.applied) return `${next} begint met ${sound}, dus ${join(s.output, next)}.`
  return `${next} begint met ${sound}, dus geen ${s.input.charAt(0)}': ${join(s.output, next)}.`
}

function stemChange(s: DerivationStep, steps: Steps): string {
  const { type, letter, change } = STEM[s.rule]
  const verb = fact(s, 'verb')
  const subject = subjectOf(steps)
  if (s.applied) return `${verb} is van het type ${type}: bij ${subject} ${change(letter(s.input))}, dus ${presentForm(steps)}.`
  return `${verb} is van het type ${type}, maar bij ${subject} blijft de ${letter(s.input)}: ${presentForm(steps)}.`
}

/** The preposition or article with the place or noun, as in the answer: au Royaume-Uni, d'Italie, l'écharpe. */
function phrase(steps: Steps): string {
  const preposition = lastOutput(steps, 'preposition')
  if (preposition !== undefined) return join(preposition, placeName(steps))
  const article = lastOutput(steps, 'article')
  const word = steps.find((s) => s.rule === A.definite || s.rule === A.indefinite)?.input
  if (article === undefined || word === undefined) throw new MissingStep('derivation has no preposition or article to show')
  return join(article, word)
}

function placeName(steps: Steps): string {
  const name = steps.find((s) => s.part === 'place')?.input
  if (name === undefined) throw new MissingStep('derivation has no place')
  return name
}

const PRESENT_RULES: ReadonlySet<string> = new Set([C.presentEr, C.presentIr, C.presentRe, C.presentIrregular])
const FINITE_RULES: ReadonlySet<string> = new Set([...PRESENT_RULES, C.passeCompose, C.futurProche, C.passeRecent])

function presentForm(steps: Steps): string {
  return required(steps, (s) => PRESENT_RULES.has(s.rule)).output
}

/** The conjugated verb, auxiliary or helper. */
function finiteForm(steps: Steps): string {
  return required(steps, (s) => FINITE_RULES.has(s.rule)).output
}

/** What follows the conjugated auxiliary or helper: the participle, or de, the reflexive pronoun and the infinitive. */
function nonFinite(steps: Steps): string {
  const participle = lastOutput(steps, 'participle')
  if (participle !== undefined) return participle
  const helper = required(steps, (s) => s.rule === C.futurProche || s.rule === C.passeRecent)
  let words = fact(helper, 'infinitive')
  if (stepOf(steps, C.reflexivePronoun)?.applied === true) words = join(reflexive(steps), words)
  if (helper.rule === C.passeRecent) words = join(lastOutput(steps, 'de') ?? 'de', words)
  return words
}

function subjectOf(steps: Steps): string {
  return required(steps, C.subjectPerson).input
}

/** The reflexive pronoun as it stands in the answer, elided or not. */
function reflexive(steps: Steps): string {
  const pronoun = lastOutput(steps, 'reflexive')
  if (pronoun === undefined) throw new MissingStep('derivation has no reflexive pronoun')
  return pronoun
}

function lastOutput(steps: Steps, part: DerivationStep['part']): string | undefined {
  return steps.findLast((s) => s.part === part && s.output !== '')?.output
}

function stepOf(steps: Steps, rule: EngineRuleId): DerivationStep | undefined {
  return steps.find((s) => s.rule === rule)
}

function required(steps: Steps, match: EngineRuleId | ((s: DerivationStep) => boolean)): DerivationStep {
  const found = steps.find(typeof match === 'string' ? (s) => s.rule === match : match)
  if (found === undefined) throw new MissingStep(`derivation has no step ${typeof match === 'string' ? `"${match}"` : 'of the needed kind'}`)
  return found
}

function fact(s: DerivationStep, key: string): string {
  const value = s.facts[key]
  if (value === undefined) throw new Error(`step "${s.rule}" has no fact "${key}"`)
  return value
}

/** Joins two words; an elided word (j', d', l') takes the next one without a space. */
function join(first: string, second: string): string {
  return first.endsWith("'") ? `${first}${second}` : `${first} ${second}`
}
