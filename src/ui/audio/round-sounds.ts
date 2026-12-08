// The sounds of one round: the round screen calls `answered` after each step is judged and `ended` when the round is
// done, with what else the round brought. Stays silent while the student has muted the app.
import { mulberry32 } from '../../core/generators/index.ts'
import type { AnswerOutcome, RoundSummary } from '../../core/session/index.ts'
import type { RoundExtras } from '../mascot/mascot.ts'
import { progress } from '../state/progress.svelte.ts'
import { playAnswer, playApplause } from './player.ts'
import { answerCue, applausePlan, comboApplausePlan, comboMilestone, stepResult } from './sounds.ts'

export interface RoundSounds {
  /**
   * The answers of the step just judged (one, or one per pair or card of a match or sort step) and the round's
   * streak after it (Round.streak). A combo milestone adds a short applause.
   */
  answered(outcomes: readonly AnswerOutcome[], streak: number): void
  /** The end-of-round applause, longer with a cheer for each of `extras` that is true. */
  ended(summary: RoundSummary, extras: RoundExtras): void
}

export function createRoundSounds(): RoundSounds {
  const muted = () => progress.global.settings.muted
  return {
    answered(outcomes, streak) {
      if (muted()) return
      const result = stepResult(outcomes)
      playAnswer(answerCue(result, streak))
      if (comboMilestone(result, streak)) playApplause(comboApplausePlan(mulberry32(Date.now())))
    },
    ended(summary, extras) {
      const highlights = Object.values(extras).filter(Boolean).length
      if (!muted()) playApplause(applausePlan(summary, highlights, mulberry32(Date.now())))
    },
  }
}
