// The mapping generator: a situation from a mapping table in mappings.json (the weather) and an item that fits it
// (a piece of clothing), chosen among items that clearly do not fit, sorted into two contrasting situations, or typed
// from its Dutch. Node-runnable (see src/core/content/schema.ts). See docs/CONTENT-SCHEMA.md "mapping".
import * as v from 'valibot'
import { normalise } from '../checker/index.ts'
import { IdSchema } from '../content/schema.ts'
import type { Exercise, Mapping, MappingSituation, Noun, ProefwerkContent } from '../content/schema.ts'
import { ARTICLE_RULES, articleVariants, nounArticle, pluralArticleVariant } from '../engine/index.ts'
import type { ArticleRequest, DerivationStep } from '../engine/index.ts'
import { ItemsPerRoundSchema } from './common.ts'
import { defineGenerator } from './define.ts'
import { shuffle } from './rng.ts'
import type { DiagnosedCandidate, Distractor, ExerciseIssue, Item, ItemSort, Rng, Seed } from './types.ts'

const ConfigSchema = v.strictObject({
  itemsPerRound: ItemsPerRoundSchema,
  /** The id of the table in mappings.json the exercise asks. */
  table: IdSchema,
})

type Config = v.InferOutput<typeof ConfigSchema>

const PREFIX = 'mapping:'

/** The placeholder of a frame. */
const PLACEHOLDER = '{item}'

/** Distractors an item carries at most. */
const MAX_DISTRACTORS = 6

/** A noun of the table as it is asked: with its indefinite article, in the plural where the table says so. */
interface Word {
  id: string
  fr: string
  /** The word without article, for the missing-article hint. */
  bare: string
  /** The Dutch as it stands in a sentence: een muts, handschoenen, een zonnebril. */
  nl: string
  /** Whether the Dutch has no article: a plural (handschoenen). */
  bareNl: boolean
  derivation: readonly DerivationStep[]
  /** Wrong articles with the rule each one breaks. */
  variants: readonly DiagnosedCandidate[]
}

interface Entry {
  seed: Seed
  table: Mapping
  situation: MappingSituation
  item: string
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The sentences of a situation, each capitalised and closed with a full stop: Il fait chaud. Il y a du soleil. */
function situationText(content: ProefwerkContent, situation: MappingSituation, field: 'fr' | 'nl'): string {
  return situation.vocab.map((id) => `${capitalise(vocabItem(content, id)[field])}.`).join(' ')
}

function vocabItem(content: ProefwerkContent, id: string) {
  const item = content.vocab.find((word) => word.id === id)
  if (item === undefined) throw new Error(`unknown vocab id "${id}"`)
  return item
}

function noun(content: ProefwerkContent, id: string): Noun {
  const item = vocabItem(content, id)
  if (item.pos !== 'noun') throw new Error(`"${id}" is not a noun`)
  return item
}

/**
 * A noun with its indefinite article from the article engine, in the plural when the table lists it under `plural`.
 * Its Dutch is the first meaning of `nl` with een, of `nlPlural` without article; a plural-only noun (des lunettes de
 * soleil) is one thing in Dutch, so it takes een (een zonnebril).
 */
function word(content: ProefwerkContent, table: Mapping, id: string): Word {
  const item = noun(content, id)
  const plural = table.plural.includes(id)
  const request: ArticleRequest = { item, kind: 'indefinite', ...(plural ? { number: 'pl' as const } : {}) }
  const article = nounArticle(request)
  const firstMeaning = (text: string): string => text.split(', ')[0]
  const nl = plural ? firstMeaning(item.nlPlural ?? item.nl) : `een ${firstMeaning(item.nl)}`
  const other = pluralArticleVariant(request)
  return {
    id,
    fr: article.phrase,
    bare: plural ? (item.plural ?? item.fr) : item.fr,
    nl,
    bareNl: plural,
    derivation: article.steps,
    variants: [...articleVariants(request), ...(other === null ? [] : [other])].map((variant) => ({
      text: variant.article.phrase,
      rules: [variant.rule],
      derivation: variant.article.steps,
    })),
  }
}

/** The table's rule; a plural, whose Dutch has no article, also practises that French needs one, and des for it. */
function seedRules(table: Mapping, item: string): string[] {
  return table.plural.includes(item) ? [table.rule, ARTICLE_RULES.articleRequired, ARTICLE_RULES.pluralDesLes] : [table.rule]
}

function tableOf(content: ProefwerkContent, config: Config): Mapping {
  const table = content.mappings.find((mapping) => mapping.id === config.table)
  if (table === undefined) throw new Error(`unknown mapping "${config.table}"`)
  return table
}

/** One seed per situation and fitting item, in table order. An exercise with another topic than the table has none. */
function entries(content: ProefwerkContent, exercise: Exercise, config: Config): Entry[] {
  const table = tableOf(content, config)
  if (exercise.topic !== undefined && exercise.topic !== table.topic) return []
  return table.situations.flatMap((situation) =>
    situation.fits.map((item) => ({
      seed: { key: `${PREFIX}${table.id}:${situation.id}:${item}`, topic: table.topic, rules: seedRules(table, item) },
      table,
      situation,
      item,
    })),
  )
}

/**
 * The sort of an item: when its situation is in a contrast and the item clashes with the other situation, the card
 * is the item and the groups are the two situations, in the order of the contrast.
 */
function contrastSort(content: ProefwerkContent, entry: Entry, card: string): ItemSort | undefined {
  const { table, situation, item } = entry
  const pair = table.contrasts.find((contrast) => contrast.includes(situation.id))
  if (pair === undefined) return undefined
  const otherId = pair[0] === situation.id ? pair[1] : pair[0]
  const other = table.situations.find((candidate) => candidate.id === otherId)
  if (other === undefined || !other.clashes.includes(item)) return undefined
  const groups = pair.map((id) => {
    const found = table.situations.find((candidate) => candidate.id === id)
    if (found === undefined) throw new Error(`unknown situation "${id}"`)
    return { id, label: situationText(content, found, 'fr') }
  })
  return { card, group: situation.id, groups, wrong: { [otherId]: [table.rule] } }
}

/** How choice options are told apart: two options that differ only in letter case would look alike. */
function option(text: string): string {
  return normalise(text).toLowerCase()
}

function build(content: ProefwerkContent, exercise: Exercise, config: Config, key: string, rng: Rng): Item {
  const entry = entries(content, exercise, config).find((candidate) => candidate.seed.key === key)
  if (entry === undefined) throw new Error(`unknown item key "${key}"`)
  const { table, situation, seed } = entry
  const answer = word(content, table, entry.item)
  const [frBefore, frAfter] = table.frame.fr.split(PLACEHOLDER)
  const sentenceFr = situationText(content, situation, 'fr')
  const sentenceNl = situationText(content, situation, 'nl')

  const seen = new Set([option(answer.fr)])
  const distractors: Distractor[] = []
  for (const id of shuffle(situation.clashes, rng)) {
    const wrong = word(content, table, id)
    if (seen.has(option(wrong.fr))) continue
    seen.add(option(wrong.fr))
    distractors.push({ text: wrong.fr, rules: [table.rule], gloss: { fr: wrong.fr, nl: wrong.nl } })
    if (distractors.length === MAX_DISTRACTORS) break
  }
  if (distractors.length < 3) throw new Error(`item "${key}" has ${distractors.length} wrong options; a choice needs 3`)

  const candidates = answer.variants.filter((variant) => option(variant.text) !== option(answer.fr))
  const sort = contrastSort(content, entry, answer.fr)
  return {
    key,
    topic: seed.topic,
    exerciseId: exercise.id,
    prompt: {
      kind: 'gap',
      before: `${sentenceFr} ${frBefore}`,
      after: frAfter,
      nl: `${sentenceNl} ${table.frame.question}`,
      nlTyped: `${sentenceNl} ${table.frame.nl.replace(PLACEHOLDER, answer.nl)}`,
    },
    check: { expected: answer.fr, ...(candidates.length === 0 ? {} : { candidates }) },
    withoutArticle: [answer.bare],
    ...(answer.bareNl ? { nlBare: answer.nl } : {}),
    derivation: answer.derivation,
    rules: seed.rules,
    distractors,
    ...(sort === undefined ? {} : { sort }),
    french: `${sentenceFr} ${frBefore}${answer.fr}${frAfter}`,
    interactions: sort === undefined ? ['choice', 'type'] : ['choice', 'sort', 'type'],
  }
}

export const mappingGenerator = defineGenerator<Config>({
  name: 'mapping',
  configSchema: ConfigSchema,
  interactions: ['choice', 'sort', 'type'],
  seeds: (content, exercise, config) => entries(content, exercise, config).map(({ seed }) => seed),
  build,
  check: (content, config): ExerciseIssue[] =>
    content.mappings.some((mapping) => mapping.id === config.table)
      ? []
      : [{ path: ['config', 'table'], message: `unknown mapping id "${config.table}"` }],
  diagnosableRules: (content, exercise, config) => {
    const table = tableOf(content, config)
    // A typed answer without its article is diagnosed as such.
    const rules = new Set([table.rule, ARTICLE_RULES.articleRequired])
    for (const { item } of entries(content, exercise, config)) {
      for (const variant of word(content, table, item).variants) for (const rule of variant.rules) rules.add(rule)
    }
    return [...rules]
  },
})
