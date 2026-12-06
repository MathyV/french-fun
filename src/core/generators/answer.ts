// Checks a typed answer to an item: the checker's classification, with a missing article recognised on top.
// Node-runnable (see src/core/content/schema.ts). See docs/EXERCISE-SYSTEM.md.
import { checkAnswer, normalise, significantAccentDiff, stripAccents } from '../checker/index.ts'
import type { CheckResult, OutcomeKind } from '../checker/index.ts'
import type { AccentDiff } from '../checker/normalise.ts'
import type { DiagnosedCandidate, Item } from './types.ts'

export interface ItemAnswer {
  result: CheckResult<DiagnosedCandidate>
  /** The outcome kind of the answer: the checker's kind, or `article` for a right word without its article. */
  kind: OutcomeKind
}

/** How bare words are compared: normalised, without accents and in lower case (egypte matches Égypte). */
export function bareKey(text: string): string {
  return stripAccents(normalise(text)).toLowerCase()
}

/**
 * The bare word of `item` that `answer` equals up to accents and letter case, with those differences (empty when
 * the answer is exact; optional circumflexes on i and u left out, see `significantAccentDiff`), or `null` when the
 * answer is no bare word. A misspelled bare word does not match.
 */
export function missingArticleMatch(item: Item, answer: string): { bare: string; diffs: AccentDiff[] } | null {
  const key = bareKey(answer)
  for (const bare of item.withoutArticle ?? []) {
    if (bareKey(bare) !== key) continue
    const diffs = significantAccentDiff(normalise(answer), normalise(bare))
    if (diffs !== null) return { bare, diffs }
  }
  return null
}

/**
 * Classifies a typed answer to `item`. A bare word without its article (see Item.withoutArticle) is `article`,
 * even when the checker alone would call it a typo: Afghanistan is close to l'Afghanistan, but it misses the
 * article. Its `result` is then `wrong`, as the checker finds no accepted answer.
 */
export function checkItemAnswer(item: Item, answer: string): ItemAnswer {
  const result = checkAnswer(item.check, answer)
  if (result.kind === 'exact' || result.kind === 'alternative' || result.kind === 'accent') return { result, kind: result.kind }
  if (missingArticleMatch(item, answer) === null) return { result, kind: result.kind }
  return { result: { kind: 'wrong', answer: result.answer, expected: result.expected }, kind: 'article' }
}
