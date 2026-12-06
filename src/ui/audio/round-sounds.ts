// The sounds of one round: the round screen calls `answered` after each step is judged and `ended` when the round is
// done. Keeps the streak of correct steps and stays silent while the student has muted the app.
import { mulberry32 } from '../../core/generators/index.ts'
import type { AnswerOutcome, RoundSummary } from '../../core/session/index.ts'
import { progress } from '../state/progress.svelte.ts'
import { playAnswer, playApplause } from './player.ts'
import { answerCue, applausePlan, nextStreak, stepResult } from './sounds.ts'

export interface RoundSounds {
  /** The answers of the step just judged: one, or one per pair or card of a match or sort step. */
  answered(outcomes: readonly AnswerOutcome[]): void
  ended(summary: RoundSummary): void
}

export function createRoundSounds(): RoundSounds {
  let streak = 0
  const muted = () => progress.global.settings.muted
  return {
    answered(outcomes) {
      const result = stepResult(outcomes)
      streak = nextStreak(streak, result)
      if (!muted()) playAnswer(answerCue(result, streak))
    },
    ended(summary) {
      if (!muted()) playApplause(applausePlan(summary, mulberry32(Date.now())))
    },
  }
}
