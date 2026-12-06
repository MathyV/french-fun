// Public API of the French engines. See docs/ENGINE.md.
export { conjugate, HELPER_VERBS, NEGATION_WORDS, ruleVariants } from './conjugate.ts'
export type { Conjugation, ConjugationRequest, HelperVerbId, NegationWord, RuleVariant } from './conjugate.ts'
export { joinParts } from './derivation.ts'
export type { DerivationStep, Part, PartRole, StepReason } from './derivation.ts'
export { CONJUGATION_RULE_IDS, CONJUGATION_RULES, FLIPPABLE_RULES } from './rules.ts'
export type { ConjugationRuleId } from './rules.ts'
export { personOf, SUBJECT_PRONOUNS, subjectAgreement } from './subject.ts'
export type { AgreementSource, Gender, GrammaticalNumber, Subject, SubjectAgreement, SubjectPronoun } from './subject.ts'
