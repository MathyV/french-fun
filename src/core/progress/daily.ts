// The daily XP goal and the daily streak, over all proefwerken. A day counts for the streak when the XP earned on
// it reaches the goal; the streak is the run of counted days that ends today or yesterday, so it is not shown as
// lost before today is over. Pure. See docs/PROGRESS.md, "Daily goal and streak".
import { addDays, daysBetween } from './day.ts'
import type { Day } from './day.ts'
import type { GlobalProgress } from './schema.ts'

/**
 * XP to earn in one day. About one good round: a round of 10 items earns 67 to 80 XP on a vocabulary exercise
 * when every answer is right, 112 to 135 on prepositions and 131 to 163 on conjugation.
 */
export const DAILY_GOAL_XP = 60

/** The part of the global progress this module reads and writes. */
export type DailyState = Pick<GlobalProgress, 'daily' | 'streak'>

/** What the UI shows for today. */
export interface DailyStatus {
  /** XP earned today. */
  xp: number
  goal: number
  reached: boolean
  /** The streak as it stands today: 0 when neither today nor yesterday counted. */
  streak: number
  best: number
}

/**
 * `state` after an answer earned `xp` on `today`. Reaching the goal counts the day: the streak grows when the last
 * counted day was yesterday and starts at 1 otherwise. A day counted already (or a clock that went back to before
 * the last counted day) leaves the streak as it is.
 */
export function addDailyXp(state: DailyState, xp: number, today: Day, goal: number = DAILY_GOAL_XP): DailyState {
  if (!Number.isFinite(xp) || xp < 0) throw new Error(`invalid xp ${xp}`)
  const before = state.daily !== null && state.daily.day === today ? state.daily.xp : 0
  const daily = { day: today, xp: before + xp }
  if (before >= goal || daily.xp < goal) return { daily, streak: state.streak }
  const { last } = state.streak
  if (last !== null && daysBetween(last, today) <= 0) return { daily, streak: state.streak }
  const current = last === addDays(today, -1) ? state.streak.current + 1 : 1
  return { daily, streak: { current, best: Math.max(state.streak.best, current), last: today } }
}

export function dailyStatus(state: DailyState, today: Day, goal: number = DAILY_GOAL_XP): DailyStatus {
  const xp = state.daily !== null && state.daily.day === today ? state.daily.xp : 0
  const { last } = state.streak
  const alive = last !== null && (last === today || last === addDays(today, -1))
  return { xp, goal, reached: xp >= goal, streak: alive ? state.streak.current : 0, best: state.streak.best }
}

/** What a round did to the daily goal: the signal for the summary line and the mascot's proud mood. */
export interface RoundDaily {
  /** This round reached today's goal, so the streak grew (or started): `streak` is the new length. */
  goalReachedThisRound: boolean
  streak: number
  /** The streak is longer than every earlier one. */
  newBest: boolean
}

/** Compares the state when the round started with the state at its end, both seen from `today`. */
export function roundDaily(before: DailyState, after: DailyState, today: Day, goal: number = DAILY_GOAL_XP): RoundDaily {
  const start = dailyStatus(before, today, goal)
  const end = dailyStatus(after, today, goal)
  const goalReachedThisRound = !start.reached && end.reached
  return { goalReachedThisRound, streak: end.streak, newBest: goalReachedThisRound && end.streak > before.streak.best }
}
