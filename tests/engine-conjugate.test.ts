// Expected forms are written by hand and checked against the Bescherelle conjugation tables
// (conjugaison.bescherelle.com) and, for the agreement of pronominal verbs with a direct object, the OQLF
// Banque de dépannage linguistique. See docs/ENGINE.md.
import { describe, expect, it } from 'vitest'
import { parseProefwerk } from '../src/core/content/validate.ts'
import type { Verb } from '../src/core/content/schema.ts'
import {
  CONJUGATION_RULE_IDS,
  CONJUGATION_RULES as R,
  conjugate,
  FLIPPABLE_RULES,
  joinParts,
  ruleVariants,
} from '../src/core/engine/index.ts'
import type { Conjugation, ConjugationRequest, Gender, NegationWord, Subject } from '../src/core/engine/index.ts'
import metaText from './fixtures/engine/meta.json?raw'
import verbsText from './fixtures/engine/verbs.json?raw'

const verbs: readonly Verb[] = parseProefwerk(
  { id: 'engine-test', title: 'Engine', schoolyear: '2026-2027', visible: false, current: false },
  new Map([
    ['meta.json', metaText],
    ['verbs.json', verbsText],
  ]),
).verbs

function verb(id: string): Verb {
  const found = verbs.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`fixture has no verb "${id}"`)
  return found
}

type Tense = ConjugationRequest['tense']

function conj(id: string, tense: Tense, subject: Subject, negation?: NegationWord): Conjugation {
  return conjugate(verbs, { verb: verb(id), tense, subject, negation })
}

function text(id: string, tense: Tense, subject: Subject, negation?: NegationWord): string {
  return conj(id, tense, subject, negation).text
}

/** All nine subjects; je, tu, nous and vous (plural) get `gender`. */
function table(id: string, tense: Tense, gender: Gender = 'm', negation?: NegationWord): string[] {
  const subjects: Subject[] = [
    { pronoun: 'je', gender },
    { pronoun: 'tu', gender },
    { pronoun: 'il' },
    { pronoun: 'elle' },
    { pronoun: 'on' },
    { pronoun: 'nous', gender },
    { pronoun: 'vous', gender, number: 'pl' },
    { pronoun: 'ils' },
    { pronoun: 'elles' },
  ]
  return subjects.map((subject) => text(id, tense, subject, negation))
}

function flipped(id: string, tense: Tense, subject: Subject, flip: ConjugationRequest['flip'], negation?: NegationWord): string {
  return conjugate(verbs, { verb: verb(id), tense, subject, negation, flip }).text
}

describe('fixture', () => {
  it('is valid content', () => {
    expect(verbs.length).toBeGreaterThan(20)
  })

  it('conjugates every verb in every tense for every subject', () => {
    const subjects: Subject[] = [
      { pronoun: 'je', gender: 'f' },
      { pronoun: 'tu', gender: 'm' },
      { pronoun: 'il' },
      { pronoun: 'elle' },
      { pronoun: 'on' },
      { pronoun: 'nous', gender: 'f' },
      { pronoun: 'vous', gender: 'm', number: 'sg' },
      { pronoun: 'ils' },
      { pronoun: 'elles' },
    ]
    for (const v of verbs) {
      for (const tense of v.tenses) {
        for (const subject of subjects) {
          for (const negation of [undefined, 'pas', 'jamais', 'plus'] as const) {
            const result = conjugate(verbs, { verb: v, tense, subject, negation })
            expect(result.text).not.toMatch(/\s{2}|\u2014/)
            expect(joinParts(result.parts)).toBe(result.text)
          }
        }
      }
    }
  })
})

describe('pronominal verbs', () => {
  it('se lever (type acheter)', () => {
    expect(table('se-lever', 'present')).toEqual([
      'je me lève', 'tu te lèves', 'il se lève', 'elle se lève', 'on se lève',
      'nous nous levons', 'vous vous levez', 'ils se lèvent', 'elles se lèvent',
    ])
    expect(table('se-lever', 'futur-proche')).toEqual([
      'je vais me lever', 'tu vas te lever', 'il va se lever', 'elle va se lever', 'on va se lever',
      'nous allons nous lever', 'vous allez vous lever', 'ils vont se lever', 'elles vont se lever',
    ])
    expect(table('se-lever', 'passe-recent')).toEqual([
      'je viens de me lever', 'tu viens de te lever', 'il vient de se lever', 'elle vient de se lever',
      'on vient de se lever', 'nous venons de nous lever', 'vous venez de vous lever', 'ils viennent de se lever',
      'elles viennent de se lever',
    ])
    expect(table('se-lever', 'passe-compose')).toEqual([
      'je me suis levé', "tu t'es levé", "il s'est levé", "elle s'est levée", "on s'est levé",
      'nous nous sommes levés', 'vous vous êtes levés', 'ils se sont levés', 'elles se sont levées',
    ])
    expect(table('se-lever', 'passe-compose', 'f')).toEqual([
      'je me suis levée', "tu t'es levée", "il s'est levé", "elle s'est levée", "on s'est levé",
      'nous nous sommes levées', 'vous vous êtes levées', 'ils se sont levés', 'elles se sont levées',
    ])
  })

  it('se lever with negation in every tense', () => {
    expect(table('se-lever', 'present', 'm', 'pas')).toEqual([
      'je ne me lève pas', 'tu ne te lèves pas', 'il ne se lève pas', 'elle ne se lève pas', 'on ne se lève pas',
      'nous ne nous levons pas', 'vous ne vous levez pas', 'ils ne se lèvent pas', 'elles ne se lèvent pas',
    ])
    expect(table('se-lever', 'futur-proche', 'm', 'pas')).toEqual([
      'je ne vais pas me lever', 'tu ne vas pas te lever', 'il ne va pas se lever', 'elle ne va pas se lever',
      'on ne va pas se lever', "nous n'allons pas nous lever", "vous n'allez pas vous lever",
      'ils ne vont pas se lever', 'elles ne vont pas se lever',
    ])
    expect(table('se-lever', 'passe-recent', 'm', 'jamais')).toEqual([
      'je ne viens jamais de me lever', 'tu ne viens jamais de te lever', 'il ne vient jamais de se lever',
      'elle ne vient jamais de se lever', 'on ne vient jamais de se lever', 'nous ne venons jamais de nous lever',
      'vous ne venez jamais de vous lever', 'ils ne viennent jamais de se lever', 'elles ne viennent jamais de se lever',
    ])
    expect(table('se-lever', 'passe-compose', 'f', 'plus')).toEqual([
      'je ne me suis plus levée', "tu ne t'es plus levée", "il ne s'est plus levé", "elle ne s'est plus levée",
      "on ne s'est plus levé", 'nous ne nous sommes plus levées', 'vous ne vous êtes plus levées',
      'ils ne se sont plus levés', 'elles ne se sont plus levées',
    ])
  })

  it('se sécher (type répéter)', () => {
    expect(table('se-secher', 'present')).toEqual([
      'je me sèche', 'tu te sèches', 'il se sèche', 'elle se sèche', 'on se sèche',
      'nous nous séchons', 'vous vous séchez', 'ils se sèchent', 'elles se sèchent',
    ])
    expect(table('se-secher', 'futur-proche')[0]).toBe('je vais me sécher')
    expect(table('se-secher', 'passe-recent')[5]).toBe('nous venons de nous sécher')
    expect(table('se-secher', 'passe-compose', 'f')).toEqual([
      'je me suis séchée', "tu t'es séchée", "il s'est séché", "elle s'est séchée", "on s'est séché",
      'nous nous sommes séchées', 'vous vous êtes séchées', 'ils se sont séchés', 'elles se sont séchées',
    ])
    expect(text('se-secher', 'present', { pronoun: 'tu' }, 'pas')).toBe('tu ne te sèches pas')
  })

  it("s'ennuyer (type payer, -uyer has one spelling)", () => {
    expect(table('s-ennuyer', 'present')).toEqual([
      "je m'ennuie", "tu t'ennuies", "il s'ennuie", "elle s'ennuie", "on s'ennuie",
      'nous nous ennuyons', 'vous vous ennuyez', "ils s'ennuient", "elles s'ennuient",
    ])
    expect(table('s-ennuyer', 'futur-proche')).toEqual([
      "je vais m'ennuyer", "tu vas t'ennuyer", "il va s'ennuyer", "elle va s'ennuyer", "on va s'ennuyer",
      'nous allons nous ennuyer', 'vous allez vous ennuyer', "ils vont s'ennuyer", "elles vont s'ennuyer",
    ])
    expect(table('s-ennuyer', 'passe-recent')).toEqual([
      "je viens de m'ennuyer", "tu viens de t'ennuyer", "il vient de s'ennuyer", "elle vient de s'ennuyer",
      "on vient de s'ennuyer", 'nous venons de nous ennuyer', 'vous venez de vous ennuyer',
      "ils viennent de s'ennuyer", "elles viennent de s'ennuyer",
    ])
    expect(table('s-ennuyer', 'passe-compose')).toEqual([
      'je me suis ennuyé', "tu t'es ennuyé", "il s'est ennuyé", "elle s'est ennuyée", "on s'est ennuyé",
      'nous nous sommes ennuyés', 'vous vous êtes ennuyés', 'ils se sont ennuyés', 'elles se sont ennuyées',
    ])
    expect(text('s-ennuyer', 'present', { pronoun: 'je' }, 'jamais')).toBe("je ne m'ennuie jamais")
    expect(text('s-ennuyer', 'present', { pronoun: 'nous' }, 'plus')).toBe('nous ne nous ennuyons plus')
    expect(conj('s-ennuyer', 'present', { pronoun: 'je' }).alternatives).toEqual([])
  })

  it("s'appeler (type appeler)", () => {
    expect(table('s-appeler', 'present')).toEqual([
      "je m'appelle", "tu t'appelles", "il s'appelle", "elle s'appelle", "on s'appelle",
      'nous nous appelons', 'vous vous appelez', "ils s'appellent", "elles s'appellent",
    ])
    expect(text('s-appeler', 'futur-proche', { pronoun: 'tu' })).toBe("tu vas t'appeler")
    expect(text('s-appeler', 'passe-compose', { pronoun: 'elles' })).toBe("elles se sont appelées")
    expect(text('s-appeler', 'present', { pronoun: 'il' }, 'pas')).toBe("il ne s'appelle pas")
  })

  it("s'amuser (elision before a vowel)", () => {
    expect(table('s-amuser', 'present')).toEqual([
      "je m'amuse", "tu t'amuses", "il s'amuse", "elle s'amuse", "on s'amuse",
      'nous nous amusons', 'vous vous amusez', "ils s'amusent", "elles s'amusent",
    ])
    expect(table('s-amuser', 'passe-compose')).toEqual([
      'je me suis amusé', "tu t'es amusé", "il s'est amusé", "elle s'est amusée", "on s'est amusé",
      'nous nous sommes amusés', 'vous vous êtes amusés', 'ils se sont amusés', 'elles se sont amusées',
    ])
    expect(text('s-amuser', 'present', { pronoun: 'je' }, 'pas')).toBe("je ne m'amuse pas")
    expect(text('s-amuser', 'futur-proche', { pronoun: 'je' }, 'pas')).toBe("je ne vais pas m'amuser")
    expect(text('s-amuser', 'passe-recent', { pronoun: 'elles' })).toBe("elles viennent de s'amuser")
  })

  it("s'habiller (elision before a mute h)", () => {
    expect(table('s-habiller', 'present')).toEqual([
      "je m'habille", "tu t'habilles", "il s'habille", "elle s'habille", "on s'habille",
      'nous nous habillons', 'vous vous habillez', "ils s'habillent", "elles s'habillent",
    ])
    expect(table('s-habiller', 'passe-recent')).toEqual([
      "je viens de m'habiller", "tu viens de t'habiller", "il vient de s'habiller", "elle vient de s'habiller",
      "on vient de s'habiller", 'nous venons de nous habiller', 'vous venez de vous habiller',
      "ils viennent de s'habiller", "elles viennent de s'habiller",
    ])
    expect(table('s-habiller', 'passe-compose', 'f', 'pas')).toEqual([
      'je ne me suis pas habillée', "tu ne t'es pas habillée", "il ne s'est pas habillé",
      "elle ne s'est pas habillée", "on ne s'est pas habillé", 'nous ne nous sommes pas habillées',
      'vous ne vous êtes pas habillées', 'ils ne se sont pas habillés', 'elles ne se sont pas habillées',
    ])
  })

  it('se hâter (aspirated h blocks elision of the reflexive)', () => {
    expect(table('se-hater', 'present')).toEqual([
      'je me hâte', 'tu te hâtes', 'il se hâte', 'elle se hâte', 'on se hâte',
      'nous nous hâtons', 'vous vous hâtez', 'ils se hâtent', 'elles se hâtent',
    ])
    expect(text('se-hater', 'futur-proche', { pronoun: 'je' })).toBe('je vais me hâter')
    expect(text('se-hater', 'passe-recent', { pronoun: 'je' })).toBe('je viens de me hâter')
    // The reflexive stands before the auxiliary, which starts with a vowel.
    expect(text('se-hater', 'passe-compose', { pronoun: 'elle' })).toBe("elle s'est hâtée")
  })

  it('se brosser les dents (direct object: no agreement in the passé composé)', () => {
    expect(table('se-brosser-les-dents', 'present')).toEqual([
      'je me brosse les dents', 'tu te brosses les dents', 'il se brosse les dents', 'elle se brosse les dents',
      'on se brosse les dents', 'nous nous brossons les dents', 'vous vous brossez les dents',
      'ils se brossent les dents', 'elles se brossent les dents',
    ])
    expect(text('se-brosser-les-dents', 'futur-proche', { pronoun: 'je' }, 'pas')).toBe('je ne vais pas me brosser les dents')
    expect(text('se-brosser-les-dents', 'passe-recent', { pronoun: 'nous' })).toBe('nous venons de nous brosser les dents')
    expect(table('se-brosser-les-dents', 'passe-compose', 'f')).toEqual([
      'je me suis brossé les dents', "tu t'es brossé les dents", "il s'est brossé les dents",
      "elle s'est brossé les dents", "on s'est brossé les dents", 'nous nous sommes brossé les dents',
      'vous vous êtes brossé les dents', 'ils se sont brossé les dents', 'elles se sont brossé les dents',
    ])
    expect(text('se-brosser-les-dents', 'passe-compose', { pronoun: 'elle' }, 'pas')).toBe(
      "elle ne s'est pas brossé les dents",
    )
    expect(text('se-brosser-les-dents', 'present', { pronoun: 'je' }, 'pas')).toBe('je ne me brosse pas les dents')
  })

  it('flags the agreement exception only in the passé composé of a verb with a direct object', () => {
    const pc = conj('se-brosser-les-dents', 'passe-compose', { pronoun: 'elle' })
    expect(pc.agreementException).toBe(true)
    expect(pc.steps.find((s) => s.rule === R.noAgreementDirectObject)).toMatchObject({
      because: 'direct-object',
      output: 'brossé',
      facts: { gender: 'f', directObject: 'les dents', ending: '' },
    })
    expect(conj('se-brosser-les-dents', 'present', { pronoun: 'elle' }).agreementException).toBe(false)
    expect(conj('se-lever', 'passe-compose', { pronoun: 'elle' }).agreementException).toBe(false)
    expect(pc.parts.at(-1)).toEqual({ role: 'directObject', text: 'les dents' })
  })
})

describe('regular verbs', () => {
  it('manger and voyager (-ger)', () => {
    expect(table('manger', 'present')).toEqual([
      'je mange', 'tu manges', 'il mange', 'elle mange', 'on mange',
      'nous mangeons', 'vous mangez', 'ils mangent', 'elles mangent',
    ])
    expect(table('voyager', 'present')).toEqual([
      'je voyage', 'tu voyages', 'il voyage', 'elle voyage', 'on voyage',
      'nous voyageons', 'vous voyagez', 'ils voyagent', 'elles voyagent',
    ])
    expect(table('manger', 'passe-compose', 'f')).toEqual([
      "j'ai mangé", 'tu as mangé', 'il a mangé', 'elle a mangé', 'on a mangé',
      'nous avons mangé', 'vous avez mangé', 'ils ont mangé', 'elles ont mangé',
    ])
    expect(text('voyager', 'futur-proche', { pronoun: 'nous' })).toBe('nous allons voyager')
    expect(text('manger', 'present', { pronoun: 'nous' }, 'pas')).toBe('nous ne mangeons pas')
  })

  it('commencer (-cer)', () => {
    expect(table('commencer', 'present')).toEqual([
      'je commence', 'tu commences', 'il commence', 'elle commence', 'on commence',
      'nous commençons', 'vous commencez', 'ils commencent', 'elles commencent',
    ])
    expect(text('commencer', 'passe-compose', { pronoun: 'je', gender: 'm' })).toBe("j'ai commencé")
  })

  it('acheter (type acheter, elision of je)', () => {
    expect(table('acheter', 'present')).toEqual([
      "j'achète", 'tu achètes', 'il achète', 'elle achète', 'on achète',
      'nous achetons', 'vous achetez', 'ils achètent', 'elles achètent',
    ])
    expect(text('acheter', 'present', { pronoun: 'je' }, 'pas')).toBe("je n'achète pas")
    expect(text('acheter', 'passe-recent', { pronoun: 'je' })).toBe("je viens d'acheter")
    expect(text('acheter', 'passe-compose', { pronoun: 'je', gender: 'f' }, 'pas')).toBe("je n'ai pas acheté")
  })

  it('payer (-ayer: paie and paye are both correct)', () => {
    expect(table('payer', 'present')).toEqual([
      'je paie', 'tu paies', 'il paie', 'elle paie', 'on paie',
      'nous payons', 'vous payez', 'ils paient', 'elles paient',
    ])
    expect(conj('payer', 'present', { pronoun: 'je' }).alternatives).toEqual(['je paye'])
    expect(conj('payer', 'present', { pronoun: 'ils' }, 'pas').alternatives).toEqual(['ils ne payent pas'])
    expect(conj('payer', 'present', { pronoun: 'nous' }).alternatives).toEqual([])
  })

  it('finir (-ir, finir type)', () => {
    expect(table('finir', 'present')).toEqual([
      'je finis', 'tu finis', 'il finit', 'elle finit', 'on finit',
      'nous finissons', 'vous finissez', 'ils finissent', 'elles finissent',
    ])
    expect(table('finir', 'passe-compose')).toEqual([
      "j'ai fini", 'tu as fini', 'il a fini', 'elle a fini', 'on a fini',
      'nous avons fini', 'vous avez fini', 'ils ont fini', 'elles ont fini',
    ])
    expect(text('finir', 'passe-compose', { pronoun: 'nous', gender: 'm' }, 'jamais')).toBe("nous n'avons jamais fini")
    expect(text('finir', 'futur-proche', { pronoun: 'je' }, 'pas')).toBe('je ne vais pas finir')
  })

  it('attendre (-re, vendre type)', () => {
    expect(table('attendre', 'present')).toEqual([
      "j'attends", 'tu attends', 'il attend', 'elle attend', 'on attend',
      'nous attendons', 'vous attendez', 'ils attendent', 'elles attendent',
    ])
    expect(table('attendre', 'passe-compose')).toEqual([
      "j'ai attendu", 'tu as attendu', 'il a attendu', 'elle a attendu', 'on a attendu',
      'nous avons attendu', 'vous avez attendu', 'ils ont attendu', 'elles ont attendu',
    ])
    expect(text('attendre', 'present', { pronoun: 'je' }, 'pas')).toBe("je n'attends pas")
    expect(text('attendre', 'passe-recent', { pronoun: 'il' })).toBe("il vient d'attendre")
  })

  it('habiter and hurler (mute and aspirated h)', () => {
    expect(table('habiter', 'present')).toEqual([
      "j'habite", 'tu habites', 'il habite', 'elle habite', 'on habite',
      'nous habitons', 'vous habitez', 'ils habitent', 'elles habitent',
    ])
    expect(text('habiter', 'present', { pronoun: 'je' }, 'pas')).toBe("je n'habite pas")
    expect(text('habiter', 'passe-recent', { pronoun: 'je' })).toBe("je viens d'habiter")
    expect(text('hurler', 'present', { pronoun: 'je' })).toBe('je hurle')
    expect(text('hurler', 'present', { pronoun: 'je' }, 'pas')).toBe('je ne hurle pas')
    expect(text('hurler', 'passe-recent', { pronoun: 'je' })).toBe('je viens de hurler')
    expect(text('hurler', 'passe-compose', { pronoun: 'je', gender: 'm' })).toBe("j'ai hurlé")
  })
})

describe('irregular verbs', () => {
  it('aller (être)', () => {
    expect(table('aller', 'present')).toEqual([
      'je vais', 'tu vas', 'il va', 'elle va', 'on va', 'nous allons', 'vous allez', 'ils vont', 'elles vont',
    ])
    expect(table('aller', 'passe-compose')).toEqual([
      'je suis allé', 'tu es allé', 'il est allé', 'elle est allée', 'on est allé',
      'nous sommes allés', 'vous êtes allés', 'ils sont allés', 'elles sont allées',
    ])
    expect(table('aller', 'passe-compose', 'f', 'pas')).toEqual([
      'je ne suis pas allée', "tu n'es pas allée", "il n'est pas allé", "elle n'est pas allée",
      "on n'est pas allé", 'nous ne sommes pas allées', "vous n'êtes pas allées", 'ils ne sont pas allés',
      'elles ne sont pas allées',
    ])
    expect(text('aller', 'present', { pronoun: 'nous' }, 'pas')).toBe("nous n'allons pas")
    expect(text('aller', 'futur-proche', { pronoun: 'je' })).toBe('je vais aller')
    expect(text('aller', 'passe-recent', { pronoun: 'je' })).toBe("je viens d'aller")
  })

  it('partir (être)', () => {
    expect(table('partir', 'present')).toEqual([
      'je pars', 'tu pars', 'il part', 'elle part', 'on part', 'nous partons', 'vous partez', 'ils partent',
      'elles partent',
    ])
    expect(table('partir', 'passe-compose', 'f')).toEqual([
      'je suis partie', 'tu es partie', 'il est parti', 'elle est partie', 'on est parti',
      'nous sommes parties', 'vous êtes parties', 'ils sont partis', 'elles sont parties',
    ])
    expect(text('partir', 'passe-compose', { pronoun: 'elle' }, 'pas')).toBe("elle n'est pas partie")
    expect(text('partir', 'passe-recent', { pronoun: 'ils' })).toBe('ils viennent de partir')
  })

  it('faire, prendre, voir, boire (avoir)', () => {
    expect(table('faire', 'present')).toEqual([
      'je fais', 'tu fais', 'il fait', 'elle fait', 'on fait', 'nous faisons', 'vous faites', 'ils font', 'elles font',
    ])
    expect(table('faire', 'passe-compose')).toEqual([
      "j'ai fait", 'tu as fait', 'il a fait', 'elle a fait', 'on a fait',
      'nous avons fait', 'vous avez fait', 'ils ont fait', 'elles ont fait',
    ])
    expect(table('prendre', 'present')).toEqual([
      'je prends', 'tu prends', 'il prend', 'elle prend', 'on prend',
      'nous prenons', 'vous prenez', 'ils prennent', 'elles prennent',
    ])
    expect(text('prendre', 'passe-compose', { pronoun: 'elles' })).toBe('elles ont pris')
    expect(table('voir', 'present')).toEqual([
      'je vois', 'tu vois', 'il voit', 'elle voit', 'on voit', 'nous voyons', 'vous voyez', 'ils voient', 'elles voient',
    ])
    expect(text('voir', 'passe-compose', { pronoun: 'je', gender: 'f' }, 'jamais')).toBe("je n'ai jamais vu")
    expect(table('boire', 'present')).toEqual([
      'je bois', 'tu bois', 'il boit', 'elle boit', 'on boit', 'nous buvons', 'vous buvez', 'ils boivent', 'elles boivent',
    ])
    expect(text('boire', 'passe-compose', { pronoun: 'vous', gender: 'm', number: 'pl' })).toBe('vous avez bu')
    expect(text('faire', 'futur-proche', { pronoun: 'ils' }, 'plus')).toBe('ils ne vont plus faire')
  })

  it('avoir and être', () => {
    expect(table('avoir', 'present')).toEqual([
      "j'ai", 'tu as', 'il a', 'elle a', 'on a', 'nous avons', 'vous avez', 'ils ont', 'elles ont',
    ])
    expect(table('avoir', 'passe-compose')).toEqual([
      "j'ai eu", 'tu as eu', 'il a eu', 'elle a eu', 'on a eu', 'nous avons eu', 'vous avez eu', 'ils ont eu',
      'elles ont eu',
    ])
    expect(text('avoir', 'present', { pronoun: 'je' }, 'pas')).toBe("je n'ai pas")
    expect(text('avoir', 'passe-recent', { pronoun: 'je' })).toBe("je viens d'avoir")
    expect(table('etre', 'present')).toEqual([
      'je suis', 'tu es', 'il est', 'elle est', 'on est', 'nous sommes', 'vous êtes', 'ils sont', 'elles sont',
    ])
    expect(table('etre', 'passe-compose')).toEqual([
      "j'ai été", 'tu as été', 'il a été', 'elle a été', 'on a été', 'nous avons été', 'vous avez été', 'ils ont été',
      'elles ont été',
    ])
    expect(text('etre', 'present', { pronoun: 'vous' }, 'pas')).toBe("vous n'êtes pas")
    expect(text('etre', 'passe-recent', { pronoun: 'je' })).toBe("je viens d'être")
  })
})

describe('agreement with the subject', () => {
  const cases: [Subject, string, string][] = [
    [{ pronoun: 'je', gender: 'm' }, 'je suis allé', 'je me suis levé'],
    [{ pronoun: 'je', gender: 'f' }, 'je suis allée', 'je me suis levée'],
    [{ pronoun: 'tu', gender: 'm' }, 'tu es allé', "tu t'es levé"],
    [{ pronoun: 'tu', gender: 'f' }, 'tu es allée', "tu t'es levée"],
    [{ pronoun: 'il' }, 'il est allé', "il s'est levé"],
    [{ pronoun: 'elle' }, 'elle est allée', "elle s'est levée"],
    [{ pronoun: 'on' }, 'on est allé', "on s'est levé"],
    [{ pronoun: 'on', gender: 'm', number: 'pl' }, 'on est allés', "on s'est levés"],
    [{ pronoun: 'on', gender: 'f', number: 'pl' }, 'on est allées', "on s'est levées"],
    [{ pronoun: 'on', gender: 'f' }, 'on est allée', "on s'est levée"],
    [{ pronoun: 'nous', gender: 'm' }, 'nous sommes allés', 'nous nous sommes levés'],
    [{ pronoun: 'nous', gender: 'f' }, 'nous sommes allées', 'nous nous sommes levées'],
    [{ pronoun: 'vous', gender: 'm', number: 'sg' }, 'vous êtes allé', 'vous vous êtes levé'],
    [{ pronoun: 'vous', gender: 'f', number: 'sg' }, 'vous êtes allée', 'vous vous êtes levée'],
    [{ pronoun: 'vous', gender: 'm', number: 'pl' }, 'vous êtes allés', 'vous vous êtes levés'],
    [{ pronoun: 'vous', gender: 'f', number: 'pl' }, 'vous êtes allées', 'vous vous êtes levées'],
    [{ pronoun: 'ils' }, 'ils sont allés', 'ils se sont levés'],
    [{ pronoun: 'elles' }, 'elles sont allées', 'elles se sont levées'],
  ]

  it.each(cases)('%o', (subject, aller, seLever) => {
    expect(text('aller', 'passe-compose', subject)).toBe(aller)
    expect(text('se-lever', 'passe-compose', subject)).toBe(seLever)
  })

  it('does not add s to a masculine plural participle ending in -s', () => {
    expect(text('s-asseoir', 'passe-compose', { pronoun: 'ils' })).toBe('ils se sont assis')
    expect(text('s-asseoir', 'passe-compose', { pronoun: 'elles' })).toBe('elles se sont assises')
    expect(text('s-asseoir', 'passe-compose', { pronoun: 'elle' })).toBe("elle s'est assise")
    expect(text('s-asseoir', 'passe-compose', { pronoun: 'il' })).toBe("il s'est assis")
  })

  it('records where the gender and number came from', () => {
    const facts = (subject: Subject) =>
      conj('aller', 'passe-compose', subject).steps.find((s) => s.rule === R.agreementEtre)?.facts
    expect(facts({ pronoun: 'on' })).toMatchObject({ gender: 'm', number: 'sg', genderSource: 'on-default', numberSource: 'on-default', ending: '' })
    expect(facts({ pronoun: 'elles' })).toMatchObject({ genderSource: 'pronoun', numberSource: 'pronoun', ending: 'es' })
    expect(facts({ pronoun: 'vous', gender: 'f', number: 'sg' })).toMatchObject({ genderSource: 'request', ending: 'e' })
  })

  it('needs the gender of je, tu, nous and vous in the passé composé', () => {
    for (const pronoun of ['je', 'tu', 'nous', 'vous'] as const) {
      expect(() => text('aller', 'passe-compose', { pronoun, number: pronoun === 'vous' ? 'pl' : undefined })).toThrow(
        /needs a gender/,
      )
      expect(() => text('finir', 'passe-compose', { pronoun, number: pronoun === 'vous' ? 'pl' : undefined })).toThrow(
        /needs a gender/,
      )
    }
    expect(() => text('aller', 'passe-compose', { pronoun: 'vous', gender: 'f' })).toThrow(/needs a number/)
    expect(text('aller', 'present', { pronoun: 'je' })).toBe('je vais')
  })

  it('rejects a gender or number the pronoun contradicts', () => {
    expect(() => text('aller', 'present', { pronoun: 'elle', gender: 'm' })).toThrow(/always gender "f"/)
    expect(() => text('aller', 'present', { pronoun: 'ils', gender: 'f' })).toThrow(/always gender "m"/)
    expect(() => text('aller', 'present', { pronoun: 'nous', number: 'sg' })).toThrow(/always number "pl"/)
    expect(() => text('aller', 'present', { pronoun: 'je', number: 'pl' })).toThrow(/always number "sg"/)
  })
})

describe('derivation', () => {
  const rules = (c: Conjugation) => c.steps.map((s) => s.rule)
  const stepOf = (c: Conjugation, rule: string) => {
    const found = c.steps.find((s) => s.rule === rule)
    if (found === undefined) throw new Error(`no step ${rule} in ${c.text}`)
    return found
  }

  it('je me lève: stem change, endings, reflexive, no elision', () => {
    const c = conj('se-lever', 'present', { pronoun: 'je' })
    expect(rules(c)).toEqual([
      R.subjectPerson, R.stemAcheter, R.presentEr, R.reflexivePronoun, R.elisionJe, R.elisionReflexive,
    ])
    expect(stepOf(c, R.stemAcheter)).toMatchObject({ input: 'lev', output: 'lèv', applied: true, because: 'boot-person' })
    expect(stepOf(c, R.presentEr)).toMatchObject({ input: 'lèv', output: 'lève', facts: { ending: 'e' } })
    expect(stepOf(c, R.reflexivePronoun)).toMatchObject({ output: 'me', because: 'pronominal' })
    expect(stepOf(c, R.elisionReflexive)).toMatchObject({ applied: false, because: 'consonant', facts: { next: 'lève' } })
    expect(stepOf(c, R.elisionJe)).toMatchObject({ applied: false, because: 'consonant', facts: { next: 'me' } })
    expect(c.parts).toEqual([
      { role: 'subject', text: 'je' },
      { role: 'reflexive', text: 'me' },
      { role: 'verb', text: 'lève' },
    ])
  })

  it('nous nous levons: no stem change for nous', () => {
    const c = conj('se-lever', 'present', { pronoun: 'nous' })
    expect(stepOf(c, R.stemAcheter)).toMatchObject({ input: 'lev', output: 'lev', applied: false, because: 'nous-vous' })
    expect(rules(c)).not.toContain(R.elisionReflexive)
  })

  it('elision reasons: vowel, mute h, aspirated h', () => {
    expect(stepOf(conj('s-amuser', 'present', { pronoun: 'je' }), R.elisionReflexive)).toMatchObject({
      input: 'me', output: "m'", applied: true, because: 'vowel', facts: { next: 'amuse' },
    })
    expect(stepOf(conj('s-habiller', 'present', { pronoun: 'il' }), R.elisionReflexive)).toMatchObject({
      output: "s'", applied: true, because: 'mute-h',
    })
    expect(stepOf(conj('se-hater', 'present', { pronoun: 'je' }), R.elisionReflexive)).toMatchObject({
      output: 'me', applied: false, because: 'aspirated-h',
    })
    expect(stepOf(conj('acheter', 'present', { pronoun: 'je' }), R.elisionJe)).toMatchObject({
      output: "j'", applied: true, because: 'vowel',
    })
    expect(stepOf(conj('habiter', 'passe-recent', { pronoun: 'je' }), R.elisionDe)).toMatchObject({
      output: "d'", applied: true, because: 'mute-h',
    })
    expect(stepOf(conj('aller', 'present', { pronoun: 'nous' }, 'pas'), R.elisionNe)).toMatchObject({
      output: "n'", applied: true, because: 'vowel', facts: { next: 'allons' },
    })
  })

  it('nous mangeons and nous commençons', () => {
    expect(stepOf(conj('manger', 'present', { pronoun: 'nous' }), R.spellingGer)).toMatchObject({
      input: 'mang', output: 'mange', because: 'before-o',
    })
    expect(stepOf(conj('commencer', 'present', { pronoun: 'nous' }), R.spellingCer)).toMatchObject({
      input: 'commenc', output: 'commenç', because: 'before-o',
    })
    expect(rules(conj('manger', 'present', { pronoun: 'vous' }))).not.toContain(R.spellingGer)
  })

  it('irregular forms and group endings', () => {
    expect(stepOf(conj('faire', 'present', { pronoun: 'vous' }), R.presentIrregular)).toMatchObject({
      output: 'faites', because: 'verb-data',
    })
    expect(rules(conj('finir', 'present', { pronoun: 'il' }))).toContain(R.presentIr)
    expect(rules(conj('attendre', 'present', { pronoun: 'il' }))).toContain(R.presentRe)
  })

  it('elle ne s\'est pas levée: auxiliary, agreement, negation', () => {
    const c = conj('se-lever', 'passe-compose', { pronoun: 'elle' }, 'pas')
    expect(c.text).toBe("elle ne s'est pas levée")
    expect(stepOf(c, R.auxiliaryPronominal)).toMatchObject({
      output: 'être', because: 'pronominal', facts: { auxiliary: 'etre' },
    })
    expect(stepOf(c, R.passeCompose)).toMatchObject({ input: 'être', output: 'est' })
    expect(stepOf(c, R.participle)).toMatchObject({ output: 'levé', because: 'verb-data' })
    expect(stepOf(c, R.agreementEtre)).toMatchObject({
      input: 'levé', output: 'levée', because: 'subject', facts: { gender: 'f', number: 'sg', ending: 'e' },
    })
    expect(stepOf(c, R.negationCompound)).toMatchObject({ input: 'pas', facts: { around: 'est' } })
    expect(rules(c)).toContain(R.negationReflexive)
    expect(c.parts.map((p) => p.role)).toEqual(['subject', 'ne', 'reflexive', 'auxiliary', 'negation', 'participle'])
    expect(c.parts.map((p) => p.text)).toEqual(['elle', 'ne', "s'", 'est', 'pas', 'levée'])
  })

  it('auxiliary être and avoir from the verb data', () => {
    const aller = conj('aller', 'passe-compose', { pronoun: 'il' })
    expect(stepOf(aller, R.auxiliaryEtre)).toMatchObject({ output: 'être', because: 'verb-data' })
    const manger = conj('manger', 'passe-compose', { pronoun: 'elle' })
    expect(stepOf(manger, R.auxiliaryAvoir)).toMatchObject({ output: 'avoir', because: 'verb-data' })
    expect(stepOf(manger, R.noAgreementAvoir)).toMatchObject({ output: 'mangé', because: 'avoir' })
  })

  it('futur proche and passé récent: structure and reflexive before the infinitive', () => {
    const fp = conj('se-lever', 'futur-proche', { pronoun: 'je' }, 'pas')
    expect(fp.parts.map((p) => p.role)).toEqual(['subject', 'ne', 'helper', 'negation', 'reflexive', 'infinitive'])
    expect(stepOf(fp, R.futurProche)).toMatchObject({ input: 'aller', output: 'vais' })
    expect(stepOf(fp, R.reflexiveInfinitive)).toMatchObject({ input: 'me', output: 'me', facts: { infinitive: 'lever' } })
    expect(rules(fp)).not.toContain(R.negationReflexive)
    const pr = conj('s-habiller', 'passe-recent', { pronoun: 'je' })
    expect(pr.text).toBe("je viens de m'habiller")
    expect(pr.parts.map((p) => p.role)).toEqual(['subject', 'helper', 'de', 'reflexive', 'infinitive'])
    expect(stepOf(pr, R.passeRecent)).toMatchObject({ input: 'venir', output: 'viens' })
    expect(stepOf(pr, R.elisionDe)).toMatchObject({ applied: false, because: 'consonant', facts: { next: "m'" } })
  })

  it('subject person: elle and on take the il form', () => {
    expect(stepOf(conj('faire', 'present', { pronoun: 'on' }), R.subjectPerson)).toMatchObject({ input: 'on', output: 'il' })
    expect(stepOf(conj('faire', 'present', { pronoun: 'elles' }), R.subjectPerson)).toMatchObject({ input: 'elles', output: 'ils' })
  })

  it('all steps are unflipped in a correct answer', () => {
    const c = conj('se-lever', 'passe-compose', { pronoun: 'elle' }, 'pas')
    expect(c.flipped).toEqual([])
    expect(c.steps.every((s) => !s.flipped)).toBe(true)
  })
})

describe('flipped rules (plausible wrong forms)', () => {
  const je: Subject = { pronoun: 'je', gender: 'm' }
  const elle: Subject = { pronoun: 'elle' }

  it('auxiliary', () => {
    expect(flipped('se-lever', 'passe-compose', je, [R.auxiliaryPronominal])).toBe("je m'ai levé")
    expect(flipped('aller', 'passe-compose', elle, [R.auxiliaryEtre])).toBe('elle a allé')
    expect(flipped('manger', 'passe-compose', elle, [R.auxiliaryAvoir])).toBe('elle est mangée')
    expect(flipped('se-lever', 'passe-compose', je, [R.auxiliaryPronominal, R.elisionReflexive])).toBe('je me ai levé')
  })

  it('agreement', () => {
    expect(flipped('se-lever', 'passe-compose', elle, [R.agreementEtre])).toBe("elle s'est levé")
    expect(flipped('manger', 'passe-compose', elle, [R.noAgreementAvoir])).toBe('elle a mangée')
    expect(flipped('se-brosser-les-dents', 'passe-compose', elle, [R.noAgreementDirectObject])).toBe(
      "elle s'est brossée les dents",
    )
  })

  it('elision', () => {
    expect(flipped('s-amuser', 'present', je, [R.elisionReflexive])).toBe('je me amuse')
    expect(flipped('acheter', 'present', je, [R.elisionJe])).toBe('je achète')
    expect(flipped('acheter', 'present', je, [R.elisionNe], 'pas')).toBe('je ne achète pas')
    expect(flipped('habiter', 'passe-recent', je, [R.elisionDe])).toBe('je viens de habiter')
  })

  it('stem change and spelling', () => {
    expect(flipped('se-lever', 'present', je, [R.stemAcheter])).toBe('je me leve')
    expect(flipped('se-lever', 'present', { pronoun: 'nous' }, [R.stemAcheter])).toBe('nous nous lèvons')
    expect(flipped('se-secher', 'present', je, [R.stemRepeter])).toBe('je me séche')
    expect(flipped('s-appeler', 'present', je, [R.stemAppeler])).toBe("je m'appele")
    expect(flipped('s-ennuyer', 'present', je, [R.stemPayer])).toBe("je m'ennuye")
    expect(flipped('manger', 'present', { pronoun: 'nous' }, [R.spellingGer])).toBe('nous mangons')
    expect(flipped('commencer', 'present', { pronoun: 'nous' }, [R.spellingCer])).toBe('nous commencons')
  })

  it('reflexive pronoun', () => {
    expect(flipped('se-lever', 'futur-proche', je, [R.reflexivePronoun])).toBe('je vais lever')
    expect(flipped('se-lever', 'futur-proche', je, [R.reflexiveInfinitive])).toBe('je vais se lever')
    expect(flipped('s-habiller', 'passe-recent', je, [R.reflexiveInfinitive])).toBe("je viens de s'habiller")
    expect(flipped('se-lever', 'present', je, [R.reflexivePronoun])).toBe('je lève')
  })

  it('negation placement', () => {
    expect(flipped('se-lever', 'futur-proche', je, [R.negationCompound], 'pas')).toBe('je ne vais me lever pas')
    expect(flipped('se-lever', 'passe-compose', elle, [R.negationCompound], 'pas')).toBe("elle ne s'est levée pas")
    expect(flipped('se-lever', 'present', je, [R.negationReflexive], 'pas')).toBe('je me ne lève pas')
    expect(flipped('se-lever', 'passe-compose', elle, [R.negationReflexive], 'pas')).toBe("elle se n'est pas levée")
  })

  it('marks the flipped steps', () => {
    const c = conjugate(verbs, { verb: verb('se-lever'), tense: 'passe-compose', subject: elle, flip: [R.agreementEtre] })
    expect(c.flipped).toEqual([R.agreementEtre])
    expect(c.steps.find((s) => s.rule === R.agreementEtre)).toMatchObject({ flipped: true, applied: false })
  })

  it('rejects a rule that cannot be flipped or does not occur', () => {
    expect(() => flipped('se-lever', 'present', je, [R.presentEr])).toThrow(/cannot be flipped/)
    expect(() => flipped('se-lever', 'present', je, [R.auxiliaryPronominal])).toThrow(/does not occur/)
    expect(() => flipped('manger', 'present', je, [R.reflexivePronoun])).toThrow(/does not occur/)
  })
})

describe('negation word before the helper (negation-before-auxiliary)', () => {
  const je: Subject = { pronoun: 'je', gender: 'm' }
  const elle: Subject = { pronoun: 'elle' }
  const before = [R.negationBeforeAuxiliary]
  const flip = (id: string, tense: Tense, subject: Subject, negation: NegationWord, rules: ConjugationRequest['flip'] = before) =>
    conjugate(verbs, { verb: verb(id), tense, subject, negation, flip: rules })
  const stepOf = (c: Conjugation, rule: string) => c.steps.find((s) => s.rule === rule)

  it('passé composé, with n\' written in full again before pas', () => {
    expect(text('acheter', 'passe-compose', je, 'pas')).toBe("je n'ai pas acheté")
    expect(flip('acheter', 'passe-compose', je, 'pas').text).toBe('je ne pas ai acheté')
    expect(flip('aller', 'passe-compose', elle, 'jamais').text).toBe('elle ne jamais est allée')
    expect(flip('manger', 'passe-compose', elle, 'plus').text).toBe('elle ne plus a mangé')
  })

  it('passé composé of pronominal verbs: the reflexive is written in full before pas', () => {
    expect(flip('se-lever', 'passe-compose', elle, 'pas').text).toBe('elle ne se pas est levée')
    expect(flip('s-amuser', 'passe-compose', je, 'jamais').text).toBe('je ne me jamais suis amusé')
    expect(flip('se-lever', 'passe-compose', elle, 'pas', [R.negationBeforeAuxiliary, R.negationReflexive]).text).toBe(
      'elle se ne pas est levée',
    )
  })

  it('futur proche', () => {
    expect(flip('manger', 'futur-proche', je, 'pas').text).toBe('je ne pas vais manger')
    expect(flip('aller', 'futur-proche', elle, 'plus').text).toBe('elle ne plus va aller')
    expect(flip('se-lever', 'futur-proche', je, 'pas').text).toBe('je ne pas vais me lever')
    expect(flip('s-amuser', 'futur-proche', je, 'jamais').text).toBe("je ne jamais vais m'amuser")
  })

  it('passé récent, with de still elided before a vowel', () => {
    expect(flip('manger', 'passe-recent', je, 'pas').text).toBe('je ne pas viens de manger')
    expect(flip('acheter', 'passe-recent', je, 'pas').text).toBe("je ne pas viens d'acheter")
    expect(flip('se-lever', 'passe-recent', je, 'pas').text).toBe('je ne pas viens de me lever')
    expect(flip('s-habiller', 'passe-recent', elle, 'jamais').text).toBe("elle ne jamais vient de s'habiller")
  })

  it('records the place of the negation word next to negation-compound', () => {
    const correct = conj('se-lever', 'passe-compose', elle, 'pas')
    expect(stepOf(correct, R.negationBeforeAuxiliary)).toMatchObject({
      part: 'negation', input: 'pas', output: 'est pas', applied: true, because: 'tense', flipped: false, facts: { around: 'est' },
    })
    const rules = correct.steps.map((s) => s.rule)
    expect(rules.indexOf(R.negationBeforeAuxiliary)).toBe(rules.indexOf(R.negationCompound) + 1)
    expect(stepOf(conj('se-lever', 'futur-proche', je, 'pas'), R.negationBeforeAuxiliary)).toMatchObject({
      output: 'vais pas', facts: { around: 'vais' },
    })
  })

  it('marks the flipped step and elides ne by the changed form', () => {
    const wrong = flip('acheter', 'passe-compose', je, 'pas')
    expect(stepOf(wrong, R.negationBeforeAuxiliary)).toMatchObject({ output: 'pas ai', applied: false, flipped: true })
    expect(stepOf(wrong, R.elisionNe)).toMatchObject({ applied: false, because: 'consonant', facts: { next: 'pas' } })
    expect(wrong.parts.map((p) => p.role)).toEqual(['subject', 'ne', 'negation', 'auxiliary', 'participle'])
  })

  it('leaves out the other placement rule when one of them is flipped', () => {
    expect(flip('acheter', 'passe-compose', je, 'pas').steps.map((s) => s.rule)).not.toContain(R.negationCompound)
    const after = flip('acheter', 'passe-compose', je, 'pas', [R.negationCompound])
    expect(after.text).toBe("je n'ai acheté pas")
    expect(after.steps.map((s) => s.rule)).not.toContain(R.negationBeforeAuxiliary)
  })

  it('rejects both placement flips together', () => {
    expect(() => flip('acheter', 'passe-compose', je, 'pas', [R.negationCompound, R.negationBeforeAuxiliary])).toThrow(
      /cannot be flipped together/,
    )
  })

  it('does not occur in the présent or without negation', () => {
    expect(conj('manger', 'present', je, 'pas').steps.map((s) => s.rule)).not.toContain(R.negationBeforeAuxiliary)
    expect(() => flip('manger', 'present', je, 'pas')).toThrow(/does not occur/)
    expect(() => flipped('manger', 'passe-compose', je, before)).toThrow(/does not occur/)
  })
})

describe('ruleVariants', () => {
  it('lists the answer with each flippable rule reversed, without the correct answer', () => {
    const request: ConjugationRequest = {
      verb: verb('se-lever'),
      tense: 'passe-compose',
      subject: { pronoun: 'elle' },
      negation: 'pas',
    }
    const variants = new Map(ruleVariants(verbs, request).map((v) => [v.rule, v.conjugation.text]))
    expect(variants.get(R.auxiliaryPronominal)).toBe("elle ne s'a pas levé")
    expect(variants.get(R.agreementEtre)).toBe("elle ne s'est pas levé")
    expect(variants.get(R.negationCompound)).toBe("elle ne s'est levée pas")
    expect(variants.get(R.negationReflexive)).toBe("elle se n'est pas levée")
    expect(variants.get(R.negationBeforeAuxiliary)).toBe('elle ne se pas est levée')
    expect(variants.get(R.elisionReflexive)).toBe('elle ne se est pas levée')
    expect([...variants.values()]).not.toContain("elle ne s'est pas levée")
  })

  it('leaves out variants that are also correct (je paye)', () => {
    const variants = ruleVariants(verbs, { verb: verb('payer'), tense: 'present', subject: { pronoun: 'je' } })
    expect(variants.map((v) => v.conjugation.text)).not.toContain('je paye')
  })

  it('leaves out variants equal to the answer (no agreement for il)', () => {
    const variants = ruleVariants(verbs, { verb: verb('aller'), tense: 'passe-compose', subject: { pronoun: 'il' } })
    expect(variants.map((v) => v.rule)).not.toContain(R.agreementEtre)
  })

  it('requires a request without flips', () => {
    expect(() =>
      ruleVariants(verbs, { verb: verb('manger'), tense: 'present', subject: { pronoun: 'je' }, flip: [R.elisionJe] }),
    ).toThrow(/without flip/)
  })
})

describe('invalid input', () => {
  it('rejects a tense the verb is not practised in', () => {
    expect(() => text('parler', 'futur-proche', { pronoun: 'je' })).toThrow(/not practised in tense "futur-proche"/)
  })

  it('rejects a missing or wrong helper verb', () => {
    const withoutAller = verbs.filter((v) => v.id !== 'aller')
    expect(() =>
      conjugate(withoutAller, { verb: verb('se-lever'), tense: 'futur-proche', subject: { pronoun: 'je' } }),
    ).toThrow(/helper verb "aller" \(aller\) is missing/)
    const wrongVenir = verbs.map((v) => (v.id === 'venir' ? { ...v, infinitive: 'devenir' } : v))
    expect(() =>
      conjugate(wrongVenir, { verb: verb('se-lever'), tense: 'passe-recent', subject: { pronoun: 'je' } }),
    ).toThrow(/reserved for the helper verb venir/)
    const noEtreForms = verbs.map((v) => (v.id === 'etre' ? { ...v, present: undefined } : v))
    expect(() =>
      conjugate(noEtreForms, { verb: verb('aller'), tense: 'passe-compose', subject: { pronoun: 'il' } }),
    ).toThrow(/helper verb "etre" \(être\) has no présent forms/)
  })

  it('rejects unknown subjects, tenses and negations', () => {
    expect(() => text('manger', 'present', { pronoun: 'vos' as Subject['pronoun'] })).toThrow(/unknown subject/)
    expect(() => text('manger', 'futur' as Tense, { pronoun: 'je' })).toThrow(/unknown tense/)
    expect(() => text('manger', 'present', { pronoun: 'je' }, 'rien' as NegationWord)).toThrow(/unknown negation/)
  })

  it('rejects an irregular verb without présent forms', () => {
    const bare = { ...verb('faire'), present: undefined }
    expect(() => conjugate(verbs, { verb: bare, tense: 'present', subject: { pronoun: 'je' } })).toThrow(/no présent forms/)
  })

  it('rejects a regular -re verb outside the -dre model', () => {
    for (const infinitive of ['rompre', 'peindre', 'coudre', 'apprendre']) {
      const odd = { ...verb('attendre'), infinitive }
      expect(() => conjugate(verbs, { verb: odd, tense: 'present', subject: { pronoun: 'il' } })).toThrow(/-dre model/)
    }
  })

  it('rejects a stem change that does not fit the infinitive', () => {
    const odd = { ...verb('manger'), stemChange: 'payer' as const }
    expect(() => conjugate(verbs, { verb: odd, tense: 'present', subject: { pronoun: 'je' } })).toThrow(/does not fit/)
  })

  it('rejects negation that would change the article of the direct object', () => {
    const odd = { ...verb('se-brosser-les-dents'), directObject: 'une dent' }
    expect(() => conjugate(verbs, { verb: odd, tense: 'present', subject: { pronoun: 'je' }, negation: 'pas' })).toThrow(
      /article/,
    )
    expect(conjugate(verbs, { verb: odd, tense: 'present', subject: { pronoun: 'je' } }).text).toBe('je me brosse une dent')
  })
})

describe('rule ids', () => {
  it('are unique kebab-case ids', () => {
    expect(new Set(CONJUGATION_RULE_IDS).size).toBe(CONJUGATION_RULE_IDS.length)
    for (const id of CONJUGATION_RULE_IDS) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    for (const id of FLIPPABLE_RULES) expect(CONJUGATION_RULE_IDS).toContain(id)
  })
})
