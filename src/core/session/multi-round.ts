// Rounds whose items come from several exercises of one proefwerk: the rule round ("Oefen dit") and the mix round
// ("Mix" on the proefwerk home). Pure and deterministic for a given rng and day. Node-runnable. See docs/SESSION.md,
// "Rounds over several exercises".
import { MIN_SEEDS, shuffle } from '../generators/index.ts'
import type { Item, PreparedExercise, Rng, Seed } from '../generators/index.ts'
import { isDue } from '../progress/index.ts'
import type { Day, ProefwerkProgress } from '../progress/index.ts'
import { planStep, startingRound } from './build.ts'
import type { RoundSettings } from './build.ts'
import { selectSeeds } from './select.ts'
import type { Round } from './types.ts'

/** Items in a mix round. */
export const MIX_ROUND_SIZE = 10

/** Box of an item without progress, as in buildRound. */
const NEW_BOX = 1

/** The seeds one exercise offers to a round over several exercises. */
export interface ExercisePool {
  prepared: PreparedExercise
  seeds: readonly Seed[]
}

export interface MultiRoundRequest {
  pools: readonly ExercisePool[]
  progress: ProefwerkProgress
  today: Day
  rng: Rng
  /** Items wanted; fewer when the pools hold fewer distinct keys. */
  n: number
  settings?: RoundSettings
  /** Builds the item of a chosen seed; defaults to the exercise's own build. */
  build?: (prepared: PreparedExercise, key: string, rng: Rng) => Item
}

/** A seed chosen for a round over several exercises, with the exercise that builds it. */
export interface ChosenSeed {
  prepared: PreparedExercise
  seed: Seed
}

/** An item of a round over several exercises, with the exercise whose interactions plan it. */
export interface PoolItem {
  prepared: PreparedExercise
  item: Item
}

/**
 * Chooses up to `n` seeds over `pools`, due ones first. Every pool ranks its own seeds by spaced repetition
 * (`selectSeeds`, its best `n`). The pools then take turns in a random order, one seed each: first only their due
 * seeds, until no pool has one left or `n` are chosen, then their other seeds in the order `selectSeeds` ranked them.
 * So due items come first and the choice mixes the exercises instead of following the largest pool. A key that
 * several pools share is taken once, from the pool whose turn it is. The result is in the order of choice.
 */
export function chooseMultiSeeds(
  request: Pick<MultiRoundRequest, 'pools' | 'progress' | 'today' | 'rng' | 'n'>,
): ChosenSeed[] {
  const { pools, progress, today, rng, n } = request
  if (!Number.isInteger(n) || n < 0) throw new Error(`chooseMultiSeeds: n must be a non-negative integer, got ${n}`)

  const ranked = shuffle([...pools], rng).map(({ prepared, seeds }) => {
    const best = selectSeeds({ seeds, progress, today, rng, n, reserveUnseen: false })
    const due = (seed: Seed) => {
      const item = progress.items[seed.key]
      return item !== undefined && isDue(item, today)
    }
    return { prepared, due: best.filter(due), rest: best.filter((seed) => !due(seed)) }
  })
  const chosen = new Map<string, ChosenSeed>()
  const takeTurns = (queues: { prepared: PreparedExercise; seeds: Seed[] }[]) => {
    while (chosen.size < n && queues.some((queue) => queue.seeds.length > 0)) {
      for (const queue of queues) {
        if (chosen.size >= n) return
        let seed = queue.seeds.shift()
        while (seed !== undefined && chosen.has(seed.key)) seed = queue.seeds.shift()
        if (seed !== undefined) chosen.set(seed.key, { prepared: queue.prepared, seed })
      }
    }
  }
  takeTurns(ranked.map(({ prepared, due }) => ({ prepared, seeds: due })))
  takeTurns(ranked.map(({ prepared, rest }) => ({ prepared, seeds: rest })))
  return [...chosen.values()]
}

/**
 * The round of `items` in their order, each planned with its own exercise's interactions and its box. The round has
 * no match step, and its typing history starts empty: the typing share follows the item's box alone and adapts to
 * the round's own typed answers.
 */
export function planMultiRound(
  items: readonly PoolItem[],
  progress: ProefwerkProgress,
  rng: Rng,
  settings: RoundSettings = { onlyTyping: false },
): Round {
  const typedHistory: boolean[] = []
  const steps = items.map(({ prepared, item }) => {
    const box = progress.items[item.key]?.box ?? NEW_BOX
    return planStep(item, prepared.exercise.interactions, box, typedHistory, settings, rng)
  })
  return startingRound(steps, typedHistory, { canListen: settings.canListen ?? false })
}

/**
 * Builds a round over several exercises: the seeds of `chooseMultiSeeds` in a random order, each item built by its
 * own exercise (or `build`) and planned by `planMultiRound`. Throws as buildRound does.
 */
export function buildMultiRound(request: MultiRoundRequest): Round {
  const { progress, rng, settings } = request
  const build = request.build ?? ((prepared, key, buildRng) => prepared.build(key, buildRng))
  const items = shuffle(chooseMultiSeeds(request), rng).map(({ prepared, seed }) => ({
    prepared,
    item: build(prepared, seed.key, rng),
  }))
  return planMultiRound(items, progress, rng, settings)
}

/**
 * The pools of a mix round for `topicId` (null: all topics): the exercises the home shows as tiles for that topic,
 * each with its seeds of the topic. With a topic, an exercise with fewer than MIN_SEEDS seeds of it is left out, as
 * on the home.
 */
export function mixPools(exercises: readonly PreparedExercise[], topicId: string | null): ExercisePool[] {
  return exercises
    .map((prepared) => ({
      prepared,
      seeds: topicId === null ? prepared.seeds : prepared.seeds.filter((seed) => seed.topic === topicId),
    }))
    .filter((pool) => pool.seeds.length > 0 && (topicId === null || pool.seeds.length >= MIN_SEEDS))
}

export interface MixRoundRequest {
  /** Every prepared exercise of the proefwerk. */
  exercises: readonly PreparedExercise[]
  /** The topic selected on the home, null for all topics. */
  topicId: string | null
  progress: ProefwerkProgress
  today: Day
  rng: Rng
  /** Items wanted. Defaults to MIX_ROUND_SIZE. */
  n?: number
  settings?: RoundSettings
}

/** Builds the mix round of the home's topic selection: `buildMultiRound` over `mixPools`. */
export function buildMixRound(request: MixRoundRequest): Round {
  const { exercises, topicId, n = MIX_ROUND_SIZE, ...rest } = request
  return buildMultiRound({ ...rest, pools: mixPools(exercises, topicId), n })
}
