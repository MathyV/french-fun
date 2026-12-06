// What each outcome of the answer checker means for the student: XP, retyping and spaced repetition. This file is
// the only place that decides it. See docs/CHECKER.md.

export const OUTCOME_KINDS = ['exact', 'alternative', 'accent', 'diagnosis', 'typo', 'wrong'] as const
export type OutcomeKind = (typeof OUTCOME_KINDS)[number]

export interface OutcomePolicy {
  /** Share of the item's XP the student earns, from 0 to 1. */
  xpFactor: number
  /** The student types the correct answer before continuing. */
  retype: boolean
  /** The answer counts as a mistake for spaced repetition and the per-rule mistake statistics. */
  countsAsMistake: boolean
}

export const OUTCOME_POLICY: Readonly<Record<OutcomeKind, Readonly<OutcomePolicy>>> = {
  exact: { xpFactor: 1, retype: false, countsAsMistake: false },
  alternative: { xpFactor: 1, retype: false, countsAsMistake: false },
  accent: { xpFactor: 0.5, retype: true, countsAsMistake: true },
  // TODO: provisional, awaits the owner's decision on how a recognised grammar mistake is scored.
  diagnosis: { xpFactor: 0, retype: false, countsAsMistake: true },
  // TODO: provisional, awaits the owner's decision on how a typo is scored.
  typo: { xpFactor: 0.5, retype: true, countsAsMistake: true },
  wrong: { xpFactor: 0, retype: false, countsAsMistake: true },
}

/**
 * Largest edit distance to an accepted answer that still counts as a typo, by the length of that answer in
 * characters. Short answers get no tolerance: one letter turns au into aux or de into du.
 */
export function maxTypoDistance(length: number): number {
  // TODO: provisional thresholds, awaiting the owner's decision together with the typo policy above.
  if (length <= 4) return 0
  if (length <= 12) return 1
  return 2
}
