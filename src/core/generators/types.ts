// Types shared by the generators: what a generator module provides and the items it builds.
// Node-runnable (see src/core/content/schema.ts). See docs/EXERCISE-SYSTEM.md.
import type * as v from 'valibot'
import type { Candidate, CheckRequest } from '../checker/index.ts'
import type { Exercise, Generator, Interaction, ProefwerkContent, ReadingText, Tense } from '../content/schema.ts'
import type { DerivationStep, NegationWord, Subject } from '../engine/index.ts'
import type { TileSet } from './tiles.ts'

/** Random number in [0, 1). Generators take randomness only from the Rng they are given. */
export type Rng = () => number

/**
 * What a build must give the item besides its key. `rule`: the item practises this rule (its `rules` contain it).
 * The rule is one of the seed's `rules`. A generator whose items may practise fewer rules than their seed restricts
 * its random choices to those that practise it; one whose items always practise every rule of their seed ignores it.
 */
export interface BuildOptions {
  rule?: string
}

/**
 * Stable id of an item, used to store its progress: `vocab:echarpe:nl-fr`, `conj:se-lever:passe-compose`,
 * `prep:belgique:to`, `theory:<question id>`.
 */
export type ItemKey = string

/** One entry of an exercise's finite item pool. Building the item from it is where randomness comes in. */
export interface Seed {
  key: ItemKey
  /** Topic id, or NO_TOPIC (common.ts) for content without a topic. */
  topic: string
  /** Rule ids the item practises. */
  rules: readonly string[]
}

/**
 * What the student is asked. The UI renders it; the text is Dutch or French, never English.
 * A `gap` reads `before`, the answer, `after`: `before` ends with its own space, and the answer is followed by a
 * space unless it ends in an apostrophe (Je viens d'Italie.) or `after` starts with a full stop or comma. `nl` is
 * the whole sentence in Dutch, or the Dutch question the gap answers where the Dutch would give a choice away
 * (Het sneeuwt. Wat draag je?); `nlTyped`, when set, replaces it while the answer is typed, as it names which of
 * several fitting answers to type (Het sneeuwt. Ik draag een muts.).
 * A `translate` prompt shows `cues` (such as `taal` or `wederkerend`) and then `form` in one bracket after `text`.
 * A `reply` prompt is a French question or remark (`text`) to answer, with its Dutch meaning `nl` and the situation
 * of the conversation.
 * A `reading` prompt shows a French text and a Dutch `question` about it; `answerLang` is the language of the answer and
 * its options.
 * The Dutch `text` of a `question` prompt and the `question` of a `reading` prompt mark their French words
 * (src/core/content/mixed-text.ts).
 */
export type Prompt =
  | { kind: 'translate'; from: 'nl' | 'fr'; text: string; cues?: readonly string[]; form?: 'm' | 'f' }
  | { kind: 'conjugate'; subject: Subject; verbLabel: string; verbNl: string; tense: Tense; negation: NegationWord | null }
  | { kind: 'gap'; before: string; after: string; nl?: string; nlTyped?: string }
  | { kind: 'question'; text: string }
  | { kind: 'reply'; text: string; nl: string; situation: string }
  | { kind: 'reading'; text: ReadingPassage; question: string; answerLang: 'nl' | 'fr' }

/** The French text a reading question is about, as the prompt shows it. */
export type ReadingPassage = Pick<ReadingText, 'id' | 'kind' | 'title' | 'intro' | 'sections'>

/** A checker candidate with the derivation of the wrong answer, to explain the mistake step by step. */
export interface DiagnosedCandidate extends Candidate {
  derivation?: readonly DerivationStep[]
  /** Facts for the explanation, such as `{ person: 'tu' }` for a `person-form` mistake (see docs/CHECKER.md). */
  facts?: Readonly<Record<string, string>>
}

/** A wrong option for choice interactions. */
export interface Distractor {
  text: string
  /** Rule ids the student got wrong when choosing it; empty for a plausible but unrelated option. */
  rules: readonly string[]
  gloss?: { fr: string; nl: string }
  derivation?: readonly DerivationStep[]
  /** Facts for the explanation, as on DiagnosedCandidate. */
  facts?: Readonly<Record<string, string>>
}

/**
 * A group of a sort step: `id` is what an item's sort names, `label` what the student reads, a Dutch text with its
 * French words marked (src/core/content/mixed-text.ts).
 */
export interface SortGroup {
  id: string
  label: string
}

/**
 * How an item is asked in a sort step: its card goes into one of `groups`. Every item of one kind (such as the
 * auxiliary of a verb) carries the same groups in the same order, so a step only joins items whose groups are equal.
 */
export interface ItemSort {
  /** The text on the card. */
  card: string
  /** The id of the group the card belongs in. */
  group: string
  /** Every group of the kind, 2 to 4, in the order they are shown. */
  groups: readonly SortGroup[]
  /** The rules broken by putting the card into another group, by that group's id: one entry per other group. */
  wrong: Readonly<Record<string, readonly string[]>>
}

/** One question of a round, ready for any interaction it fits. */
export interface Item {
  key: ItemKey
  topic: string
  exerciseId: string
  prompt: Prompt
  /** Request for the checker for typed answers. */
  check: CheckRequest<DiagnosedCandidate>
  /**
   * Fixed French text shown in front of the input of a typed answer, such as the subject je: the student types only
   * the rest. The answers in `check` are whole answers that start with it; typedAnswer joins prefix and typed text.
   */
  answerPrefix?: string
  /**
   * Bare words of a noun answer, without its article; never an accepted answer or a candidate. A typed answer
   * equal to one of them, up to accents and letter case, is an `article` outcome (checkItemAnswer).
   */
  withoutArticle?: readonly string[]
  /**
   * The Dutch of a noun or country answer when the prompt shows it without an article (België, handschoenen), its
   * first meaning: the explanation of a missing or wrong article quotes it.
   */
  nlBare?: string
  /** How the correct answer is derived. */
  derivation: readonly DerivationStep[]
  rules: readonly string[]
  /** Most plausible first. */
  distractors: readonly Distractor[]
  /** Options that replace generated ones in a choice, such as vrouwelijk / mannelijk / meervoud. */
  fixedOptions?: readonly string[]
  /** The two sides for a match interaction. */
  pair?: { left: string; right: string }
  /** The card and its group for a sort interaction. */
  sort?: ItemSort
  /** The word tiles of the expected answer for a tiles interaction; set exactly when `interactions` lists tiles. */
  tiles?: TileSet
  /**
   * Dutch first tip that replaces the rule cards: where to look in a reading text, or a neutral hint for a theory
   * question, whose own rule card would give the answer away. French words marked (src/core/content/mixed-text.ts).
   */
  tip?: string
  /** Dutch explanation shown after the answer, French words marked. */
  why?: string
  /** The correct French text, for speech; empty when there is nothing to speak, as for theory questions. */
  french: string
  /** Interactions this item fits. */
  interactions: readonly Interaction[]
}

/** A problem in an exercise, with a JSON path relative to the exercise. */
export interface ExerciseIssue {
  path: (string | number)[]
  message: string
}

/**
 * A generator implementation with its config type C. Register it through defineGenerator, which hides C so
 * generators with different configs fit in one registry.
 */
export interface GeneratorModule<C> {
  name: Generator
  /** Validates `config` of an exercise and fills in defaults. A strict object, so misspelt fields are reported. */
  configSchema: v.GenericSchema<unknown, C>
  /** Interactions the generator can produce items for. */
  interactions: readonly Interaction[]
  /** The finite item pool of the exercise. No randomness. */
  seeds(content: ProefwerkContent, exercise: Exercise, config: C): Seed[]
  /**
   * Builds the item for a seed key. Throws for an unknown key, and when `options.rule` is given and the seed cannot
   * practise it.
   */
  build(content: ProefwerkContent, exercise: Exercise, config: C, key: ItemKey, rng: Rng, options?: BuildOptions): Item
  /** Checks of the config against the content that the schema cannot express, such as ids that must exist. */
  check?(content: ProefwerkContent, config: C): ExerciseIssue[]
  /** Rule ids this exercise can diagnose; each needs a rule card in rules.json. */
  diagnosableRules?(content: ProefwerkContent, exercise: Exercise, config: C): readonly string[]
}

/** A generator applied to one exercise with its parsed config. */
export interface BoundGenerator {
  seeds(): Seed[]
  /** The module's build; throws when the item does not practise `options.rule`. */
  build(key: ItemKey, rng: Rng, options?: BuildOptions): Item
  check(): ExerciseIssue[]
  diagnosableRules(): readonly string[]
}

/** A registered generator; its config type is hidden behind `bind`. */
export interface RegisteredGenerator {
  readonly name: Generator
  readonly interactions: readonly Interaction[]
  /** Parses the exercise's config. Config issues have paths starting with `config`. */
  bind(
    content: ProefwerkContent,
    exercise: Exercise,
  ): { ok: true; generator: BoundGenerator } | { ok: false; issues: ExerciseIssue[] }
}

/** Generators by name. A missing name is a generator that is not implemented. */
export type GeneratorRegistry = Readonly<Partial<Record<Generator, RegisteredGenerator>>>

/** An exercise ready to build items. */
export interface PreparedExercise {
  exercise: Exercise
  seeds: readonly Seed[]
  /** Builds the item of a seed; with `options.rule`, one that practises the rule (see BuildOptions). */
  build(key: ItemKey, rng: Rng, options?: BuildOptions): Item
}
