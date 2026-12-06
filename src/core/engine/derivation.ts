// Types shared by the engine modules: the structured parts of an answer and the derivation steps behind it.
import type { EngineRuleId } from './engine-rules.ts'

/**
 * Role of a word in the answer.
 * `verb` is the conjugated verb in the présent, `auxiliary` the avoir/être form of the passé composé,
 * `helper` the aller/venir form of the futur proche or passé récent.
 * The preposition engine uses `preposition` and `place` (the country or city name), the article engine `article`
 * and `noun` or `place`.
 */
export type PartRole =
  | 'subject'
  | 'ne'
  | 'reflexive'
  | 'verb'
  | 'auxiliary'
  | 'helper'
  | 'negation'
  | 'de'
  | 'infinitive'
  | 'participle'
  | 'directObject'
  | 'preposition'
  | 'place'
  | 'article'
  | 'noun'

/** One word of the answer. An elided word ends in an apostrophe (j', m', n') and joins the next word without a space. */
export interface Part {
  role: PartRole
  text: string
}

/** Machine-readable reason for the choice a step made. */
export type StepReason =
  /** The subject pronoun decided it (person, agreement with the subject's gender and number). */
  | 'subject'
  /** The regular conjugation group of the verb. */
  | 'group'
  /** A fact from verbs.json: irregular form, participle, auxiliary of a non-pronominal verb. */
  | 'verb-data'
  /** Stem change applies: je, tu, il, ils (unstressed ending). */
  | 'boot-person'
  /** Stem change does not apply: nous, vous. */
  | 'nous-vous'
  /** The ending starts with o (nous -ons), so g/c needs ge/ç. */
  | 'before-o'
  /** The verb is pronominal. */
  | 'pronominal'
  /** The structure of the tense (compound tense, place of the negation). */
  | 'tense'
  /** No agreement because the auxiliary is avoir. */
  | 'avoir'
  /** No agreement because a direct object follows the pronominal verb. */
  | 'direct-object'
  /** Elision: the next word starts with a vowel. */
  | 'vowel'
  /** Elision: the next word starts with a mute h. */
  | 'mute-h'
  /** No elision: the next word starts with an aspirated h. */
  | 'aspirated-h'
  /** No elision: the next word starts with a consonant. */
  | 'consonant'
  /** A fact from vocab.json: country or city, stored gender and number of a country or noun. */
  | 'vocab-data'
  /** The country name ends in -e. */
  | 'ending-e'
  /** The country name does not end in -e. */
  | 'other-ending'
  /** The country or noun is feminine singular. */
  | 'feminine'
  /** The country or noun is masculine singular. */
  | 'masculine'
  /** The country or noun is plural. */
  | 'plural'
  /** The place is a city or village. */
  | 'city'

/** One rule application in a derivation. `Rule` narrows the rule ids to those of one engine. */
export interface DerivationStep<Rule extends EngineRuleId = EngineRuleId> {
  rule: Rule
  /** The part of the answer the rule produced or changed. */
  part: PartRole
  /** What the rule looked at, e.g. the stem `lev`, the infinitive `amuser`, the pronoun `me`. */
  input: string
  /** What the rule produced, e.g. `lèv`, `m'`, `suis`. Empty when the part is left out. */
  output: string
  /** Whether the rule's change was made in this result (after flips). Fact-only rules are always applied. */
  applied: boolean
  because: StepReason
  /** The caller asked to flip this rule's decision. */
  flipped: boolean
  /** Extra facts for explanations, e.g. `{ next: "amuse" }` or `{ gender: "f", number: "sg", ending: "e" }`. */
  facts: Readonly<Record<string, string>>
}

/** Joins parts into the answer text: a space between words, none after an elided word. */
export function joinParts(parts: readonly Part[]): string {
  let text = ''
  parts.forEach((part, i) => {
    text += part.text
    if (i < parts.length - 1 && !part.text.endsWith("'")) text += ' '
  })
  return text
}

/** Builds a derivation step; arguments follow the field order of DerivationStep. */
export function step<Rule extends EngineRuleId>(
  rule: Rule,
  part: PartRole,
  input: string,
  output: string,
  applied: boolean,
  because: StepReason,
  flipped: boolean,
  facts: Readonly<Record<string, string>> = {},
): DerivationStep<Rule> {
  return { rule, part, input, output, applied, because, flipped, facts }
}
