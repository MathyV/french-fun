// Public API of the feedback model. See docs/SESSION.md.
export {
  ACCENT_AND_CASE_NOTE,
  ACCENT_NOTE,
  ARTICLE_AND_ACCENT_AND_CASE_NOTE,
  ARTICLE_AND_ACCENT_NOTE,
  ARTICLE_AND_CASE_NOTE,
  ARTICLE_NOTE,
  buildFeedback,
  CASE_NOTE,
  TYPO_NOTE,
  VERDICTS,
  wordDiff,
} from './feedback.ts'
export type { Feedback, FeedbackStep, Span, Verdict } from './feedback.ts'
export { generalHint, hintExplanation, MAX_HINT_EXAMPLES, tipGivesAway, TRUE_FALSE_HINT } from './hint.ts'
export type { HintCard, HintExplanation } from './hint.ts'
