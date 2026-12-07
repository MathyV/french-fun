// Generator `theory-auto`: theory questions produced from the engines over the proefwerk's verbs and words, such as
// "Welk hulpwerkwoord gebruik je bij se lever in de passé composé?". The answer, the wrong options and the rule
// each question asks about come from the engines, never from typed text. Node-runnable (see
// src/core/content/schema.ts). See docs/EXERCISE-SYSTEM.md section 4 and docs/CONTENT-SCHEMA.md "exercises.json config".
import * as v from 'valibot'
import { fr } from '../content/mixed-text.ts'
import type { City, Country, Exercise, Noun, ProefwerkContent, Verb } from '../content/schema.ts'
import {
  ARTICLE_RULES,
  CONJUGATION_RULES,
  conjugate,
  joinParts,
  NOUN_FORMS,
  nounArticle,
  PLACE_DIRECTIONS,
  placePreposition,
  PREPOSITION_RULES,
} from '../engine/index.ts'
import type {
  ArticleRequest,
  ArticleRuleId,
  Conjugation,
  ConjugationRequest,
  ConjugationRuleId,
  DerivationStep,
  NounArticle,
  NounForm,
  PartRole,
  PlaceDirection,
  PlacePreposition,
  StepReason,
  SubjectPronoun,
} from '../engine/index.ts'
import { ItemsPerRoundSchema, NO_TOPIC } from './common.ts'
import { verbLabel } from './conjugation.ts'
import { defineGenerator } from './define.ts'
import { DIRECTION_PREPOSITIONS } from './preposition.ts'
import type { Distractor, ExerciseIssue, Item, ItemSort, Seed, SortGroup } from './types.ts'

/** The kinds of questions, each answered by one engine rule. */
export const THEORY_AUTO_FAMILIES = [
  'auxiliary',
  'agreement',
  'country-gender',
  'noun-gender',
  'preposition',
  'elision-je',
  'elision-ne',
  'elision-reflexive',
  'elision-article',
] as const

export type TheoryAutoFamily = (typeof THEORY_AUTO_FAMILIES)[number]

const ConfigSchema = v.strictObject({
  itemsPerRound: ItemsPerRoundSchema,
  /** The question families the exercise asks: every family, or the listed ones. */
  families: v.optional(
    v.pipe(
      v.array(v.picklist(THEORY_AUTO_FAMILIES)),
      v.minLength(1, 'must list at least one family'),
      v.check((families) => new Set(families).size === families.length, 'must not list a family twice'),
    ),
    [...THEORY_AUTO_FAMILIES],
  ),
})

type Config = v.InferOutput<typeof ConfigSchema>

const PREFIX = 'theory-auto'

/** One question, everything derived by an engine. */
interface Question {
  key: string
  /** The rule the question asks about: its card gives the topic and explains a wrong answer. */
  rule: string
  text: string
  expected: string
  /** Wrong answers, each with the rule choosing it breaks. Never equal to `expected`. */
  distractors: Distractor[]
  /** The engine steps that decide the answer. */
  derivation: readonly DerivationStep[]
  why: string
  /**
   * For a question whose answer is one of a fixed set of groups: the card the sort interaction shows. A family whose
   * groups are no answers gives the whole sort.
   */
  sort?: { card: string; groups: readonly SortGroup[] } | ItemSort
  /** The topic of the word the question asks about, for a family whose questions follow their word's topic. */
  topic?: string
}

interface Family {
  /** The id parts of every question of the family, in content order. Throws when an engine rejects the content. */
  ids(content: ProefwerkContent): string[][]
  /** The question with these id parts. Throws for ids that name no question of the family. */
  question(content: ProefwerkContent, ids: readonly string[]): Question
}

function keyOf(family: TheoryAutoFamily, ids: readonly string[]): string {
  return [PREFIX, family, ...ids].join(':')
}

function unknown(family: TheoryAutoFamily, ids: readonly string[]): Error {
  return new Error(`unknown item key "${keyOf(family, ids)}"`)
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The step of `rule` in a derivation; throws when the engine did not apply the rule. */
function stepOf<S extends DerivationStep>(steps: readonly S[], rule: string): S {
  const found = steps.find((s) => s.rule === rule)
  if (found === undefined) throw new Error(`the derivation has no step "${rule}"`)
  return found
}

/** The first sound of the next word, as the elision steps name it. */
const SOUND_NL: Partial<Record<StepReason, string>> = {
  vowel: 'een klinker',
  'mute-h': 'een stomme *h*',
  'aspirated-h': 'een aangeblazen *h*',
  consonant: 'een medeklinker',
}

/** "habite begint met een stomme *h*, dus j'." from an elision step. */
function elisionWhy(step: DerivationStep): string {
  const sound = SOUND_NL[step.because]
  if (sound === undefined) throw new Error(`step "${step.rule}" is no elision step`)
  return `${fr(step.facts.next)} begint met ${sound}, dus ${fr(step.output)}.`
}

function verbOf(content: ProefwerkContent, family: TheoryAutoFamily, ids: readonly string[]): Verb {
  const verb = ids.length >= 1 ? content.verbs.find((candidate) => candidate.id === ids[0]) : undefined
  if (verb === undefined) throw unknown(family, ids)
  return verb
}

// Auxiliary: avoir or être in the passé composé.

const AUXILIARY_RULES: ReadonlySet<string> = new Set<ConjugationRuleId>([
  CONJUGATION_RULES.auxiliaryPronominal,
  CONJUGATION_RULES.auxiliaryEtre,
  CONJUGATION_RULES.auxiliaryAvoir,
])

function auxiliaryStep(conjugation: Conjugation): DerivationStep {
  const found = conjugation.steps.find((s) => AUXILIARY_RULES.has(s.rule))
  if (found === undefined) throw new Error(`the derivation of ${conjugation.verbId} has no auxiliary step`)
  return found
}

/** The groups of the auxiliary family's sort: the answers themselves. */
const AUXILIARY_GROUPS: readonly SortGroup[] = [
  { id: 'avoir', label: '*avoir*' },
  { id: 'être', label: '*être*' },
]

/** The subject of the auxiliary question's example: il needs no gender for the participle. */
const AUXILIARY_SUBJECT: SubjectPronoun = 'il'

const auxiliary: Family = {
  ids: (content) => content.verbs.filter((verb) => verb.tenses.includes('passe-compose')).map((verb) => [verb.id]),
  question(content, ids) {
    const verb = verbOf(content, 'auxiliary', ids)
    if (ids.length !== 1 || !verb.tenses.includes('passe-compose')) throw unknown('auxiliary', ids)
    const request: ConjugationRequest = { verb, tense: 'passe-compose', subject: { pronoun: AUXILIARY_SUBJECT } }
    const correct = conjugate(content.verbs, request)
    const step = auxiliaryStep(correct)
    const rule = step.rule as ConjugationRuleId
    const wrong = auxiliaryStep(conjugate(content.verbs, { ...request, flip: [rule] }))
    return {
      key: keyOf('auxiliary', ids),
      rule,
      text: `Welk hulpwerkwoord gebruik je bij ${fr(verbLabel(verb))} in de *passé composé*?`,
      expected: step.output,
      distractors: [{ text: wrong.output, rules: [rule], derivation: [wrong] }],
      derivation: [step],
      why: `Bijvoorbeeld: ${fr(correct.text)}.`,
      sort: { card: verbLabel(verb), groups: AUXILIARY_GROUPS },
    }
  },
}

// Agreement: the form of the participle after être, for a subject that fixes gender and number.

/** The subjects whose pronoun fixes gender and number, so the question needs no cue about who is meant. */
export const AGREEMENT_SUBJECTS = ['il', 'elle', 'ils', 'elles'] as const satisfies readonly SubjectPronoun[]

const GENDER_NL: Readonly<Record<string, string>> = { m: 'mannelijk', f: 'vrouwelijk' }
const NUMBER_NL: Readonly<Record<string, string>> = { sg: 'enkelvoud', pl: 'meervoud' }

function participleOf(conjugation: Conjugation): string {
  const part = conjugation.parts.find((p) => p.role === 'participle')
  if (part === undefined) throw new Error(`${conjugation.verbId} has no participle`)
  return part.text
}

function pcRequest(verb: Verb, pronoun: SubjectPronoun): ConjugationRequest {
  return { verb, tense: 'passe-compose', subject: { pronoun } }
}

/** Whether the participle of the verb agrees with the subject: être, and no direct object after the verb. */
function agreesWithSubject(content: ProefwerkContent, verb: Verb): boolean {
  if (!verb.tenses.includes('passe-compose')) return false
  return conjugate(content.verbs, pcRequest(verb, 'il')).steps.some((s) => s.rule === CONJUGATION_RULES.agreementEtre)
}

const agreement: Family = {
  ids: (content) =>
    content.verbs
      .filter((verb) => agreesWithSubject(content, verb))
      .flatMap((verb) => AGREEMENT_SUBJECTS.map((pronoun) => [verb.id, pronoun])),
  question(content, ids) {
    const verb = verbOf(content, 'agreement', ids)
    const pronoun = AGREEMENT_SUBJECTS.find((p) => p === ids[1])
    if (ids.length !== 2 || pronoun === undefined || !agreesWithSubject(content, verb)) throw unknown('agreement', ids)
    const rule = CONJUGATION_RULES.agreementEtre
    const correct = conjugate(content.verbs, pcRequest(verb, pronoun))
    const expected = participleOf(correct)
    // Every form the participle takes: the agreed ones for each gender and number, and the bare participle.
    const forms = [
      ...AGREEMENT_SUBJECTS.map((other) => participleOf(conjugate(content.verbs, pcRequest(verb, other)))),
      participleOf(conjugate(content.verbs, { ...pcRequest(verb, pronoun), flip: [rule] })),
    ]
    const distractors = [...new Set(forms)].filter((form) => form !== expected).map((text) => ({ text, rules: [rule] }))
    const at = correct.parts.findIndex((p) => p.role === 'participle')
    const agreementStep = stepOf(correct.steps, rule)
    const { gender, number, ending } = agreementStep.facts
    return {
      key: keyOf('agreement', ids),
      rule,
      text: `Vul de juiste vorm van het voltooid deelwoord in: ${fr(capitalise(joinParts(correct.parts.slice(0, at))))} … (${fr(verbLabel(verb))})`,
      expected,
      distractors,
      derivation: correct.steps.filter((s) => s.part === 'participle' || AUXILIARY_RULES.has(s.rule)),
      why: `${fr(pronoun)} is ${GENDER_NL[gender]} ${NUMBER_NL[number]}, dus ${ending === '' ? 'komt er niets bij' : `komt er ${fr(`-${ending}`)} bij`}.`,
    }
  },
}

// Country gender: mannelijk, vrouwelijk or meervoud, by the -e rule, its exceptions and the plural countries.

const GENDER_WORDS = ['vrouwelijk', 'mannelijk', 'meervoud'] as const
const PLURAL_WORD = 'meervoud'

/** The groups of the country-gender family's sort: the answers, with the definite article each one takes. */
const COUNTRY_GENDER_GROUPS: readonly SortGroup[] = [
  { id: 'mannelijk', label: '*le* (mannelijk)' },
  { id: 'vrouwelijk', label: '*la* (vrouwelijk)' },
  { id: 'meervoud', label: '*les* (meervoud)' },
]

function countryOf(content: ProefwerkContent, ids: readonly string[]): Country {
  const item = ids.length === 1 ? content.vocab.find((word) => word.id === ids[0]) : undefined
  if (item?.pos !== 'country') throw unknown('country-gender', ids)
  return item
}

/** The gender word the article engine's derivation of a country comes to. */
function genderWord(article: NounArticle): string {
  const plural = article.steps.find((s) => s.rule === ARTICLE_RULES.countryPlural)
  if (plural !== undefined && plural.output === 'pl') return PLURAL_WORD
  return GENDER_NL[stepOf(article.steps, ARTICLE_RULES.countryGenderExceptions).output]
}

const countryGender: Family = {
  ids: (content) => content.vocab.filter((item) => item.pos === 'country').map((item) => [item.id]),
  question(content, ids) {
    const country = countryOf(content, ids)
    const correct = nounArticle({ item: country, kind: 'definite' })
    const expected = genderWord(correct)
    const exception = correct.steps.find((s) => s.rule === ARTICLE_RULES.countryGenderExceptions)
    const rule: ArticleRuleId =
      expected === PLURAL_WORD
        ? ARTICLE_RULES.countryPlural
        : exception?.applied === true
          ? ARTICLE_RULES.countryGenderExceptions
          : ARTICLE_RULES.countryGenderE

    const distractors: Distractor[] = []
    const add = (text: string, rules: readonly string[], derivation?: readonly DerivationStep[]): void => {
      if (text === expected || distractors.some((d) => d.text === text)) return
      distractors.push(derivation === undefined ? { text, rules } : { text, rules, derivation })
    }
    // The gender each rule of the derivation gives when reversed, as the article engine flips it.
    for (const s of correct.steps) {
      const flippable =
        s.rule === ARTICLE_RULES.countryPlural ||
        s.rule === ARTICLE_RULES.countryGenderE ||
        (s.rule === ARTICLE_RULES.countryGenderExceptions && s.applied)
      if (!flippable) continue
      const flipped = nounArticle({ item: country, kind: 'definite', flip: [s.rule] })
      add(genderWord(flipped), [s.rule], flipped.steps.filter((f) => f.part === 'place'))
    }
    // No rule of a singular country gives the plural; the plural card explains which countries are plural.
    for (const text of GENDER_WORDS) add(text, [text === PLURAL_WORD ? ARTICLE_RULES.countryPlural : rule])

    const name = fr(country.fr)
    let why: string
    if (rule === ARTICLE_RULES.countryPlural) {
      why = `${name} staat in het meervoud: ${fr(correct.phrase)}.`
    } else {
      const ends = stepOf(correct.steps, ARTICLE_RULES.countryGenderE).facts.ending === 'e' ? 'eindigt op *-e*' : 'eindigt niet op *-e*'
      why =
        rule === ARTICLE_RULES.countryGenderExceptions
          ? `${name} ${ends}, maar is een uitzondering: ${fr(correct.phrase)}.`
          : `${name} ${ends}, dus ${expected}.`
    }
    return {
      key: keyOf('country-gender', ids),
      rule,
      text: `Is ${name} mannelijk, vrouwelijk of meervoud?`,
      expected,
      distractors,
      derivation: correct.steps.filter((s) => s.part === 'place'),
      why,
      sort: { card: country.fr, groups: COUNTRY_GENDER_GROUPS },
    }
  },
}

// Noun gender: the article a noun is learnt with, un or une, or le, la or l', and its gender.

/** The groups of the noun-gender family's sort: the gender, so nouns of both kinds of article mix in one sort. */
const NOUN_GENDER_GROUPS: readonly SortGroup[] = [
  { id: 'm', label: 'mannelijk' },
  { id: 'f', label: 'vrouwelijk' },
]

/**
 * The mark after a noun whose two forms are written alike (un or une élève), so the card names one of them. It
 * follows the French word, so it uses the French abbreviations: masculin, féminin.
 */
const FORM_MARK: Readonly<Record<NounForm, string>> = { m: 'm.', f: 'f.' }

/** One noun-gender question's word: the noun, and with `feminine` the form asked. */
interface GenderWord {
  noun: Noun
  form: NounForm | null
}

/**
 * The id parts of a noun's questions: one for a noun with one form, one per form for a noun with `feminine`. A
 * plural noun has no gender to choose, and a language (always masculine, written like its inhabitant) is left out.
 */
function genderIds(noun: Noun): string[][] {
  if (noun.number === 'pl' || noun.kind === 'language') return []
  return noun.feminine === undefined ? [[noun.id]] : NOUN_FORMS.map((form) => [noun.id, form])
}

function genderWordOf(content: ProefwerkContent, ids: readonly string[]): GenderWord {
  const item = content.vocab.find((word) => word.id === ids[0])
  if (item?.pos !== 'noun' || !genderIds(item).some((known) => known.join(':') === ids.join(':'))) {
    throw unknown('noun-gender', ids)
  }
  return { noun: item, form: NOUN_FORMS.find((f) => f === ids[1]) ?? null }
}

/**
 * The noun as the question and the card show it: the form asked, marked when both forms are written alike. `french`
 * wraps the French word, so a Dutch sentence can mark it without its Dutch form mark.
 */
function genderLabel({ noun, form }: GenderWord, french: (word: string) => string = (word) => word): string {
  if (form === null || noun.feminine === undefined) return french(noun.fr)
  if (noun.feminine === noun.fr) return `${french(noun.fr)} (${FORM_MARK[form]})`
  return french(form === 'f' ? noun.feminine : noun.fr)
}

const nounGender: Family = {
  ids: (content) => content.vocab.filter((item): item is Noun => item.pos === 'noun').flatMap(genderIds),
  question(content, ids) {
    const word = genderWordOf(content, ids)
    const { noun, form } = word
    const label = genderLabel(word)
    const marked = genderLabel(word, fr)
    const kind = noun.article ?? 'indefinite'
    const request: ArticleRequest = form === null ? { item: noun, kind } : { item: noun, kind, form }
    const correct = nounArticle(request)
    const step = stepOf(correct.steps, ARTICLE_RULES.nounGender)
    const gender: NounForm = step.output === 'f' ? 'f' : 'm'
    const sort: ItemSort = {
      card: label,
      group: gender,
      groups: NOUN_GENDER_GROUPS,
      wrong: { [gender === 'm' ? 'f' : 'm']: [ARTICLE_RULES.nounGender] },
    }
    const base = { key: keyOf('noun-gender', ids), expected: correct.text, sort, topic: noun.topic }
    const isGender = `${marked} is ${GENDER_NL[gender]}`

    if (kind === 'indefinite') {
      const rule = ARTICLE_RULES.nounGender
      const wrong = nounArticle({ ...request, flip: [rule] })
      return {
        ...base,
        rule,
        text: `Vul *un* of *une* in: … ${marked}`,
        distractors: [{ text: wrong.text, rules: [rule], derivation: wrong.steps.filter((s) => s.rule === rule) }],
        derivation: [step],
        why: `${isGender}: ${fr(correct.phrase)}.`,
      }
    }
    // Before l' the gender cannot be seen, so the question asks elision; the sort still asks the gender.
    const elision = stepOf(correct.steps, ARTICLE_RULES.elisionArticle)
    const sound = elision.because === 'consonant' ? undefined : SOUND_NL[elision.because]
    return {
      ...base,
      rule: elision.applied ? ARTICLE_RULES.elisionArticle : ARTICLE_RULES.nounGender,
      text: `Vul *le*, *la* of *l'* in: … ${marked}`,
      distractors: definiteDistractors(noun, correct),
      derivation: correct.steps.filter((s) => s.rule === ARTICLE_RULES.nounGender || s.rule === ARTICLE_RULES.elisionArticle),
      why: sound === undefined ? `${isGender}: ${fr(correct.phrase)}.` : `${isGender} en begint met ${sound}: ${fr(correct.phrase)}.`,
    }
  },
}

// Preposition: the preposition for a kind of place, such as a plural country, in general terms.

/**
 * Kinds of places, told apart by the preposition engine's derivation. The -vowel kinds exist only for coming from,
 * where de elides; going to, a feminine country takes en and a city à whatever their first letter.
 */
export const PLACE_CATEGORIES = [
  'feminine',
  'feminine-vowel',
  'masculine',
  'masculine-vowel',
  'plural',
  'city',
  'city-vowel',
] as const

type PlaceCategory = (typeof PLACE_CATEGORIES)[number]

/** The Dutch description of each kind of place, per direction (de needs the first letter, à and en do not). */
const PLACE_NL: Readonly<Record<PlaceCategory, Readonly<Record<PlaceDirection, string>>>> = {
  feminine: { to: 'een vrouwelijk land', from: 'een vrouwelijk land dat met een medeklinker begint' },
  'feminine-vowel': { to: 'een vrouwelijk land dat met een klinker begint', from: 'een vrouwelijk land dat met een klinker begint' },
  masculine: { to: 'een mannelijk land dat met een medeklinker begint', from: 'een mannelijk land dat met een medeklinker begint' },
  'masculine-vowel': { to: 'een mannelijk land dat met een klinker begint', from: 'een mannelijk land dat met een klinker begint' },
  plural: { to: 'een land in het meervoud', from: 'een land in het meervoud' },
  city: { to: 'een stad of dorp', from: 'een stad die met een medeklinker begint' },
  'city-vowel': { to: 'een stad die met een klinker begint', from: 'een stad die met een klinker begint' },
}

/** The main preposition rule of each kind of place; elision-de decides the -vowel kinds of coming from. */
const BASE_CATEGORY: Readonly<Record<string, 'feminine' | 'masculine' | 'masculine-vowel' | 'plural' | 'city'>> = {
  [PREPOSITION_RULES.enFeminine]: 'feminine',
  [PREPOSITION_RULES.deFeminine]: 'feminine',
  [PREPOSITION_RULES.auMasculine]: 'masculine',
  [PREPOSITION_RULES.duMasculine]: 'masculine',
  [PREPOSITION_RULES.masculineVowel]: 'masculine-vowel',
  [PREPOSITION_RULES.auxPlural]: 'plural',
  [PREPOSITION_RULES.desPlural]: 'plural',
  [PREPOSITION_RULES.aCity]: 'city',
  [PREPOSITION_RULES.deCity]: 'city',
}

/** The kind of place of a derivation, with the rule that decides its preposition. */
function categoryOf(result: PlacePreposition): { category: PlaceCategory; rule: string } {
  const main = result.steps.find((s) => s.part === 'preposition' && s.rule !== PREPOSITION_RULES.elisionDe && s.applied)
  const base = main === undefined ? undefined : BASE_CATEGORY[main.rule]
  if (main === undefined || base === undefined) throw new Error(`no preposition rule in the derivation of ${result.placeId}`)
  const elided = result.steps.some((s) => s.rule === PREPOSITION_RULES.elisionDe && s.applied)
  if (elided && (base === 'feminine' || base === 'city')) return { category: `${base}-vowel`, rule: PREPOSITION_RULES.elisionDe }
  return { category: base, rule: main.rule }
}

interface PlaceAnswer {
  place: Country | City
  result: PlacePreposition
  category: PlaceCategory
  rule: string
}

function placeAnswers(content: ProefwerkContent, direction: PlaceDirection): PlaceAnswer[] {
  return content.vocab
    .filter((item): item is Country | City => item.pos === 'country' || item.pos === 'city')
    .map((place) => {
      const result = placePreposition({ place, direction })
      return { place, result, ...categoryOf(result) }
    })
}

/** How many example places the explanation of a preposition question names. */
const PLACE_EXAMPLES = 3

const preposition: Family = {
  ids: (content) =>
    PLACE_CATEGORIES.flatMap((category) =>
      PLACE_DIRECTIONS.filter((direction) => placeAnswers(content, direction).some((a) => a.category === category)).map(
        (direction) => [category, direction],
      ),
    ),
  question(content, ids) {
    const [category, direction] = ids
    const dir = PLACE_DIRECTIONS.find((d) => d === direction)
    const members = dir === undefined || ids.length !== 2 ? [] : placeAnswers(content, dir).filter((a) => a.category === category)
    if (dir === undefined || members.length === 0) throw unknown('preposition', ids)
    const expected = members[0].result.text
    const other = members.find((m) => m.result.text !== expected || m.rule !== members[0].rule)
    if (other !== undefined) {
      throw new Error(
        `places of kind "${category}" (${dir}) differ: ${members[0].result.phrase} by ${members[0].rule}, ${other.result.phrase} by ${other.rule}`,
      )
    }
    const rule = members[0].rule
    const place = PLACE_NL[category as PlaceCategory][dir]
    return {
      key: keyOf('preposition', ids),
      rule,
      text:
        dir === 'to'
          ? `Je gaat naar ${place} of je bent er. Welk voorzetsel gebruik je?`
          : `Je komt uit ${place}. Welk voorzetsel gebruik je?`,
      expected,
      // The question names the kind of place, so a wrong preposition breaks the rule of that kind.
      distractors: DIRECTION_PREPOSITIONS[dir].filter((text) => text !== expected).map((text) => ({ text, rules: [rule] })),
      derivation: [],
      why: `Bijvoorbeeld: ${members
        .slice(0, PLACE_EXAMPLES)
        .map((m) => fr(m.result.phrase))
        .join(', ')}.`,
    }
  },
}

// Elision in a conjugated verb: je or j', ne or n', me or m', for the subject je in the présent.

interface VerbElision {
  family: TheoryAutoFamily
  rule: ConjugationRuleId
  role: PartRole
  negation: boolean
  pronominalOnly: boolean
}

function verbElisionFamily(spec: VerbElision): Family {
  const fits = (verb: Verb): boolean => verb.tenses.includes('present') && (!spec.pronominalOnly || verb.pronominal)
  return {
    ids: (content) => content.verbs.filter(fits).map((verb) => [verb.id]),
    question(content, ids) {
      const verb = verbOf(content, spec.family, ids)
      if (ids.length !== 1 || !fits(verb)) throw unknown(spec.family, ids)
      const request: ConjugationRequest = {
        verb,
        tense: 'present',
        subject: { pronoun: 'je' },
        ...(spec.negation ? { negation: 'pas' as const } : {}),
      }
      const correct = conjugate(content.verbs, request)
      const step = stepOf(correct.steps, spec.rule)
      const wrong = conjugate(content.verbs, { ...request, flip: [spec.rule] })
      const at = correct.parts.findIndex((p) => p.role === spec.role)
      const before = joinParts(correct.parts.slice(0, at))
      const after = joinParts(correct.parts.slice(at + 1))
      const sentence = before === '' ? `… ${fr(after)}` : `${fr(capitalise(before))} … ${fr(after)}`
      return {
        key: keyOf(spec.family, ids),
        rule: spec.rule,
        text: `Vul ${fr(step.input)} of ${fr(`${step.input.charAt(0)}'`)} in: ${sentence}`,
        expected: correct.parts[at].text,
        distractors: [{ text: wrong.parts[at].text, rules: [spec.rule], derivation: [stepOf(wrong.steps, spec.rule)] }],
        derivation: [step],
        why: elisionWhy(step),
      }
    },
  }
}

// Elision of the article: le, la or l' before a noun that starts with a vowel or an h.

function nounOf(content: ProefwerkContent, ids: readonly string[]): Noun {
  const item = ids.length === 1 ? content.vocab.find((word) => word.id === ids[0]) : undefined
  if (item?.pos !== 'noun') throw unknown('elision-article', ids)
  return item
}

/** The singular definite article of a noun whose first sound decides elision; null for a consonant or a plural. */
function elidable(noun: Noun): NounArticle | null {
  if (noun.number === 'pl') return null
  const article = nounArticle({ item: noun, kind: 'definite' })
  return stepOf(article.steps, ARTICLE_RULES.elisionArticle).because === 'consonant' ? null : article
}

const DEFINITE_SINGULAR = ['le', 'la', "l'"] as const

/** Every other singular definite article, each with the rules whose reversal gives it: elision, gender or both. */
function definiteDistractors(noun: Noun, correct: NounArticle): Distractor[] {
  const rule = ARTICLE_RULES.elisionArticle
  const distractors: Distractor[] = []
  for (const flip of [[rule], [ARTICLE_RULES.nounGender], [ARTICLE_RULES.nounGender, rule]] as const) {
    const wrong = nounArticle({ item: noun, kind: 'definite', flip })
    if (wrong.text !== correct.text && !distractors.some((d) => d.text === wrong.text)) {
      distractors.push({ text: wrong.text, rules: [...flip], derivation: wrong.steps })
    }
  }
  for (const text of DEFINITE_SINGULAR) {
    if (text !== correct.text && !distractors.some((d) => d.text === text)) distractors.push({ text, rules: [rule] })
  }
  return distractors
}

const elisionArticle: Family = {
  ids: (content) =>
    content.vocab.filter((item): item is Noun => item.pos === 'noun' && elidable(item) !== null).map((noun) => [noun.id]),
  question(content, ids) {
    const noun = nounOf(content, ids)
    const correct = elidable(noun)
    if (correct === null) throw unknown('elision-article', ids)
    const rule = ARTICLE_RULES.elisionArticle
    const step = stepOf(correct.steps, rule)
    return {
      key: keyOf('elision-article', ids),
      rule,
      text: `Vul *le*, *la* of *l'* in: … ${fr(noun.fr)}`,
      expected: correct.text,
      distractors: definiteDistractors(noun, correct),
      derivation: correct.steps.filter((s) => s.rule === ARTICLE_RULES.nounGender || s.rule === rule),
      why: elisionWhy(step),
    }
  },
}

const FAMILIES: Readonly<Record<TheoryAutoFamily, Family>> = {
  auxiliary,
  agreement,
  'country-gender': countryGender,
  'noun-gender': nounGender,
  preposition,
  'elision-je': verbElisionFamily({
    family: 'elision-je',
    rule: CONJUGATION_RULES.elisionJe,
    role: 'subject',
    negation: false,
    pronominalOnly: false,
  }),
  'elision-ne': verbElisionFamily({
    family: 'elision-ne',
    rule: CONJUGATION_RULES.elisionNe,
    role: 'ne',
    negation: true,
    pronominalOnly: false,
  }),
  'elision-reflexive': verbElisionFamily({
    family: 'elision-reflexive',
    rule: CONJUGATION_RULES.elisionReflexive,
    role: 'reflexive',
    negation: false,
    pronominalOnly: true,
  }),
  'elision-article': elisionArticle,
}

/** Neutral hint before the elided form: the sound after the gap decides. */
const ELISION_TIP = 'Kijk naar de eerste letter van het woord direct na het gat: een klinker, een stomme *h* of een medeklinker?'

/**
 * The first tip of each family. The question asks about the rule of its own card, which states the answer, so the
 * tip names what to look at instead, without the answer or a single option.
 */
export const THEORY_AUTO_TIPS: Readonly<Record<TheoryAutoFamily, string>> = {
  auxiliary:
    'Stel jezelf twee vragen. Is het een wederkerend werkwoord, met *se*? Hoort het bij het kleine groepje over gaan, komen, blijven of veranderen?',
  agreement: 'Welk hulpwerkwoord zie je in de zin? Kijk daarna naar het onderwerp: mannelijk of vrouwelijk, enkelvoud of meervoud?',
  'country-gender': 'Kijk hoe de naam van het land eindigt, en ga het lijstje uitzonderingen na. Bestaat het land misschien uit meer delen?',
  preposition: 'Wat gebeurt er met het lidwoord van de plaats? Smelt het samen met het voorzetsel, of valt het weg?',
  'elision-je': ELISION_TIP,
  'elision-ne': ELISION_TIP,
  'elision-reflexive': ELISION_TIP,
  'noun-gender':
    'Met welk lidwoord heb je het woord geleerd? Het einde kan helpen: denk aan woorden op *-tion*, *-té* of *-ette*. Begint het woord met een klinker of een stomme *h*?',
  'elision-article': 'Kijk naar de eerste letter van het woord: een klinker, een stomme *h* of een medeklinker? En is het woord mannelijk of vrouwelijk?',
}

/**
 * The topic of a question: that of its word for a family that follows the word's topic, else that of the card of
 * the rule it asks about, as for the hand-written theory questions.
 */
function topicOf(content: ProefwerkContent, question: Question): string {
  return question.topic ?? content.rules.find((card) => card.id === question.rule)?.topic ?? NO_TOPIC
}

/** Every question of the configured families, in family order, limited to the exercise's topic when it has one. */
function questions(content: ProefwerkContent, exercise: Exercise, config: Config): { question: Question; topic: string }[] {
  return config.families.flatMap((name) => {
    const family = FAMILIES[name]
    return family
      .ids(content)
      .map((ids) => {
        const question = family.question(content, ids)
        return { question, topic: topicOf(content, question) }
      })
      .filter(({ topic }) => exercise.topic === undefined || topic === exercise.topic)
  })
}

/**
 * The sort of a question with groups: the group ids are answers, so the card belongs in the group of the expected
 * answer, and another group breaks the rules of the distractor with that text. A family that gives the whole sort
 * keeps it.
 */
function sortOf(question: Question): ItemSort | undefined {
  if (question.sort === undefined) return undefined
  if ('group' in question.sort) return question.sort
  const { card, groups } = question.sort
  const wrong: Record<string, readonly string[]> = {}
  for (const group of groups) {
    if (group.id === question.expected) continue
    const distractor = question.distractors.find((d) => d.text === group.id)
    if (distractor === undefined) throw new Error(`question "${question.key}" has no distractor for the group "${group.id}"`)
    wrong[group.id] = distractor.rules
  }
  return { card, group: question.expected, groups, wrong }
}

function build(content: ProefwerkContent, exercise: Exercise, config: Config, key: string): Item {
  const [prefix, name, ...ids] = key.split(':')
  const family = config.families.find((f) => f === name)
  if (prefix !== PREFIX || family === undefined) throw new Error(`unknown item key "${key}"`)
  const question = FAMILIES[family].question(content, ids)
  const topic = topicOf(content, question)
  if (exercise.topic !== undefined && topic !== exercise.topic) throw new Error(`unknown item key "${key}"`)
  const sort = sortOf(question)
  return {
    key,
    topic,
    exerciseId: exercise.id,
    prompt: { kind: 'question', text: question.text },
    check: {
      expected: question.expected,
      candidates: question.distractors.map((d) =>
        d.derivation === undefined ? { text: d.text, rules: d.rules } : { text: d.text, rules: d.rules, derivation: d.derivation },
      ),
    },
    derivation: question.derivation,
    rules: [question.rule],
    distractors: question.distractors,
    tip: THEORY_AUTO_TIPS[family],
    why: question.why,
    ...(sort === undefined ? {} : { sort }),
    // The questions are Dutch; nothing is spoken.
    french: '',
    interactions: sort === undefined ? ['choice', 'type'] : ['choice', 'sort', 'type'],
  }
}

/** Reports every question an engine cannot derive, and a family without any question in the content. */
function check(content: ProefwerkContent, config: Config): ExerciseIssue[] {
  const issues: ExerciseIssue[] = []
  config.families.forEach((name, i) => {
    const family = FAMILIES[name]
    let all: string[][]
    try {
      all = family.ids(content)
    } catch (error) {
      if (!(error instanceof Error)) throw error
      issues.push({ path: ['config', 'families', i], message: `cannot ask "${name}": ${error.message}` })
      return
    }
    if (all.length === 0) issues.push({ path: ['config', 'families', i], message: `"${name}" has no questions in this proefwerk` })
    for (const ids of all) {
      try {
        family.question(content, ids)
      } catch (error) {
        if (!(error instanceof Error)) throw error
        issues.push({ path: ['config', 'families', i], message: `cannot ask "${keyOf(name, ids)}": ${error.message}` })
      }
    }
  })
  return issues
}

export const theoryAutoGenerator = defineGenerator<Config>({
  name: 'theory-auto',
  configSchema: ConfigSchema,
  interactions: ['choice', 'sort', 'type'],
  seeds: (content, exercise, config): Seed[] =>
    questions(content, exercise, config).map(({ question, topic }) => ({ key: question.key, topic, rules: [question.rule] })),
  build: (content, exercise, config, key) => build(content, exercise, config, key),
  check,
  diagnosableRules: (content, exercise, config) => [
    ...new Set(questions(content, exercise, config).flatMap(({ question }) => [question.rule, ...question.distractors.flatMap((d) => d.rules)])),
  ],
})
