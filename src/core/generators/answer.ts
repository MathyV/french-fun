// Checks a typed answer to an item: the checker's classification, with the item's hints applied on top.
// Node-runnable (see src/core/content/schema.ts). See docs/EXERCISE-SYSTEM.md.
import { checkAnswer, normalise, stripAccents } from '../checker/index.ts'
import type { CheckResult } from '../checker/index.ts'
import type { DiagnosedCandidate, Item } from './types.ts'

export interface ItemAnswer {
  result: CheckResult<DiagnosedCandidate>
  /** Dutch hint to show with the result, `null` when none applies. */
  hint: string | null
}

/** How hint answers are compared: normalised, without accents and in lower case (egypte matches Égypte). */
export function hintKey(text: string): string {
  return stripAccents(normalise(text)).toLowerCase()
}

/**
 * Classifies a typed answer to `item`. An answer listed in one of the item's hints (compared by hintKey) is
 * `wrong` with that hint, even when the checker alone would call it a typo: Afghanistan is close to
 * l'Afghanistan, but it misses the article.
 */
export function checkItemAnswer(item: Item, answer: string): ItemAnswer {
  const key = hintKey(answer)
  const hint = item.hints?.find((h) => h.answers.some((text) => hintKey(text) === key))
  if (hint === undefined) return { result: checkAnswer(item.check, answer), hint: null }
  return { result: { kind: 'wrong', answer: normalise(answer), expected: normalise(item.check.expected) }, hint: hint.text }
}
