// Builds a round from the seeds chosen for it: one item per seed, its answer mode (typing, listening, tiles or
// recognising, by
// its Leitner box and the exercise's typing history), the options of recognising steps, the shuffled tiles, and one
// match or sort step when enough items fit. Node-runnable. See docs/SESSION.md.
import { normalise } from '../checker/index.ts'
import { shuffle, SORT_MAX_CARDS, SORT_MIN_CARDS, sortCardKey, sortGroupsKey } from '../generators/index.ts'
import type { Interaction } from '../content/schema.ts'
import type { Item, PreparedExercise, Rng, Seed } from '../generators/index.ts'
import type { ProefwerkProgress } from '../progress/index.ts'
import { fittingInteractions, mixedMode, recognitionOf } from './mode.ts'
import type { Option, Round, SingleInteraction, SingleStep, Step, StepMix } from './types.ts'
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
  /**
   * A French voice can read the items and sound is on, so typed steps can be listen steps; false when left out. The
   * round keeps it (Round.canListen), and setListening changes it while the round is played.
   */
  canListen?: boolean
}

/**
 * Builds the round for `seeds` (already selected, in round order). Every item is built with `rng`, which also draws
 * the answer mode of items that fit several modes and shuffles the options, the tiles and the right sides of the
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
    return planStep(item, allowed, box, typedHistory, settings, rng)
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
  return startingRound(steps, typedHistory, settings)
}

/**
 * A round at its first step with `steps`, the typing history it starts with, its discovery bonus (none when left
 * out) and whether it can ask listen steps (not when left out); `done` without steps.
 */
export function startingRound(
  steps: readonly Step[],
  typedHistory: readonly boolean[],
  { discovery = 1, canListen = false }: Pick<RoundSettings, 'discovery' | 'canListen'> = {},
): Round {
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
    canListen,
  }
}

/**
 * The step of one item. Of the interactions both the item and the exercise list: with "Alleen typen", `type`
 * whenever it fits, and never tiles unless nothing else fits. Of the modes typing, tiles and recognising (choice,
 * else truefalse), the only one if there is one; otherwise, or when the item can also be listened to (it fits
 * `listen` next to `type`), the item draws a number with `rng` that decides the mode by its box (mixedMode in
 * mode.ts). Such a step carries the draw, the recognising step's options and the shuffled tiles, so the round can
 * re-plan it. Throws when the item fits `listen` but not `type`, the mode a listen step falls back to.
 */
export function planStep(
  item: Item,
  allowed: readonly Interaction[],
  box: number,
  typedHistory: readonly boolean[],
  settings: RoundSettings,
  rng: Rng,
): SingleStep {
  const all = fittingInteractions(item, allowed)
  const fits = all.filter((interaction) => interaction !== 'listen')
  if (fits.length < all.length && !fits.includes('type')) {
    throw new Error(`item "${item.key}" fits listen but not type, which a listen step falls back to`)
  }
  const listen = fits.length < all.length
  const canListen = settings.canListen ?? false
  if (settings.onlyTyping && fits.includes('type')) {
    return listen ? mixedStep(item, { draw: rng(), box, type: true, listen }, typedHistory, canListen) : singleStep(item, 'type', rng)
  }
  const withoutTiles = fits.filter((interaction) => interaction !== 'tiles')
  const modes = settings.onlyTyping && withoutTiles.length > 0 ? withoutTiles : fits
  const recognise = recognitionOf(modes)
  const type = modes.includes('type')
  const tiles = modes.includes('tiles')
  if ([type, tiles, recognise !== undefined, listen].filter(Boolean).length < 2) return singleStep(item, recognise ?? modes[0], rng)
  const draw = rng()
  const mix: StepMix = {
    draw,
    box,
    type,
    listen,
    ...(recognise === undefined ? {} : { recognise: { interaction: recognise, options: buildOptions(item, recognise, rng) } }),
    ...(tiles ? { tiles: shuffleTiles(item, rng) } : {}),
  }
  return mixedStep(item, mix, typedHistory, canListen)
}

/**
 * The step a mixed item is asked as for the typing history and whether the round can listen: typed, listened to,
 * built from tiles or recognised.
 */
export function mixedStep(item: Item, mix: StepMix, typedHistory: readonly boolean[], canListen: boolean): SingleStep {
  const mode = mixedMode(mix.draw, mix.box, typedHistory, {
    type: mix.type,
    tiles: mix.tiles !== undefined,
    recognise: mix.recognise !== undefined,
    listen: mix.listen && canListen,
  })
  if (mode === 'tiles' && mix.tiles !== undefined) return { kind: 'single', item, interaction: 'tiles', tiles: mix.tiles, mix }
  if (mode === 'recognise' && mix.recognise !== undefined) {
    return { kind: 'single', item, interaction: mix.recognise.interaction, options: mix.recognise.options, mix }
  }
  return { kind: 'single', item, interaction: mode === 'listen' ? 'listen' : 'type', mix }
}

/** Shuffles of the tiles tried at most, so the answer's words do not lie in order. */
const TILE_SHUFFLES = 10

/**
 * The item's tiles, the answer's words and the wrong tiles, shuffled with `rng`, shuffled again (up to TILE_SHUFFLES
 * times) while the answer's words read in order. Throws when the item has no tiles.
 */
export function shuffleTiles(item: Item, rng: Rng): string[] {
  if (item.tiles === undefined) throw new Error(`item "${item.key}" has no tiles`)
  const all = [...item.tiles.answer, ...item.tiles.distractors]
  let tiles = shuffle(all, rng)
  for (let tries = 1; tries < TILE_SHUFFLES && inOrder(tiles, item.tiles.answer); tries++) tiles = shuffle(all, rng)
  return tiles
}

/** Whether `answer` is a subsequence of `tiles`. */
function inOrder(tiles: readonly string[], answer: readonly string[]): boolean {
  let at = 0
  for (const tile of tiles) if (tile === answer[at]) at++
  return at === answer.length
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
  if (interaction === 'type' || interaction === 'listen') return { kind: 'single', item, interaction }
  if (interaction === 'tiles') return { kind: 'single', item, interaction, tiles: shuffleTiles(item, rng) }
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
