// Which parts of the feedback a verdict shows. A right answer gets only the verdict; a wrong or almost right one
// gets the explanation. The answer is not repeated where the question screen already shows it. Pure, so the
// choice is unit tested and the panel stays presentational.
import type { Verdict } from '../../core/feedback/index.ts'
import type { Prompt } from '../../core/generators/index.ts'
import type { SingleInteraction } from '../../core/session/index.ts'

/**
 * How much of the answer comparison to show: `none`, only the student's answer (`given`) or both lines (`both`).
 * Choice and true/false steps colour the options (chosen and correct), so they need no comparison. A gap prompt
 * shows the correct answer in the gap, so only the student's own answer, with its marks, is added. Other typed
 * answers (also those of a listen step) and sentences built from tiles need both lines: the marks show where the mistake is.
 */
export type DiffMode = 'none' | 'given' | 'both'

export interface FeedbackSections {
  diff: DiffMode
  /** Note, explanation, derivation steps and the "Meer uitleg" cards. */
  explanation: boolean
}

export function feedbackSections(verdict: Verdict, interaction: SingleInteraction, promptKind: Prompt['kind']): FeedbackSections {
  if (verdict === 'goed') return { diff: 'none', explanation: false }
  if (interaction !== 'type' && interaction !== 'listen' && interaction !== 'tiles') return { diff: 'none', explanation: true }
  return { diff: promptKind === 'gap' ? 'given' : 'both', explanation: true }
}
