// The glue between the round reducer (src/core/session) and the round screen: starting a round, the play state the
// screen keeps between answers, and the view model of the current step. Pure, so a whole round can be played in a
// Node test exactly as the screen plays it. See docs/SESSION.md, section "Round screen".
import * as v from 'valibot'
import type { Exercise, Rule } from '../core/content/schema.ts'
import { buildFeedback } from '../core/feedback/index.ts'
import type { Feedback } from '../core/feedback/index.ts'
import { ItemsPerRoundSchema } from '../core/generators/index.ts'
import type { Item, PreparedExercise, Prompt, Rng } from '../core/generators/index.ts'
import type { AnswerRecord, Day, ProefwerkProgress } from '../core/progress/index.ts'
import { answer, buildRound, currentStep, next, retype, selectSeeds } from '../core/session/index.ts'
import type { Response, Round, SingleInteraction } from '../core/session/index.ts'
import type { MatchPair } from './interactions/match.ts'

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
}

/**
 * Selects the seeds of a new round by spaced repetition and builds it. A round without steps means the selection
 * was empty: no seed of the exercise fits the topic.
 */
export function startRound(request: RoundRequest): Round {
  const { prepared, progress, today, rng, topic } = request
  const seeds = selectSeeds({
    seeds: prepared.seeds,
    progress,
    today,
    rng,
    n: roundSize(prepared.exercise),
    ...(topic === null ? {} : { filter: { topic } }),
  })
  return buildRound(prepared, seeds, progress, rng)
}

/** The last pair judged in a match step; `id` changes per judged pair, so the same wrong pair twice shakes twice. */
export interface JudgedPair extends MatchPair {
  ok: boolean
  id: number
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
  lastPair: JudgedPair | undefined
}

export function startPlay(round: Round): Play {
  return { round, stepStart: round.outcomes.length, feedback: null, selected: undefined, retypeRejected: false, lastPair: undefined }
}

/**
 * Answers the current step. Returns the progress records to store right away: one for an item's first answer.
 * Throws as `answer` does, and when a diagnosed rule has no card in `rules`.
 */
export function playAnswer(
  play: Play,
  response: Response,
  baseXp: number,
  rules: ReadonlyMap<string, Rule>,
): { play: Play; records: AnswerRecord[] } {
  const step = currentStep(play.round)
  const result = answer(play.round, response, baseXp)
  if (step.kind === 'match') {
    const leftIndex = step.items.findIndex((item) => item.key === result.outcome.itemKey)
    const ok = result.outcome.kind === 'exact'
    const lastPair = { leftIndex, right: result.outcome.given, ok, id: (play.lastPair?.id ?? 0) + 1 }
    return { play: { ...play, round: result.round, lastPair }, records: result.records }
  }
  const feedback = buildFeedback(step.item, result.outcome, rules)
  const selected = response.kind === 'option' ? response.index : undefined
  return { play: { ...play, round: result.round, feedback, selected }, records: result.records }
}

/** Retypes the correct answer in phase `retype`; a rejected text keeps the phase and marks the input. */
export function playRetype(play: Play, text: string): Play {
  const result = retype(play.round, text)
  return { ...play, round: result.round, retypeRejected: !result.accepted }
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

export type StepView =
  | {
      kind: 'single'
      prompt: Prompt
      interaction: SingleInteraction
      /** Options of a choice or true/false step; empty for a typed step. */
      options: OptionView[]
      /** Set once the step is answered, to colour the options. */
      selected: number | undefined
      correctIndex: number | undefined
      /** The correct answer for the gap of a gap prompt once the step is answered, null before. */
      filled: string | null
      answered: boolean
    }
  | {
      kind: 'match'
      left: string[]
      right: readonly string[]
      matched: MatchPair[]
      lastPair: JudgedPair | undefined
      leftLang: 'fr' | undefined
      rightLang: 'fr' | undefined
      answered: boolean
    }

/**
 * The language of an item's answer, which is also that of its options: French, unless the item is translated into
 * Dutch or is a theory question (whose options are Dutch or mixed). Undefined stands for the page's Dutch.
 */
export function answerLang(prompt: Prompt): 'fr' | undefined {
  switch (prompt.kind) {
    case 'translate':
      return prompt.from === 'nl' ? 'fr' : undefined
    case 'conjugate':
    case 'gap':
      return 'fr'
    case 'question':
      return undefined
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
      matched: step.items.flatMap((item, leftIndex) => (round.matched.has(item.key) ? [{ leftIndex, right: pairOf(item).right }] : [])),
      lastPair: play.lastPair,
      // The vocab generator pairs the Dutch word on the left with the French word on the right.
      leftLang: undefined,
      rightLang: 'fr',
      answered,
    }
  }
  const options = step.options ?? []
  const lang = step.interaction === 'truefalse' ? undefined : answerLang(step.item.prompt)
  return {
    kind: 'single',
    prompt: step.item.prompt,
    interaction: step.interaction,
    options: options.map((option) => (lang === undefined ? { text: option.text } : { text: option.text, lang })),
    selected: answered ? play.selected : undefined,
    correctIndex: answered && options.length > 0 ? options.findIndex((option) => option.correct) : undefined,
    filled: answered && play.feedback !== null ? play.feedback.correct : null,
    answered,
  }
}

function pairOf(item: Item): { left: string; right: string } {
  if (item.pair === undefined) throw new Error(`item "${item.key}" is in a match step but has no pair`)
  return item.pair
}

/** XP earned in the current step so far: one answer, or every pair of a match step. */
export function stepXp(play: Play): number {
  return play.round.outcomes.slice(play.stepStart).reduce((sum, outcome) => sum + outcome.xp, 0)
}

/** Pairs of the current match step that were right the first time, out of all its pairs. */
export function matchScore(play: Play): { firstTry: number; pairs: number } {
  const step = currentStep(play.round)
  if (step.kind !== 'match') throw new Error('the current step is no match step')
  const first = new Map<string, boolean>()
  for (const outcome of play.round.outcomes.slice(play.stepStart)) {
    if (!first.has(outcome.itemKey)) first.set(outcome.itemKey, outcome.kind === 'exact')
  }
  return { firstTry: [...first.values()].filter(Boolean).length, pairs: step.items.length }
}

/** Step `current` of `total` for the progress bar; `total` grows when a mistake is asked again. */
export function roundProgress(round: Round): { current: number; total: number; done: number } {
  const total = round.steps.length
  const done = round.phase === 'feedback' || round.phase === 'done' ? round.index + 1 : round.index
  return { current: Math.min(round.index + 1, total), total, done: Math.min(done, total) }
}
