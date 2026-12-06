// Article engine: the definite (le, la, l', les) or indefinite (un, une, des) article before a noun, and the
// definite article before a country, together with the derivation that produced it. Gender and number come from
// vocab.json. A caller can flip single rules to get the plausible wrong articles a student may write, which is how
// the answer checker diagnoses mistakes. See docs/ENGINE.md.
import type { Country, Noun, VocabItem } from '../content/schema.ts'
import { ARTICLE_FLIPPABLE_RULES, ARTICLE_RULES } from './article-rules.ts'
import type { ArticleRuleId } from './article-rules.ts'
import { countryGender, otherGender } from './country-gender.ts'
import { joinParts, step } from './derivation.ts'
import type { DerivationStep, Part } from './derivation.ts'
import { allowsElision, initialSound, startsWithArticle } from './sound.ts'
import type { Gender, GrammaticalNumber } from './subject.ts'

/** `definite`: le, la, l', les. `indefinite`: un, une, des. */
export const ARTICLE_KINDS = ['definite', 'indefinite'] as const
export type ArticleKind = (typeof ARTICLE_KINDS)[number]

/** The masculine (`fr`) or feminine (`feminine`) form of a noun that has both, such as acteur / actrice. */
export const NOUN_FORMS = ['m', 'f'] as const
export type NounForm = (typeof NOUN_FORMS)[number]

export interface ArticleRequest {
  /** A `noun` or `country` item from vocab.json; any other item throws. */
  item: VocabItem
  /** Countries take the definite article only: `indefinite` throws for a country. */
  kind: ArticleKind
  /**
   * Only for a noun with a `feminine` form: `f` gives the feminine (une actrice), `m` or no value the listed
   * masculine form. Throws for a country or a noun without `feminine`.
   */
  form?: NounForm
  /**
   * Only for a noun: `pl` gives the noun's `plural` form (des gants), `sg` or no value the listed form. `pl` throws
   * for a noun without `plural` (a plural-only noun is plural already) and together with `form: "f"`, as nouns store
   * no feminine plural; `sg` throws for a plural-only noun. Any value throws for a country.
   */
  number?: GrammaticalNumber
  /** Rules whose decision is reversed, to build a plausible wrong form. Each must occur in the derivation. */
  flip?: readonly ArticleRuleId[]
}

export interface NounArticle {
  itemId: string
  pos: 'noun' | 'country'
  kind: ArticleKind
  /** The form asked for, `null` when the request had none. */
  form: NounForm | null
  /** The number asked for, `null` when the request had none. */
  number: GrammaticalNumber | null
  /** The article alone: `le`, `la`, `l'`, `les`, `un`, `une`, `des`. */
  text: string
  /** The article with the word: `l'écharpe`, `une actrice`, `les Pays-Bas`. */
  phrase: string
  /** The article and the word, roles `article` and `noun` (a noun) or `place` (a country). */
  parts: readonly Part[]
  /** The rule applications that produced the article, in order. */
  steps: readonly DerivationStep<ArticleRuleId>[]
  /** Other articles that are also correct; every word modelled has one correct article, so this is empty. */
  alternatives: readonly string[]
  /** The rules flipped on request; empty for the correct answer. */
  flipped: readonly ArticleRuleId[]
}

export interface NounArticleVariant {
  /** The flipped rule, or `plural-des-les` for the other plural article (pluralArticleVariant). */
  rule: ArticleRuleId
  /** The article with only this rule's decision reversed. */
  article: NounArticle
}

const R = ARTICLE_RULES

const DEFINITE: Readonly<Record<Gender | 'pl', string>> = { m: 'le', f: 'la', pl: 'les' }
const INDEFINITE: Readonly<Record<Gender | 'pl', string>> = { m: 'un', f: 'une', pl: 'des' }

/** The article before a noun or country. Throws on invalid input instead of guessing. */
export function nounArticle(request: ArticleRequest): NounArticle {
  return build(request)
}

/**
 * For every flippable rule in the derivation of the correct answer, the answer with that one rule reversed.
 * Variants equal to the correct answer are left out (the gender of an elided l'écharpe cannot be seen). When
 * several rules give the same wrong article, only the rule whose step comes last in the derivation is kept, as in
 * the preposition engine. Variants are in derivation order.
 */
export function articleVariants(request: ArticleRequest): NounArticleVariant[] {
  if (request.flip !== undefined && request.flip.length > 0) {
    throw new Error('articleVariants starts from the correct answer; pass a request without flip')
  }
  const correct = build(request)
  const rules = [...new Set(correct.steps.filter(canFlip).map((s) => s.rule))]
  const variants: NounArticleVariant[] = []
  for (const rule of rules) {
    const article = build({ ...request, flip: [rule] })
    if (article.text !== correct.text && !correct.alternatives.includes(article.text)) {
      variants.push({ rule, article })
    }
  }
  return variants.filter((variant, i) => !variants.slice(i + 1).some((later) => later.article.text === variant.article.text))
}

/**
 * For a plural noun (a plural-only noun or a request with `number: "pl"`), the phrase with the other plural article
 * under `plural-des-les`: les gants for des gants, des vacances for les vacances. `null` for a singular or a country.
 * Which article is right depends on the Dutch, which the caller knows: des where Dutch has no article, les for de.
 */
export function pluralArticleVariant(request: ArticleRequest): NounArticleVariant | null {
  if (request.flip !== undefined && request.flip.length > 0) {
    throw new Error('pluralArticleVariant starts from the correct answer; pass a request without flip')
  }
  const correct = build(request)
  if (correct.pos !== 'noun' || (correct.text !== 'les' && correct.text !== 'des')) return null
  const article = build({ ...request, kind: correct.kind === 'definite' ? 'indefinite' : 'definite' })
  return { rule: R.pluralDesLes, article }
}

/** Whether the step's rule can be flipped in this derivation: an exception step only when the country is one. */
function canFlip(s: DerivationStep<ArticleRuleId>): boolean {
  if (!ARTICLE_FLIPPABLE_RULES.has(s.rule)) return false
  return s.rule !== R.countryGenderExceptions || s.applied
}

function build(request: ArticleRequest): NounArticle {
  const { kind } = request
  if (!(ARTICLE_KINDS as readonly string[]).includes(kind)) {
    throw new Error(`unknown article kind "${String(kind)}"; expected one of ${ARTICLE_KINDS.join(', ')}`)
  }
  const item = checkItem(request.item)
  const form = request.form ?? null
  const requested = request.number ?? null
  const word = wordFor(item, form, requested, kind)
  if (startsWithArticle(word)) {
    throw new Error(`"${item.id}" (${word}) starts with an article, which the article engine derives itself`)
  }
  // Decided before any rule, so a word in y- fails whatever the request.
  const sound = initialSound(word, item.aspiratedH === true)
  const flip: ReadonlySet<ArticleRuleId> = new Set(request.flip ?? [])
  for (const rule of flip) {
    if (!ARTICLE_FLIPPABLE_RULES.has(rule)) throw new Error(`rule "${rule}" cannot be flipped`)
  }

  const steps: DerivationStep<ArticleRuleId>[] = []
  const wordRole = item.pos === 'noun' ? 'noun' : 'place'
  const number = requested === 'pl' ? 'pl' : numberOf(item, word, flip, steps)
  let gender: Gender | null = null
  if (number === 'sg') {
    if (item.pos === 'noun') {
      const stored: Gender = form === 'f' ? 'f' : item.gender
      const flipped = flip.has(R.nounGender)
      gender = flipped ? otherGender(stored) : stored
      steps.push(step(R.nounGender, 'noun', word, gender, !flipped, 'vocab-data', flipped, form === null ? { gender: stored } : { gender: stored, form }))
    } else {
      const explained = countryGender(item, { e: flip.has(R.countryGenderE), exception: flip.has(R.countryGenderExceptions) })
      steps.push(...explained.steps)
      gender = explained.gender
    }
  }

  const key = gender ?? 'pl'
  const definite = kind === 'definite'
  let article = (definite ? DEFINITE : INDEFINITE)[key]
  const because = gender === null ? 'plural' : gender === 'f' ? 'feminine' : 'masculine'
  steps.push(step(definite ? R.definite : R.indefinite, 'article', word, article, true, because, false, { number, ...(gender === null ? {} : { gender }) }))

  if (definite && gender !== null) {
    const flipped = flip.has(R.elisionArticle)
    const applied = allowsElision(sound) !== flipped
    const full = article
    if (applied) article = "l'"
    steps.push(step(R.elisionArticle, 'article', full, article, applied, sound, flipped, { next: word }))
  }

  for (const rule of flip) {
    if (!steps.some((s) => s.rule === rule && s.flipped)) {
      throw new Error(`rule "${rule}" does not occur in the derivation of ${item.id} (${kind})`)
    }
  }

  const parts: Part[] = [
    { role: 'article', text: article },
    { role: wordRole, text: word },
  ]
  return {
    itemId: item.id,
    pos: item.pos,
    kind,
    form,
    number: requested,
    text: article,
    phrase: joinParts(parts),
    parts,
    steps,
    alternatives: [],
    flipped: [...flip],
  }
}

/** The number after the flips; a plural noun or country gets the step that explains it. */
function numberOf(item: Noun | Country, word: string, flip: ReadonlySet<ArticleRuleId>, steps: DerivationStep<ArticleRuleId>[]): GrammaticalNumber {
  if (item.number !== 'pl') return 'sg'
  const rule = item.pos === 'noun' ? R.nounPluralOnly : R.countryPlural
  const flipped = flip.has(rule)
  steps.push(step(rule, item.pos === 'noun' ? 'noun' : 'place', word, flipped ? 'sg' : 'pl', !flipped, 'vocab-data', flipped, { number: 'pl' }))
  return flipped ? 'sg' : 'pl'
}

/** The word the article stands before: the noun's listed, feminine or plural form, or the country name. */
function wordFor(item: Noun | Country, form: NounForm | null, number: GrammaticalNumber | null, kind: ArticleKind): string {
  if (form !== null && !(NOUN_FORMS as readonly string[]).includes(form)) {
    throw new Error(`unknown form "${String(form)}"; expected one of ${NOUN_FORMS.join(', ')}`)
  }
  if (number !== null && number !== 'sg' && number !== 'pl') {
    throw new Error(`unknown number "${String(number)}"; expected sg or pl`)
  }
  if (item.pos === 'country') {
    if (kind === 'indefinite') throw new Error(`country "${item.id}" takes the definite article only`)
    if (form !== null) throw new Error(`country "${item.id}" has no masculine or feminine form; pass no form`)
    if (number !== null) throw new Error(`country "${item.id}" has its number in vocab.json; pass no number`)
    return item.fr
  }
  if (number === 'sg' && item.number === 'pl') {
    throw new Error(`noun "${item.id}" is only used in the plural, so number "sg" does not apply; pass no number`)
  }
  if (number === 'pl') {
    if (item.plural === undefined) {
      throw new Error(`noun "${item.id}" has no plural form, so number "pl" does not apply; pass no number`)
    }
    if (form === 'f') throw new Error(`noun "${item.id}" has no feminine plural form; pass form "m" or no form with number "pl"`)
    return item.plural
  }
  if (form === null) return item.fr
  if (item.feminine === undefined) {
    throw new Error(`noun "${item.id}" has no feminine form, so form "${form}" does not apply; pass no form`)
  }
  return form === 'f' ? item.feminine : item.fr
}

/** Accepts noun and country items only, with the fields the engine needs; throws otherwise. */
function checkItem(item: VocabItem): Noun | Country {
  if (item.pos !== 'noun' && item.pos !== 'country') {
    throw new Error(`vocab item "${item.id}" is a ${item.pos}, not a noun or country`)
  }
  if (item.gender !== 'm' && item.gender !== 'f') {
    throw new Error(`${item.pos} "${item.id}" needs gender "m" or "f", got "${String(item.gender)}"`)
  }
  if (item.number !== 'sg' && item.number !== 'pl') {
    throw new Error(`${item.pos} "${item.id}" needs number "sg" or "pl", got "${String(item.number)}"`)
  }
  return item
}
