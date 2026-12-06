// Rule ids of the article engine (le / la / l' / les, un / une / des before nouns and countries). Rule ids are one
// namespace shared by all engines, see preposition-rules.ts. The gender and number of a country are explained with
// the preposition engine's rules, so one rule card covers la Belgique and en Belgique.
import { PREPOSITION_RULES } from './preposition-rules.ts'

export const ARTICLE_RULES = {
  /** Definite article: le (masculine), la (feminine), les (plural). */
  definite: 'article-definite',
  /** Indefinite article: un (masculine), une (feminine), des (plural). */
  indefinite: 'article-indefinite',
  /** The gender of the noun is stored in vocab.json (la écharpe, le chapeau): it has to be learnt with the word. */
  nounGender: 'noun-gender',
  /** Some nouns are only used in the plural (les lunettes de soleil), whatever the Dutch word. */
  nounPluralOnly: 'noun-plural-only',
  /** le and la become l' before a vowel or mute h (l'écharpe, l'hôtel), not before an aspirated h (le haricot). */
  elisionArticle: 'elision-article',
  /** A country ending in -e is feminine (la Belgique), other countries are masculine. */
  countryGenderE: PREPOSITION_RULES.countryGenderE,
  /** A country whose gender differs from the -e rule (le Mexique) keeps its own gender. */
  countryGenderExceptions: PREPOSITION_RULES.countryGenderExceptions,
  /** Some country names are plural (les Pays-Bas). */
  countryPlural: PREPOSITION_RULES.countryPlural,
} as const

export type ArticleRuleId = (typeof ARTICLE_RULES)[keyof typeof ARTICLE_RULES]

/** Every rule id the article engine uses, including the country rules it shares with the preposition engine. */
export const ARTICLE_RULE_IDS: readonly ArticleRuleId[] = Object.values(ARTICLE_RULES)

/**
 * Rules whose decision a caller can flip to get a plausible wrong article (see docs/ENGINE.md for what each flip
 * gives). `country-gender-exceptions` can only be flipped for a country that is an exception.
 */
export const ARTICLE_FLIPPABLE_RULES: ReadonlySet<ArticleRuleId> = new Set<ArticleRuleId>([
  ARTICLE_RULES.nounGender,
  ARTICLE_RULES.nounPluralOnly,
  ARTICLE_RULES.elisionArticle,
  ARTICLE_RULES.countryGenderE,
  ARTICLE_RULES.countryGenderExceptions,
  ARTICLE_RULES.countryPlural,
])
