// Public API of the French engines. See docs/ENGINE.md.
export { ARTICLE_KINDS, articleVariants, NOUN_FORMS, nounArticle, pluralArticleVariant } from './article.ts'
export type { ArticleKind, ArticleRequest, NounArticle, NounArticleVariant, NounForm } from './article.ts'
export { ARTICLE_FLIPPABLE_RULES, ARTICLE_RULE_IDS, ARTICLE_RULES } from './article-rules.ts'
export type { ArticleRuleId } from './article-rules.ts'
export { conjugate, HELPER_VERBS, NEGATION_WORDS, ruleVariants } from './conjugate.ts'
export type { Conjugation, ConjugationRequest, HelperVerbId, NegationWord, RuleVariant } from './conjugate.ts'
export { joinParts } from './derivation.ts'
export type { DerivationStep, Part, PartRole, StepReason } from './derivation.ts'
export { ENGINE_RULE_IDS } from './engine-rules.ts'
export type { EngineRuleId } from './engine-rules.ts'
export { PLACE_DIRECTIONS, placePreposition, placePrepositionVariants } from './preposition.ts'
export type {
  PlaceDirection,
  PlacePreposition,
  PlacePrepositionRequest,
  PlacePrepositionVariant,
} from './preposition.ts'
export { PREPOSITION_FLIPPABLE_RULES, PREPOSITION_RULE_IDS, PREPOSITION_RULES } from './preposition-rules.ts'
export type { PrepositionRuleId } from './preposition-rules.ts'
export { CONJUGATION_RULE_IDS, CONJUGATION_RULES, FLIPPABLE_RULES } from './rules.ts'
export type { ConjugationRuleId } from './rules.ts'
export { personOf, SUBJECT_PRONOUNS, subjectAgreement } from './subject.ts'
export type { AgreementSource, Gender, GrammaticalNumber, Subject, SubjectAgreement, SubjectPronoun } from './subject.ts'
