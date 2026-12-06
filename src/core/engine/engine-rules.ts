// The rule ids of all engines together. Rule cards in rules.json must use one of these ids when they explain an
// engine step.
import { PREPOSITION_RULE_IDS } from './preposition-rules.ts'
import type { PrepositionRuleId } from './preposition-rules.ts'
import { CONJUGATION_RULE_IDS } from './rules.ts'
import type { ConjugationRuleId } from './rules.ts'

export type EngineRuleId = ConjugationRuleId | PrepositionRuleId

/** Every rule id of every engine, each once (engines share ids such as `elision-de`). */
export const ENGINE_RULE_IDS: readonly EngineRuleId[] = [
  ...new Set<EngineRuleId>([...CONJUGATION_RULE_IDS, ...PREPOSITION_RULE_IDS]),
]
