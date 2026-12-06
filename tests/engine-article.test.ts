// Expected articles are written by hand from the nouns and countries of proefwerk 1 and checked against French
// grammar references on articles, elision and the h aspiré (see docs/ENGINE.md, Article sources). Words the
// content lacks (aspirated and mute h, y-, a name with an article) come from tests/fixtures/engine/vocab.json.
import { describe, expect, it } from 'vitest'
import { parseProefwerk } from '../src/core/content/validate.ts'
import type { VocabItem } from '../src/core/content/schema.ts'
import {
  ARTICLE_FLIPPABLE_RULES,
  ARTICLE_RULE_IDS,
  ARTICLE_RULES as R,
  articleVariants,
  CONJUGATION_RULE_IDS,
  ENGINE_RULE_IDS,
  joinParts,
  nounArticle,
  pluralArticleVariant,
  PREPOSITION_RULE_IDS,
} from '../src/core/engine/index.ts'
import type { ArticleKind, ArticleRuleId, GrammaticalNumber, NounArticle, NounForm } from '../src/core/engine/index.ts'
import realMetaText from '../content/2026-2027/proefwerk-1/meta.json?raw'
import realVerbsText from '../content/2026-2027/proefwerk-1/verbs.json?raw'
import realVocabText from '../content/2026-2027/proefwerk-1/vocab.json?raw'
import metaText from './fixtures/engine/meta.json?raw'
import vocabText from './fixtures/engine/vocab.json?raw'

const real: readonly VocabItem[] = parseProefwerk(
  { id: 'proefwerk-1', title: 'Proefwerk 1', schoolyear: '2026-2027', visible: false, current: false },
  new Map([
    ['meta.json', realMetaText],
    ['vocab.json', realVocabText],
    // The activities in vocab.json are checked against the verbs they start with.
    ['verbs.json', realVerbsText],
  ]),
).vocab

const fixture: readonly VocabItem[] = parseProefwerk(
  { id: 'engine-test', title: 'Engine', schoolyear: '2026-2027', visible: false, current: false },
  new Map([
    ['meta.json', metaText],
    ['vocab.json', vocabText],
  ]),
).vocab

/** An item of proefwerk 1, or of the engine fixture for the words the content lacks. */
function item(id: string): VocabItem {
  const found = real.find((i) => i.id === id) ?? fixture.find((i) => i.id === id)
  if (found === undefined) throw new Error(`no vocab item "${id}"`)
  return found
}

type Options = { form?: NounForm; number?: GrammaticalNumber; flip?: readonly ArticleRuleId[] }

function article(id: string, kind: ArticleKind, options: Options = {}): NounArticle {
  return nounArticle({ item: item(id), kind, ...options })
}

function phrase(id: string, kind: ArticleKind, options: Options = {}): string {
  return article(id, kind, options).phrase
}

function variants(id: string, kind: ArticleKind, form?: NounForm, number?: GrammaticalNumber): [ArticleRuleId, string][] {
  return articleVariants({ item: item(id), kind, form, number }).map((v) => [v.rule, v.article.phrase])
}

describe('nouns, definite article', () => {
  it('le / la before a consonant', () => {
    expect(phrase('chapeau', 'definite')).toBe('le chapeau')
    expect(phrase('cravate', 'definite')).toBe('la cravate')
    expect(phrase('sac-a-main', 'definite')).toBe('le sac à main')
  })

  it("l' before a vowel, either gender", () => {
    expect(phrase('echarpe', 'definite')).toBe("l'écharpe")
    expect(phrase('accessoire', 'definite')).toBe("l'accessoire")
    expect(phrase('acteur', 'definite')).toBe("l'acteur")
  })

  it("l' before a mute h, le / la before an aspirated h", () => {
    expect(phrase('hotel', 'definite')).toBe("l'hôtel")
    expect(phrase('haricot', 'definite')).toBe('le haricot')
    expect(phrase('hache', 'definite')).toBe('la hache')
  })

  it('les for a plural-only noun, never elided', () => {
    expect(phrase('lunettes-de-soleil', 'definite')).toBe('les lunettes de soleil')
    expect(phrase('vetements', 'definite')).toBe('les vêtements')
  })
})

describe('nouns, indefinite article', () => {
  it('un / une, never elided', () => {
    expect(phrase('chapeau', 'indefinite')).toBe('un chapeau')
    expect(phrase('echarpe', 'indefinite')).toBe('une écharpe')
    expect(phrase('accessoire', 'indefinite')).toBe('un accessoire')
    expect(phrase('haricot', 'indefinite')).toBe('un haricot')
    expect(phrase('hotel', 'indefinite')).toBe('un hôtel')
  })

  it('des for a plural-only noun', () => {
    expect(phrase('lunettes-de-soleil', 'indefinite')).toBe('des lunettes de soleil')
    expect(phrase('vetements', 'indefinite')).toBe('des vêtements')
  })
})

describe('plural form of a noun with plural', () => {
  it('les / des with the plural form, never elided', () => {
    expect(phrase('gant', 'indefinite', { number: 'pl' })).toBe('des gants')
    expect(phrase('gant', 'definite', { number: 'pl' })).toBe('les gants')
    expect(phrase('accessoire', 'definite', { number: 'pl' })).toBe('les accessoires')
    expect(phrase('boucle-d-oreille', 'indefinite', { number: 'pl' })).toBe("des boucles d'oreilles")
    expect(phrase('acteur', 'indefinite', { form: 'm', number: 'pl' })).toBe('des acteurs')
  })

  it('the listed form for sg or no number', () => {
    expect(phrase('gant', 'indefinite')).toBe('un gant')
    expect(phrase('moufle', 'indefinite', { number: 'sg' })).toBe('une moufle')
  })

  it('derives the article from the number alone and echoes the request', () => {
    const result = article('gant', 'indefinite', { number: 'pl' })
    expect(result.number).toBe('pl')
    expect(result.steps).toEqual([expect.objectContaining({ rule: R.indefinite, output: 'des', because: 'plural', facts: { number: 'pl' } })])
    expect(article('gant', 'indefinite').number).toBeNull()
  })

  it('has no rule to flip', () => {
    expect(variants('gant', 'indefinite', undefined, 'pl')).toEqual([])
    expect(variants('accessoire', 'definite', undefined, 'pl')).toEqual([])
    expect(() => phrase('gant', 'indefinite', { number: 'pl', flip: [R.nounGender] })).toThrow(/does not occur/)
    expect(() => phrase('gant', 'indefinite', { number: 'pl', flip: [R.nounPluralOnly] })).toThrow(/does not occur/)
  })

  it('throws for a number the data does not have', () => {
    expect(() => phrase('chapeau', 'indefinite', { number: 'pl' })).toThrow(/has no plural form/)
    expect(() => phrase('vetements', 'indefinite', { number: 'pl' })).toThrow(/has no plural form/)
    expect(() => phrase('vetements', 'indefinite', { number: 'sg' })).toThrow(/only used in the plural/)
    expect(() => phrase('acteur', 'indefinite', { form: 'f', number: 'pl' })).toThrow(/no feminine plural/)
    expect(() => phrase('belgique', 'definite', { number: 'sg' })).toThrow(/pass no number/)
  })
})

describe('masculine and feminine forms', () => {
  it('form f uses the feminine form and gender', () => {
    expect(phrase('acteur', 'indefinite', { form: 'f' })).toBe('une actrice')
    expect(phrase('acteur', 'definite', { form: 'f' })).toBe("l'actrice")
    expect(phrase('belge-inwoner', 'definite', { form: 'f' })).toBe('la Belge')
    expect(phrase('cousin', 'indefinite', { form: 'f' })).toBe('une cousine')
  })

  it('form m or no form uses the listed masculine form', () => {
    expect(phrase('acteur', 'indefinite', { form: 'm' })).toBe('un acteur')
    expect(phrase('acteur', 'indefinite')).toBe('un acteur')
    expect(phrase('belge-inwoner', 'definite', { form: 'm' })).toBe('le Belge')
  })

  it('a form for a noun without feminine throws', () => {
    expect(() => article('chapeau', 'definite', { form: 'm' })).toThrow(/no feminine form/)
    expect(() => article('echarpe', 'definite', { form: 'f' })).toThrow(/no feminine form/)
  })

  it('an unknown form throws', () => {
    expect(() => nounArticle({ item: item('acteur'), kind: 'definite', form: 'x' as NounForm })).toThrow(/unknown form/)
  })
})

describe('countries', () => {
  it('le / la / l\' / les', () => {
    expect(phrase('belgique', 'definite')).toBe('la Belgique')
    expect(phrase('portugal', 'definite')).toBe('le Portugal')
    expect(phrase('mexique', 'definite')).toBe('le Mexique')
    expect(phrase('espagne', 'definite')).toBe("l'Espagne")
    expect(phrase('irak', 'definite')).toBe("l'Irak")
    expect(phrase('pays-bas', 'definite')).toBe('les Pays-Bas')
    expect(phrase('etats-unis', 'definite')).toBe('les États-Unis')
    expect(phrase('hongrie', 'definite')).toBe('la Hongrie')
    expect(phrase('honduras', 'definite')).toBe('le Honduras')
  })

  it('the indefinite article throws', () => {
    expect(() => article('belgique', 'indefinite')).toThrow(/definite article only/)
  })

  it('a form throws', () => {
    expect(() => article('belgique', 'definite', { form: 'f' })).toThrow(/pass no form/)
  })
})

describe('invalid input', () => {
  it('rejects items other than nouns and countries', () => {
    expect(() => article('paris', 'definite')).toThrow(/not a noun or country/)
  })

  it('rejects an unknown kind', () => {
    expect(() => nounArticle({ item: item('chapeau'), kind: 'partitive' as ArticleKind })).toThrow(/unknown article kind/)
  })

  it('rejects words in y-, as the preposition engine does', () => {
    expect(() => article('yaourt', 'indefinite')).toThrow(/words in y- differ/)
    const yemen: VocabItem = { id: 'yemen', pos: 'country', fr: 'Yémen', nl: 'Jemen', gender: 'm', number: 'sg', topic: 'landen', page: 1 }
    expect(() => nounArticle({ item: yemen, kind: 'definite' })).toThrow(/words in y- differ/)
  })

  it('rejects a word that starts with an article', () => {
    expect(() => article('les-vacances', 'definite')).toThrow(/starts with an article/)
  })
})

describe('result shape', () => {
  it('echoes the request and joins the parts', () => {
    const result = article('acteur', 'definite', { form: 'f' })
    expect(result).toMatchObject({ itemId: 'acteur', pos: 'noun', kind: 'definite', form: 'f', text: "l'", alternatives: [], flipped: [] })
    expect(result.parts).toEqual([
      { role: 'article', text: "l'" },
      { role: 'noun', text: 'actrice' },
    ])
    expect(joinParts(result.parts)).toBe(result.phrase)
    expect(article('chapeau', 'definite').form).toBeNull()
  })

  it('a country is the place part', () => {
    expect(article('pays-bas', 'definite').parts).toEqual([
      { role: 'article', text: 'les' },
      { role: 'place', text: 'Pays-Bas' },
    ])
  })
})

describe('derivation', () => {
  function rows(result: NounArticle): string[] {
    return result.steps.map((s) => `${s.rule} ${s.part} ${s.input}>${s.output} ${s.applied ? 'applied' : 'not'} ${s.because}`)
  }

  it("l'écharpe: gender, article, elision", () => {
    expect(rows(article('echarpe', 'definite'))).toEqual([
      'noun-gender noun écharpe>f applied vocab-data',
      'article-definite article écharpe>la applied feminine',
      "elision-article article la>l' applied vowel",
    ])
    expect(article('echarpe', 'definite').steps[2]?.facts).toEqual({ next: 'écharpe' })
  })

  it('le haricot: no elision before an aspirated h', () => {
    expect(rows(article('haricot', 'definite'))).toEqual([
      'noun-gender noun haricot>m applied vocab-data',
      'article-definite article haricot>le applied masculine',
      'elision-article article le>le not aspirated-h',
    ])
  })

  it('une actrice: the gender step records the form, no elision step for un / une', () => {
    const result = article('acteur', 'indefinite', { form: 'f' })
    expect(rows(result)).toEqual(['noun-gender noun actrice>f applied vocab-data', 'article-indefinite article actrice>une applied feminine'])
    expect(result.steps[0]?.facts).toEqual({ gender: 'f', form: 'f' })
  })

  it('des lunettes de soleil: number instead of gender', () => {
    expect(rows(article('lunettes-de-soleil', 'indefinite'))).toEqual([
      'noun-plural-only noun lunettes de soleil>pl applied vocab-data',
      'article-indefinite article lunettes de soleil>des applied plural',
    ])
  })

  it('le Mexique: the country gender rules of the preposition engine', () => {
    expect(rows(article('mexique', 'definite'))).toEqual([
      'country-gender-e place Mexique>f applied ending-e',
      'country-gender-exceptions place f>m applied vocab-data',
      'article-definite article Mexique>le applied masculine',
      'elision-article article le>le not consonant',
    ])
  })

  it('les Pays-Bas: country-plural', () => {
    expect(rows(article('pays-bas', 'definite'))).toEqual([
      'country-plural place Pays-Bas>pl applied vocab-data',
      'article-definite article Pays-Bas>les applied plural',
    ])
  })
})

describe('flipping rules', () => {
  it('noun-gender: le <-> la, un <-> une', () => {
    expect(phrase('chapeau', 'definite', { flip: [R.nounGender] })).toBe('la chapeau')
    expect(phrase('cravate', 'definite', { flip: [R.nounGender] })).toBe('le cravate')
    expect(phrase('echarpe', 'indefinite', { flip: [R.nounGender] })).toBe('un écharpe')
    expect(phrase('acteur', 'indefinite', { form: 'f', flip: [R.nounGender] })).toBe('un actrice')
  })

  it("noun-gender before an elided l' changes nothing", () => {
    expect(phrase('echarpe', 'definite', { flip: [R.nounGender] })).toBe("l'écharpe")
  })

  it('elision-article toggles', () => {
    expect(phrase('echarpe', 'definite', { flip: [R.elisionArticle] })).toBe('la écharpe')
    expect(phrase('chapeau', 'definite', { flip: [R.elisionArticle] })).toBe("l'chapeau")
    expect(phrase('haricot', 'definite', { flip: [R.elisionArticle] })).toBe("l'haricot")
    expect(phrase('hotel', 'definite', { flip: [R.elisionArticle] })).toBe('le hôtel')
  })

  it('noun-plural-only: the noun taken as singular', () => {
    expect(phrase('lunettes-de-soleil', 'definite', { flip: [R.nounPluralOnly] })).toBe('la lunettes de soleil')
    expect(phrase('lunettes-de-soleil', 'indefinite', { flip: [R.nounPluralOnly] })).toBe('une lunettes de soleil')
    expect(phrase('vetements', 'indefinite', { flip: [R.nounPluralOnly] })).toBe('un vêtements')
    expect(phrase('vetements', 'definite', { flip: [R.nounPluralOnly, R.nounGender] })).toBe('la vêtements')
  })

  it('country rules', () => {
    expect(phrase('belgique', 'definite', { flip: [R.countryGenderE] })).toBe('le Belgique')
    expect(phrase('mexique', 'definite', { flip: [R.countryGenderE] })).toBe('le Mexique')
    expect(phrase('mexique', 'definite', { flip: [R.countryGenderExceptions] })).toBe('la Mexique')
    expect(phrase('pays-bas', 'definite', { flip: [R.countryPlural] })).toBe('le Pays-Bas')
    expect(phrase('etats-unis', 'definite', { flip: [R.countryPlural] })).toBe("l'États-Unis")
    expect(phrase('espagne', 'definite', { flip: [R.elisionArticle] })).toBe('la Espagne')
  })

  it('records the flipped steps', () => {
    const result = article('chapeau', 'definite', { flip: [R.nounGender] })
    expect(result.flipped).toEqual([R.nounGender])
    expect(result.steps[0]).toMatchObject({ rule: R.nounGender, output: 'f', applied: false, flipped: true })
  })

  it('throws for rules that cannot be flipped or do not occur', () => {
    expect(() => phrase('chapeau', 'definite', { flip: [R.definite] })).toThrow(/cannot be flipped/)
    expect(() => phrase('chapeau', 'indefinite', { flip: [R.elisionArticle] })).toThrow(/does not occur/)
    expect(() => phrase('lunettes-de-soleil', 'definite', { flip: [R.elisionArticle] })).toThrow(/does not occur/)
    expect(() => phrase('lunettes-de-soleil', 'definite', { flip: [R.nounGender] })).toThrow(/does not occur/)
    expect(() => phrase('chapeau', 'definite', { flip: [R.nounPluralOnly] })).toThrow(/does not occur/)
    expect(() => phrase('belgique', 'definite', { flip: [R.nounGender] })).toThrow(/does not occur/)
    expect(() => phrase('chapeau', 'definite', { flip: [R.countryGenderE] })).toThrow(/does not occur/)
    expect(() => phrase('belgique', 'definite', { flip: [R.countryGenderExceptions] })).toThrow(/follows the -e rule/)
  })
})

describe('rule variants', () => {
  it('nouns', () => {
    expect(variants('chapeau', 'definite')).toEqual([
      [R.nounGender, 'la chapeau'],
      [R.elisionArticle, "l'chapeau"],
    ])
    expect(variants('echarpe', 'definite')).toEqual([[R.elisionArticle, 'la écharpe']])
    expect(variants('echarpe', 'indefinite')).toEqual([[R.nounGender, 'un écharpe']])
    expect(variants('haricot', 'definite')).toEqual([
      [R.nounGender, 'la haricot'],
      [R.elisionArticle, "l'haricot"],
    ])
    expect(variants('acteur', 'indefinite', 'f')).toEqual([[R.nounGender, 'un actrice']])
    expect(variants('acteur', 'definite', 'f')).toEqual([[R.elisionArticle, 'la actrice']])
  })

  it('plural-only nouns', () => {
    expect(variants('lunettes-de-soleil', 'definite')).toEqual([[R.nounPluralOnly, 'la lunettes de soleil']])
    expect(variants('lunettes-de-soleil', 'indefinite')).toEqual([[R.nounPluralOnly, 'une lunettes de soleil']])
    expect(variants('vetements', 'indefinite')).toEqual([[R.nounPluralOnly, 'un vêtements']])
  })

  it('countries', () => {
    expect(variants('belgique', 'definite')).toEqual([
      [R.countryGenderE, 'le Belgique'],
      [R.elisionArticle, "l'Belgique"],
    ])
    expect(variants('mexique', 'definite')).toEqual([
      [R.countryGenderExceptions, 'la Mexique'],
      [R.elisionArticle, "l'Mexique"],
    ])
    expect(variants('espagne', 'definite')).toEqual([[R.elisionArticle, 'la Espagne']])
    expect(variants('pays-bas', 'definite')).toEqual([[R.countryPlural, 'le Pays-Bas']])
    expect(variants('etats-unis', 'definite')).toEqual([[R.countryPlural, "l'États-Unis"]])
  })

  it('never repeat a text or the correct answer, and each variant flips one rule, for all of proefwerk 1', () => {
    let checked = 0
    for (const word of real) {
      if (word.pos !== 'noun' && word.pos !== 'country') continue
      const kinds: ArticleKind[] = word.pos === 'country' ? ['definite'] : ['definite', 'indefinite']
      const forms: (NounForm | undefined)[] = word.pos === 'noun' && word.feminine !== undefined ? ['m', 'f'] : [undefined]
      for (const kind of kinds) {
        for (const form of forms) {
          const correct = nounArticle({ item: word, kind, form })
          const list = articleVariants({ item: word, kind, form })
          const texts = list.map((v) => v.article.text)
          expect(new Set(texts).size).toBe(texts.length)
          expect(texts).not.toContain(correct.text)
          for (const v of list) expect(v.article.flipped).toEqual([v.rule])
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(50)
  })

  it('start from the correct answer', () => {
    expect(() => articleVariants({ item: item('chapeau'), kind: 'definite', flip: [R.nounGender] })).toThrow(/without flip/)
  })
})

describe('pluralArticleVariant', () => {
  const other = (id: string, kind: ArticleKind, number?: 'pl') => {
    const variant = pluralArticleVariant({ item: item(id), kind, ...(number === undefined ? {} : { number }) })
    return variant === null ? null : [variant.rule, variant.article.phrase]
  }

  it('gives a plural the other plural article', () => {
    expect(other('gant', 'indefinite', 'pl')).toEqual([R.pluralDesLes, 'les gants'])
    expect(other('gant', 'definite', 'pl')).toEqual([R.pluralDesLes, 'des gants'])
    expect(other('lunettes-de-soleil', 'indefinite')).toEqual([R.pluralDesLes, 'les lunettes de soleil'])
    expect(other('vacances', 'definite')).toEqual([R.pluralDesLes, 'des vacances'])
  })

  it('gives none for a singular or a country', () => {
    expect(other('gant', 'indefinite')).toBeNull()
    expect(other('echarpe', 'definite')).toBeNull()
    expect(other('pays-bas', 'definite')).toBeNull()
  })

  it('starts from the correct answer', () => {
    expect(() => pluralArticleVariant({ item: item('vetements'), kind: 'definite', flip: [R.nounPluralOnly] })).toThrow(/without flip/)
  })
})

describe('rule ids', () => {
  it('lists the article ids, flippable ones among them', () => {
    expect(ARTICLE_RULE_IDS).toEqual([
      'article-definite',
      'article-indefinite',
      'noun-gender',
      'noun-plural-only',
      'elision-article',
      'country-gender-e',
      'country-gender-exceptions',
      'country-plural',
      'article-required',
      'plural-des-les',
    ])
    for (const id of ARTICLE_FLIPPABLE_RULES) expect(ARTICLE_RULE_IDS).toContain(id)
  })

  it('shares the country rules with the preposition engine only', () => {
    const shared = ARTICLE_RULE_IDS.filter((id) => (PREPOSITION_RULE_IDS as readonly string[]).includes(id))
    expect(shared).toEqual(['country-gender-e', 'country-gender-exceptions', 'country-plural'])
    expect(ARTICLE_RULE_IDS.filter((id) => (CONJUGATION_RULE_IDS as readonly string[]).includes(id))).toEqual([])
  })

  it('ENGINE_RULE_IDS holds them once', () => {
    expect(new Set(ENGINE_RULE_IDS).size).toBe(ENGINE_RULE_IDS.length)
    for (const id of ARTICLE_RULE_IDS) expect(ENGINE_RULE_IDS).toContain(id)
  })
})
