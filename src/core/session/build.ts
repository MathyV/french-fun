// Builds a round from the seeds chosen for it: one item per seed, the interaction per item by its Leitner box,
// the options of choice steps, and one match step when enough items fit. Node-runnable. See docs/SESSION.md.
import { normalise } from '../checker/index.ts'
import { shuffle } from '../generators/index.ts'
import type { Interaction } from '../content/schema.ts'
import type { Item, PreparedExercise, Rng, Seed } from '../generators/index.ts'
import type { ProefwerkProgress } from '../progress/index.ts'
import type { Option, Round, SingleInteraction, SingleStep, Step } from './types.ts'

/** Pairs in a match step. */
export const MATCH_PAIRS = 4

/** Distractors next to the correct answer in a generated choice. */
export const CHOICE_DISTRACTORS = 3

/** Highest Leitner box at which an item is still recognised (choice) rather than recalled (type). */
const RECOGNISE_MAX_BOX = 2

/** Box of an item without progress: a new item starts in box 1. */
const NEW_BOX = 1

const RECOGNISE_ORDER: readonly SingleInteraction[] = ['choice', 'truefalse', 'type']
const RECALL_ORDER: readonly SingleInteraction[] = ['type', 'choice', 'truefalse']

/**
 * Builds the round for `seeds` (already selected, in round order). Every item is built with `rng`, which also
 * shuffles the options and the right sides of the match step. Throws when an item fits none of the exercise's
 * interactions that a round supports, or a choice cannot be built.
 */
export function buildRound(prepared: PreparedExercise, seeds: readonly Seed[], progress: ProefwerkProgress, rng: Rng): Round {
  const allowed = prepared.exercise.interactions
  const planned = seeds.map((seed) => {
    const item = prepared.build(seed.key, rng)
    const box = progress.items[item.key]?.box ?? NEW_BOX
    return { item, interaction: chooseInteraction(item, allowed, box) }
  })

  const matchItems = allowed.includes('match') ? pickMatchItems(planned) : []
  const inMatch = new Set(matchItems.map((item) => item.key))
  const steps: Step[] = []
  for (const { item, interaction } of planned) {
    if (inMatch.has(item.key)) {
      // The match step takes the place of its first item. Every match item was planned as choice, so a wrong
      // pair comes back as that choice step.
      if (item.key === matchItems[0].key) {
        const right = shuffle(matchItems.map((m) => pairOf(m).right), rng)
        const retries = matchItems.map((m) => singleStep(m, 'choice', rng))
        steps.push({ kind: 'match', items: matchItems, right, retries })
      }
      continue
    }
    steps.push(singleStep(item, interaction, rng))
  }
  return {
    steps,
    index: 0,
    phase: steps.length === 0 ? 'done' : 'ask',
    outcomes: [],
    requeued: new Set(),
    attempted: new Set(),
  }
}

/**
 * The interaction for one item (decision D1): of those both the item and the exercise list, the only one if there
 * is one; otherwise choice up to box 2 and type from box 3. Theory items list only their question's kind.
 */
export function chooseInteraction(item: Item, allowed: readonly Interaction[], box: number): SingleInteraction {
  const fits = RECOGNISE_ORDER.filter((interaction) => item.interactions.includes(interaction) && allowed.includes(interaction))
  if (fits.length === 0) {
    throw new Error(
      `item "${item.key}" fits none of the interactions a round supports: item ${item.interactions.join(', ')}, ` +
        `exercise ${allowed.join(', ')}`,
    )
  }
  const order = box <= RECOGNISE_MAX_BOX ? RECOGNISE_ORDER : RECALL_ORDER
  const chosen = order.find((interaction) => fits.includes(interaction))
  if (chosen === undefined) throw new Error(`no interaction for item "${item.key}"`)
  return chosen
}

/** The first MATCH_PAIRS choice items that list match and have a pair whose sides no earlier pick shares. */
function pickMatchItems(planned: readonly { item: Item; interaction: SingleInteraction }[]): Item[] {
  const picked: Item[] = []
  const left = new Set<string>()
  const right = new Set<string>()
  for (const { item, interaction } of planned) {
    if (picked.length === MATCH_PAIRS) break
    if (interaction !== 'choice' || !item.interactions.includes('match') || item.pair === undefined) continue
    const l = normalise(item.pair.left)
    const r = normalise(item.pair.right)
    if (left.has(l) || right.has(r)) continue
    left.add(l)
    right.add(r)
    picked.push(item)
  }
  return picked.length === MATCH_PAIRS ? picked : []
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
