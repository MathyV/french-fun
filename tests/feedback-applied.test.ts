// The applied sentence of every diagnosable engine rule, on the real proefwerk-1 content.
import { describe, expect, it } from 'vitest'
import type { Country, Verb, VocabItem } from '../src/core/content/schema.ts'
import {
  ARTICLE_FLIPPABLE_RULES,
  ARTICLE_RULES as A,
  conjugate,
  CONJUGATION_RULES as C,
  ENGINE_RULE_IDS,
  FLIPPABLE_RULES,
  nounArticle,
  PLACE_DIRECTIONS,
  placePreposition,
  PREPOSITION_FLIPPABLE_RULES,
  SUBJECT_PRONOUNS,
} from '../src/core/engine/index.ts'
import type { ArticleKind, ConjugationRequest, DerivationStep, EngineRuleId, PlaceDirection, Subject, SubjectPronoun } from '../src/core/engine/index.ts'
import { textParts } from '../src/core/content/mixed-text.ts'
import { unmarkedFrenchSpelling } from './support/french-markup.ts'
import { appliedExplanation, DIAGNOSABLE_RULE_IDS } from '../src/core/feedback/applied.ts'
import type { AppliedContext } from '../src/core/feedback/applied.ts'
import { ALL_PROEFWERKEN } from './support/real-content.ts'

const content = ALL_PROEFWERKEN.find((p) => p.entry.id === 'proefwerk-1')
if (content === undefined) throw new Error('proefwerk-1 is missing')
const { verbs, vocab } = content

function word(id: string): VocabItem {
  const item = vocab.find((w) => w.id === id)
  if (item === undefined) throw new Error(`no vocab item ${id}`)
  return item
}

function verb(id: string): Verb {
  const found = verbs.find((v) => v.id === id)
  if (found === undefined) throw new Error(`no verb ${id}`)
  return found
}

function prep(id: string, direction: PlaceDirection): readonly DerivationStep[] {
  return placePreposition({ place: word(id), direction }).steps
}

function article(id: string, kind: ArticleKind): readonly DerivationStep[] {
  return nounArticle({ item: word(id), kind }).steps
}

function plural(id: string, kind: ArticleKind): readonly DerivationStep[] {
  return nounArticle({ item: word(id), kind, number: 'pl' }).steps
}

function conj(id: string, tense: ConjugationRequest['tense'], subject: Subject, negation?: 'pas'): readonly DerivationStep[] {
  return conjugate(verbs, { verb: verb(id), tense, subject, ...(negation === undefined ? {} : { negation }) }).steps
}

/** proefwerk-1 has no -cer verb and no country with an aspirated h: these two are built from real entries. */
const commencer: Verb = { ...verb('manger'), id: 'commencer', infinitive: 'commencer', nl: 'beginnen', participle: 'commencé' }
const honduras: Country = { ...(word('portugal') as Country), id: 'honduras', fr: 'Honduras', aspiratedH: true }

/** Rule, label, the correct derivation, the sentence and what the item shows besides the derivation. */
const EXAMPLES: readonly [string, string, () => readonly DerivationStep[], string, AppliedContext?][] = [
  ['prep-country-vs-city', 'Portugal', () => prep('portugal', 'to'), '*Portugal* is een land en geen stad, dus niet *à* maar *au Portugal*.'],
  ['country-gender-e', 'Royaume-Uni (to)', () => prep('royaume-uni', 'to'), '*Royaume-Uni* eindigt niet op *-e*, dus het is mannelijk: *au Royaume-Uni*.'],
  ['country-gender-e', 'Belgique (article)', () => article('belgique', 'definite'), '*Belgique* eindigt op *-e*, dus het is vrouwelijk: *la Belgique*.'],
  ['country-gender-exceptions', 'Mexique (to)', () => prep('mexique', 'to'), '*Mexique* eindigt op *-e*, maar is een uitzondering: *le Mexique*, dus *au Mexique*.'],
  ['country-gender-exceptions', 'Mexique (article)', () => article('mexique', 'definite'), '*Mexique* eindigt op *-e*, maar is een uitzondering: *le Mexique*.'],
  ['country-plural', 'Pays-Bas (to)', () => prep('pays-bas', 'to'), '*Pays-Bas* is meervoud: *les Pays-Bas*, dus *aux Pays-Bas*.'],
  ['prep-masculine-vowel', 'Irak (to)', () => prep('irak', 'to'), '*Irak* is mannelijk, maar begint met een klinker, dus *en Irak*.'],
  [
    'prep-masculine-vowel',
    'Honduras (aspirated h)',
    () => placePreposition({ place: honduras, direction: 'to' }).steps,
    '*Honduras* begint met een aangeblazen *h*, en die telt als medeklinker: *au Honduras*.',
  ],
  ['prep-du-masculine', 'Portugal (from)', () => prep('portugal', 'from'), '*Portugal* is mannelijk: *de* + *le* wordt *du*, dus *du Portugal*.'],
  ['prep-des-plural', 'Pays-Bas (from)', () => prep('pays-bas', 'from'), '*Pays-Bas* is meervoud: *de* + *les* wordt *des*, dus *des Pays-Bas*.'],
  ['elision-de', 'Amsterdam (from)', () => prep('amsterdam', 'from'), "*Amsterdam* begint met een klinker, dus *d'Amsterdam*."],
  ['elision-de', 'Belgique (from)', () => prep('belgique', 'from'), "*Belgique* begint met een medeklinker, dus geen *d'*: *de Belgique*."],
  ['noun-gender', 'écharpe', () => article('echarpe', 'indefinite'), '*écharpe* is vrouwelijk, dus *une écharpe*.'],
  [
    'noun-plural-only',
    'lunettes de soleil',
    () => article('lunettes-de-soleil', 'definite'),
    '*lunettes de soleil* staat altijd in het meervoud, dus *les lunettes de soleil*.',
  ],
  ['elision-article', 'écharpe', () => article('echarpe', 'definite'), "*écharpe* begint met een klinker, dus *l'écharpe*."],
  [
    'article-required',
    'Belgique for België',
    () => article('belgique', 'definite'),
    '*Belgique* krijgt in het Frans een lidwoord, ook al zegt het Nederlands gewoon België: *la Belgique*.',
    { nlBare: 'België' },
  ],
  [
    'article-required',
    'gants for handschoenen',
    () => plural('gant', 'indefinite'),
    '*gants* krijgt in het Frans een lidwoord, ook al zegt het Nederlands gewoon handschoenen: *des gants*.',
    { nlBare: 'handschoenen' },
  ],
  ['article-required', 'écharpe for een sjaal', () => article('echarpe', 'indefinite'), 'Ook in het Frans hoort er een lidwoord bij: *une écharpe*.'],
  [
    'plural-des-les',
    'les gants for handschoenen',
    () => plural('gant', 'indefinite'),
    'Het Nederlands zegt gewoon handschoenen, zonder lidwoord, en dan wordt het in het Frans *des gants*. *les gants* betekent de handschoenen.',
    { nlBare: 'handschoenen' },
  ],
  [
    'plural-des-les',
    'les lunettes de soleil for zonnebril',
    () => article('lunettes-de-soleil', 'indefinite'),
    'Het Nederlands zegt gewoon zonnebril, zonder lidwoord, en dan wordt het in het Frans *des lunettes de soleil*. *les lunettes de soleil* betekent de zonnebril.',
    { nlBare: 'zonnebril' },
  ],
  [
    'plural-des-les',
    'des vacances for de vakantie',
    () => article('vacances', 'definite'),
    'Het Nederlands zet er een lidwoord voor, en dan wordt het in het Frans *les vacances*. *des vacances* gebruik je als het Nederlands geen lidwoord heeft.',
  ],
  [
    'plural-des-les',
    'les lunettes de soleil for een zonnebril',
    () => article('lunettes-de-soleil', 'indefinite'),
    '*des* is het meervoud van *un* en *une*, *les* dat van *le* en *la*: hier wordt het *des lunettes de soleil*.',
  ],
  ['person-form', 'elle se lève', () => conj('se-lever', 'present', { pronoun: 'elle' }), '*elle* gebruikt de vorm van *il*: *lève*.'],
  ['person-form', 'je me lève', () => conj('se-lever', 'present', { pronoun: 'je' }), 'Bij *je* hoort *lève*.'],
  ['stem-acheter', 'je me lève', () => conj('se-lever', 'present', { pronoun: 'je' }), '*se lever* is van het type *acheter*: bij *je* wordt de *e* een *è*, dus *lève*.'],
  ['stem-acheter', 'nous nous levons', () => conj('se-lever', 'present', { pronoun: 'nous' }), '*se lever* is van het type *acheter*, maar bij *nous* blijft de *e*: *levons*.'],
  ['stem-repeter', 'tu préfères', () => conj('preferer', 'present', { pronoun: 'tu' }), '*préférer* is van het type *répéter*: bij *tu* wordt de *é* een *è*, dus *préfères*.'],
  ['stem-payer', "il s'ennuie", () => conj('s-ennuyer', 'present', { pronoun: 'il' }), "*s'ennuyer* is van het type *payer*: bij *il* wordt de *y* een *i*, dus *ennuie*."],
  ['stem-appeler', "je m'appelle", () => conj('s-appeler', 'present', { pronoun: 'je' }), "*s'appeler* is van het type *appeler*: bij *je* verdubbelt de *l*, dus *appelle*."],
  ['spelling-ger', 'nous mangeons', () => conj('manger', 'present', { pronoun: 'nous' }), 'Bij *nous* komt er een *e* na de *g*, zodat de *g* zacht blijft: *mangeons*.'],
  [
    'spelling-cer',
    'nous commençons',
    () => conjugate([...verbs, commencer], { verb: commencer, tense: 'present', subject: { pronoun: 'nous' } }).steps,
    'Bij *nous* wordt de *c* een *ç*, zodat de *c* zacht blijft: *commençons*.',
  ],
  [
    'reflexive-pronoun',
    'je me lève',
    () => conj('se-lever', 'present', { pronoun: 'je' }),
    'Een wederkerend werkwoord krijgt een voornaamwoord dat bij het onderwerp past: bij *je* hoort *me*.',
  ],
  [
    'reflexive-infinitive',
    'je vais me lever',
    () => conj('se-lever', 'futur-proche', { pronoun: 'je' }),
    'Ook voor de infinitief past het voornaamwoord bij het onderwerp: *je* ... *me lever*.',
  ],
  [
    'pc-auxiliary-pronominal',
    'se lever',
    () => conj('se-lever', 'passe-compose', { pronoun: 'il' }),
    '*se lever* is wederkerend en gebruikt dus *être* in de *passé composé*.',
  ],
  ['pc-auxiliary-etre', 'aller', () => conj('aller', 'passe-compose', { pronoun: 'il' }), '*aller* gebruikt *être* in de *passé composé*.'],
  ['pc-auxiliary-avoir', 'manger', () => conj('manger', 'passe-compose', { pronoun: 'il' }), '*manger* gebruikt *avoir* in de *passé composé*.'],
  [
    'pc-agreement-etre',
    "elle s'est levée",
    () => conj('se-lever', 'passe-compose', { pronoun: 'elle' }),
    'Met *être* past het deelwoord zich aan bij het onderwerp: *elle* is vrouwelijk enkelvoud, dus *levée*.',
  ],
  [
    'pc-no-agreement-avoir',
    'elle a mangé',
    () => conj('manger', 'passe-compose', { pronoun: 'elle' }),
    'Met *avoir* past het deelwoord zich niet aan bij het onderwerp: *mangé*.',
  ],
  [
    'pc-no-agreement-direct-object',
    "elle s'est brossé les dents",
    () => conj('se-brosser-les-dents', 'passe-compose', { pronoun: 'elle' }),
    'Er volgt een lijdend voorwerp (*les dents*), dus het deelwoord past zich niet aan: *brossé*.',
  ],
  [
    'negation-compound',
    "elle ne s'est pas levée",
    () => conj('se-lever', 'passe-compose', { pronoun: 'elle' }, 'pas'),
    '*Ne* en *pas* staan rond *est*, dus *pas* komt vóór *levée*.',
  ],
  [
    'negation-compound',
    'je ne viens pas de me lever',
    () => conj('se-lever', 'passe-recent', { pronoun: 'je' }, 'pas'),
    '*Ne* en *pas* staan rond *viens*, dus *pas* komt vóór *de me lever*.',
  ],
  ['negation-before-auxiliary', "il n'a pas mangé", () => conj('manger', 'passe-compose', { pronoun: 'il' }, 'pas'), '*pas* komt na *a*, niet ervoor: *a pas*.'],
  [
    'negation-reflexive',
    "il ne s'est pas levé",
    () => conj('se-lever', 'passe-compose', { pronoun: 'il' }, 'pas'),
    "*Ne* staat vóór het wederkerend voornaamwoord: *ne s'*.",
  ],
  ['elision-je', "j'habite", () => conj('habiter', 'present', { pronoun: 'je' }), "*habite* begint met een stomme *h*, dus *j'habite*."],
  ['elision-ne', "je n'habite pas", () => conj('habiter', 'present', { pronoun: 'je' }, 'pas'), "*habite* begint met een stomme *h*, dus *n'habite*."],
  ['elision-reflexive', "je m'appelle", () => conj('s-appeler', 'present', { pronoun: 'je' }), "*appelle* begint met een klinker, dus *m'appelle*."],
  ['elision-reflexive', 'je me lève', () => conj('se-lever', 'present', { pronoun: 'je' }), "*lève* begint met een medeklinker, dus geen *m'*: *me lève*."],
]

/** A subject the passé composé accepts: a gender where the pronoun leaves it open, and a number for on and vous. */
function subjectFor(pronoun: SubjectPronoun): Subject {
  if (pronoun === 'on' || pronoun === 'vous') return { pronoun, gender: 'f', number: 'pl' }
  if (pronoun === 'je' || pronoun === 'tu' || pronoun === 'nous') return { pronoun, gender: 'f' }
  return { pronoun }
}

/** Words of a text in lower case; an elided word (d', l') is a word of its own. */
function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/\p{L}+'?/gu) ?? []
}

/**
 * The French words of a derivation (inputs, outputs and facts of three letters or more, so no letter or code) that
 * stand in the Dutch parts of `sentence`, not marked as French.
 */
function unmarkedFrench(sentence: string, steps: readonly DerivationStep[]): string[] {
  const dutch = textParts(sentence)
    .filter((part) => !part.fr)
    .flatMap((part) => wordsOf(part.text))
  const french = new Set(steps.flatMap((s) => [s.input, s.output, ...Object.values(s.facts)]).flatMap(wordsOf))
  return dutch.filter((word) => word.length >= 3 && french.has(word))
}

describe('appliedExplanation', () => {
  it.each(EXAMPLES)('%s: %s', (rule, _label, steps, sentence, context) => {
    expect(appliedExplanation(rule, steps(), context)).toBe(sentence)
  })

  it('marks every French word of the derivation it names, and every French ending and letter', () => {
    for (const [rule, , steps, , context] of EXAMPLES) {
      const sentence = appliedExplanation(rule, steps(), context) ?? ''
      expect(unmarkedFrench(sentence, steps()), rule).toEqual([])
      expect(unmarkedFrenchSpelling(sentence), `${rule}: ${sentence}`).toEqual([])
    }
  })

  it('has an example for every diagnosable rule', () => {
    expect(new Set(EXAMPLES.map(([rule]) => rule))).toEqual(new Set(DIAGNOSABLE_RULE_IDS))
  })

  it('treats every flippable engine rule, person-form and the two article rules without a step as diagnosable', () => {
    const flippable: ReadonlySet<string> = new Set<string>([...FLIPPABLE_RULES, ...PREPOSITION_FLIPPABLE_RULES, ...ARTICLE_FLIPPABLE_RULES])
    const stepless: ReadonlySet<string> = new Set<string>([C.personForm, A.articleRequired, A.pluralDesLes])
    const diagnosable = ENGINE_RULE_IDS.filter((rule: EngineRuleId) => flippable.has(rule) || stepless.has(rule))
    expect(new Set(DIAGNOSABLE_RULE_IDS)).toEqual(new Set(diagnosable))
  })

  it('is null for a rule without a step in the derivation and for a content rule', () => {
    expect(appliedExplanation('country-gender-e', prep('amsterdam', 'to'))).toBeNull()
    expect(appliedExplanation('tijdsaanduidingen-pc', conj('manger', 'present', { pronoun: 'je' }))).toBeNull()
  })

  it('is null when the derivation lacks a step the sentence needs', () => {
    const agreement = conj('se-lever', 'passe-compose', { pronoun: 'elle' }).filter((s) => s.part === 'participle')
    expect(appliedExplanation('pc-agreement-etre', agreement)).toBeNull()
  })

  it('gives a sentence for every diagnosable rule of every real place, noun and conjugation', () => {
    const derivations: (readonly DerivationStep[])[] = []
    for (const item of vocab) {
      if (item.pos === 'country' || item.pos === 'city') for (const direction of PLACE_DIRECTIONS) derivations.push(prep(item.id, direction))
      if (item.pos === 'country') derivations.push(article(item.id, 'definite'))
      if (item.pos === 'noun') derivations.push(article(item.id, 'definite'), article(item.id, 'indefinite'))
      if (item.pos === 'noun' && item.plural !== undefined) derivations.push(plural(item.id, 'definite'), plural(item.id, 'indefinite'))
    }
    for (const v of verbs) {
      for (const tense of v.tenses) {
        for (const pronoun of SUBJECT_PRONOUNS) {
          for (const negation of [undefined, 'pas'] as const) {
            const request: ConjugationRequest = { verb: v, tense, subject: subjectFor(pronoun), ...(negation === undefined ? {} : { negation }) }
            derivations.push(conjugate(verbs, request).steps)
          }
        }
      }
    }
    let sentences = 0
    for (const steps of derivations) {
      // person-form and the article rules have no step of their own; they are explained from the subject or article step.
      const rules = new Set<string>(steps.map((s) => s.rule))
      if (rules.has(C.subjectPerson)) rules.add(C.personForm)
      const articleStep = steps.find((s) => s.rule === A.definite || s.rule === A.indefinite)
      if (articleStep !== undefined) rules.add(A.articleRequired)
      if (articleStep?.facts.number === 'pl') rules.add(A.pluralDesLes)
      for (const rule of rules) {
        if (!(DIAGNOSABLE_RULE_IDS as readonly string[]).includes(rule)) continue
        for (const context of [{}, { nlBare: 'Nederlands' }]) {
          const sentence = appliedExplanation(rule, steps, context)
          const label = `${rule} in ${steps.map((s) => s.output).join(' ')}`
          expect(sentence, label).toMatch(/^\S.*\.$/)
          expect(unmarkedFrench(sentence ?? '', steps), `${label}: ${sentence}`).toEqual([])
          expect(unmarkedFrenchSpelling(sentence ?? ''), `${label}: ${sentence}`).toEqual([])
          sentences++
        }
      }
    }
    expect(sentences).toBeGreaterThan(1000)
  })
})
