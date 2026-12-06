// A round that practises one rule ("Oefen dit" in "Mijn fouten"): items of every exercise of the proefwerk whose
// seeds carry the rule, mixed. Pure and deterministic for a given rng and day. Node-runnable. See docs/SESSION.md,
// "Rule round".
import type { Item, PreparedExercise, Rng, Seed } from '../generators/index.ts'
import type { Day, ProefwerkProgress } from '../progress/index.ts'
import type { RoundSettings } from './build.ts'
import { buildMultiRound } from './multi-round.ts'
import type { Round } from './types.ts'

/** Items in a rule round: the default `itemsPerRound`. */
export const RULE_ROUND_SIZE = 10

/**
 * Builds of one seed tried until the item practises the rule. A seed lists every rule its items can practise (a
 * conjugation seed those of all its subjects), while one built item may practise fewer.
 */
export const RULE_BUILD_ATTEMPTS = 50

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
 * Builds the round of `ruleId`: `buildMultiRound` over the seeds of every exercise that carry the rule. An item is
 * built again, up to RULE_BUILD_ATTEMPTS times, until it practises the rule; the last build is kept otherwise.
 */
export function buildRuleRound(request: RuleRoundRequest): Round {
  const { exercises, ruleId, n = RULE_ROUND_SIZE, ...rest } = request
  return buildMultiRound({
    ...rest,
    pools: ruleSeeds(exercises, ruleId),
    n,
    build: (prepared, key, rng) => buildPractising(prepared, key, ruleId, rng),
  })
}

function buildPractising(prepared: PreparedExercise, key: string, ruleId: string, rng: Rng): Item {
  let item = prepared.build(key, rng)
  for (let attempt = 1; attempt < RULE_BUILD_ATTEMPTS && !item.rules.includes(ruleId); attempt++) {
    item = prepared.build(key, rng)
  }
  return item
}
