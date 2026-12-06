// Rule ids of the conjugation engine. Every derivation step carries one of these ids, and rule cards in a
// proefwerk's rules.json use the same ids, so a mistake can be linked to the card that explains it.
// The ids are stable: progress and mistake statistics are stored per rule id.

export const CONJUGATION_RULES = {
  /** The subject pronoun selects the verb form: elle and on use the il form, elles the ils form. */
  subjectPerson: 'subject-person',
  /**
   * The verb form belongs to the subject's person. Only the answer checker uses it, to diagnose a finite verb,
   * auxiliary or helper of another person (je m'amuses); no derivation step carries it and it cannot be flipped.
   */
  personForm: 'person-form',
  /** Regular -er verb in the présent: stem + e, es, e, ons, ez, ent. */
  presentEr: 'present-er',
  /** Regular -ir verb (finir type) in the présent: stem + is, is, it, issons, issez, issent. */
  presentIr: 'present-ir',
  /** Regular -re verb (vendre type) in the présent: stem + s, s, -, ons, ez, ent. */
  presentRe: 'present-re',
  /** Irregular verb in the présent: the form comes from verbs.json. */
  presentIrregular: 'present-irregular',
  /** Type acheter: e becomes è in je, tu, il, ils (je lève). */
  stemAcheter: 'stem-acheter',
  /** Type répéter: é becomes è in je, tu, il, ils (je sèche). */
  stemRepeter: 'stem-repeter',
  /** Type payer: y becomes i in je, tu, il, ils (je m'ennuie). */
  stemPayer: 'stem-payer',
  /** Type appeler: the l or t doubles in je, tu, il, ils (je m'appelle). */
  stemAppeler: 'stem-appeler',
  /** -ger verbs keep the soft g before -ons: nous mangeons. */
  spellingGer: 'spelling-ger',
  /** -cer verbs keep the soft c before -ons: nous commençons. */
  spellingCer: 'spelling-cer',
  /** Pronominal verbs take the reflexive pronoun of the subject: me, te, se, nous, vous, se. */
  reflexivePronoun: 'reflexive-pronoun',
  /** Futur proche and passé récent: the reflexive pronoun matches the subject and stays before the infinitive. */
  reflexiveInfinitive: 'reflexive-infinitive',
  /** Futur proche: présent of aller + infinitive. */
  futurProche: 'futur-proche',
  /** Passé récent: présent of venir + de + infinitive. */
  passeRecent: 'passe-recent',
  /** Passé composé: présent of the auxiliary + past participle. */
  passeCompose: 'passe-compose',
  /** Passé composé: every pronominal verb takes être. */
  auxiliaryPronominal: 'pc-auxiliary-pronominal',
  /** Passé composé: this verb takes être (verbs.json). */
  auxiliaryEtre: 'pc-auxiliary-etre',
  /** Passé composé: this verb takes avoir (verbs.json). */
  auxiliaryAvoir: 'pc-auxiliary-avoir',
  /** Passé composé: the past participle comes from verbs.json. */
  participle: 'pc-participle',
  /** Passé composé with être: the participle agrees with the subject (e, s, es). */
  agreementEtre: 'pc-agreement-etre',
  /** Passé composé with avoir: the participle does not agree with the subject. */
  noAgreementAvoir: 'pc-no-agreement-avoir',
  /** Pronominal verb followed by a direct object: no agreement (elle s'est brossé les dents). */
  noAgreementDirectObject: 'pc-no-agreement-direct-object',
  /** Présent: ne before the conjugated verb (and its reflexive pronoun), pas/jamais/plus after it. */
  negation: 'negation',
  /** Compound tenses: ne ... pas around the auxiliary, aller or venir. */
  negationCompound: 'negation-compound',
  /** Compound tenses: pas/jamais/plus comes after the auxiliary, aller or venir, not before it. */
  negationBeforeAuxiliary: 'negation-before-auxiliary',
  /** Ne comes before the reflexive pronoun: je ne me lève pas. */
  negationReflexive: 'negation-reflexive',
  /** je becomes j' before a vowel or mute h. */
  elisionJe: 'elision-je',
  /** ne becomes n' before a vowel or mute h. */
  elisionNe: 'elision-ne',
  /** me, te, se become m', t', s' before a vowel or mute h. */
  elisionReflexive: 'elision-reflexive',
  /** de becomes d' before a vowel or mute h (passé récent). */
  elisionDe: 'elision-de',
} as const

export type ConjugationRuleId = (typeof CONJUGATION_RULES)[keyof typeof CONJUGATION_RULES]

/** Every rule id of the conjugation engine. */
export const CONJUGATION_RULE_IDS: readonly ConjugationRuleId[] = Object.values(CONJUGATION_RULES)

/**
 * Rules whose decision a caller can flip to get a plausible wrong form (see docs/ENGINE.md for what each flip does).
 * The other rules only record facts (a form from the data, the structure of a tense) and cannot be flipped.
 */
export const FLIPPABLE_RULES: ReadonlySet<ConjugationRuleId> = new Set<ConjugationRuleId>([
  CONJUGATION_RULES.stemAcheter,
  CONJUGATION_RULES.stemRepeter,
  CONJUGATION_RULES.stemPayer,
  CONJUGATION_RULES.stemAppeler,
  CONJUGATION_RULES.spellingGer,
  CONJUGATION_RULES.spellingCer,
  CONJUGATION_RULES.reflexivePronoun,
  CONJUGATION_RULES.reflexiveInfinitive,
  CONJUGATION_RULES.auxiliaryPronominal,
  CONJUGATION_RULES.auxiliaryEtre,
  CONJUGATION_RULES.auxiliaryAvoir,
  CONJUGATION_RULES.agreementEtre,
  CONJUGATION_RULES.noAgreementAvoir,
  CONJUGATION_RULES.noAgreementDirectObject,
  CONJUGATION_RULES.negationCompound,
  CONJUGATION_RULES.negationBeforeAuxiliary,
  CONJUGATION_RULES.negationReflexive,
  CONJUGATION_RULES.elisionJe,
  CONJUGATION_RULES.elisionNe,
  CONJUGATION_RULES.elisionReflexive,
  CONJUGATION_RULES.elisionDe,
])
