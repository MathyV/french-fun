// Content file schemas. The TypeScript types are inferred from these schemas so the two cannot drift.
// This module is loaded by the browser bundle and by `node scripts/validate-content.ts`, so it must stay
// Node-runnable: explicit `.ts` import extensions, `import type` for types, erasable syntax only.
import * as v from 'valibot'
import { FRENCH_MARK, markupIssue } from './mixed-text.ts'

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Ids that valibot's `record` drops as keys, so progress stored per id would silently get lost. */
const RESERVED_IDS: readonly string[] = ['constructor', 'prototype']

/** Lowercase kebab-case identifier, stable across content edits (progress is stored per id). */
export const IdSchema = v.pipe(
  v.string(),
  v.regex(ID_PATTERN, 'must be lowercase kebab-case (a-z, 0-9 and single hyphens)'),
  v.check((id) => !RESERVED_IDS.includes(id), 'is reserved and cannot be used as an id'),
)

const PlainTextSchema = v.pipe(
  v.string(),
  v.nonEmpty('must not be empty'),
  v.check((s) => s.trim() === s, 'must not start or end with whitespace'),
)

/** Non-empty text without leading or trailing whitespace and without the French markup. */
export const TextSchema = v.pipe(
  PlainTextSchema,
  v.check((s) => !s.includes(FRENCH_MARK), `must not contain ${FRENCH_MARK}: only Dutch explanation texts mark French words`),
)

/** Dutch text whose French words stand between asterisks (`Bij *je* hoort *amuse*.`), with balanced markup. */
export const MixedTextSchema = v.pipe(
  PlainTextSchema,
  v.check(
    (s) => markupIssue(s) === null,
    (issue) => `has ${markupIssue(issue.input)}`,
  ),
)

/** Book page number the item was taken from. */
export const PageSchema = v.pipe(v.number(), v.integer('must be an integer'), v.minValue(1))

const SchoolyearSchema = v.pipe(
  v.string(),
  v.regex(/^\d{4}-\d{4}$/, 'must look like 2026-2027'),
  v.check((s) => Number(s.slice(5)) === Number(s.slice(0, 4)) + 1, 'second year must follow the first'),
)

const GenderSchema = v.picklist(['m', 'f'])
const NumberSchema = v.picklist(['sg', 'pl'])

// content/index.json

export const ProefwerkEntrySchema = v.strictObject({
  id: IdSchema,
  title: TextSchema,
  schoolyear: SchoolyearSchema,
  visible: v.boolean(),
  current: v.boolean(),
})

export const ContentIndexSchema = v.strictObject({
  proefwerken: v.array(ProefwerkEntrySchema),
})

// meta.json

export const TopicSchema = v.strictObject({
  id: IdSchema,
  label: TextSchema,
  /** Emoji of the topic's box on the proefwerk home; unique within the proefwerk. */
  icon: v.optional(TextSchema),
})

export const MetaSchema = v.strictObject({
  title: TextSchema,
  topics: v.pipe(v.array(TopicSchema), v.minLength(1, 'must list at least one topic')),
})

/** The tenses in scope, in the order generators list them. */
export const TENSES = ['present', 'futur-proche', 'passe-recent', 'passe-compose'] as const

// vocab.json

const vocabBase = {
  id: IdSchema,
  fr: TextSchema,
  nl: TextSchema,
  topic: IdSchema,
  page: PageSchema,
}

const DutchArticleSchema = v.picklist(['de', 'het'])

/** The meanings of a Dutch text with several (vest, jasje). */
export function dutchMeanings(nl: string): string[] {
  return nl.split(', ')
}

/** Whether a Dutch text starts with an article of its own (het Verenigd Koninkrijk). */
export function startsWithDutchArticle(nl: string): boolean {
  return /^(de|het|een|'t) /i.test(nl)
}

export const NounSchema = v.strictObject({
  ...vocabBase,
  pos: v.literal('noun'),
  gender: GenderSchema,
  number: v.optional(NumberSchema, 'sg'),
  plural: v.optional(TextSchema),
  /** Dutch plural; required with `plural`, not allowed without it. */
  nlPlural: v.optional(TextSchema),
  feminine: v.optional(TextSchema),
  nlFeminine: v.optional(TextSchema),
  /** Learnt and asked with le / la / l' / les instead of un / une / des (le français, la neige, le surf). */
  article: v.optional(v.literal('definite')),
  /**
   * The Dutch article of a noun with `article: "definite"`, shown before `nl` in a Dutch to French prompt (het Frans,
   * de energie): one for every meaning, a list with one per meaning when they differ (de keuken, het koken), or
   * `none` where Dutch uses none (Vlaanderen).
   */
  nlArticle: v.optional(
    v.union([
      v.picklist(['de', 'het', 'none']),
      v.pipe(v.array(DutchArticleSchema), v.minLength(2, 'a list names the article of every meaning')),
    ]),
  ),
  /** What the noun names, where a Dutch cue tells it from a word with the same Dutch text: a language (Chinees). */
  kind: v.optional(v.literal('language')),
  aspiratedH: v.optional(v.literal(true)),
})

export const AdjectiveSchema = v.strictObject({
  ...vocabBase,
  pos: v.literal('adjective'),
  feminine: TextSchema,
  nlFeminine: v.optional(TextSchema),
  plural: v.optional(TextSchema),
  femininePlural: v.optional(TextSchema),
})

export const CountrySchema = v.strictObject({
  ...vocabBase,
  pos: v.literal('country'),
  gender: GenderSchema,
  number: NumberSchema,
  aspiratedH: v.optional(v.literal(true)),
})

export const CitySchema = v.strictObject({
  ...vocabBase,
  pos: v.literal('city'),
  aspiratedH: v.optional(v.literal(true)),
})

/**
 * The Dutch verb forms a sentence template needs: the infinitive (with zich for a reflexive verb), the past
 * participle and the auxiliary of the Dutch perfect. For an activity the whole Dutch verb group (een trektocht maken).
 */
export const NlVerbSchema = v.strictObject({
  infinitive: TextSchema,
  participle: TextSchema,
  auxiliary: v.picklist(['hebben', 'zijn']),
})

export const OtherWordSchema = v.strictObject({
  ...vocabBase,
  pos: v.literal('other'),
  /** A time expression: the tenses it goes with (hier: passé composé, demain: futur proche). */
  time: v.optional(v.pipe(v.array(v.picklist(TENSES)), v.minLength(1, 'must list at least one tense'))),
  /** An activity that starts with a verb of verbs.json (faire du camping): its Dutch verb forms for sentence templates. */
  nlVerb: v.optional(NlVerbSchema),
})

export const VocabItemSchema = v.variant('pos', [
  NounSchema,
  AdjectiveSchema,
  CountrySchema,
  CitySchema,
  OtherWordSchema,
])

export const VocabSchema = v.array(VocabItemSchema)

// verbs.json

export const PERSONS = ['je', 'tu', 'il', 'nous', 'vous', 'ils'] as const
export const STEM_CHANGES = ['acheter', 'repeter', 'payer', 'appeler'] as const

/** Conjugated forms without subject and reflexive pronoun, e.g. avoir: { je: "ai", ... }. */
export const PresentFormsSchema = v.strictObject({
  je: TextSchema,
  tu: TextSchema,
  il: TextSchema,
  nous: TextSchema,
  vous: TextSchema,
  ils: TextSchema,
})

export const VerbSchema = v.strictObject({
  id: IdSchema,
  infinitive: TextSchema,
  nl: TextSchema,
  pronominal: v.boolean(),
  group: v.picklist(['er', 'ir', 're', 'irregular']),
  stemChange: v.optional(v.picklist(STEM_CHANGES)),
  auxiliary: v.picklist(['avoir', 'etre']),
  participle: TextSchema,
  present: v.optional(PresentFormsSchema),
  tenses: v.pipe(v.array(v.picklist(TENSES)), v.minLength(1, 'must list at least one tense')),
  aspiratedH: v.optional(v.literal(true)),
  directObject: v.optional(TextSchema),
  /** Dutch verb forms, needed when a sentence template uses the verb. */
  nlVerb: v.optional(NlVerbSchema),
  topic: IdSchema,
  page: PageSchema,
})

export const VerbsSchema = v.array(VerbSchema)

// phrases.json

export const SlotSchema = v.strictObject({
  vocab: v.pipe(v.array(IdSchema), v.minLength(1, 'must list at least one vocab id')),
})

export const PhraseSchema = v.strictObject({
  id: IdSchema,
  fr: TextSchema,
  /** Other French texts that say the same with the same slots, such as another word order; accepted as well. */
  alternatives: v.optional(v.pipe(v.array(TextSchema), v.minLength(1))),
  nl: TextSchema,
  situation: TextSchema,
  slots: v.optional(
    v.record(v.pipe(v.string(), v.regex(/^[a-z][a-zA-Z0-9]*$/, 'slot names must be camelCase')), SlotSchema),
  ),
  answers: v.optional(v.pipe(v.array(IdSchema), v.minLength(1))),
  topic: IdSchema,
  page: PageSchema,
})

export const PhrasesSchema = v.array(PhraseSchema)

// templates.json

/** Subject pronouns a template can use: on is left out, as Dutch has no word that asks for it. */
export const TEMPLATE_PRONOUNS = ['je', 'tu', 'il', 'elle', 'nous', 'vous', 'ils', 'elles'] as const

/** Tenses of a template: those whose Dutch is built with hebben, zijn or gaan (see docs/CONTENT-SCHEMA.md). */
export const TEMPLATE_TENSES = ['futur-proche', 'passe-recent', 'passe-compose'] as const

/** Negation words, as the conjugation engine's NEGATION_WORDS. */
export const TEMPLATE_NEGATIONS = ['pas', 'jamais', 'plus'] as const

/** A person named by a noun (ma cousine), with the gender and number the participle agrees with. */
export const TemplateNounSubjectSchema = v.strictObject({
  fr: TextSchema,
  nl: TextSchema,
  gender: GenderSchema,
  number: NumberSchema,
})

export const TemplateSchema = v.strictObject({
  id: IdSchema,
  tense: v.picklist(TEMPLATE_TENSES),
  /** Verb ids of verbs.json and ids of activities in vocab.json (faire du camping); one item per entry. */
  verbs: v.pipe(v.array(IdSchema), v.minLength(1, 'must list at least one verb')),
  subjects: v.pipe(
    v.array(v.union([v.picklist(TEMPLATE_PRONOUNS), TemplateNounSubjectSchema])),
    v.minLength(1, 'must list at least one subject'),
  ),
  negation: v.optional(v.picklist(TEMPLATE_NEGATIONS)),
  /** Vocab ids of time expressions; every sentence gets one of them. */
  time: v.optional(v.pipe(v.array(IdSchema), v.minLength(1, 'must list at least one time expression'))),
  /** French frame: `{subject} {verb}` and then the rest of the sentence. */
  fr: TextSchema,
  /** Dutch frame: `{subject} {verb}`, the rest of the sentence with `{verbEnd}` once. */
  nl: TextSchema,
  topic: IdSchema,
})

export const TemplatesSchema = v.array(TemplateSchema)

// rules.json

const questionBase = {
  id: IdSchema,
  q: MixedTextSchema,
  /** The first tip, in Dutch: points the way without the answer, since the question's own rule card would give it. */
  tip: MixedTextSchema,
  why: v.optional(MixedTextSchema),
}

export const ChoiceQuestionSchema = v.strictObject({
  ...questionBase,
  kind: v.literal('choice'),
  a: TextSchema,
  options: v.pipe(
    v.array(TextSchema),
    v.minLength(2, 'must have 2 to 4 options'),
    v.maxLength(4, 'must have 2 to 4 options'),
  ),
})

export const TrueFalseQuestionSchema = v.strictObject({
  ...questionBase,
  kind: v.literal('truefalse'),
  a: v.boolean(),
})

export const TypeQuestionSchema = v.strictObject({
  ...questionBase,
  kind: v.literal('type'),
  a: TextSchema,
  prefix: v.optional(TextSchema),
})

export const TheoryQuestionSchema = v.variant('kind', [
  ChoiceQuestionSchema,
  TrueFalseQuestionSchema,
  TypeQuestionSchema,
])

export const RuleSchema = v.strictObject({
  id: IdSchema,
  title: MixedTextSchema,
  summary: MixedTextSchema,
  examples: v.pipe(
    v.array(v.strictObject({ fr: TextSchema, nl: MixedTextSchema })),
    v.minLength(1, 'must have at least one example'),
  ),
  exceptions: v.optional(v.array(TextSchema)),
  related: v.optional(v.array(IdSchema)),
  questions: v.optional(v.array(TheoryQuestionSchema)),
  topic: v.optional(IdSchema),
  theoryOnly: v.optional(v.literal(true)),
})

export const RulesSchema = v.array(RuleSchema)

// mappings.json

/** One situation of a mapping table: the expressions that describe it and the items that fit it or clearly do not. */
export const MappingSituationSchema = v.strictObject({
  id: IdSchema,
  /** Vocab ids of `other` expressions; each is one sentence of the situation (il fait chaud, il y a du soleil). */
  vocab: v.pipe(v.array(IdSchema), v.minLength(1, 'must list at least one vocab id')),
  /** Vocab ids of nouns that fit the situation. */
  fits: v.pipe(v.array(IdSchema), v.minLength(1, 'must list at least one fitting item')),
  /** Vocab ids of nouns that clearly do not fit: the wrong options of a choice, so at least 3. */
  clashes: v.pipe(v.array(IdSchema), v.minLength(3, 'must list at least 3 items that do not fit')),
})

/** A sentence frame with one `{item}` placeholder, in French and in Dutch, and the Dutch question it answers. */
export const MappingFrameSchema = v.strictObject({
  fr: TextSchema,
  nl: TextSchema,
  question: TextSchema,
})

export const MappingSchema = v.strictObject({
  id: IdSchema,
  frame: MappingFrameSchema,
  /** The rule card a wrong item breaks. */
  rule: IdSchema,
  /** Vocab ids of nouns with `plural` that are asked in the plural (des gants). */
  plural: v.optional(v.array(IdSchema), []),
  situations: v.pipe(v.array(MappingSituationSchema), v.minLength(1, 'must list at least one situation')),
  /** Pairs of situation ids whose items can be sorted into the two of them. */
  contrasts: v.optional(v.array(v.tuple([IdSchema, IdSchema])), []),
  topic: IdSchema,
  page: PageSchema,
})

export const MappingsSchema = v.array(MappingSchema)
// texts.json

/** The layout of a reading text; every kind has the same structure (see docs/CONTENT-SCHEMA.md, texts.json). */
export const TEXT_KINDS = ['ads', 'poster', 'message', 'infographic', 'questionnaire'] as const

/** A labelled fact of a text section, such as `Prix` with `395 €`, or a question of a form with its answer. */
export const TextFieldSchema = v.strictObject({
  label: TextSchema,
  value: TextSchema,
})

/** A block of a text: one ad of a set, the info box of a poster, the paragraphs of a message. */
export const TextSectionSchema = v.pipe(
  v.strictObject({
    heading: v.optional(TextSchema),
    fields: v.optional(v.pipe(v.array(TextFieldSchema), v.minLength(1, 'must not be empty; leave it out instead'))),
    paragraphs: v.optional(v.pipe(v.array(TextSchema), v.minLength(1, 'must not be empty; leave it out instead'))),
  }),
  v.check((section) => section.fields !== undefined || section.paragraphs !== undefined, 'needs fields or paragraphs'),
)

/** The language of a question's answer and options: Dutch, or French when they are words of the text. */
const AnswerLangSchema = v.optional(v.picklist(['nl', 'fr']), 'nl')

const readingQuestionBase = {
  id: IdSchema,
  /** The question in Dutch. */
  q: MixedTextSchema,
  /** Where in the text the answer is, in Dutch; shown after answering. */
  why: MixedTextSchema,
  /** Where to look, in Dutch, without giving the answer away; the first tip. */
  tip: v.optional(MixedTextSchema),
}

export const ReadingChoiceQuestionSchema = v.strictObject({
  ...readingQuestionBase,
  kind: v.literal('choice'),
  a: TextSchema,
  options: v.pipe(
    v.array(TextSchema),
    v.minLength(3, 'must have 3 or 4 options'),
    v.maxLength(4, 'must have 3 or 4 options'),
  ),
  lang: AnswerLangSchema,
})

export const ReadingTrueFalseQuestionSchema = v.strictObject({
  ...readingQuestionBase,
  kind: v.literal('truefalse'),
  a: v.boolean(),
})

export const ReadingTypeQuestionSchema = v.strictObject({
  ...readingQuestionBase,
  kind: v.literal('type'),
  a: TextSchema,
  /** Other answers accepted as well, such as the word without its article. */
  alternatives: v.optional(v.pipe(v.array(TextSchema), v.minLength(1, 'must not be empty; leave it out instead'))),
  lang: AnswerLangSchema,
})

export const ReadingQuestionSchema = v.variant('kind', [
  ReadingChoiceQuestionSchema,
  ReadingTrueFalseQuestionSchema,
  ReadingTypeQuestionSchema,
])

export const ReadingTextSchema = v.strictObject({
  id: IdSchema,
  topic: IdSchema,
  kind: v.picklist(TEXT_KINDS),
  /** The French title. */
  title: TextSchema,
  /** A French line under the title, such as a slogan or a greeting. */
  intro: v.optional(TextSchema),
  sections: v.pipe(v.array(TextSectionSchema), v.minLength(1, 'must have at least one section')),
  questions: v.pipe(v.array(ReadingQuestionSchema), v.minLength(1, 'must have at least one question')),
})

export const TextsSchema = v.array(ReadingTextSchema)

// exercises.json

export const GENERATORS = [
  'vocab',
  'conjugation',
  'preposition',
  'template',
  'theory',
  'theory-auto',
  'mapping',
  'reading',
  'phrases',
] as const

export const INTERACTIONS = ['choice', 'truefalse', 'match', 'tiles', 'type', 'sort', 'chat', 'listen'] as const

export const ExerciseSchema = v.strictObject({
  id: IdSchema,
  title: TextSchema,
  icon: TextSchema,
  topic: v.optional(IdSchema),
  /**
   * `proefwerk`: the exercise practises the words of every topic as one pool, so the per-topic minimum of items
   * does not apply (see checkExercise). Not with `topic`.
   */
  scope: v.optional(v.literal('proefwerk')),
  generator: v.picklist(GENERATORS),
  interactions: v.pipe(v.array(v.picklist(INTERACTIONS)), v.minLength(1, 'must list at least one interaction')),
  // Each generator validates its own config: checkExercise in src/core/generators/registry.ts.
  config: v.record(v.string(), v.unknown()),
  baseXp: v.pipe(v.number(), v.integer('must be an integer'), v.minValue(1)),
})

export const ExercisesSchema = v.array(ExerciseSchema)

// Types

export type ContentIndex = v.InferOutput<typeof ContentIndexSchema>
export type ProefwerkEntry = v.InferOutput<typeof ProefwerkEntrySchema>
export type Meta = v.InferOutput<typeof MetaSchema>
export type Topic = v.InferOutput<typeof TopicSchema>
export type VocabItem = v.InferOutput<typeof VocabItemSchema>
export type Noun = v.InferOutput<typeof NounSchema>
export type Adjective = v.InferOutput<typeof AdjectiveSchema>
export type Country = v.InferOutput<typeof CountrySchema>
export type City = v.InferOutput<typeof CitySchema>
export type OtherWord = v.InferOutput<typeof OtherWordSchema>
export type Verb = v.InferOutput<typeof VerbSchema>
export type Person = (typeof PERSONS)[number]
export type Tense = (typeof TENSES)[number]
export type StemChange = (typeof STEM_CHANGES)[number]
export type PresentForms = v.InferOutput<typeof PresentFormsSchema>
export type NlVerb = v.InferOutput<typeof NlVerbSchema>
export type Template = v.InferOutput<typeof TemplateSchema>
export type TemplateNounSubject = v.InferOutput<typeof TemplateNounSubjectSchema>
export type TemplateSubject = Template['subjects'][number]
export type TemplatePronoun = (typeof TEMPLATE_PRONOUNS)[number]
export type TemplateTense = (typeof TEMPLATE_TENSES)[number]
export type Phrase = v.InferOutput<typeof PhraseSchema>
export type Slot = v.InferOutput<typeof SlotSchema>
export type Rule = v.InferOutput<typeof RuleSchema>
export type TheoryQuestion = v.InferOutput<typeof TheoryQuestionSchema>
export type Mapping = v.InferOutput<typeof MappingSchema>
export type MappingSituation = v.InferOutput<typeof MappingSituationSchema>
export type TextKind = (typeof TEXT_KINDS)[number]
export type TextField = v.InferOutput<typeof TextFieldSchema>
export type TextSection = v.InferOutput<typeof TextSectionSchema>
export type ReadingQuestion = v.InferOutput<typeof ReadingQuestionSchema>
export type ReadingText = v.InferOutput<typeof ReadingTextSchema>
export type Exercise = v.InferOutput<typeof ExerciseSchema>
export type Generator = (typeof GENERATORS)[number]
export type Interaction = (typeof INTERACTIONS)[number]

/** All content of one proefwerk, validated as a whole. Missing optional files are empty arrays. */
export interface ProefwerkContent {
  entry: ProefwerkEntry
  meta: Meta
  vocab: VocabItem[]
  verbs: Verb[]
  phrases: Phrase[]
  rules: Rule[]
  mappings: Mapping[]
  templates: Template[]
  texts: ReadingText[]
  exercises: Exercise[]
}
