// Which parts of the feedback a verdict shows. A right answer gets only the verdict; a wrong or almost right one
// gets the explanation. The answer is not repeated where the question screen already shows it. Pure, so the
// choice is unit tested and the panel stays presentational.
import type { Verdict } from '../../core/feedback/index.ts'
import type { Prompt } from '../../core/generators/index.ts'
import type { SingleInteraction } from '../../core/session/index.ts'

/**
 * Whether to show the answer comparison (`both`: the student's answer and the correct one) or not (`none`).
 * Choice and true/false steps colour the options (chosen and correct), and a gap prompt shows the student's answer
 * struck through next to the correct one in the gap, so they need no comparison. Other typed answers (also those of
 * a listen step) and sentences built from tiles need it: the marks show where the mistake is.
 */
export type DiffMode = 'none' | 'both'

export interface FeedbackSections {
  diff: DiffMode
  /** Note, explanation, derivation steps and the "Meer uitleg" cards. */
  explanation: boolean
}

export function feedbackSections(verdict: Verdict, interaction: SingleInteraction, promptKind: Prompt['kind']): FeedbackSections {
  if (verdict === 'goed') return { diff: 'none', explanation: false }
  const compared = (interaction === 'type' || interaction === 'listen' || interaction === 'tiles') && promptKind !== 'gap'
  return { diff: compared ? 'both' : 'none', explanation: true }
}
