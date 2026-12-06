// Checks a typed answer to an item: the checker's classification, with a missing article recognised on top.
// Node-runnable (see src/core/content/schema.ts). See docs/EXERCISE-SYSTEM.md.
import { checkAnswer, normalise, OUTCOME_POLICY, significantAccentDiff, stripAccents } from '../checker/index.ts'
import type { CheckResult, OutcomeKind } from '../checker/index.ts'
import type { AccentDiff } from '../checker/normalise.ts'
import type { Interaction } from '../content/schema.ts'
import { ARTICLE_RULES } from '../engine/index.ts'
import type { DiagnosedCandidate, Item } from './types.ts'

/**
 * `interactions` with `listen` added when `french`, the item's answer, can be typed from what a French voice reads:
 * written in words, since a number such as 20 is read as vingt. Only for an item whose `french` is its expected
 * answer.
 */
export function withListen(interactions: readonly Interaction[], french: string): readonly Interaction[] {
  return french.trim() !== '' && !/\d/u.test(french) ? [...interactions, 'listen'] : interactions
}

export interface ItemAnswer {
  result: CheckResult<DiagnosedCandidate>
  /** The outcome kind of the answer: the checker's kind, or `article` for a right word without its article. */
  kind: OutcomeKind
  /** The rules the answer breaks: the checker's for a diagnosis or an accent error, `article-required` for `article`. */
  rules: readonly string[]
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
    const diffs = significantAccentDiff(normalise(answer), normalise(bare), item.check.circumflexTenses)
    if (diffs !== null) return { bare, diffs }
  }
  return null
}

/**
 * Classifies a typed answer to `item`. A bare word without its article (see Item.withoutArticle) is `article`,
 * even when the checker alone would call it a typo: Afghanistan is close to l'Afghanistan, but it misses the
 * article. Its `result` is then `wrong`, as the checker finds no accepted answer, and it breaks `article-required`.
 */
export function checkItemAnswer(item: Item, answer: string): ItemAnswer {
  const result = checkAnswer(item.check, answer)
  const rules = result.kind === 'diagnosis' || result.kind === 'accent' ? result.rules : []
  if (result.kind === 'exact' || result.kind === 'alternative' || result.kind === 'accent') return { result, kind: result.kind, rules }
  if (missingArticleMatch(item, answer) === null) return { result, kind: result.kind, rules }
  return { result: { kind: 'wrong', answer: result.answer, expected: result.expected }, kind: 'article', rules: [ARTICLE_RULES.articleRequired] }
}

/** Whether the answer goes on right after `prefix`, without a space: when the prefix ends in an apostrophe (j'). */
export function joinsDirectly(prefix: string): boolean {
  return normalise(prefix).endsWith("'")
}

/**
 * Whether `answer` is `prefix` followed by more text: a space after the prefix, or none when it ends in an
 * apostrophe. Compared exactly, as content is written.
 */
export function startsWithPrefix(answer: string, prefix: string): boolean {
  const start = joinsDirectly(prefix) ? prefix : `${prefix} `
  return answer.length > start.length && answer.startsWith(start)
}

/**
 * The whole answer a typed `text` stands for when `item` shows a fixed prefix in front of the input
 * (Item.answerPrefix): the prefix and the text, joined by a space unless the prefix ends in an apostrophe. A student
 * may type the prefix too; a text that starts with the prefix, up to letter case, apostrophe style and spacing, is
 * then also read as the whole answer, and the reading the checker rates higher is taken (the joined one on a tie).
 * Both readings are needed: for nous nous reposons after the prefix nous, the typed text nous reposons is the rest.
 */
export function typedAnswer(item: Item, text: string): string {
  const prefix = item.answerPrefix
  if (prefix === undefined) return text
  const direct = joinsDirectly(prefix)
  const joined = direct ? `${prefix}${text.trimStart()}` : `${prefix} ${text.trimStart()}`
  const typed = normalise(text).toLowerCase()
  const start = normalise(prefix).toLowerCase()
  if (!(direct ? typed.startsWith(start) : typed.startsWith(`${start} `))) return joined
  const factor = (answer: string): number => OUTCOME_POLICY[checkItemAnswer(item, answer).kind].xpFactor
  return factor(text) > factor(joined) ? text : joined
}
