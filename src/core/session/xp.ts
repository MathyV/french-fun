// The XP of an answer, with its two bonuses: the combo for correct steps in a row and the discovery bonus
// (Ontdekbonus) for exercises the student played least. The only place that computes an answer's XP. Pure.
// Node-runnable. See docs/SESSION.md, section "XP and bonuses".
import { INTERACTION_XP, OUTCOME_POLICY } from '../checker/index.ts'
import type { OutcomeKind, ScoredInteraction } from '../checker/index.ts'
import { daysBetween } from '../progress/index.ts'
import type { Day, ExerciseProgress } from '../progress/index.ts'
import { HINT_XP_FACTOR } from './hints.ts'
import type { HintLevel } from './types.ts'

/** A bonus factor on the XP of an answer: none, one and a half, or double. */
export type Multiplier = 1 | 1.5 | 2

/** Correct steps in a row from which an answer earns COMBO_LOW. */
export const COMBO_START = 3
/** Correct steps in a row from which an answer earns COMBO_HIGH, the cap. */
export const COMBO_HIGH_START = 6

/**
 * The combo factor of an answer for `streak`, the correct steps in a row of the round including the answer's own
 * step: x1.5 from COMBO_START, x2 from COMBO_HIGH_START.
 */
export function comboMultiplier(streak: number): Multiplier {
  if (streak >= COMBO_HIGH_START) return 2
  return streak >= COMBO_START ? 1.5 : 1
}

/** Days an exercise must have gone unplayed before it can earn the x1.5 discovery bonus. */
export const DISCOVERY_REST_DAYS = 3

/**
 * The discovery bonus of every exercise in `exerciseIds`, fixed for a round when it starts:
 * - x2 for an exercise with no finished round (`plays` 0);
 * - x1.5 for the least recently played third of the played exercises (at least one; exercises played on the same
 *   day as the last of that third count too), when the exercise was last practised DISCOVERY_REST_DAYS days or more
 *   before `today`;
 * - x1 otherwise.
 */
export function discoveryMultipliers(
  exerciseIds: readonly string[],
  progress: Readonly<Record<string, ExerciseProgress>>,
  today: Day,
): ReadonlyMap<string, Multiplier> {
  const played = exerciseIds
    .flatMap((id) => {
      const exercise = progress[id]
      return exercise !== undefined && exercise.plays > 0 ? [{ id, last: exercise.last }] : []
    })
    .sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : 0))
  const oldest = played[Math.max(1, Math.floor(played.length / 3)) - 1]
  const result = new Map<string, Multiplier>()
  for (const id of exerciseIds) {
    const exercise = progress[id]
    if (exercise === undefined || exercise.plays === 0) result.set(id, 2)
    else if (oldest !== undefined && exercise.last <= oldest.last && daysBetween(exercise.last, today) >= DISCOVERY_REST_DAYS) {
      result.set(id, 1.5)
    } else result.set(id, 1)
  }
  return result
}

/** What an answer's XP is computed from. */
export interface XpInput {
  baseXp: number
  kind: OutcomeKind
  interaction: ScoredInteraction
  /** Tips bought for the step. */
  hints: HintLevel
  /** comboMultiplier of the step's streak; 1 when the step is not correct. */
  combo: Multiplier
  /** The round's discovery bonus. */
  discovery: Multiplier
}

/** An answer's XP and the part of it its bonuses added. */
export interface AnswerXp {
  xp: number
  /** `xp` minus what the answer earns without combo and discovery bonus. */
  bonus: number
}

/**
 * XP of one answer: round(baseXp x outcome factor x interaction weight x tip factor x combo x discovery), rounded
 * once at the end. The bonus is that XP minus the XP rounded without both bonuses.
 */
export function answerXp(input: XpInput): AnswerXp {
  const plain = input.baseXp * OUTCOME_POLICY[input.kind].xpFactor * INTERACTION_XP[input.interaction] * HINT_XP_FACTOR[input.hints]
  const xp = Math.round(plain * input.combo * input.discovery)
  return { xp, bonus: xp - Math.round(plain) }
}
