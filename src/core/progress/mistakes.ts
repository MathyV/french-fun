// "Mijn fouten": the rules of a proefwerk the student struggles with, ranked from the rule progress. Pure.
// Node-runnable (see src/core/content/schema.ts). See docs/PROGRESS.md, "Mijn fouten".
import { daysBetween } from './day.ts'
import type { Day } from './day.ts'
import type { RuleProgress } from './schema.ts'

/** Rules "Mijn fouten" shows at most. */
export const MISTAKES_SHOWN = 5

/** A rule still in this box or lower after a mistake is not back on track yet. */
export const MISTAKE_MAX_BOX = 2

/** A rule whose box last changed longer ago than this many days is left out. */
export const MISTAKE_MAX_AGE_DAYS = 28

/** Every this many days since the rule's box last changed halves its score. */
export const MISTAKE_HALF_LIFE_DAYS = 7

/** Weight of a rule in box 2 against one in box 1, which was missed most recently or never got right since. */
const BOX_2_WEIGHT = 0.5

/** One rule of "Mijn fouten". */
export interface Mistake {
  ruleId: string
  /** Diagnosed mistakes against the rule, ever. */
  wrong: number
  box: number
  score: number
}

/**
 * How much a rule needs practice: its diagnosed mistakes, weighted by its box (box 1 counts fully, box 2 half) and
 * halved every MISTAKE_HALF_LIFE_DAYS since its box last changed (a mistake puts it in box 1 on that day). 0 for a
 * rule never missed, back above box MISTAKE_MAX_BOX, or last changed more than MISTAKE_MAX_AGE_DAYS ago.
 */
export function mistakeScore(rule: RuleProgress, today: Day): number {
  if (rule.wrong === 0 || rule.box > MISTAKE_MAX_BOX) return 0
  const age = Math.max(0, daysBetween(rule.last, today))
  if (age > MISTAKE_MAX_AGE_DAYS) return 0
  const boxWeight = rule.box === 1 ? 1 : BOX_2_WEIGHT
  return rule.wrong * boxWeight * 0.5 ** (age / MISTAKE_HALF_LIFE_DAYS)
}

/**
 * The rules of `ruleIds` (the proefwerk's rule cards, in their order) with a score above 0, highest score first,
 * then most mistakes, then in the order of `ruleIds`; at most `limit` of them.
 */
export function rankMistakes(
  rules: Readonly<Record<string, RuleProgress>>,
  ruleIds: readonly string[],
  today: Day,
  limit: number = MISTAKES_SHOWN,
): Mistake[] {
  const ranked: Mistake[] = []
  for (const ruleId of new Set(ruleIds)) {
    const progress = rules[ruleId]
    if (progress === undefined) continue
    const score = mistakeScore(progress, today)
    if (score > 0) ranked.push({ ruleId, wrong: progress.wrong, box: progress.box, score })
  }
  // Array.prototype.sort is stable, so equal rules keep the order of `ruleIds`.
  return ranked.sort((a, b) => b.score - a.score || b.wrong - a.wrong).slice(0, limit)
}
