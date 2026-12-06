// Tips bought with XP: what a tip costs, how much a hinted answer can still earn, which tips a step offers and what
// the second tip reveals. Pure functions on the round. Node-runnable. See docs/SESSION.md, section "Tips".
import { INTERACTION_XP, normalise } from '../checker/index.ts'
import type { ScoredInteraction } from '../checker/index.ts'
import type { Item } from '../generators/index.ts'
import type { HintLevel, Round, SingleStep, Step } from './types.ts'

/** Share of its XP an answer still earns after 0, 1 or 2 tips. */
export const HINT_XP_FACTOR: Readonly<Record<HintLevel, number>> = { 0: 1, 1: 0.5, 2: 0 }

/** XP of a correct answer without tips to a step with this interaction: what both tips together cost. */
export function fullXp(baseXp: number, interaction: ScoredInteraction): number {
  return Math.round(baseXp * INTERACTION_XP[interaction])
}

/**
 * Cost of tip `level` (1 or 2): the first costs half the step's full XP, rounded as XP is rounded; the second the
 * rest, so both together cost exactly what a correct answer without tips would earn.
 */
export function hintCost(baseXp: number, interaction: ScoredInteraction, level: 1 | 2): number {
  const full = fullXp(baseXp, interaction)
  const first = Math.round(full * 0.5)
  return level === 1 ? first : full - first
}

/** The part of the expected answer the student types: without the item's answer prefix. */
export function answerRest(item: Item): string {
  const expected = item.check.expected
  const prefix = item.answerPrefix
  if (prefix === undefined || !expected.startsWith(prefix)) return expected
  return expected.slice(prefix.length).trimStart()
}

const segmenter = new Intl.Segmenter('fr', { granularity: 'grapheme' })
const LETTER = /\p{L}/u

/**
 * The second tip of a typed or listen step: every word of the answer (without its prefix) with its first half of letters
 * shown, rounded down but at least one, and each further letter replaced by `_`. Apostrophes, hyphens and other
 * characters that are no letters stay visible: `je me lève` becomes `j_ m_ lè__`, `d'Italie` becomes `d'It____`.
 */
export function maskedAnswer(item: Item): string {
  return answerRest(item)
    .split(/(\s+)/u)
    .map((word) => {
      if (/^\s*$/u.test(word)) return word
      const characters = Array.from(segmenter.segment(word), (segment) => segment.segment)
      const letters = characters.filter((character) => LETTER.test(character)).length
      let shown = Math.max(1, Math.floor(letters / 2))
      return characters
        .map((character) => {
          if (!LETTER.test(character)) return character
          if (shown > 0) {
            shown--
            return character
          }
          return '_'
        })
        .join('')
    })
    .join('')
}

/**
 * Indices of the wrong options the second tip of a choice step strikes out: half of the wrong options, rounded up,
 * but always leaving one wrong option, so a step with one wrong option has no second tip. The least plausible go
 * first: options whose distractor comes later in `item.distractors`, options without a distractor (fixed options)
 * before those, and among equals the later option. Sorted by index.
 */
export function removedOptions(step: SingleStep): number[] {
  if (step.interaction !== 'choice') return []
  const options = step.options ?? []
  const wrong = options.flatMap((option, index) => (option.correct ? [] : [index]))
  const count = Math.min(Math.ceil(wrong.length / 2), wrong.length - 1)
  if (count <= 0) return []
  const rank = (index: number): number => {
    const text = normalise(options[index].text)
    const position = step.item.distractors.findIndex((distractor) => normalise(distractor.text) === text)
    return position === -1 ? Number.POSITIVE_INFINITY : position
  }
  const order = [...wrong].sort((a, b) => rank(b) - rank(a) || b - a)
  return order.slice(0, count).sort((a, b) => a - b)
}

/**
 * The number of tips a step offers: none for a match or sort step, one for true/false and tiles, two when the second
 * shows something.
 */
export function hintLevels(step: Step): 0 | 1 | 2 {
  if (step.kind !== 'single') return 0
  switch (step.interaction) {
    case 'truefalse':
    case 'tiles':
      return 1
    case 'choice':
      return removedOptions(step).length > 0 ? 2 : 1
    case 'type':
    case 'listen':
      return maskedAnswer(step.item).includes('_') ? 2 : 1
  }
}

/** The next tip the current step offers in phase `ask`, with its cost; null when there is none. */
export interface HintOffer {
  level: 1 | 2
  cost: number
  /** False when the student's total XP is below the cost: the tip cannot be bought. */
  affordable: boolean
}

export function hintOffer(round: Round, baseXp: number, totalXp: number): HintOffer | null {
  if (round.phase !== 'ask') return null
  const step = round.steps[round.index]
  if (step === undefined || step.kind !== 'single') return null
  if (round.hints >= hintLevels(step)) return null
  const level = round.hints === 0 ? 1 : 2
  const cost = hintCost(baseXp, step.interaction, level)
  return { level, cost, affordable: totalXp >= cost }
}

/**
 * Buys the next tip of the current step: the round records it, and the caller subtracts `cost` from the stored
 * XP. Throws outside `ask`, on a match or sort step and when the step offers no further tip. Whether the student can pay is
 * the caller's check (hintOffer).
 */
export function buyHint(round: Round, baseXp: number): { round: Round; level: 1 | 2; cost: number } {
  if (round.phase !== 'ask') throw new Error(`cannot buy a tip in phase "${round.phase}"`)
  const step = round.steps[round.index]
  if (step === undefined) throw new Error('the round is done')
  if (step.kind !== 'single') throw new Error(`a ${step.kind} step has no tips`)
  if (round.hints >= hintLevels(step)) throw new Error(`step ${round.index} offers no further tip`)
  const level = round.hints === 0 ? 1 : 2
  const cost = hintCost(baseXp, step.interaction, level)
  return { round: { ...round, hints: level, spent: round.spent + cost }, level, cost }
}
