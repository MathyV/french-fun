// A round that practises one rule ("Oefen dit" in "Mijn fouten"): items of every exercise of the proefwerk whose
// seeds carry the rule, mixed. Pure and deterministic for a given rng and day. Node-runnable. See docs/SESSION.md,
// "Rule round".
import { shuffle } from '../generators/index.ts'
import type { Item, PreparedExercise, Rng, Seed } from '../generators/index.ts'
import type { Day, ProefwerkProgress } from '../progress/index.ts'
import { planStep, startingRound } from './build.ts'
import type { RoundSettings } from './build.ts'
import { selectSeeds } from './select.ts'
import type { Round } from './types.ts'

/** Items in a rule round: the default `itemsPerRound`. */
export const RULE_ROUND_SIZE = 10

/**
 * Builds of one seed tried until the item practises the rule. A seed lists every rule its items can practise (a
 * conjugation seed those of all its subjects), while one built item may practise fewer.
 */
export const RULE_BUILD_ATTEMPTS = 50

/** Box of an item without progress, as in buildRound. */
const NEW_BOX = 1

export interface RuleRoundRequest {
  /** Every prepared exercise of the proefwerk. */
  exercises: readonly PreparedExercise[]
  ruleId: string
  progress: ProefwerkProgress
  today: Day
  rng: Rng
  /** Items wanted; fewer when the rule has fewer seeds. Defaults to RULE_ROUND_SIZE. */
  n?: number
  settings?: RoundSettings
}

/** The seeds of `exercises` that carry `ruleId`, per exercise in their order; exercises without such seeds are left out. */
export function ruleSeeds(
  exercises: readonly PreparedExercise[],
  ruleId: string,
): { prepared: PreparedExercise; seeds: Seed[] }[] {
  return exercises
    .map((prepared) => ({ prepared, seeds: prepared.seeds.filter((seed) => seed.rules.includes(ruleId)) }))
    .filter((entry) => entry.seeds.length > 0)
}

/** Distinct items (by key) over all exercises that practise `ruleId`. */
export function ruleItemCount(exercises: readonly PreparedExercise[], ruleId: string): number {
  return new Set(ruleSeeds(exercises, ruleId).flatMap((entry) => entry.seeds.map((seed) => seed.key))).size
}

/**
 * Builds the round of `ruleId`. Every exercise with seeds of the rule ranks its own seeds by spaced repetition
 * (`selectSeeds`, its best `n`); the exercises then take turns in a random order, one seed each, until `n` are
 * chosen, so the round mixes the exercises instead of following the largest pool. A key that several exercises
 * share is taken once, from the exercise whose turn it is. Each item is planned with its own exercise's
 * interactions. The round has no match step, and its typing history starts empty: the typing share follows the
 * item's box alone and adapts to the round's own typed answers. An item is built again, up to RULE_BUILD_ATTEMPTS
 * times, until it practises the rule; the last build is kept otherwise. Throws as buildRound does.
 */
export function buildRuleRound(request: RuleRoundRequest): Round {
  const { exercises, ruleId, progress, today, rng, settings = { onlyTyping: false } } = request
  const n = request.n ?? RULE_ROUND_SIZE
  if (!Number.isInteger(n) || n < 0) throw new Error(`buildRuleRound: n must be a non-negative integer, got ${n}`)

  const queues = shuffle(ruleSeeds(exercises, ruleId), rng).map(({ prepared, seeds }) => ({
    prepared,
    seeds: selectSeeds({ seeds, progress, today, rng, n }),
  }))
  const chosen = new Map<string, { prepared: PreparedExercise; seed: Seed }>()
  while (chosen.size < n && queues.some((queue) => queue.seeds.length > 0)) {
    for (const queue of queues) {
      if (chosen.size >= n) break
      let seed = queue.seeds.shift()
      while (seed !== undefined && chosen.has(seed.key)) seed = queue.seeds.shift()
      if (seed !== undefined) chosen.set(seed.key, { prepared: queue.prepared, seed })
    }
  }

  const typedHistory: boolean[] = []
  const steps = shuffle([...chosen.values()], rng).map(({ prepared, seed }) => {
    const item = buildPractising(prepared, seed.key, ruleId, rng)
    const box = progress.items[item.key]?.box ?? NEW_BOX
    return planStep(item, prepared.exercise.interactions, box, typedHistory, settings.onlyTyping, rng)
  })
  return startingRound(steps, typedHistory)
}

function buildPractising(prepared: PreparedExercise, key: string, ruleId: string, rng: Rng): Item {
  let item = prepared.build(key, rng)
  for (let attempt = 1; attempt < RULE_BUILD_ATTEMPTS && !item.rules.includes(ruleId); attempt++) {
    item = prepared.build(key, rng)
  }
  return item
}
