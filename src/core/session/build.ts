// Builds a round from the seeds chosen for it: one item per seed, its answer mode (typing or recognising, by its
// Leitner box and the exercise's typing history), the options of recognising steps, and one match or sort step when
// enough items fit. Node-runnable. See docs/SESSION.md.
import { normalise } from '../checker/index.ts'
import { shuffle, SORT_MAX_CARDS, SORT_MIN_CARDS, sortCardKey, sortGroupsKey } from '../generators/index.ts'
import type { Interaction } from '../content/schema.ts'
import type { Item, PreparedExercise, Rng, Seed } from '../generators/index.ts'
import type { ProefwerkProgress } from '../progress/index.ts'
import { fittingInteractions, recognitionOf, typedByDraw } from './mode.ts'
import type { Option, Round, SingleInteraction, SingleStep, Step } from './types.ts'
import type { Multiplier } from './xp.ts'

/** Pairs in a match step. */
export const MATCH_PAIRS = 4

/** Distractors next to the correct answer in a generated choice. */
export const CHOICE_DISTRACTORS = 3

/** Box of an item without progress: a new item starts in box 1. */
const NEW_BOX = 1

export interface RoundSettings {
  /** "Alleen typen": every item that fits `type` is typed, and the round has no match or sort step. */
  onlyTyping: boolean
  /** The exercise's discovery bonus (discoveryMultipliers); none when left out. */
  discovery?: Multiplier
}

/**
 * Builds the round for `seeds` (already selected, in round order). Every item is built with `rng`, which also draws
 * the answer mode of items that can be typed or recognised and shuffles the options and the right sides of the
 * match step. A round has at most one match or sort step, the sort step when both can be built. The typing history is the exercise's
 * stored one. Throws when an item fits none of the exercise's interactions that a round supports, or a choice cannot
 * be built.
 */
export function buildRound(
  prepared: PreparedExercise,
  seeds: readonly Seed[],
  progress: ProefwerkProgress,
  rng: Rng,
  settings: RoundSettings = { onlyTyping: false },
): Round {
  const allowed = prepared.exercise.interactions
  const typedHistory = progress.exercises[prepared.exercise.id]?.typed ?? []
  const planned = seeds.map((seed) => {
    const item = prepared.build(seed.key, rng)
    const box = progress.items[item.key]?.box ?? NEW_BOX
    return planStep(item, allowed, box, typedHistory, settings.onlyTyping, rng)
  })

  // One step of several items per round, so the round keeps enough single steps. A sort step needs more fitting
  // items than a match step and so fits fewer rounds: when both fit, the sort step is built.
  const grouping = !settings.onlyTyping
  const sortSteps = allowed.includes('sort') && grouping ? pickSortSteps(planned) : []
  const matchSteps = allowed.includes('match') && grouping && sortSteps.length === 0 ? pickMatchSteps(planned) : []
  const grouped = matchSteps.length > 0 ? matchSteps : sortSteps
  const inGroup = new Set(grouped.map((step) => step.item.key))
  const steps: Step[] = []
  for (const step of planned) {
    if (!inGroup.has(step.item.key)) {
      steps.push(step)
      continue
    }
    // The grouped step takes the place of its first item. Every item in it was planned as choice, so a wrong pair or
    // card comes back as that choice step; without its mix, as a repeat keeps the mode it was planned with.
    if (step.item.key !== grouped[0].item.key) continue
    const items = grouped.map((m) => m.item)
    const retries = grouped.map(({ mix: _mix, ...retry }) => retry)
    if (matchSteps.length > 0) {
      const right = shuffle(matchSteps.map((m) => pairOf(m.item).right), rng)
      steps.push({ kind: 'match', items, right, retries })
    } else {
      steps.push({ kind: 'sort', items, groups: sortOf(items[0]).groups, retries })
    }
  }
  return startingRound(steps, typedHistory, settings.discovery)
}

/**
 * A round at its first step with `steps`, the typing history it starts with and its discovery bonus (none when left
 * out); `done` without steps.
 */
export function startingRound(steps: readonly Step[], typedHistory: readonly boolean[], discovery: Multiplier = 1): Round {
  return {
    steps,
    index: 0,
    phase: steps.length === 0 ? 'done' : 'ask',
    outcomes: [],
    requeued: new Set(),
    attempted: new Set(),
    typedHistory,
    hints: 0,
    spent: 0,
    streak: 0,
    discovery,
  }
}

/**
 * The step of one item. Of the interactions both the item and the exercise list: the only one if there is one;
 * with "Alleen typen", `type` whenever it fits; otherwise an item that fits `type` and a recognising interaction
 * draws a number with `rng` and is typed while that number is below the typing share of its box (mode.ts). Such a
 * step carries the draw and the recognising step's options, so the round can re-plan it.
 */
export function planStep(
  item: Item,
  allowed: readonly Interaction[],
  box: number,
  typedHistory: readonly boolean[],
  onlyTyping: boolean,
  rng: Rng,
): SingleStep {
  const fits = fittingInteractions(item, allowed)
  if (onlyTyping && fits.includes('type')) return singleStep(item, 'type', rng)
  const recognise = recognitionOf(fits)
  if (recognise === undefined) return singleStep(item, fits[0], rng)
  const draw = rng()
  const options = buildOptions(item, recognise, rng)
  const mix = { draw, box, recognise: { interaction: recognise, options } }
  return typedByDraw(draw, box, typedHistory)
    ? { kind: 'single', item, interaction: 'type', mix }
    : { kind: 'single', item, interaction: recognise, options, mix }
}

/** The first MATCH_PAIRS choice steps whose item lists match and has a pair whose sides no earlier pick shares. */
function pickMatchSteps(planned: readonly SingleStep[]): SingleStep[] {
  const picked: SingleStep[] = []
  const left = new Set<string>()
  const right = new Set<string>()
  for (const step of planned) {
    const { item, interaction } = step
    if (picked.length === MATCH_PAIRS) break
    if (interaction !== 'choice' || !item.interactions.includes('match') || item.pair === undefined) continue
    const l = normalise(item.pair.left)
    const r = normalise(item.pair.right)
    if (left.has(l) || right.has(r)) continue
    left.add(l)
    right.add(r)
    picked.push(step)
  }
  return picked.length === MATCH_PAIRS ? picked : []
}

/**
 * The sort step's items: the choice steps whose item lists sort and has a sort, grouped by their groups, each card
 * once per group (up to letter case and accents). The largest set wins, the first on a tie, with at most
 * SORT_MAX_CARDS items; none with fewer than SORT_MIN_CARDS.
 */
function pickSortSteps(planned: readonly SingleStep[]): SingleStep[] {
  const sets = new Map<string, { steps: SingleStep[]; cards: Set<string> }>()
  for (const step of planned) {
    const { item, interaction } = step
    if (interaction !== 'choice' || !item.interactions.includes('sort') || item.sort === undefined) continue
    const key = sortGroupsKey(item.sort)
    const set = sets.get(key) ?? { steps: [], cards: new Set<string>() }
    sets.set(key, set)
    const card = sortCardKey(item)
    if (set.steps.length === SORT_MAX_CARDS || set.cards.has(card)) continue
    set.cards.add(card)
    set.steps.push(step)
  }
  let best: SingleStep[] = []
  for (const { steps } of sets.values()) if (steps.length > best.length) best = steps
  return best.length >= SORT_MIN_CARDS ? best : []
}

function sortOf(item: Item): NonNullable<Item['sort']> {
  if (item.sort === undefined) throw new Error(`item "${item.key}" has no sort`)
  return item.sort
}

function pairOf(item: Item): { left: string; right: string } {
  if (item.pair === undefined) throw new Error(`item "${item.key}" has no pair`)
  return item.pair
}

function singleStep(item: Item, interaction: SingleInteraction, rng: Rng): SingleStep {
  if (interaction === 'type') return { kind: 'single', item, interaction }
  return { kind: 'single', item, interaction, options: buildOptions(item, interaction, rng) }
}

/**
 * Options of a choice or truefalse step. Fixed options (theory, gender questions) keep their content; a choice
 * shuffles them, true/false keeps the order waar / niet waar. Otherwise the correct answer and up to
 * CHOICE_DISTRACTORS distractors, most plausible first, shuffled. Throws when no option is correct, or a generated
 * choice has no distractor or a truefalse step has no fixed options.
 */
export function buildOptions(item: Item, interaction: 'choice' | 'truefalse', rng: Rng): Option[] {
  const accepted = new Set([item.check.expected, ...(item.check.alternatives ?? [])].map(normalise))
  let options: Option[]
  if (item.fixedOptions !== undefined) {
    options = item.fixedOptions.map((text) => {
      if (accepted.has(normalise(text))) return { text, correct: true }
      const distractor = item.distractors.find((d) => normalise(d.text) === normalise(text)) ?? { text, rules: [] }
      return { text, correct: false, distractor }
    })
    if (interaction === 'choice') options = shuffle(options, rng)
  } else {
    if (interaction === 'truefalse') throw new Error(`item "${item.key}" needs fixed options for true/false`)
    const distractors = item.distractors.filter((d) => !accepted.has(normalise(d.text))).slice(0, CHOICE_DISTRACTORS)
    if (distractors.length === 0) throw new Error(`item "${item.key}" has no distractor for a choice`)
    options = shuffle(
      [{ text: item.check.expected, correct: true }, ...distractors.map((distractor) => ({ text: distractor.text, correct: false, distractor }))],
      rng,
    )
  }
  if (!options.some((option) => option.correct)) {
    throw new Error(`item "${item.key}": none of the options ${options.map((o) => `"${o.text}"`).join(', ')} is correct`)
  }
  return options
}
