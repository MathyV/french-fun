// Picks the seeds of one round from an exercise's pool by spaced repetition. Pure and deterministic for a given rng
// and day. Node-runnable (see src/core/content/schema.ts). See docs/PROGRESS.md, section "Spaced repetition".
import { shuffle } from '../generators/rng.ts'
import type { Rng, Seed } from '../generators/types.ts'
import { isDue } from '../progress/index.ts'
import type { Day, ItemProgress, LearningState } from '../progress/index.ts'

export interface SelectRequest {
  seeds: readonly Seed[]
  progress: LearningState
  today: Day
  rng: Rng
  /** Number of seeds wanted; fewer come back when the pool runs short. */
  n: number
  filter?: { topic?: string; rule?: string }
  /**
   * Whether due and weak-rule seeds leave slots free for unseen seeds (the default). Off when the caller puts due seeds
   * first over several pools itself, as the mix round does.
   */
  reserveUnseen?: boolean
}

/** A rule is weak while it sits in box 1 or 2 after at least one diagnosed mistake. */
function isWeakRule(progress: LearningState, ruleId: string): boolean {
  const rule = progress.rules[ruleId]
  return rule !== undefined && rule.box <= 2 && rule.wrong > 0
}

/** Share of a round, rounded, kept for unseen seeds while any are left, and the most that weak-rule seeds may take. */
const NEW_SHARE = 0.3

/**
 * Fills up to `n` slots in order: due seeds (lowest box, then most overdue); seen seeds training a weak rule
 * (lowest box, then oldest answer), at most round(n * NEW_SHARE) of them; unseen seeds, those training a weak rule
 * first, at most ceil(n / 2) of them; then the remaining seen seeds (lowest box, then oldest answer), so free practice
 * never runs dry; then more unseen seeds, so a round on a mostly new pool is still full. While unseen seeds are left,
 * due and weak-rule seeds leave round(n * NEW_SHARE) slots free for them, so mistakes never stop a student from
 * reaching new items (unless `reserveUnseen` is false). Ties are broken at random and the result is shuffled.
 */
export function selectSeeds(request: SelectRequest): Seed[] {
  const { progress, today, rng, n, filter, reserveUnseen = true } = request
  if (!Number.isInteger(n) || n < 0) throw new Error(`selectSeeds: n must be a non-negative integer, got ${n}`)

  const byKey = new Map<string, Seed>()
  for (const seed of request.seeds) {
    if (filter?.topic !== undefined && seed.topic !== filter.topic) continue
    if (filter?.rule !== undefined && !seed.rules.includes(filter.rule)) continue
    if (!byKey.has(seed.key)) byKey.set(seed.key, seed)
  }
  // Shuffling before the stable sorts below breaks ties at random.
  const pool = shuffle([...byKey.values()], rng)

  const seen: { seed: Seed; item: ItemProgress }[] = []
  const unseen: Seed[] = []
  for (const seed of pool) {
    const item = progress.items[seed.key]
    if (item === undefined) unseen.push(seed)
    else seen.push({ seed, item })
  }
  const trainsWeakRule = (seed: Seed) => seed.rules.some((ruleId) => isWeakRule(progress, ruleId))

  const due = seen
    .filter(({ item }) => isDue(item, today))
    .sort((a, b) => a.item.box - b.item.box || compare(a.item.due, b.item.due))
  const notDue = seen
    .filter(({ item }) => !isDue(item, today))
    .sort((a, b) => a.item.box - b.item.box || compare(a.item.last, b.item.last))
  const weak = notDue.filter(({ seed }) => trainsWeakRule(seed))
  const fresh = [...unseen.filter(trainsWeakRule), ...unseen.filter((seed) => !trainsWeakRule(seed))]

  const share = Math.round(n * NEW_SHARE)
  const forReview = reserveUnseen ? n - Math.min(share, unseen.length) : n
  const chosen = new Map<string, Seed>()
  const take = (seeds: readonly Seed[], limit: number, slots = n) => {
    let taken = 0
    for (const seed of seeds) {
      if (chosen.size >= slots || taken >= limit) return
      if (chosen.has(seed.key)) continue
      chosen.set(seed.key, seed)
      taken++
    }
  }
  take(due.map(({ seed }) => seed), Infinity, forReview)
  take(weak.map(({ seed }) => seed), share, forReview)
  take(fresh, Math.ceil(n / 2))
  take(notDue.map(({ seed }) => seed), Infinity)
  take(fresh, Infinity)
  return shuffle([...chosen.values()], rng)
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}
