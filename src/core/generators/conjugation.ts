// Generator `conjugation`: one item per verb and tense, asking for the whole form with its subject
// (elle s'est levée). Node-runnable (see src/core/content/schema.ts). See docs/CONTENT-SCHEMA.md.
//
// Item key: `conj:<verbId>:<tense>`, e.g. `conj:se-lever:passe-compose`. The subject, its gender and number and
// the negation are drawn when the item is built, so progress is kept per verb and tense.
import * as v from 'valibot'
import { conjugationCandidates } from '../checker/index.ts'
import type { ConjugationCandidate } from '../checker/index.ts'
import { IdSchema, TENSES } from '../content/schema.ts'
import type { Exercise, ProefwerkContent, Tense, Verb } from '../content/schema.ts'
import { conjugate, CONJUGATION_RULES, FLIPPABLE_RULES, NEGATION_WORDS, SUBJECT_PRONOUNS } from '../engine/index.ts'
import type { Conjugation, ConjugationRequest, NegationWord, Subject, SubjectPronoun } from '../engine/index.ts'
import { allowsElision, initialSound } from '../engine/sound.ts'
import { withListen } from './answer.ts'
import { ItemsPerRoundSchema } from './common.ts'
import { defineGenerator } from './define.ts'
import { pick } from './rng.ts'
import { tileSet, tilesOf } from './tiles.ts'
import type { BuildOptions, DiagnosedCandidate, Distractor, ExerciseIssue, Item, ItemKey, Rng } from './types.ts'

const ConjugationConfigSchema = v.strictObject({
  itemsPerRound: ItemsPerRoundSchema,
  /** Tenses to practise; a verb is asked only in the tenses verbs.json lists for it. */
  tenses: v.pipe(v.array(v.picklist(TENSES)), v.minLength(1, 'must list at least one tense')),
  /** Which verbs to practise; every given filter must match. Without filters, all verbs; the exercise's topic does not select verbs. */
  verbs: v.optional(
    v.strictObject({
      pronominal: v.optional(v.boolean()),
      topics: v.optional(v.array(IdSchema)),
      ids: v.optional(v.array(IdSchema)),
    }),
    {},
  ),
  /** Subject pronouns drawn from. */
  pronouns: v.optional(
    v.pipe(v.array(v.picklist(SUBJECT_PRONOUNS)), v.minLength(1, 'must list at least one pronoun')),
    [...SUBJECT_PRONOUNS],
  ),
  /** Share of the items asked with a negation, and the negation words drawn from. */
  negation: v.optional(
    v.strictObject({
      share: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
      words: v.pipe(v.array(v.picklist(NEGATION_WORDS)), v.minLength(1, 'must list at least one negation word')),
    }),
    { share: 0, words: ['pas'] },
  ),
})

type ConjugationConfig = v.InferOutput<typeof ConjugationConfigSchema>

const PREFIX = 'conj'

export const conjugationGenerator = defineGenerator<ConjugationConfig>({
  name: 'conjugation',
  configSchema: ConjugationConfigSchema,
  interactions: ['choice', 'tiles', 'type', 'listen'],
  seeds: (content, exercise, config) =>
    pool(content, config).map(({ verb, tense }) => ({
      key: itemKey(verb, tense),
      topic: topicOf(exercise, verb),
      rules: practisedRules(content.verbs, verb, tense, config),
    })),
  build,
  check,
  diagnosableRules: (content, _exercise, config) => {
    const rules = new Set<string>()
    for (const { verb, tense } of pool(content, config)) {
      for (const rule of practisedRules(content.verbs, verb, tense, config)) rules.add(rule)
    }
    rules.add(CONJUGATION_RULES.personForm)
    return [...rules]
  },
})

/**
 * The verb and tense pairs of the exercise, in the order of verbs.json and TENSES. A verb takes part in the tenses
 * that both verbs.json and the config list. The helper verbs aller, venir, avoir and être are no exception: they
 * are asked in the tenses verbs.json lists for them, and their use as a helper in another verb's form adds none.
 * The passé composé of a verb with a direct object (se brosser les dents) is left out: its participle does not
 * agree, an exception the book does not teach.
 */
function pool(content: ProefwerkContent, config: ConjugationConfig): { verb: Verb; tense: Tense }[] {
  return selectedVerbs(content, config).flatMap((verb) => verbTenses(verb, config).map((tense) => ({ verb, tense })))
}

/** An exercise's item topic: its own topic when it has one, else the topic of the verb. It does not select verbs. */
function topicOf(exercise: Exercise, verb: Verb): string {
  return exercise.topic ?? verb.topic
}

function selectedVerbs(content: ProefwerkContent, config: ConjugationConfig): Verb[] {
  const { pronominal, topics, ids } = config.verbs
  return content.verbs.filter(
    (verb) =>
      (pronominal === undefined || verb.pronominal === pronominal) &&
      (topics === undefined || topics.includes(verb.topic)) &&
      (ids === undefined || ids.includes(verb.id)),
  )
}

function verbTenses(verb: Verb, config: ConjugationConfig): Tense[] {
  return TENSES.filter(
    (tense) =>
      verb.tenses.includes(tense) &&
      config.tenses.includes(tense) &&
      !(tense === 'passe-compose' && verb.directObject !== undefined),
  )
}

function itemKey(verb: Verb, tense: Tense): ItemKey {
  return `${PREFIX}:${verb.id}:${tense}`
}

/**
 * Every subject a pronoun can stand for in this tense. In the passé composé the participle agreement depends on
 * the gender of je, tu, nous and vous and on the number of vous; elsewhere the pronoun alone decides the form.
 */
function subjectVariants(pronoun: SubjectPronoun, tense: Tense): Subject[] {
  if (tense !== 'passe-compose') return [{ pronoun }]
  switch (pronoun) {
    case 'je':
    case 'tu':
    case 'nous':
      return [
        { pronoun, gender: 'm' },
        { pronoun, gender: 'f' },
      ]
    case 'vous':
      return [
        { pronoun, gender: 'm', number: 'sg' },
        { pronoun, gender: 'f', number: 'sg' },
        { pronoun, gender: 'm', number: 'pl' },
        { pronoun, gender: 'f', number: 'pl' },
      ]
    default:
      return [{ pronoun }]
  }
}

/**
 * The negation words a tense is asked with. The passé récent only takes pas (nous ne venons pas de nous lever):
 * jamais and plus read oddly with it, so a config that lists neither pas leaves the passé récent without negation.
 */
function negationWords(config: ConjugationConfig, tense: Tense): readonly NegationWord[] {
  return tense === 'passe-recent' ? config.negation.words.filter((word) => word === 'pas') : config.negation.words
}

/** The negations an item can be asked with: none, and each word of the tense when the share is above 0. */
function negationVariants(config: ConjugationConfig, tense: Tense): (NegationWord | undefined)[] {
  return config.negation.share > 0 ? [undefined, ...negationWords(config, tense)] : [undefined]
}

/**
 * The flippable rules in the derivation of the correct form, over every configured subject and negation: the
 * rules a student can get wrong in this item, and so every rule its mistakes can be diagnosed with.
 */
function practisedRules(verbs: readonly Verb[], verb: Verb, tense: Tense, config: ConjugationConfig): string[] {
  return [...new Set(practisedVariants(verbs, verb, tense, config).flatMap((variant) => variant.rules))]
}

/** A subject and negation an item can be asked with, as drawn when it is built. */
interface Variant {
  pronoun: SubjectPronoun
  subject: Subject
  negation: NegationWord | undefined
}

/** A variant with the flippable rules of its correct form. */
interface PractisedVariant extends Variant {
  rules: readonly string[]
}

/**
 * Every configured subject and negation of a verb and tense with the rules its correct form practises, by pronoun,
 * subject and negation in config order. Kept per verb list, config, verb and tense: seeds, diagnosable rules and
 * every build with a rule need them, and each takes a conjugation per variant.
 */
const practised = new WeakMap<readonly Verb[], WeakMap<ConjugationConfig, WeakMap<Verb, Map<Tense, readonly PractisedVariant[]>>>>()

function practisedVariants(verbs: readonly Verb[], verb: Verb, tense: Tense, config: ConjugationConfig): readonly PractisedVariant[] {
  let byConfig = practised.get(verbs)
  if (byConfig === undefined) {
    byConfig = new WeakMap()
    practised.set(verbs, byConfig)
  }
  let byVerb = byConfig.get(config)
  if (byVerb === undefined) {
    byVerb = new WeakMap()
    byConfig.set(config, byVerb)
  }
  let byTense = byVerb.get(verb)
  if (byTense === undefined) {
    byTense = new Map()
    byVerb.set(verb, byTense)
  }
  let variants = byTense.get(tense)
  if (variants === undefined) {
    variants = config.pronouns.flatMap((pronoun) =>
      subjectVariants(pronoun, tense).flatMap((subject) =>
        negationVariants(config, tense).map((negation) => ({
          pronoun,
          subject,
          negation,
          rules: flippableRules(conjugate(verbs, { verb, tense, subject, negation })),
        })),
      ),
    )
    byTense.set(tense, variants)
  }
  return variants
}

/**
 * The variants of a verb and tense that practise `rule`: every configured subject and negation whose correct form
 * has the rule among its flippable rules. Subjects are the objects of one subjectVariants call per pronoun, so a
 * subject is told by identity.
 */
function variantsPractising(verbs: readonly Verb[], verb: Verb, tense: Tense, config: ConjugationConfig, rule: string): Variant[] {
  return practisedVariants(verbs, verb, tense, config).filter((variant) => variant.rules.includes(rule))
}

/**
 * Draws the subject and negation of an item: the pronoun from `pronouns`, then one of its subject variants, then
 * whether it is negated (probability `negation.share`) and with which word. With `rule`, every draw is among the
 * choices left that practise it; a negation that is the only way, or no way, to practise it is not drawn but set.
 * The order of the draws is fixed, so a given rng always builds the same item.
 */
function drawVariant(
  verbs: readonly Verb[],
  verb: Verb,
  tense: Tense,
  config: ConjugationConfig,
  key: ItemKey,
  rng: Rng,
  rule: string | undefined,
): { subject: Subject; negation: NegationWord | undefined } {
  const words = negationWords(config, tense)
  if (rule === undefined) {
    const subject = pick(subjectVariants(pick(config.pronouns, rng), tense), rng)
    const negated = rng() < config.negation.share && words.length > 0
    return { subject, negation: negated ? pick(words, rng) : undefined }
  }
  const variants = variantsPractising(verbs, verb, tense, config, rule)
  if (variants.length === 0) throw new Error(`item "${key}" cannot practise rule "${rule}"`)
  const pronoun = pick([...new Set(variants.map((variant) => variant.pronoun))], rng)
  const subject = pick([...new Set(variants.filter((variant) => variant.pronoun === pronoun).map((variant) => variant.subject))], rng)
  const negations = variants.filter((variant) => variant.subject === subject).map((variant) => variant.negation)
  const negatedWords = words.filter((word) => negations.includes(word))
  const draw = rng()
  const negated = negatedWords.length > 0 && (!negations.includes(undefined) || draw < config.negation.share)
  // The subject is shared by every build of this variant; the item gets its own.
  return { subject: { ...subject }, negation: negated ? pick(negatedWords, rng) : undefined }
}

function build(
  content: ProefwerkContent,
  exercise: Exercise,
  config: ConjugationConfig,
  key: ItemKey,
  rng: Rng,
  options?: BuildOptions,
): Item {
  const entry = pool(content, config).find(({ verb, tense }) => itemKey(verb, tense) === key)
  if (entry === undefined) throw new Error(`unknown item key "${key}" in exercise "${exercise.id}"`)
  const { verb, tense } = entry

  const { subject, negation } = drawVariant(content.verbs, verb, tense, config, key, rng, options?.rule)
  const request: ConjugationRequest = { verb, tense, subject, negation }

  const correct = conjugate(content.verbs, request)
  const candidates = conjugationCandidates(content.verbs, request)
  const wrong = distractors(candidates, key)
  // Word order is the puzzle of a negated form or a pronominal verb; a form of four words or more is built from
  // tiles, with the new words of the wrong forms as wrong tiles, so a wrong form built from them is diagnosed.
  const tiles = negation !== undefined || verb.pronominal ? tileSet(correct.text, tilesOf(wrong.map((d) => d.text))) : null
  return {
    key,
    topic: topicOf(exercise, verb),
    exerciseId: exercise.id,
    prompt: {
      kind: 'conjugate',
      subject,
      verbLabel: verbLabel(verb),
      verbNl: verb.nl,
      tense,
      negation: negation ?? null,
    },
    check: {
      expected: correct.text,
      alternatives: correct.alternatives,
      candidates: candidates.map(diagnosed),
    },
    derivation: correct.steps,
    rules: flippableRules(correct),
    distractors: wrong,
    french: correct.text,
    // The form read aloud is the answer, so it can also be typed from what a French voice reads.
    ...(tiles === null
      ? { interactions: withListen(['choice', 'type'], correct.text) }
      : { tiles, interactions: withListen(['choice', 'tiles', 'type'], correct.text) }),
  }
}

function diagnosed(candidate: ConjugationCandidate): DiagnosedCandidate {
  return { text: candidate.text, rules: candidate.rules, derivation: candidate.conjugation.steps, facts: candidate.facts }
}

function flippableRules(conjugation: Conjugation): string[] {
  return [...new Set(conjugation.steps.map((s) => s.rule).filter((rule) => FLIPPABLE_RULES.has(rule)))]
}

/** Fewest options a choice needs besides the correct one. */
const MIN_DISTRACTORS = 3

/**
 * The wrong options for a choice: the forms with one rule reversed, then the verb forms of other persons (the
 * order conjugationCandidates gives), then forms with two rules reversed while there are fewer than three.
 * conjugationCandidates already leaves out accepted answers and repeated texts.
 */
function distractors(candidates: readonly ConjugationCandidate[], key: ItemKey): Distractor[] {
  const preferred = candidates.filter((candidate) => candidate.rules.length === 1)
  const combined = candidates.filter((candidate) => candidate.rules.length > 1)
  const chosen = [...preferred, ...combined.slice(0, Math.max(0, MIN_DISTRACTORS - preferred.length))]
  if (chosen.length < MIN_DISTRACTORS) {
    throw new Error(`item "${key}" has ${chosen.length} wrong forms; a choice needs at least ${MIN_DISTRACTORS}`)
  }
  return chosen.map((candidate) => ({
    text: candidate.text,
    rules: candidate.rules,
    derivation: candidate.conjugation.steps,
    facts: candidate.facts,
  }))
}

/** The verb as the prompt names it: the infinitive with se or s' and the direct object, e.g. s'amuser, se brosser les dents. */
export function verbLabel(verb: Verb): string {
  let label = verb.infinitive
  if (verb.pronominal) {
    label = allowsElision(initialSound(verb.infinitive, verb.aspiratedH === true)) ? `s'${label}` : `se ${label}`
  }
  return verb.directObject === undefined ? label : `${label} ${verb.directObject}`
}

/**
 * Checks the config against the content: topics and verb ids exist, every listed verb yields an item, and every
 * selected verb can be negated when the config asks for negation.
 */
function check(content: ProefwerkContent, config: ConjugationConfig): ExerciseIssue[] {
  const issues: ExerciseIssue[] = []
  const topics = new Set(content.meta.topics.map((topic) => topic.id))
  config.verbs.topics?.forEach((topic, i) => {
    if (!topics.has(topic)) issues.push({ path: ['config', 'verbs', 'topics', i], message: `unknown topic id "${topic}"` })
  })
  config.verbs.ids?.forEach((id, i) => {
    const verb = content.verbs.find((candidate) => candidate.id === id)
    if (verb === undefined) {
      issues.push({ path: ['config', 'verbs', 'ids', i], message: `unknown verb id "${id}"` })
    } else if (verbTenses(verb, config).length === 0) {
      issues.push({
        path: ['config', 'verbs', 'ids', i],
        message: `verb "${id}" yields no item: none of its tenses (${verb.tenses.join(', ')}) is in the config, or only the passé composé of a verb with a direct object`,
      })
    }
  })
  if (issues.length > 0 || config.negation.share === 0) return issues

  // A negation can be impossible for the engine (pas de before an indefinite article). The subject does not
  // matter for that, so il stands in for every pronoun.
  for (const verb of selectedVerbs(content, config)) {
    for (const tense of verbTenses(verb, config)) {
      for (const negation of negationWords(config, tense)) {
        try {
          conjugate(content.verbs, { verb, tense, subject: { pronoun: 'il' }, negation })
        } catch (error) {
          if (!(error instanceof Error)) throw error
          issues.push({ path: ['config', 'negation'], message: `verb "${verb.id}" cannot be negated: ${error.message}` })
        }
      }
    }
  }
  return issues
}
