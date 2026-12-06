// The rule ids of all engines together. Rule cards in rules.json must use one of these ids when they explain an
// engine step.
import { ARTICLE_RULE_IDS } from './article-rules.ts'
import type { ArticleRuleId } from './article-rules.ts'
import { PREPOSITION_RULE_IDS } from './preposition-rules.ts'
import type { PrepositionRuleId } from './preposition-rules.ts'
import { CONJUGATION_RULE_IDS } from './rules.ts'
import type { ConjugationRuleId } from './rules.ts'

export type EngineRuleId = ConjugationRuleId | PrepositionRuleId | ArticleRuleId

/** Every rule id of every engine, each once (engines share ids such as `elision-de` and `country-plural`). */
export const ENGINE_RULE_IDS: readonly EngineRuleId[] = [
  ...new Set<EngineRuleId>([...CONJUGATION_RULE_IDS, ...PREPOSITION_RULE_IDS, ...ARTICLE_RULE_IDS]),
]
