// The rule applied to this item: one short Dutch sentence per diagnosable engine rule, built from the step of that
// rule in the derivation of the correct answer. French words keep their own case, also at the start of a sentence,
// and are marked as French (docs/CONTENT-PIPELINE.md, Dutch text with French words).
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
import { fr } from '../content/mixed-text.ts'

const C = CONJUGATION_RULES
const P = PREPOSITION_RULES
const A = ARTICLE_RULES

/**
 * The engine rules a checker can diagnose: every flippable rule of every engine, the verb form of another person, a
 * missing article and the other plural article (les for des).
 */
export const DIAGNOSABLE_RULE_IDS: readonly EngineRuleId[] = [
  ...new Set<EngineRuleId>([
    ...FLIPPABLE_RULES,
    ...PREPOSITION_FLIPPABLE_RULES,
    ...ARTICLE_FLIPPABLE_RULES,
    C.personForm,
    A.articleRequired,
    A.pluralDesLes,
  ]),
]

/** What the item shows besides its derivation. */
export interface AppliedContext {
  /** The Dutch of the answer when the prompt shows it without an article (België, handschoenen); see Item.nlBare. */
  nlBare?: string
}

type Steps = readonly DerivationStep[]
/**
 * Builds the sentence from the rule's step in the correct derivation, the whole derivation and the item's context;
 * `null` when the item gives too little to apply the rule to it.
 */
type Sentence = (step: DerivationStep, steps: Steps, context: AppliedContext) => string | null

/** Rules without a step of their own and the step that carries what they need. */
const OWN_STEP: Readonly<Partial<Record<EngineRuleId, (s: DerivationStep) => boolean>>> = {
  // The subject step carries the person.
  [C.personForm]: (s) => s.rule === C.subjectPerson,
  // The article step carries the article and the word.
  [A.articleRequired]: (s) => s.rule === A.definite || s.rule === A.indefinite,
  [A.pluralDesLes]: (s) => s.rule === A.definite || s.rule === A.indefinite,
}

/**
 * The applied sentence for `rule` on the correct derivation `steps`, or `null` when the rule is no diagnosable
 * engine rule or does not occur in the derivation (a content rule, a theory item).
 */
export function appliedExplanation(rule: string, steps: Steps, context: AppliedContext = {}): string | null {
  const sentence = SENTENCES[rule as EngineRuleId]
  if (sentence === undefined) return null
  const own = steps.find(OWN_STEP[rule as EngineRuleId] ?? ((s) => s.rule === rule))
  if (own === undefined) return null
  try {
    return sentence(own, steps, context)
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
  'mute-h': 'een stomme *h*',
  'aspirated-h': 'een aangeblazen *h*',
  consonant: 'een medeklinker',
}

const STEM: Readonly<Record<string, { type: string; letter: (stem: string) => string; change: (letter: string) => string }>> = {
  [C.stemAcheter]: { type: 'acheter', letter: () => 'e', change: () => 'wordt de *e* een *è*' },
  [C.stemRepeter]: { type: 'répéter', letter: () => 'é', change: () => 'wordt de *é* een *è*' },
  [C.stemPayer]: { type: 'payer', letter: () => 'y', change: () => 'wordt de *y* een *i*' },
  [C.stemAppeler]: { type: 'appeler', letter: (stem) => stem.slice(-1), change: (letter) => `verdubbelt de ${fr(letter)}` },
}

const SENTENCES: Readonly<Partial<Record<EngineRuleId, Sentence>>> = {
  // Preposition and article engines: the country.
  [P.countryVsCity]: (s, steps) => `${fr(s.input)} is een land en geen stad, dus niet ${fr(fact(s, 'city'))} maar ${fr(phrase(steps))}.`,
  [P.countryGenderE]: (_s, steps) => countryGenderSentence(steps),
  [P.countryGenderExceptions]: (_s, steps) => countryGenderSentence(steps),
  [P.countryPlural]: (s, steps) => withPhrase(`${fr(s.input)} is meervoud: ${fr(`les ${s.input}`)}`, steps),
  [P.masculineVowel]: (s, steps) => {
    const name = fr(placeName(steps))
    if (s.applied) return `${name} is mannelijk, maar begint met ${SOUND[s.because]}, dus ${fr(phrase(steps))}.`
    return `${name} begint met ${SOUND[s.because]}, en die telt als medeklinker: ${fr(phrase(steps))}.`
  },
  [P.duMasculine]: (s, steps) => `${fr(s.input)} is mannelijk: *de* + *le* wordt *du*, dus ${fr(phrase(steps))}.`,
  [P.desPlural]: (s, steps) => `${fr(s.input)} is meervoud: *de* + *les* wordt *des*, dus ${fr(phrase(steps))}.`,
  // Elision, shared by all engines.
  [C.elisionDe]: (s) => elision(s),
  [C.elisionJe]: (s) => elision(s),
  [C.elisionNe]: (s) => elision(s),
  [C.elisionReflexive]: (s) => elision(s),
  [A.elisionArticle]: (s) => elision(s),
  // Article engine: the noun.
  [A.nounGender]: (s, steps) => `${fr(s.input)} is ${GENDER[s.output]}, dus ${fr(phrase(steps))}.`,
  [A.nounPluralOnly]: (s, steps) => `${fr(s.input)} staat altijd in het meervoud, dus ${fr(phrase(steps))}.`,
  // Article engine: the article itself, as the Dutch shows it or not.
  [A.articleRequired]: (s, steps, { nlBare }) =>
    nlBare === undefined
      ? `Ook in het Frans hoort er een lidwoord bij: ${fr(phrase(steps))}.`
      : `${fr(s.input)} krijgt in het Frans een lidwoord, ook al zegt het Nederlands gewoon ${nlBare}: ${fr(phrase(steps))}.`,
  [A.pluralDesLes]: (s, steps, { nlBare }) => pluralArticleSentence(s, steps, nlBare),
  // Conjugation engine.
  [C.personForm]: (s, steps) => {
    const form = fr(finiteForm(steps))
    return s.input === s.output ? `Bij ${fr(s.input)} hoort ${form}.` : `${fr(s.input)} gebruikt de vorm van ${fr(s.output)}: ${form}.`
  },
  [C.stemAcheter]: (s, steps) => stemChange(s, steps),
  [C.stemRepeter]: (s, steps) => stemChange(s, steps),
  [C.stemPayer]: (s, steps) => stemChange(s, steps),
  [C.stemAppeler]: (s, steps) => stemChange(s, steps),
  [C.spellingGer]: (_s, steps) => `Bij *nous* komt er een *e* na de *g*, zodat de *g* zacht blijft: ${fr(presentForm(steps))}.`,
  [C.spellingCer]: (_s, steps) => `Bij *nous* wordt de *c* een *ç*, zodat de *c* zacht blijft: ${fr(presentForm(steps))}.`,
  [C.reflexivePronoun]: (s, steps) => {
    const subject = stepOf(steps, C.subjectPerson)
    if (subject === undefined) return `${fr(join(reflexive(steps), s.input))} is een wederkerend werkwoord: vergeet ${fr(reflexive(steps))} niet.`
    return `Een wederkerend werkwoord krijgt een voornaamwoord dat bij het onderwerp past: bij ${fr(subject.input)} hoort ${fr(s.output)}.`
  },
  [C.reflexiveInfinitive]: (s, steps) =>
    `Ook voor de infinitief past het voornaamwoord bij het onderwerp: ${fr(subjectOf(steps))} ... ${fr(join(reflexive(steps), fact(s, 'infinitive')))}.`,
  [C.auxiliaryPronominal]: (s) => `${fr(fact(s, 'verb'))} is wederkerend en gebruikt dus *être* in de *passé composé*.`,
  [C.auxiliaryEtre]: (s) => `${fr(fact(s, 'verb'))} gebruikt *être* in de *passé composé*.`,
  [C.auxiliaryAvoir]: (s) => `${fr(fact(s, 'verb'))} gebruikt *avoir* in de *passé composé*.`,
  [C.agreementEtre]: (s, steps) =>
    `Met *être* past het deelwoord zich aan bij het onderwerp: ${fr(subjectOf(steps))} is ${GENDER[fact(s, 'gender')]} ${NUMBER[fact(s, 'number')]}, dus ${fr(s.output)}.`,
  [C.noAgreementAvoir]: (s) => `Met *avoir* past het deelwoord zich niet aan bij het onderwerp: ${fr(s.output)}.`,
  [C.noAgreementDirectObject]: (s) =>
    `Er volgt een lijdend voorwerp (${fr(fact(s, 'directObject'))}), dus het deelwoord past zich niet aan: ${fr(s.output)}.`,
  [C.negationCompound]: (s, steps) =>
    `*Ne* en ${fr(s.input)} staan rond ${fr(fact(s, 'around'))}, dus ${fr(s.input)} komt vóór ${fr(nonFinite(steps))}.`,
  [C.negationBeforeAuxiliary]: (s) => `${fr(s.input)} komt na ${fr(fact(s, 'around'))}, niet ervoor: ${fr(s.output)}.`,
  [C.negationReflexive]: (_s, steps) => `*Ne* staat vóór het wederkerend voornaamwoord: ${fr(join(lastOutput(steps, 'ne') ?? 'ne', reflexive(steps)))}.`,
}

// A diagnosable rule without a sentence fails on loading, so a new flippable engine rule cannot ship without one.
const missing = DIAGNOSABLE_RULE_IDS.filter((rule) => SENTENCES[rule] === undefined)
if (missing.length > 0) throw new Error(`diagnosable rules without an applied sentence: ${missing.join(', ')}`)

/**
 * Why a plural takes des or les. des where the Dutch shows no article, with what les would mean; les where the Dutch
 * has one. Otherwise, as when the Dutch shows een before a plural-only noun (een zonnebril), what des and les are.
 */
function pluralArticleSentence(s: DerivationStep, steps: Steps, nlBare: string | undefined): string {
  const indefinite = s.rule === A.indefinite
  const answer = fr(phrase(steps))
  const other = fr(join(indefinite ? 'les' : 'des', s.input))
  if (indefinite && nlBare !== undefined) {
    return `Het Nederlands zegt gewoon ${nlBare}, zonder lidwoord, en dan wordt het in het Frans ${answer}. ${other} betekent de ${nlBare}.`
  }
  if (!indefinite && nlBare === undefined) {
    return `Het Nederlands zet er een lidwoord voor, en dan wordt het in het Frans ${answer}. ${other} gebruik je als het Nederlands geen lidwoord heeft.`
  }
  return indefinite
    ? `*des* is het meervoud van *un* en *une*, *les* dat van *le* en *la*: hier wordt het ${answer}.`
    : `*les* is het meervoud van *le* en *la*, *des* dat van *un* en *une*: hier wordt het ${answer}.`
}

/** The gender of a singular country: the -e rule, or the exception when the country is one. */
function countryGenderSentence(steps: Steps): string {
  const exception = required(steps, P.countryGenderExceptions)
  if (exception.applied) return exceptionSentence(exception, steps)
  const rule = required(steps, P.countryGenderE)
  return `${fr(rule.input)} ${endingText(rule)}, dus het is ${GENDER[rule.output]}: ${fr(phrase(steps))}.`
}

function exceptionSentence(s: DerivationStep, steps: Steps): string {
  const name = placeName(steps)
  const ending = required(steps, P.countryGenderE)
  const article = s.output === 'f' ? 'la' : 'le'
  return withPhrase(`${fr(name)} ${endingText(ending)}, maar is een uitzondering: ${fr(`${article} ${name}`)}`, steps)
}

function endingText(s: DerivationStep): string {
  return fact(s, 'ending') === 'e' ? 'eindigt op *-e*' : 'eindigt niet op *-e*'
}

/** `text` and, when the answer is another phrase than the one `text` ends with, `, dus` and the answer. */
function withPhrase(text: string, steps: Steps): string {
  const answer = fr(phrase(steps))
  return text.endsWith(answer) ? `${text}.` : `${text}, dus ${answer}.`
}

function elision(s: DerivationStep): string {
  const next = fact(s, 'next')
  const sound = SOUND[s.because]
  if (s.applied) return `${fr(next)} begint met ${sound}, dus ${fr(join(s.output, next))}.`
  return `${fr(next)} begint met ${sound}, dus geen ${fr(`${s.input.charAt(0)}'`)}: ${fr(join(s.output, next))}.`
}

function stemChange(s: DerivationStep, steps: Steps): string {
  const { type, letter, change } = STEM[s.rule]
  const verb = fr(fact(s, 'verb'))
  const subject = fr(subjectOf(steps))
  const form = fr(presentForm(steps))
  if (s.applied) return `${verb} is van het type ${fr(type)}: bij ${subject} ${change(letter(s.input))}, dus ${form}.`
  return `${verb} is van het type ${fr(type)}, maar bij ${subject} blijft de ${fr(letter(s.input))}: ${form}.`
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
