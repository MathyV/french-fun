// A round that practises one rule ("Oefen dit" in "Mijn fouten"): items of every exercise of the proefwerk whose
// seeds carry the rule, mixed with contrast items of those exercises that ask for another answer. Pure and deterministic for a given rng and day. Node-runnable. See docs/SESSION.md,
// "Rule round".
import { normalise } from '../checker/index.ts'
import { shuffle } from '../generators/index.ts'
import type { Item, PreparedExercise, Rng, Seed } from '../generators/index.ts'
import type { Day, ProefwerkProgress } from '../progress/index.ts'
import type { RoundSettings } from './build.ts'
import { chooseMultiSeeds, planMultiRound } from './multi-round.ts'
import type { ExercisePool, PoolItem } from './multi-round.ts'
import type { Round } from './types.ts'

/** Items in a rule round: the default `itemsPerRound`. */
export const RULE_ROUND_SIZE = 10

/** Share of a full rule round that are contrast items: items whose answer is not the rule's. */
export const CONTRAST_SHARE = 0.4

export interface RuleRoundRequest {
  /** Every prepared exercise of the proefwerk. */
  exercises: readonly PreparedExercise[]
  ruleId: string
  /** The rule card's `related` rule ids, whose items are the preferred contrast. */
  related?: readonly string[]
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

/** The contrast seeds of a rule round, in the order they are preferred. */
export interface ContrastPools {
  /** Seeds of a related rule. */
  related: ExercisePool[]
  /** Other seeds that compete with the rule: in a topic of the rule's own seeds, with another rule. */
  competing: ExercisePool[]
}

/**
 * The contrast seeds of `ruleId`: per exercise with seeds of the rule, its seeds without the rule. A seed with a
 * rule of `related` is in `related`, any topic; another seed with at least one rule, in a topic where the exercise
 * also has seeds of the rule, is in `competing`. Exercises without such seeds are left out.
 */
export function contrastPools(
  exercises: readonly PreparedExercise[],
  ruleId: string,
  related: readonly string[],
): ContrastPools {
  const pools: ContrastPools = { related: [], competing: [] }
  for (const { prepared, seeds } of ruleSeeds(exercises, ruleId)) {
    const topics = new Set(seeds.map((seed) => seed.topic))
    const others = prepared.seeds.filter((seed) => !seed.rules.includes(ruleId))
    const isRelated = (seed: Seed) => seed.rules.some((id) => id !== ruleId && related.includes(id))
    const relatedSeeds = others.filter(isRelated)
    const competingSeeds = others.filter((seed) => !isRelated(seed) && seed.rules.length > 0 && topics.has(seed.topic))
    if (relatedSeeds.length > 0) pools.related.push({ prepared, seeds: relatedSeeds })
    if (competingSeeds.length > 0) pools.competing.push({ prepared, seeds: competingSeeds })
  }
  return pools
}

/** The normalised answers that count as correct for `item`. */
function answersOf(item: Item): string[] {
  return [item.check.expected, ...(item.check.alternatives ?? [])].map(normalise)
}

/**
 * Spreads `contrast` over `practise` at evenly spaced places from a random start: with at most as many contrast
 * items as items of the rule, no two contrast items follow each other.
 */
function spread<T>(practise: readonly T[], contrast: readonly T[], rng: Rng): T[] {
  const total = practise.length + contrast.length
  if (contrast.length === 0) return [...practise]
  const step = total / contrast.length
  const start = rng() * step
  const places = new Set(contrast.map((_, i) => Math.floor(start + i * step)))
  const out: T[] = []
  let p = 0
  let c = 0
  for (let place = 0; place < total; place++) out.push(places.has(place) ? contrast[c++] : practise[p++])
  return out
}

/**
 * Builds the round of `ruleId` over every exercise with seeds of the rule. Items of the rule are chosen as in
 * `buildMultiRound` (due first) and built so that they practise the rule (`build(key, rng, { rule })`). About
 * CONTRAST_SHARE of the round are contrast items, chosen the same way from `contrastPools` (related first) and built
 * as their exercise builds them, so they practise their own rules; a contrast item whose correct answer is also a
 * correct answer of a chosen item of the rule is skipped. A contrast item needs at least 1.5 items of the rule
 * (6 to 4 in a full round); missing contrast is filled with items of the rule. The contrast items are spread over
 * the round, not grouped. Throws as buildRound does.
 */
export function buildRuleRound(request: RuleRoundRequest): Round {
  const { exercises, ruleId, related = [], progress, today, rng, n = RULE_ROUND_SIZE, settings } = request
  const contrastWanted = Math.round(n * CONTRAST_SHARE)
  const practiseWanted = n - contrastWanted

  const practise: PoolItem[] = chooseMultiSeeds({ pools: ruleSeeds(exercises, ruleId), progress, today, rng, n }).map(
    ({ prepared, seed }) => ({ prepared, item: prepared.build(seed.key, rng, { rule: ruleId }) }),
  )
  const ruleAnswers = new Set(practise.flatMap(({ item }) => answersOf(item)))
  const practiseCount = Math.min(practise.length, practiseWanted)
  const contrastCap = practiseWanted === 0 ? 0 : Math.min(contrastWanted, Math.floor((practiseCount * contrastWanted) / practiseWanted))

  const contrast: PoolItem[] = []
  const pools = contrastPools(exercises, ruleId, related)
  for (const tier of [pools.related, pools.competing]) {
    if (contrast.length >= contrastCap) break
    const size = new Set(tier.flatMap((pool) => pool.seeds.map((seed) => seed.key))).size
    for (const { prepared, seed } of chooseMultiSeeds({ pools: tier, progress, today, rng, n: size })) {
      if (contrast.length >= contrastCap) break
      if ([...practise, ...contrast].some((chosen) => chosen.item.key === seed.key)) continue
      const item = prepared.build(seed.key, rng)
      if (answersOf(item).some((answer) => ruleAnswers.has(answer))) continue
      contrast.push({ prepared, item })
    }
  }

  const ruleItems = shuffle(practise.slice(0, n - contrast.length), rng)
  return planMultiRound(spread(ruleItems, shuffle(contrast, rng), rng), progress, rng, settings)
}
