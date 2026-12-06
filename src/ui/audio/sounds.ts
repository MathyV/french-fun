// Which sound the round plays for which event, and how the combo and the applause scale. Pure, so it is unit tested;
// src/ui/audio/player.ts turns these cues into Web Audio. See docs/PLAN.md, section 7 "Audio feedback".
import { VERDICTS } from '../../core/feedback/index.ts'
import type { Verdict } from '../../core/feedback/index.ts'
import type { Rng } from '../../core/generators/index.ts'
import type { AnswerOutcome, RoundSummary } from '../../core/session/index.ts'

/** Consecutive correct steps from which a correct answer plays the combo instead of the plain ding. */
export const COMBO_START = 3
/** Semitones the combo rises per correct step beyond COMBO_START. */
export const COMBO_SEMITONES_PER_STEP = 2
/** The combo rises at most one octave above its first pitch. */
export const COMBO_MAX_SEMITONES = 12

export type AnswerCue =
  | { kind: 'correct' }
  /** `pitch` is the factor on the combo's first pitch: 1 at COMBO_START, up to 2 (one octave). */
  | { kind: 'combo'; pitch: number }
  | { kind: 'almost' }
  | { kind: 'mistake' }

/**
 * The result of one step: the verdict of a single answer; for a match or sort step `goed` when every pair or card is
 * right, `bijna` when some are, `fout` when none is.
 */
export function stepResult(outcomes: readonly AnswerOutcome[]): Verdict {
  const first = outcomes[0]
  if (first === undefined) throw new Error('a step without answers has no result')
  if (outcomes.length === 1) return VERDICTS[first.kind]
  const right = outcomes.filter((outcome) => VERDICTS[outcome.kind] === 'goed').length
  if (right === outcomes.length) return 'goed'
  return right > 0 ? 'bijna' : 'fout'
}

/** Correct steps in a row after a step with `result`: a `bijna` or `fout` ends the streak. */
export function nextStreak(streak: number, result: Verdict): number {
  return result === 'goed' ? streak + 1 : 0
}

/** The sound for a step with `result`, where `streak` already counts that step. */
export function answerCue(result: Verdict, streak: number): AnswerCue {
  switch (result) {
    case 'fout':
      return { kind: 'mistake' }
    case 'bijna':
      return { kind: 'almost' }
    case 'goed': {
      if (streak < COMBO_START) return { kind: 'correct' }
      const semitones = Math.min((streak - COMBO_START) * COMBO_SEMITONES_PER_STEP, COMBO_MAX_SEMITONES)
      return { kind: 'combo', pitch: 2 ** (semitones / 12) }
    }
  }
}

/** One clap of the applause: when, how loud relative to the applause's gain, and its brightness. */
export interface Clap {
  /** Seconds after the applause starts. */
  at: number
  /** 0 to 1. */
  level: number
  /** Centre frequency of the clap's band-pass filter in Hz. */
  frequency: number
}

export interface ApplausePlan {
  /** Seconds. */
  duration: number
  /** Overall gain, kept low. */
  gain: number
  /** Claps in time order. */
  claps: Clap[]
  /** "Hoera" swells on top of the claps: none for a weak round, up to two for a great one. */
  cheers: number
}

/** Share of first answers that were right, 0 for a round without answers. */
export function roundScore(summary: Pick<RoundSummary, 'correct' | 'total'>): number {
  return summary.total === 0 ? 0 : summary.correct / summary.total
}

const MIN_DURATION = 0.8
const MAX_DURATION = 3
const MIN_CLAPS_PER_SECOND = 8
const MAX_CLAPS_PER_SECOND = 30
const MIN_GAIN = 0.05
const MAX_GAIN = 0.12
/** Score from which the crowd cheers once, and from which it cheers twice. */
export const CHEER_SCORE = 0.7
export const BIG_CHEER_SCORE = 1

/**
 * End-of-round applause scaled to the score: every round gets some, short and light for a weak round, longer,
 * denser and louder with cheers for a great one. `rng` places and colours the claps.
 */
export function applausePlan(summary: Pick<RoundSummary, 'correct' | 'total'>, rng: Rng): ApplausePlan {
  const score = roundScore(summary)
  const duration = MIN_DURATION + (MAX_DURATION - MIN_DURATION) * score
  const count = Math.round(duration * (MIN_CLAPS_PER_SECOND + (MAX_CLAPS_PER_SECOND - MIN_CLAPS_PER_SECOND) * score))
  const claps: Clap[] = []
  for (let i = 0; i < count; i++) {
    const at = rng() * duration
    claps.push({ at, level: envelope(at / duration) * (0.6 + 0.4 * rng()), frequency: 900 + 1600 * rng() })
  }
  claps.sort((a, b) => a.at - b.at)
  const cheers = score >= BIG_CHEER_SCORE ? 2 : score >= CHEER_SCORE ? 1 : 0
  return { duration, gain: MIN_GAIN + (MAX_GAIN - MIN_GAIN) * score, claps, cheers }
}

/** Loudness of the applause over its course (0 to 1): a quick swell, then a long fade. */
function envelope(position: number): number {
  if (position < 0.15) return 0.4 + (0.6 * position) / 0.15
  if (position < 0.6) return 1
  return 1 - (0.85 * (position - 0.6)) / 0.4
}
