// The sounds of one round: the round screen calls `answered` after each step is judged and `ended` when the round is
// done, with the round's streak of correct steps. Stays silent while the student has muted the app.
import { mulberry32 } from '../../core/generators/index.ts'
import type { AnswerOutcome, RoundSummary } from '../../core/session/index.ts'
import { progress } from '../state/progress.svelte.ts'
import { playAnswer, playApplause } from './player.ts'
import { answerCue, applausePlan, stepResult } from './sounds.ts'

export interface RoundSounds {
  /**
   * The answers of the step just judged (one, or one per pair or card of a match or sort step) and the round's
   * streak after it (Round.streak).
   */
  answered(outcomes: readonly AnswerOutcome[], streak: number): void
  ended(summary: RoundSummary): void
}

export function createRoundSounds(): RoundSounds {
  const muted = () => progress.global.settings.muted
  return {
    answered(outcomes, streak) {
      if (!muted()) playAnswer(answerCue(stepResult(outcomes), streak))
    },
    ended(summary) {
      if (!muted()) playApplause(applausePlan(summary, mulberry32(Date.now())))
    },
  }
}
