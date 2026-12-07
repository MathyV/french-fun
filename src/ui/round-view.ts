// The glue between the round reducer (src/core/session) and the round screen: starting a round, the play state the
// screen keeps between answers, and the view model of the current step. Pure, so a whole round can be played in a
// Node test exactly as the screen plays it. See docs/SESSION.md, section "Round screen".
import * as v from 'valibot'
import type { Exercise, Rule, Topic } from '../core/content/schema.ts'
import { buildFeedback, hintExplanation } from '../core/feedback/index.ts'
import type { Feedback, HintExplanation, Verdict } from '../core/feedback/index.ts'
import { ItemsPerRoundSchema } from '../core/generators/index.ts'
import type { Item, ItemSort, PreparedExercise, Prompt, Rng, SortGroup } from '../core/generators/index.ts'
import { exerciseFamily } from '../core/progress/index.ts'
import type { AnswerRecord, Day, ProefwerkProgress, QuestCatalogue, QuestContext, RoundEnd, RoundKind } from '../core/progress/index.ts'
import {
  answer,
  buildMixRound,
  buildRound,
  buildRuleRound,
  buyHint,
  currentStep,
  isChat,
  maskedAnswer,
  next,
  removedOptions,
  retype,
  selectSeeds,
  setListening,
  summary,
} from '../core/session/index.ts'
import type { AnswerOutcome, HintLevel, Multiplier, Response, Round, SingleInteraction } from '../core/session/index.ts'
import { discoveryOf, exerciseDiscovery } from './bonus.ts'
import { matchVerdict, sortVerdict, verdictPhrase } from './feedback/messages.ts'
import type { MatchPair } from './interactions/match.ts'
import { gapFill } from './interactions/prompt-text.ts'
import type { GapFill } from './interactions/prompt-text.ts'
import type { SortPlacement } from './interactions/sort.ts'

/** Items in one round of `exercise`: its config's `itemsPerRound`, 10 when it has none. */
export function roundSize(exercise: Exercise): number {
  return v.parse(ItemsPerRoundSchema, exercise.config.itemsPerRound)
}

/** The proefwerk's rule cards by id, for buildFeedback and the round summary. */
export function rulesById(rules: readonly Rule[]): ReadonlyMap<string, Rule> {
  return new Map(rules.map((rule) => [rule.id, rule]))
}

export interface RoundRequest {
  prepared: PreparedExercise
  progress: ProefwerkProgress
  today: Day
  rng: Rng
  /** Topic the round is limited to, null for every topic of the exercise. */
  topic: string | null
  /** The "Alleen typen" setting. */
  onlyTyping: boolean
  /** A French voice can read the items and sound is on, so typed steps can be listen steps; false when left out. */
  canListen?: boolean
  /** The exercise's discovery bonus at the start of the round (discoveryMultipliers); none when left out. */
  discovery?: Multiplier
}

/**
 * Selects the seeds of a new round by spaced repetition and builds it. A round without steps means the selection
 * was empty: no seed of the exercise fits the topic.
 */
export function startRound(request: RoundRequest): Round {
  const { prepared, progress, today, rng, topic, onlyTyping, canListen, discovery } = request
  const seeds = selectSeeds({
    seeds: prepared.seeds,
    progress,
    today,
    rng,
    n: roundSize(prepared.exercise),
    ...(topic === null ? {} : { filter: { topic } }),
  })
  return buildRound(prepared, seeds, progress, rng, { onlyTyping, canListen, discovery })
}

/**
 * What a round practises: one exercise (optionally one topic of it), one rule over every exercise ("Oefen dit"), or
 * a mix of every exercise of the home's topic selection ("Mix").
 */
export type RoundSource =
  | { kind: 'exercise'; exercise: Exercise; topic: Topic | null }
  | { kind: 'rule'; rule: Rule }
  | { kind: 'mix'; topic: Topic | null }

/**
 * Starts a round of `source` over the proefwerk's prepared `exercises`: a round of an exercise with its discovery
 * bonus of `today`, a rule or mix round without one (it counts as no exercise's play). Throws for an exercise that is not
 * prepared.
 */
export function startSourceRound(
  source: RoundSource,
  exercises: readonly PreparedExercise[],
  request: Pick<RoundRequest, 'progress' | 'today' | 'rng' | 'onlyTyping' | 'canListen'>,
): Round {
  const { progress, today, rng, onlyTyping, canListen } = request
  if (source.kind === 'rule') {
    return buildRuleRound({ exercises, ruleId: source.rule.id, related: source.rule.related ?? [], progress, today, rng, settings: { onlyTyping, canListen } })
  }
  if (source.kind === 'mix') {
    return buildMixRound({ exercises, topicId: source.topic?.id ?? null, progress, today, rng, settings: { onlyTyping, canListen } })
  }
  const discovery = discoveryOf(exerciseDiscovery(exercises, progress, today), source.exercise.id)
  return startRound({ ...request, prepared: preparedOf(exercises, source.exercise.id), topic: source.topic?.id ?? null, discovery })
}

/**
 * The exercise whose play a finished round of `source` counts: none for a rule or mix round, which the student did
 * not choose an exercise for.
 */
export function playedExerciseId(source: RoundSource): string | null {
  return source.kind === 'exercise' ? source.exercise.id : null
}

/**
 * `baseXp` of the exercise the current step's item comes from: in a rule or mix round the items of one round come
 * from several exercises. Throws when the round is done or the exercise is not prepared.
 */
export function stepBaseXp(play: Play, exercises: readonly PreparedExercise[]): number {
  const step = currentStep(play.round)
  const item = step.kind === 'single' ? step.item : step.items[0]
  return preparedOf(exercises, item.exerciseId).exercise.baseXp
}

function preparedOf(exercises: readonly PreparedExercise[], exerciseId: string): PreparedExercise {
  const prepared = exercises.find((candidate) => candidate.exercise.id === exerciseId)
  if (prepared === undefined) throw new Error(`exercise "${exerciseId}" is not prepared`)
  return prepared
}

/** What the round screen keeps between answers. Never mutated: the play functions return a new one. */
export interface Play {
  round: Round
  /** Index in `round.outcomes` of the current step's first answer. */
  stepStart: number
  /** Feedback on the current single step once it is answered, null before. */
  feedback: Feedback | null
  /** The option chosen in the current choice or true/false step. */
  selected: number | undefined
  /** The last retyped answer was not accepted. */
  retypeRejected: boolean
  /** The first tip of the current step once it is bought, null before. */
  explanation: HintExplanation | null
}

export function startPlay(round: Round): Play {
  return { round, stepStart: round.outcomes.length, feedback: null, selected: undefined, retypeRejected: false, explanation: null }
}

/**
 * Buys the next tip of the current step. Returns what it costs: the caller subtracts that from the stored XP right
 * away. The first tip's explanation is built from the proefwerk's rule cards. Throws as `buyHint` does.
 */
export function playHint(play: Play, baseXp: number, rules: ReadonlyMap<string, Rule>): { play: Play; cost: number } {
  const step = currentStep(play.round)
  const bought = buyHint(play.round, baseXp)
  const explanation = bought.level === 1 && step.kind === 'single' ? hintExplanation(step.item, rules) : play.explanation
  return { play: { ...play, round: bought.round, explanation }, cost: bought.cost }
}

/**
 * Answers the current step. Returns the progress records to store right away: one per answered item. A match or
 * sort step gets no feedback model: its view shows each pair's or card's result. Throws as `answer` does, and when a
 * diagnosed rule has no card in `rules`.
 */
export function playAnswer(
  play: Play,
  response: Response,
  baseXp: number,
  rules: ReadonlyMap<string, Rule>,
): { play: Play; records: AnswerRecord[] } {
  const step = currentStep(play.round)
  const result = answer(play.round, response, baseXp)
  if (step.kind !== 'single') return { play: { ...play, round: result.round }, records: result.records }
  const feedback = buildFeedback(step.item, result.outcomes[0], rules)
  const selected = response.kind === 'option' ? response.index : undefined
  return { play: { ...play, round: result.round, feedback, selected }, records: result.records }
}

/** The response to the current match step for the pairs the student built, by left index. */
export function matchResponse(play: Play, pairs: readonly MatchPair[]): Response {
  const step = currentStep(play.round)
  if (step.kind !== 'match') throw new Error('the current step is no match step')
  return {
    kind: 'pairs',
    pairs: pairs.map(({ leftIndex, right }) => {
      const item = step.items[leftIndex]
      if (item === undefined) throw new Error(`left side ${leftIndex} does not exist in this match step`)
      return { itemKey: item.key, right }
    }),
  }
}

/** The response to the current sort step for the cards the student placed, by card index (the step's item order). */
export function sortResponse(play: Play, placements: readonly SortPlacement[]): Response {
  const step = currentStep(play.round)
  if (step.kind !== 'sort') throw new Error('the current step is no sort step')
  return {
    kind: 'groups',
    placements: placements.map(({ card, group }) => {
      const item = step.items[card]
      if (item === undefined) throw new Error(`card ${card} does not exist in this sort step`)
      return { itemKey: item.key, group }
    }),
  }
}

/** Retypes the correct answer in phase `retype`; a rejected text keeps the phase and marks the input. */
export function playRetype(play: Play, text: string): Play {
  const result = retype(play.round, text)
  return { ...play, round: result.round, retypeRejected: !result.accepted }
}

/**
 * The play once a French voice can read the items and sound is on, or no longer: the round's listen steps follow
 * (setListening). The same play when nothing changes.
 */
export function playListening(play: Play, canListen: boolean): Play {
  const round = setListening(play.round, canListen)
  return round === play.round ? play : { ...play, round }
}

/**
 * The French a step on screen reads by itself: that of a listen step waiting for its answer, null for any other
 * step. The caller reads it from the click that showed the step (a user gesture, which speech needs).
 */
export function listenText(play: Play): string | null {
  if (play.round.phase !== 'ask') return null
  const step = currentStep(play.round)
  return step.kind === 'single' && step.interaction === 'listen' ? step.item.french : null
}

/** Goes on to the next step, or to `done` after the last one. */
export function playNext(play: Play): Play {
  return startPlay(next(play.round))
}

/** A choice option as shown: French text is marked for screen readers. */
export interface OptionView {
  text: string
  lang?: 'fr'
}

/** The result of one pair of an answered match step. */
export interface PairResult {
  /** The right side the student put next to the left side. */
  given: string
  /** The right side that belongs there. */
  correct: string
  ok: boolean
}

/** The result of one card of an answered sort step. */
export interface SortResult {
  /** The id of the group the student put the card into. */
  group: string
  /** The label of the group the card belongs in, a mixed text. */
  correct: string
  ok: boolean
  /** Why the card belongs there, for a wrong card whose item explains its answer. */
  why: string | undefined
}

export type StepView =
  | {
      kind: 'single'
      prompt: Prompt
      interaction: SingleInteraction
      /** Asked in a chat with Coco (isChat): a reply's choice or tiles step. */
      chat: boolean
      /** Options of a choice or true/false step; empty otherwise. */
      options: OptionView[]
      /** The shuffled tiles of a tiles step, in French; empty otherwise. */
      tiles: readonly string[]
      /** Fixed text in front of the input of a typed step and of the retype input (Item.answerPrefix). */
      answerPrefix: string | undefined
      /** The correct French to read aloud once the step is answered (Item.french); empty for nothing to read. */
      french: string
      /** Set once the step is answered, to colour the options. */
      selected: number | undefined
      correctIndex: number | undefined
      /** What fills the gap of a gap prompt once the step is answered, null before and for other prompts. */
      filled: GapFill | null
      answered: boolean
      /** Tips bought for the step. */
      hints: HintLevel
      /** The second tip of a typed or listen step: the answer with the first half of each word's letters, null before. */
      masked: string | null
      /** Options the second tip of a choice step struck out. */
      removed: number[]
    }
  | {
      kind: 'match'
      left: string[]
      right: readonly string[]
      /** Each pair's result by left index once the step is answered, null before. */
      results: PairResult[] | null
      leftLang: 'fr' | undefined
      rightLang: 'fr' | undefined
      answered: boolean
    }
  | {
      kind: 'sort'
      /** The cards in the step's item order. */
      cards: string[]
      groups: readonly SortGroup[]
      /** Each card's result by card index once the step is answered, null before. */
      results: SortResult[] | null
      cardLang: 'fr' | undefined
      answered: boolean
    }

/**
 * The language of an item's answer, which is also that of its options: French, unless the item is translated into
 * Dutch or is a theory question (whose options are Dutch or mixed); a reading question says it itself. Undefined
 * stands for the page's Dutch.
 */
export function answerLang(prompt: Prompt): 'fr' | undefined {
  switch (prompt.kind) {
    case 'translate':
      return prompt.from === 'nl' ? 'fr' : undefined
    case 'conjugate':
    case 'gap':
    case 'reply':
      return 'fr'
    case 'question':
      return undefined
    case 'reading':
      return prompt.answerLang === 'fr' ? 'fr' : undefined
  }
}

/** The view model of the current step. Throws when the round is done. */
export function stepView(play: Play): StepView {
  const { round } = play
  const step = currentStep(round)
  const answered = round.phase !== 'ask'
  if (step.kind === 'match') {
    return {
      kind: 'match',
      left: step.items.map((item) => pairOf(item).left),
      right: step.right,
      results: answered ? pairResults(play, step.items) : null,
      // The vocab and phrases generators pair the Dutch text on the left with the French text on the right.
      leftLang: undefined,
      rightLang: 'fr',
      answered,
    }
  }
  if (step.kind === 'sort') {
    return {
      kind: 'sort',
      cards: step.items.map((item) => sortOf(item).card),
      groups: step.groups,
      results: answered ? sortResults(play, step.items) : null,
      // The cards of every sort the generators make are French: verbs, countries and nouns.
      cardLang: 'fr',
      answered,
    }
  }
  const options = step.options ?? []
  const lang = step.interaction === 'truefalse' ? undefined : answerLang(step.item.prompt)
  return {
    kind: 'single',
    prompt: step.item.prompt,
    interaction: step.interaction,
    chat: isChat(step),
    options: options.map((option) => (lang === undefined ? { text: option.text } : { text: option.text, lang })),
    tiles: step.tiles ?? [],
    answerPrefix: step.item.answerPrefix,
    french: step.item.french,
    selected: answered ? play.selected : undefined,
    correctIndex: answered && options.length > 0 ? options.findIndex((option) => option.correct) : undefined,
    filled: answered && play.feedback !== null && step.item.prompt.kind === 'gap' ? gapFill(play.feedback) : null,
    answered,
    hints: round.hints,
    masked: round.hints === 2 && (step.interaction === 'type' || step.interaction === 'listen') ? maskedAnswer(step.item) : null,
    removed: round.hints === 2 ? removedOptions(step) : [],
  }
}

function pairOf(item: Item): { left: string; right: string } {
  if (item.pair === undefined) throw new Error(`item "${item.key}" is in a match step but has no pair`)
  return item.pair
}

function sortOf(item: Item): ItemSort {
  if (item.sort === undefined) throw new Error(`item "${item.key}" is in a sort step but has no sort`)
  return item.sort
}

function stepAnswers(play: Play, items: readonly Item[]): AnswerOutcome[] {
  const answers = play.round.outcomes.slice(play.stepStart)
  return items.map((item) => {
    const outcome = answers.find((candidate) => candidate.itemKey === item.key)
    if (outcome === undefined) throw new Error(`item "${item.key}" of the step has no answer`)
    return outcome
  })
}

function sortResults(play: Play, items: readonly Item[]): SortResult[] {
  const answers = stepAnswers(play, items)
  return items.map((item, index) => {
    const sort = sortOf(item)
    const outcome = answers[index]
    const correct = sort.groups.find((group) => group.id === sort.group)
    const placed = sort.groups.find((group) => group.label === outcome.given)
    if (correct === undefined || placed === undefined) throw new Error(`the sort of item "${item.key}" does not fit its answer`)
    const ok = outcome.kind === 'exact'
    return { group: placed.id, correct: correct.label, ok, why: ok ? undefined : item.why }
  })
}

function pairResults(play: Play, items: readonly Item[]): PairResult[] {
  const answers = stepAnswers(play, items)
  return items.map((item, index) => ({ given: answers[index].given, correct: pairOf(item).right, ok: answers[index].kind === 'exact' }))
}

/**
 * The student's message in an answered chat step: what they chose or built as they gave it (the option's text, the
 * tiles joined with a capital), with the verdict; null before the step is answered or for any other step.
 */
export function chatAnswer(play: Play): { text: string; verdict: Verdict } | null {
  const step = currentStep(play.round)
  const outcome = play.round.outcomes[play.stepStart]
  if (step.kind !== 'single' || !isChat(step) || play.feedback === null || outcome === undefined) return null
  return { text: outcome.given, verdict: play.feedback.verdict }
}

/** XP earned in the current step: one answer, or every pair or card of a match or sort step. */
export function stepXp(play: Play): number {
  return play.round.outcomes.slice(play.stepStart).reduce((sum, outcome) => sum + outcome.xp, 0)
}

/** The combo factor the current step's answers earned: one for every answer of the step. */
export function stepCombo(play: Play): Multiplier {
  return play.round.outcomes[play.stepStart]?.combo ?? 1
}

/** Right pairs of the answered match step, out of all its pairs. */
export function matchScore(play: Play): { correct: number; pairs: number } {
  const step = currentStep(play.round)
  if (step.kind !== 'match') throw new Error('the current step is no match step')
  const results = pairResults(play, step.items)
  return { correct: results.filter((result) => result.ok).length, pairs: results.length }
}

/** Cards in the right group of the answered sort step, out of all its cards. */
export function sortScore(play: Play): { correct: number; cards: number } {
  const step = currentStep(play.round)
  if (step.kind !== 'sort') throw new Error('the current step is no sort step')
  const results = sortResults(play, step.items)
  return { correct: results.filter((result) => result.ok).length, cards: results.length }
}

/**
 * What the round screen's live region announces: the verdict of the answered step, the empty string while the step is
 * asked. The verdict phrase is the one the feedback panel shows (its phrase index is the step index).
 */
export function stepAnnouncement(play: Play): string {
  const { round } = play
  if (round.phase === 'ask' || round.phase === 'done') return ''
  const step = currentStep(round)
  if (step.kind === 'match') {
    const score = matchScore(play)
    return matchVerdict(score.correct, score.pairs)
  }
  if (step.kind === 'sort') {
    const score = sortScore(play)
    return sortVerdict(score.correct, score.cards)
  }
  return play.feedback === null ? '' : verdictPhrase(play.feedback.verdict, round.index)
}

/**
 * The rule cards for the wrong cards of the answered sort step: the rules each wrong card broke, in card order, each
 * once. Throws for a broken rule without a card, as buildFeedback does: content validation guarantees one.
 */
export function sortRuleCards(play: Play, rules: ReadonlyMap<string, Rule>): Rule[] {
  const step = currentStep(play.round)
  if (step.kind !== 'sort') throw new Error('the current step is no sort step')
  const ids = new Set(stepAnswers(play, step.items).flatMap((outcome) => outcome.diagnosedRules))
  return [...ids].map((id) => {
    const rule = rules.get(id)
    if (rule === undefined) throw new Error(`rule "${id}" has no rule card`)
    return rule
  })
}

/** Step `current` of `total` for the progress bar; `total` grows when a mistake is asked again. */
export function roundProgress(round: Round): { current: number; total: number; done: number } {
  const total = round.steps.length
  const done = round.phase === 'feedback' || round.phase === 'done' ? round.index + 1 : round.index
  return { current: Math.min(round.index + 1, total), total, done: Math.min(done, total) }
}

/**
 * What the store needs to know about a finished round of a proefwerk with the prepared `exercises` and the rule
 * cards `rules`.
 */
export function roundEnd(
  round: Round,
  kind: RoundKind,
  exercises: readonly Pick<PreparedExercise, 'exercise' | 'seeds'>[],
  rules: readonly Pick<Rule, 'id'>[],
): RoundEnd {
  if (round.phase !== 'done') throw new Error('the round is not done')
  const { correct, total } = summary(round)
  return {
    perfect: total > 0 && correct === total,
    kind,
    ...questCatalogue(exercises, rules),
    seeds: exercises.flatMap((prepared) => prepared.seeds),
  }
}

/**
 * What the daily quest needs to know about the proefwerk: each exercise's family and whether it can ask to type, and
 * the rule cards that some exercise's items practise, which "Mijn fouten" can offer to practise.
 */
export function questCatalogue(
  exercises: readonly Pick<PreparedExercise, 'exercise' | 'seeds'>[],
  rules: readonly Pick<Rule, 'id'>[],
): QuestCatalogue {
  const practised = new Set(exercises.flatMap((prepared) => prepared.seeds.flatMap((seed) => seed.rules)))
  return {
    exercises: exercises.map(({ exercise }) => ({
      id: exercise.id,
      family: exerciseFamily(exercise.generator),
      typed: exercise.interactions.includes('type'),
    })),
    ruleIds: rules.filter((rule) => practised.has(rule.id)).map((rule) => rule.id),
  }
}

/** The quest context of the answers to the current step: its items' exercise, which a rule round mixes. */
export function questContext(
  play: Play,
  exercises: readonly Pick<PreparedExercise, 'exercise' | 'seeds'>[],
  rules: readonly Pick<Rule, 'id'>[],
): QuestContext {
  const step = currentStep(play.round)
  const item = step.kind === 'single' ? step.item : step.items[0]
  return { exerciseId: item.exerciseId, ...questCatalogue(exercises, rules) }
}
