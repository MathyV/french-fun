// The vocab generator: translate a word from Dutch to French or back, as a choice, a match pair or (Dutch to French
// only) typed. Nouns and countries come with their article from the article engine, pronominal verbs with se / s'.
// Node-runnable (see src/core/content/schema.ts). See docs/CONTENT-SCHEMA.md "vocab".
import * as v from 'valibot'
import { normalise } from '../checker/index.ts'
import { dutchMeanings, startsWithDutchArticle } from '../content/schema.ts'
import type { Exercise, Noun, ProefwerkContent, Verb, VocabItem } from '../content/schema.ts'
import {
  ARTICLE_FLIPPABLE_RULES,
  ARTICLE_RULES,
  articleVariants,
  CONJUGATION_RULES,
  joinParts,
  NOUN_FORMS,
  nounArticle,
  pluralArticleVariant,
} from '../engine/index.ts'
import type { ArticleKind, ArticleRequest, DerivationStep, GrammaticalNumber, NounForm } from '../engine/index.ts'
import { step } from '../engine/derivation.ts'
import { allowsElision, initialSound } from '../engine/sound.ts'
import { bareKey, withListen } from './answer.ts'
import { ItemsPerRoundSchema } from './common.ts'
import { defineGenerator } from './define.ts'
import { shuffle } from './rng.ts'
import type { DiagnosedCandidate, Distractor, ExerciseIssue, Item, ItemSort, Rng, Seed, SortGroup } from './types.ts'

export const VOCAB_SOURCES = ['vocab', 'verbs'] as const
export const VOCAB_POS = ['noun', 'adjective', 'country', 'city', 'other'] as const
export const VOCAB_DIRECTIONS = ['nl-fr', 'fr-nl'] as const

type Source = (typeof VOCAB_SOURCES)[number]
type Direction = (typeof VOCAB_DIRECTIONS)[number]

/** Choice needs this many wrong options. */
const MIN_DISTRACTORS = 3
/** Distractors an item carries at most, most plausible first. */
const MAX_DISTRACTORS = 6

const NL_FR_INTERACTIONS = ['choice', 'match', 'type'] as const
const NL_FR_SORT_INTERACTIONS = ['choice', 'match', 'sort', 'type'] as const
const FR_NL_INTERACTIONS = ['choice', 'match'] as const

function unique<T>(message: string) {
  return v.check<T[], string>((values) => new Set(values).size === values.length, message)
}

const VocabConfigSchema = v.strictObject({
  itemsPerRound: ItemsPerRoundSchema,
  /** Where the words come from: vocab.json, verbs.json (infinitives) or both. */
  sources: v.optional(
    v.pipe(v.array(v.picklist(VOCAB_SOURCES)), v.minLength(1, 'must list at least one source'), unique('must not repeat a source')),
    ['vocab'],
  ),
  /** Parts of speech taken from vocab.json; all when absent. */
  pos: v.optional(
    v.pipe(v.array(v.picklist(VOCAB_POS)), v.minLength(1, 'must list at least one part of speech'), unique('must not repeat a part of speech')),
    [...VOCAB_POS],
  ),
  directions: v.optional(
    v.pipe(v.array(v.picklist(VOCAB_DIRECTIONS)), v.minLength(1, 'must list at least one direction'), unique('must not repeat a direction')),
    ['nl-fr', 'fr-nl'],
  ),
  /** Nouns with un / une / des (le / la / l' / les with `article: "definite"`), countries with le / la / l' / les. */
  articles: v.optional(v.boolean(), true),
  /** Which forms of a word with a masculine and a feminine form (adjective, or noun with `feminine`) are asked. */
  forms: v.optional(
    v.pipe(v.array(v.picklist(NOUN_FORMS)), v.minLength(1, 'must list at least one form'), unique('must not repeat a form')),
    ['m'],
  ),
  /** Whether a noun with a `plural` form is also asked in the plural (des gants) besides the listed form (un gant). */
  plurals: v.optional(v.boolean(), true),
})

type VocabConfig = v.InferOutput<typeof VocabConfigSchema>

/** One word in one form, with the French answer as written and what the engines derived for it. */
interface Entry {
  id: string
  source: Source
  pos: VocabItem['pos'] | 'verb'
  topic: string
  /** `m` or `f` for a word with two different forms, `null` for a word with one and for the plural form. */
  form: NounForm | null
  /** Whether this is the `plural` form of a noun, asked besides its listed form. */
  plural: boolean
  /** The grammatical number of the answer: `pl` for the plural form and for a plural-only noun. */
  number: GrammaticalNumber
  /**
   * The Dutch text of this form: `nlFeminine` for the feminine form when the word has one, `nlPlural` for the
   * plural form, else `nl`.
   */
  nl: string
  /** Whether the Dutch text needs the form in brackets, as it is the same for both forms. */
  cue: boolean
  /**
   * The article the word is learnt with, whatever the config: a word is only accepted for another with the same
   * Dutch text when both take the same kind (Chinees: un Chinois, the inhabitant, is not le chinois, the language).
   */
  articleKind: ArticleKind | null
  /** What the word is when that tells it from a word with the same Dutch text: `taal` or `persoon`; `null` otherwise. */
  sense: 'taal' | 'persoon' | null
  /**
   * What the Dutch text announces of the French answer that the Dutch word does not show: `een` before a singular
   * noun with un / une, de or het before a noun with le / la / l' / les, the cue `wederkerend` for a pronominal verb
   * whose Dutch has no zich; `null` otherwise (see `announceArticle`).
   */
  announce: Announce | null
  /** The answer: the word with its article or reflexive pronoun where it takes one. */
  fr: string
  /** The word without article, for the missing-article hint; `null` when `fr` has no article. */
  bare: string | null
  derivation: readonly DerivationStep[]
  /** Plausible wrong answers with the rule each one reverses, most plausible first. */
  variants: readonly DiagnosedCandidate[]
  /** Rules the Dutch to French item practises. */
  rules: readonly string[]
  /** Why the engines cannot derive the answer; such an entry is never an answer, synonym or distractor. */
  error: string | null
}

interface Pool {
  content: ProefwerkContent
  /** Every word of the content, in every form, whatever the config selects. */
  all: readonly Entry[]
  /** Seeds of the exercise, with the entry and direction each one asks. */
  seeds: ReadonlyMap<string, { seed: Seed; entry: Entry; direction: Direction }>
  /** Derived per entry, filled on first use: every build offers most of `all`, and each derivation scans `all`. */
  synonyms: Map<Entry, readonly Entry[]>
  prompts: Map<Entry, DutchPrompt>
  dutch: Map<Entry, string>
  /** The option key (see `option`) per text. */
  options: Map<string, string>
}

interface DutchPrompt {
  text: string
  cues: readonly string[]
}

const pools = new WeakMap<VocabConfig, WeakMap<Exercise, Pool>>()

export const vocabGenerator = defineGenerator<VocabConfig>({
  name: 'vocab',
  configSchema: VocabConfigSchema,
  interactions: ['choice', 'match', 'sort', 'type', 'listen'],
  seeds: (content, exercise, config) => [...poolOf(content, exercise, config).seeds.values()].map(({ seed }) => seed),
  build: (content, exercise, config, key, rng) => build(poolOf(content, exercise, config), exercise, config, key, rng),
  check,
  diagnosableRules: (content, exercise, config) => {
    const pool = poolOf(content, exercise, config)
    const rules = new Set<string>()
    for (const { entry, direction } of pool.seeds.values()) {
      if (direction !== 'nl-fr' || entry.error !== null) continue
      for (const candidate of answersOf(pool, entry).candidates) for (const rule of candidate.rules) rules.add(rule)
      // A typed answer without its article is diagnosed as such.
      if (entry.bare !== null) rules.add(ARTICLE_RULES.articleRequired)
    }
    return [...rules]
  },
})

/** With both sources, an id of verbs.json must not be an id of vocab.json too, as item keys hold the id only. */
function check(content: ProefwerkContent, config: VocabConfig): ExerciseIssue[] {
  if (!config.sources.includes('vocab') || !config.sources.includes('verbs')) return []
  const vocabIds = new Set(content.vocab.map((item) => item.id))
  return content.verbs
    .filter((verb) => vocabIds.has(verb.id))
    .map((verb) => ({
      path: ['config', 'sources'],
      message: `id "${verb.id}" occurs in vocab.json and verbs.json, so their items would share a key`,
    }))
}

function poolOf(content: ProefwerkContent, exercise: Exercise, config: VocabConfig): Pool {
  let byExercise = pools.get(config)
  if (byExercise === undefined) {
    byExercise = new WeakMap()
    pools.set(config, byExercise)
  }
  let pool = byExercise.get(exercise)
  if (pool === undefined || pool.content !== content) {
    pool = makePool(content, exercise, config)
    byExercise.set(exercise, pool)
  }
  return pool
}

function makePool(content: ProefwerkContent, exercise: Exercise, config: VocabConfig): Pool {
  const pos: readonly string[] = config.pos
  // Only the words the exercise can ask or offer: the selected sources and parts of speech, of every topic.
  const all = [
    ...(config.sources.includes('vocab')
      ? content.vocab.filter((item) => pos.includes(item.pos)).flatMap((item) => vocabEntries(item, config.articles))
      : []),
    ...(config.sources.includes('verbs') ? content.verbs.map(verbEntry) : []),
  ]
  const forms: readonly string[] = config.forms
  const seeds = new Map<string, { seed: Seed; entry: Entry; direction: Direction }>()
  for (const entry of all) {
    if (exercise.topic !== undefined && entry.topic !== exercise.topic) continue
    if (entry.form !== null && !forms.includes(entry.form)) continue
    if (entry.plural && !config.plurals) continue
    const suffix = entry.plural ? ':pl' : entry.form === null ? '' : `:${entry.form}`
    for (const direction of config.directions) {
      const key = `vocab:${entry.id}:${direction}${suffix}`
      const rules = direction === 'nl-fr' ? [...entry.rules, ...(bareDutch(entry) === null ? [] : [ARTICLE_RULES.articleRequired])] : []
      seeds.set(key, { seed: { key, topic: entry.topic, rules }, entry, direction })
    }
  }
  return { content, all, seeds, synonyms: new Map(), prompts: new Map(), dutch: new Map(), options: new Map() }
}

/** Whether a word has two forms that differ in the answer. */
function hasTwoForms(item: VocabItem, articles: boolean): boolean {
  if (item.pos === 'adjective') return item.feminine !== item.fr
  // With the article, le Belge and la Belge differ even though the word does not.
  if (item.pos === 'noun') return item.feminine !== undefined && (articles || item.feminine !== item.fr)
  return false
}

/** A Dutch article before each meaning (one per meaning), or a cue in the bracket. */
type Announce = { kind: 'prefix'; articles: readonly string[] } | { kind: 'cue'; text: 'wederkerend' }

/**
 * What the Dutch text of a noun announces of its article. A singular with un / une gets `een`; a noun with le / la /
 * l' / les gets its Dutch article (`nlArticle`, de for the plural form). A country, a region (`nlArticle: "none"`), a
 * plural with des and a plural-only noun with des get nothing: Dutch has no article there, and that French needs one is what the item
 * drills. Neither does a Dutch text with an article of its own (het Verenigd Koninkrijk).
 */
function announceArticle(
  nl: string,
  kind: ArticleKind,
  number: GrammaticalNumber,
  nlArticle: Noun['nlArticle'] | 'de',
): Announce | null {
  if (startsWithDutchArticle(nl)) return null
  const meanings = dutchMeanings(nl).length
  if (kind === 'indefinite') return number === 'sg' ? { kind: 'prefix', articles: Array<string>(meanings).fill('een') } : null
  if (nlArticle === undefined || nlArticle === 'none') return null
  return { kind: 'prefix', articles: typeof nlArticle === 'string' ? Array<string>(meanings).fill(nlArticle) : nlArticle }
}

type Answer = Pick<Entry, 'fr' | 'bare' | 'derivation' | 'variants' | 'rules'>

/**
 * Completes an entry with its answer. A word the engines reject (a noun in y-) keeps the error, so only its own
 * item fails to build and content validation reports it there.
 */
function entry(base: Omit<Entry, keyof Answer | 'error'>, answer: () => Answer): Entry {
  try {
    return { ...base, ...answer(), error: null }
  } catch (error) {
    if (!(error instanceof Error)) throw error
    return { ...base, fr: '', bare: null, derivation: [], variants: [], rules: [], error: error.message }
  }
}

/** A word in each of its forms, and a noun with `plural` also in the plural. */
function vocabEntries(item: VocabItem, articles: boolean): Entry[] {
  const forms: (NounForm | null)[] = hasTwoForms(item, articles) ? ['m', 'f'] : [null]
  const entries = forms.map((form) => vocabEntry(item, form, articles))
  if (item.pos === 'noun' && item.plural !== undefined) entries.push(pluralEntry(item, item.plural, articles))
  return entries
}

/** The article kind a word is learnt with, and what it is when that tells it from a word with the same Dutch text. */
function kindAndSense(item: VocabItem): Pick<Entry, 'articleKind' | 'sense'> {
  const articleKind: ArticleKind | null =
    item.pos === 'noun' ? (item.article ?? 'indefinite') : item.pos === 'country' ? 'definite' : null
  // A noun with `kind: "language"` is a language, a noun with `feminine` a person (docs/CONTENT-SCHEMA.md "vocab").
  const sense: Entry['sense'] = item.pos === 'noun' ? (item.kind === 'language' ? 'taal' : item.feminine !== undefined ? 'persoon' : null) : null
  return { articleKind, sense }
}

/**
 * Answer of a noun or country with its article from the article engine. A plural also has the other plural article
 * as a variant: the Dutch shows no article before a plural with des and de before one with les (`announceArticle`).
 */
function withArticle(request: ArticleRequest, word: string): Answer {
  const article = nounArticle(request)
  const plural = pluralArticleVariant(request)
  const variants = [...articleVariants(request), ...(plural === null ? [] : [plural])].map((variant) => ({
    text: variant.article.phrase,
    rules: [variant.rule],
    derivation: variant.article.steps,
  }))
  const flippable = article.steps.filter((s) => ARTICLE_FLIPPABLE_RULES.has(s.rule)).map((s) => s.rule)
  const rules = [...new Set([...flippable, ...(plural === null ? [] : [plural.rule])])]
  return { fr: article.phrase, bare: word, derivation: article.steps, variants, rules }
}

/**
 * The Dutch of a noun or country answer when the prompt shows it without an article (België, handschoenen, Vlaanderen):
 * its first meaning. `null` when the answer has no article or the Dutch shows one (een hoed, de vakantie, het
 * Verenigd Koninkrijk).
 */
function bareDutch(entry: Entry): string | null {
  if (entry.bare === null || entry.announce !== null || startsWithDutchArticle(entry.nl)) return null
  return dutchMeanings(entry.nl)[0]
}

function vocabEntry(item: VocabItem, form: NounForm | null, articles: boolean): Entry {
  const nlFeminine = item.pos === 'noun' || item.pos === 'adjective' ? item.nlFeminine : undefined
  const { articleKind, sense } = kindAndSense(item)
  const nl = form === 'f' ? (nlFeminine ?? item.nl) : item.nl
  const cue = form !== null && nlFeminine === undefined
  const number: GrammaticalNumber = (item.pos === 'noun' || item.pos === 'country') && item.number === 'pl' ? 'pl' : 'sg'
  const nlArticle = item.pos === 'noun' ? item.nlArticle : undefined
  const announce = articles && item.pos === 'noun' && articleKind !== null ? announceArticle(nl, articleKind, number, nlArticle) : null
  const base = { id: item.id, source: 'vocab' as const, pos: item.pos, topic: item.topic, form, plural: false, number, nl, cue, articleKind, sense, announce }
  return entry(base, () => {
    const word = form === 'f' && (item.pos === 'noun' || item.pos === 'adjective') ? (item.feminine ?? item.fr) : item.fr
    if (!articles || (item.pos !== 'noun' && item.pos !== 'country')) {
      return { fr: word, bare: null, derivation: [], variants: [], rules: [] }
    }
    return withArticle({ item, kind: articleKind ?? 'definite', ...(form === null ? {} : { form }) }, word)
  })
}

/** The `plural` form of a noun, with `nlPlural` as its Dutch text. */
function pluralEntry(item: Noun, plural: string, articles: boolean): Entry {
  const { articleKind, sense } = kindAndSense(item)
  const nl = item.nlPlural ?? item.nl
  // Every Dutch plural takes de.
  const announce = articles && articleKind !== null ? announceArticle(nl, articleKind, 'pl', 'de') : null
  const base = { id: item.id, source: 'vocab' as const, pos: item.pos, topic: item.topic, form: null, plural: true, number: 'pl' as const, nl, cue: false, articleKind, sense, announce }
  return entry(base, () => {
    if (!articles) return { fr: plural, bare: null, derivation: [], variants: [], rules: [] }
    return withArticle({ item, kind: articleKind ?? 'indefinite', number: 'pl' }, plural)
  })
}

/** A verb as its infinitive; a pronominal verb with se, elided to s' before a vowel or mute h, and its direct object. */
function verbEntry(verb: Verb): Entry {
  const base = { id: verb.id, source: 'verbs' as const, pos: 'verb' as const, topic: verb.topic, form: null, plural: false, number: 'sg' as const, nl: verb.nl }
  const announce: Announce | null = verb.pronominal && !/^zich /i.test(verb.nl) ? { kind: 'cue', text: 'wederkerend' } : null
  return entry({ ...base, cue: false, articleKind: null, sense: null, announce }, () => {
    if (!verb.pronominal) return { fr: verb.infinitive, bare: null, derivation: [], variants: [], rules: [] }
    const R = CONJUGATION_RULES
    const sound = initialSound(verb.infinitive, verb.aspiratedH === true)
    const elided = allowsElision(sound)
    const pronoun = elided ? "s'" : 'se'
    const derivation = [
      step(R.reflexivePronoun, 'reflexive', verb.infinitive, 'se', true, 'pronominal', false),
      step(R.elisionReflexive, 'reflexive', 'se', pronoun, elided, sound, false, { next: verb.infinitive }),
    ]
    const object = verb.directObject === undefined ? '' : ` ${verb.directObject}`
    const variants: DiagnosedCandidate[] = [{ text: `${verb.infinitive}${object}`, rules: [R.reflexivePronoun] }]
    if (elided) variants.unshift({ text: `se ${verb.infinitive}${object}`, rules: [R.elisionReflexive] })
    return {
      fr: joinParts([
        { role: 'reflexive', text: pronoun },
        { role: 'infinitive', text: verb.infinitive },
        ...(verb.directObject === undefined ? [] : [{ role: 'directObject' as const, text: verb.directObject }]),
      ]),
      bare: null,
      derivation,
      variants,
      rules: elided ? [R.reflexivePronoun, R.elisionReflexive] : [R.reflexivePronoun],
    }
  })
}

/**
 * Same number, and a word without two forms counts as masculine, so it can stand next to the masculine form of
 * another word.
 */
function sameForm(a: Entry, b: Entry): boolean {
  return a.number === b.number && (a.form ?? 'm') === (b.form ?? 'm')
}

/** A wrong option is in the answer's form, or a word with one form; for an answer with one form, masculine. */
function fitsForm(other: Entry, entry: Entry): boolean {
  return other.form === null || other.form === (entry.form ?? 'm')
}

/**
 * The Dutch text of an entry as the prompt shows it, without the form: its Dutch article before each meaning (een
 * vest, een jasje; de keuken, het koken), and the cues for the bracket: what the word is when another word has the
 * same Dutch text and is no accepted alternative (Chinees: taal or persoon), then `wederkerend`. A Dutch article
 * makes the sense cue that names the French article kind redundant.
 */
function dutchPrompt(pool: Pool, entry: Entry): DutchPrompt {
  const known = pool.prompts.get(entry)
  if (known !== undefined) return known
  const cues: string[] = []
  const sense = senseCue(pool, entry)
  const announce = entry.announce
  const prefixed = announce?.kind === 'prefix'
  if (sense !== null && !(prefixed && (sense === 'un/une' || sense === 'le/la'))) cues.push(sense)
  if (announce?.kind === 'cue') cues.push(announce.text)
  const text = prefixed
    ? dutchMeanings(entry.nl)
        .map((meaning, i) => `${announce.articles[i]} ${meaning}`)
        .join(', ')
    : entry.nl
  const prompt = { text, cues }
  pool.prompts.set(entry, prompt)
  return prompt
}

/**
 * The Dutch text of an entry with all its cues in one bracket: those of the prompt, then the form when the exercise
 * asks both forms or only the feminine one and Dutch has one word for both (Duitser / Duitse need none).
 */
function dutch(pool: Pool, entry: Entry, config: VocabConfig): string {
  const known = pool.dutch.get(entry)
  if (known !== undefined) return known
  const prompt = dutchPrompt(pool, entry)
  const cues = [...prompt.cues]
  if (entry.cue && config.forms.includes('f')) cues.push(entry.form === 'f' ? 'vrouwelijk' : 'mannelijk')
  const text = cues.length === 0 ? prompt.text : `${prompt.text} (${cues.join(', ')})`
  pool.dutch.set(entry, text)
  return text
}

/**
 * The cue that tells an entry from the words it must not be mistaken for: the other words of the content with the
 * same Dutch text, in the same form, that are not accepted for it. `null` when there are none, or when nothing
 * tells them apart. First the sense of the word (`taal` for a noun with `kind: "language"`, `persoon` for a noun
 * with `feminine`), else the kind of French article (`le/la`, `un/une`), each only when it differs from every clash.
 */
function senseCue(pool: Pool, entry: Entry): string | null {
  const accepted = new Set(synonyms(pool, entry))
  const clashes = pool.all.filter(
    (other) =>
      other.id !== entry.id && other.error === null && other.nl === entry.nl && sameForm(other, entry) && !accepted.has(other),
  )
  if (clashes.length === 0) return null
  if (entry.sense !== null && clashes.every((other) => other.sense !== entry.sense)) return entry.sense
  if (entry.articleKind !== null && clashes.every((other) => other.articleKind !== entry.articleKind)) {
    return entry.articleKind === 'definite' ? 'le/la' : 'un/une'
  }
  return null
}

/** The groups of a noun's sort: its gender, named by the indefinite article. */
const GENDER_GROUPS: readonly SortGroup[] = [
  { id: 'm', label: '*un* (mannelijk)' },
  { id: 'f', label: '*une* (vrouwelijk)' },
]

/**
 * The sort of a noun by gender: the bare word on the card, un or une as groups. Only a singular noun with one form
 * whose gender the article engine took from the content (the noun-gender step), so the card names one gender.
 */
function genderSort(entry: Entry): ItemSort | undefined {
  if (entry.pos !== 'noun' || entry.form !== null || entry.number !== 'sg' || entry.bare === null) return undefined
  const gender = entry.derivation.find((s) => s.rule === ARTICLE_RULES.nounGender)?.output
  if (gender !== 'm' && gender !== 'f') return undefined
  const other = gender === 'm' ? 'f' : 'm'
  return { card: entry.bare, group: gender, groups: GENDER_GROUPS, wrong: { [other]: [ARTICLE_RULES.nounGender] } }
}

/** Other words of the same kind with the same Dutch text, in the same form and with the same kind of article. */
function synonyms(pool: Pool, entry: Entry): readonly Entry[] {
  const known = pool.synonyms.get(entry)
  if (known !== undefined) return known
  const found = pool.all.filter(
    (other) =>
      other !== entry &&
      other.error === null &&
      other.source === entry.source &&
      other.pos === entry.pos &&
      other.nl === entry.nl &&
      other.articleKind === entry.articleKind &&
      sameForm(other, entry),
  )
  pool.synonyms.set(entry, found)
  return found
}

/** The accepted French answers and the diagnosable wrong ones for a Dutch to French item. */
function answersOf(pool: Pool, entry: Entry): {
  alternatives: string[]
  candidates: DiagnosedCandidate[]
  accepted: Set<string>
  synonyms: readonly Entry[]
} {
  const others = synonyms(pool, entry)
  const accepted = new Set([normalise(entry.fr)])
  const alternatives: string[] = []
  for (const other of others) {
    const text = normalise(other.fr)
    if (accepted.has(text)) continue
    accepted.add(text)
    alternatives.push(other.fr)
  }
  const seen = new Set(accepted)
  const candidates: DiagnosedCandidate[] = []
  for (const variant of [entry, ...others].flatMap((e) => e.variants)) {
    const text = normalise(variant.text)
    if (seen.has(text)) continue
    seen.add(text)
    candidates.push(variant)
  }
  return { alternatives, candidates, accepted, synonyms: others }
}

function build(pool: Pool, exercise: Exercise, config: VocabConfig, key: string, rng: Rng): Item {
  const found = pool.seeds.get(key)
  if (found === undefined) throw new Error(`unknown item key "${key}"`)
  const { seed, entry, direction } = found
  if (entry.error !== null) throw new Error(entry.error)
  const nl = dutch(pool, entry, config)
  const form = entry.form === null ? {} : { form: entry.form }
  const shared = {
    key,
    topic: seed.topic,
    exerciseId: exercise.id,
    derivation: entry.derivation,
    rules: seed.rules,
    pair: { left: nl, right: entry.fr },
    french: entry.fr,
  }

  if (direction === 'fr-nl') {
    const distractors = distinct(
      ranked(pool, entry, rng).map((other) => ({ text: other.nl, rules: [], gloss: { fr: other.fr, nl: other.nl } })),
      new Set([option(pool, entry.nl)]),
      pool,
    )
    return {
      ...shared,
      prompt: { kind: 'translate', from: 'fr', text: entry.fr, ...form },
      check: { expected: entry.nl },
      distractors: enough(key, distractors),
      interactions: FR_NL_INTERACTIONS,
    }
  }

  const shown = dutchPrompt(pool, entry)
  const promptText = shown.cues.length === 0 ? { text: shown.text } : { text: shown.text, cues: [...shown.cues] }
  const answers = answersOf(pool, entry)
  const offer = (other: Entry): Distractor => ({ text: other.fr, rules: [], gloss: { fr: other.fr, nl: dutch(pool, other, config) } })
  const otherForms = pool.all
    .filter((other) => other !== entry && other.error === null && other.source === entry.source && other.id === entry.id)
    .map(offer)
  const others = ranked(pool, entry, rng).map(offer)
  const variants: Distractor[] = entry.variants.map((variant) => ({
    text: variant.text,
    rules: variant.rules,
    ...(variant.derivation === undefined ? {} : { derivation: variant.derivation }),
  }))
  const distractors = distinct(
    [...variants, ...otherForms, ...others],
    new Set([...answers.accepted].map((text) => option(pool, text))),
    pool,
  )

  const sort = genderSort(entry)
  const blocked = new Set([...[entry.fr, ...answers.alternatives, ...answers.candidates.map((c) => c.text)].map(bareKey)])
  const nlBare = bareDutch(entry)
  const withoutArticle = [...new Set([entry, ...answers.synonyms].flatMap((e) => (e.bare === null ? [] : [e.bare])))].filter(
    (text) => !blocked.has(bareKey(text)),
  )

  return {
    ...shared,
    prompt: { kind: 'translate', from: 'nl', ...promptText, ...form },
    check: {
      expected: entry.fr,
      ...(answers.alternatives.length === 0 ? {} : { alternatives: answers.alternatives }),
      ...(answers.candidates.length === 0 ? {} : { candidates: answers.candidates }),
    },
    ...(withoutArticle.length === 0 ? {} : { withoutArticle }),
    ...(nlBare === null ? {} : { nlBare }),
    distractors: enough(key, distractors),
    ...(sort === undefined ? {} : { sort }),
    // The item reads its own answer, so it can also be typed from what a French voice reads.
    interactions: withListen(sort === undefined ? NL_FR_INTERACTIONS : NL_FR_SORT_INTERACTIONS, entry.fr),
  }
}

/**
 * Other words to offer as wrong options: same kind and form, never one with the same French or Dutch text as the
 * answer. Words in the answer's number first, so a plural answer does not stand out among singular options; within
 * each number the same topic first, then the rest. Each group is shuffled.
 */
function ranked(pool: Pool, entry: Entry, rng: Rng): Entry[] {
  const fr = option(pool, entry.fr)
  const candidates = pool.all.filter(
    (other) =>
      other.error === null &&
      other.id !== entry.id &&
      other.source === entry.source &&
      other.pos === entry.pos &&
      fitsForm(other, entry) &&
      other.nl !== entry.nl &&
      option(pool, other.fr) !== fr,
  )
  return [true, false].flatMap((sameNumber) => {
    const group = candidates.filter((other) => (other.number === entry.number) === sameNumber)
    const sameTopic = group.filter((other) => other.topic === entry.topic)
    const rest = group.filter((other) => other.topic !== entry.topic)
    return [...shuffle(sameTopic, rng), ...shuffle(rest, rng)]
  })
}

/** How choice options are told apart: two options that differ only in letter case would look alike. */
function option(pool: Pool, text: string): string {
  let key = pool.options.get(text)
  if (key === undefined) {
    key = normalise(text).toLowerCase()
    pool.options.set(text, key)
  }
  return key
}

/** Keeps the first distractor per text, drops accepted answers, and caps the list. */
function distinct(distractors: readonly Distractor[], accepted: ReadonlySet<string>, pool: Pool): Distractor[] {
  const seen = new Set(accepted)
  const result: Distractor[] = []
  for (const distractor of distractors) {
    const text = option(pool, distractor.text)
    if (seen.has(text)) continue
    seen.add(text)
    result.push(distractor)
    if (result.length === MAX_DISTRACTORS) break
  }
  return result
}

function enough(key: string, distractors: Distractor[]): Distractor[] {
  if (distractors.length < MIN_DISTRACTORS) {
    throw new Error(`item "${key}" has ${distractors.length} wrong options; a choice needs ${MIN_DISTRACTORS}`)
  }
  return distractors
}
