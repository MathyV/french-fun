// Rule ids of the preposition engine (à / en / au / aux, de / d' / du / des before countries and cities).
// Rule ids are one namespace shared by all engines: an id names a grammar rule, and rule cards in rules.json use
// the same ids. The ids are stable: progress and mistake statistics are stored per rule id.

export const PREPOSITION_RULES = {
  /** Countries take an article (la Belgique, le Portugal), cities and villages do not; this decides the preposition. */
  countryVsCity: 'prep-country-vs-city',
  /** A country ending in -e is feminine, other countries are masculine. */
  countryGenderE: 'country-gender-e',
  /** A country whose gender differs from the -e rule (le Mexique, le Cambodge) keeps its own gender. */
  countryGenderExceptions: 'country-gender-exceptions',
  /** Some country names are plural (les Pays-Bas): they take aux / des, whatever their gender. */
  countryPlural: 'country-plural',
  /** Feminine country: en (en Belgique). */
  enFeminine: 'prep-en-feminine',
  /** Masculine country starting with a vowel or mute h: en / d', like a feminine country (en Iran, d'Iran). */
  masculineVowel: 'prep-masculine-vowel',
  /** Masculine country: à + le = au (au Portugal). */
  auMasculine: 'prep-au-masculine',
  /** Plural country: à + les = aux (aux Pays-Bas). */
  auxPlural: 'prep-aux-plural',
  /** Coming from a feminine country: de, without article (de Belgique, d'Italie). */
  deFeminine: 'prep-de-feminine',
  /** Coming from a masculine country: de + le = du (du Brésil). */
  duMasculine: 'prep-du-masculine',
  /** Coming from a plural country: de + les = des (des Pays-Bas). */
  desPlural: 'prep-des-plural',
  /** City or village: à (à Paris). */
  aCity: 'prep-a-city',
  /** Coming from a city or village: de (de Paris, d'Amsterdam). */
  deCity: 'prep-de-city',
  /** de becomes d' before a vowel or mute h; the same rule as in the passé récent (je viens d'arriver). */
  elisionDe: 'elision-de',
} as const

export type PrepositionRuleId = (typeof PREPOSITION_RULES)[keyof typeof PREPOSITION_RULES]

/** Every rule id the preposition engine uses, including `elision-de`, which it shares with the conjugation engine. */
export const PREPOSITION_RULE_IDS: readonly PrepositionRuleId[] = Object.values(PREPOSITION_RULES)

/**
 * Rules whose decision a caller can flip to get a plausible wrong preposition (see docs/ENGINE.md for what each
 * flip gives). `country-gender-exceptions` can only be flipped for a country that is an exception.
 */
export const PREPOSITION_FLIPPABLE_RULES: ReadonlySet<PrepositionRuleId> = new Set<PrepositionRuleId>([
  PREPOSITION_RULES.countryVsCity,
  PREPOSITION_RULES.countryGenderE,
  PREPOSITION_RULES.countryGenderExceptions,
  PREPOSITION_RULES.countryPlural,
  PREPOSITION_RULES.masculineVowel,
  PREPOSITION_RULES.duMasculine,
  PREPOSITION_RULES.desPlural,
  PREPOSITION_RULES.elisionDe,
])
