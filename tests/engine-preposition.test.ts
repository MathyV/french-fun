// Expected prepositions are written by hand and checked against the OQLF Banque de dépannage linguistique
// ("Les prépositions devant un nom de pays", "Élision avec un nom propre") and French grammar references for
// de / du / des. See docs/ENGINE.md.
import { describe, expect, it } from 'vitest'
import { parseProefwerk } from '../src/core/content/validate.ts'
import type { VocabItem } from '../src/core/content/schema.ts'
import {
  ARTICLE_RULE_IDS,
  CONJUGATION_RULE_IDS,
  ENGINE_RULE_IDS,
  joinParts,
  placePreposition,
  placePrepositionVariants,
  PREPOSITION_FLIPPABLE_RULES,
  PREPOSITION_RULE_IDS,
  PREPOSITION_RULES as R,
} from '../src/core/engine/index.ts'
import type { PlaceDirection, PlacePreposition, PrepositionRuleId } from '../src/core/engine/index.ts'
import metaText from './fixtures/engine/meta.json?raw'
import vocabText from './fixtures/engine/vocab.json?raw'

const vocab: readonly VocabItem[] = parseProefwerk(
  { id: 'engine-test', title: 'Engine', schoolyear: '2026-2027', visible: false, current: false },
  new Map([
    ['meta.json', metaText],
    ['vocab.json', vocabText],
  ]),
).vocab

function place(id: string): VocabItem {
  const found = vocab.find((item) => item.id === id)
  if (found === undefined) throw new Error(`fixture has no vocab item "${id}"`)
  return found
}

function prep(id: string, direction: PlaceDirection, flip?: readonly PrepositionRuleId[]): PlacePreposition {
  return placePreposition({ place: place(id), direction, flip })
}

function phrase(id: string, direction: PlaceDirection, flip?: readonly PrepositionRuleId[]): string {
  return prep(id, direction, flip).phrase
}

function variants(id: string, direction: PlaceDirection): [PrepositionRuleId, string][] {
  return placePrepositionVariants({ place: place(id), direction }).map((v) => [v.rule, v.preposition.phrase])
}

describe('fixture', () => {
  it('is valid content', () => {
    expect(vocab.filter((item) => item.pos === 'country' || item.pos === 'city').length).toBeGreaterThan(20)
  })
})

describe('going to or being in a country', () => {
  it('feminine: en', () => {
    expect(phrase('belgique', 'to')).toBe('en Belgique')
    expect(phrase('france', 'to')).toBe('en France')
    expect(phrase('italie', 'to')).toBe('en Italie')
    expect(phrase('espagne', 'to')).toBe('en Espagne')
    expect(phrase('hongrie', 'to')).toBe('en Hongrie')
  })

  it('masculine: au', () => {
    expect(phrase('portugal', 'to')).toBe('au Portugal')
    expect(phrase('bresil', 'to')).toBe('au Brésil')
  })

  it('masculine before a vowel: en', () => {
    expect(phrase('iran', 'to')).toBe('en Iran')
    expect(phrase('equateur', 'to')).toBe('en Équateur')
  })

  it('masculine before an aspirated h: au', () => {
    expect(phrase('honduras', 'to')).toBe('au Honduras')
  })

  it('masculine exceptions to the -e rule: au', () => {
    expect(phrase('mexique', 'to')).toBe('au Mexique')
    expect(phrase('cambodge', 'to')).toBe('au Cambodge')
    expect(phrase('mozambique', 'to')).toBe('au Mozambique')
    expect(phrase('zimbabwe', 'to')).toBe('au Zimbabwe')
    expect(phrase('bengale', 'to')).toBe('au Bengale')
  })

  it('plural: aux, whatever the gender or first letter', () => {
    expect(phrase('pays-bas', 'to')).toBe('aux Pays-Bas')
    expect(phrase('etats-unis', 'to')).toBe('aux États-Unis')
    expect(phrase('philippines', 'to')).toBe('aux Philippines')
  })
})

describe('coming from a country', () => {
  it('feminine: de, d\' before a vowel, de before an aspirated h', () => {
    expect(phrase('belgique', 'from')).toBe('de Belgique')
    expect(phrase('france', 'from')).toBe('de France')
    expect(phrase('italie', 'from')).toBe("d'Italie")
    expect(phrase('espagne', 'from')).toBe("d'Espagne")
    expect(phrase('hongrie', 'from')).toBe('de Hongrie')
  })

  it('masculine: du', () => {
    expect(phrase('portugal', 'from')).toBe('du Portugal')
    expect(phrase('bresil', 'from')).toBe('du Brésil')
    expect(phrase('honduras', 'from')).toBe('du Honduras')
  })

  it("masculine before a vowel: d'", () => {
    expect(phrase('iran', 'from')).toBe("d'Iran")
    expect(phrase('equateur', 'from')).toBe("d'Équateur")
  })

  it('masculine exceptions to the -e rule: du', () => {
    expect(phrase('mexique', 'from')).toBe('du Mexique')
    expect(phrase('cambodge', 'from')).toBe('du Cambodge')
    expect(phrase('mozambique', 'from')).toBe('du Mozambique')
    expect(phrase('zimbabwe', 'from')).toBe('du Zimbabwe')
    expect(phrase('bengale', 'from')).toBe('du Bengale')
  })

  it('plural: des', () => {
    expect(phrase('pays-bas', 'from')).toBe('des Pays-Bas')
    expect(phrase('etats-unis', 'from')).toBe('des États-Unis')
    expect(phrase('philippines', 'from')).toBe('des Philippines')
  })
})

describe('cities and villages', () => {
  it('to: à', () => {
    expect(phrase('paris', 'to')).toBe('à Paris')
    expect(phrase('amsterdam', 'to')).toBe('à Amsterdam')
    expect(phrase('hambourg', 'to')).toBe('à Hambourg')
    expect(phrase('giverny', 'to')).toBe('à Giverny')
  })

  it("from: de, d' before a vowel, de before an aspirated h", () => {
    expect(phrase('paris', 'from')).toBe('de Paris')
    expect(phrase('amsterdam', 'from')).toBe("d'Amsterdam")
    expect(phrase('hambourg', 'from')).toBe('de Hambourg')
    expect(phrase('giverny', 'from')).toBe('de Giverny')
  })
})

describe('result shape', () => {
  it('text is the preposition, phrase adds the place name, parts join into the phrase', () => {
    const result = prep('italie', 'from')
    expect(result.text).toBe("d'")
    expect(result.phrase).toBe("d'Italie")
    expect(result.parts).toEqual([
      { role: 'preposition', text: "d'" },
      { role: 'place', text: 'Italie' },
    ])
    expect(joinParts(result.parts)).toBe(result.phrase)
    expect(result).toMatchObject({ placeId: 'italie', pos: 'country', direction: 'from', alternatives: [], flipped: [] })
  })

  it('echoes a city and the flips', () => {
    const result = prep('amsterdam', 'from', [R.elisionDe])
    expect(result).toMatchObject({ placeId: 'amsterdam', pos: 'city', direction: 'from', text: 'de', flipped: [R.elisionDe] })
  })
})

describe('derivation', () => {
  type Row = [PrepositionRuleId, string, string, string, boolean, string]
  function rows(result: PlacePreposition): Row[] {
    return result.steps.map((s) => [s.rule, s.part, s.input, s.output, s.applied, s.because])
  }

  it('en Belgique: country, -e rule, no exception, feminine', () => {
    const result = prep('belgique', 'to')
    expect(rows(result)).toEqual([
      [R.countryVsCity, 'place', 'Belgique', 'country', true, 'vocab-data'],
      [R.countryGenderE, 'place', 'Belgique', 'f', true, 'ending-e'],
      [R.countryGenderExceptions, 'place', 'f', 'f', false, 'vocab-data'],
      [R.enFeminine, 'preposition', 'Belgique', 'en', true, 'feminine'],
    ])
    expect(result.steps[1].facts).toEqual({ ending: 'e' })
    expect(result.steps[2].facts).toEqual({ gender: 'f' })
  })

  it('au Mexique: the -e rule predicts feminine, the exception makes it masculine', () => {
    expect(rows(prep('mexique', 'to'))).toEqual([
      [R.countryVsCity, 'place', 'Mexique', 'country', true, 'vocab-data'],
      [R.countryGenderE, 'place', 'Mexique', 'f', true, 'ending-e'],
      [R.countryGenderExceptions, 'place', 'f', 'm', true, 'vocab-data'],
      [R.auMasculine, 'preposition', 'Mexique', 'au', true, 'masculine'],
    ])
    for (const id of ['cambodge', 'mozambique', 'zimbabwe', 'bengale']) {
      const exception = prep(id, 'to').steps.find((s) => s.rule === R.countryGenderExceptions)
      expect(exception).toMatchObject({ input: 'f', output: 'm', applied: true })
    }
  })

  it('du Portugal: masculine by the -e rule, de + le = du', () => {
    const result = prep('portugal', 'from')
    expect(rows(result)).toEqual([
      [R.countryVsCity, 'place', 'Portugal', 'country', true, 'vocab-data'],
      [R.countryGenderE, 'place', 'Portugal', 'm', true, 'other-ending'],
      [R.countryGenderExceptions, 'place', 'm', 'm', false, 'vocab-data'],
      [R.duMasculine, 'preposition', 'Portugal', 'du', true, 'masculine'],
    ])
    expect(result.steps[3].facts).toEqual({ article: 'le' })
  })

  it("d'Iran: masculine before a vowel takes de, which elides", () => {
    expect(rows(prep('iran', 'from'))).toEqual([
      [R.countryVsCity, 'place', 'Iran', 'country', true, 'vocab-data'],
      [R.countryGenderE, 'place', 'Iran', 'm', true, 'other-ending'],
      [R.countryGenderExceptions, 'place', 'm', 'm', false, 'vocab-data'],
      [R.masculineVowel, 'preposition', 'Iran', 'de', true, 'vowel'],
      [R.elisionDe, 'preposition', 'de', "d'", true, 'vowel'],
    ])
  })

  it('au Honduras: the aspirated h blocks en', () => {
    expect(rows(prep('honduras', 'to')).slice(3)).toEqual([
      [R.masculineVowel, 'preposition', 'Honduras', '', false, 'aspirated-h'],
      [R.auMasculine, 'preposition', 'Honduras', 'au', true, 'masculine'],
    ])
  })

  it("d'Italie and de Hongrie: elision before a vowel, none before an aspirated h", () => {
    expect(rows(prep('italie', 'from')).slice(3)).toEqual([
      [R.deFeminine, 'preposition', 'Italie', 'de', true, 'feminine'],
      [R.elisionDe, 'preposition', 'de', "d'", true, 'vowel'],
    ])
    expect(rows(prep('hongrie', 'from')).slice(3)).toEqual([
      [R.deFeminine, 'preposition', 'Hongrie', 'de', true, 'feminine'],
      [R.elisionDe, 'preposition', 'de', 'de', false, 'aspirated-h'],
    ])
  })

  it('aux Pays-Bas and des Pays-Bas: plural, no gender steps', () => {
    expect(rows(prep('pays-bas', 'to'))).toEqual([
      [R.countryVsCity, 'place', 'Pays-Bas', 'country', true, 'vocab-data'],
      [R.countryPlural, 'place', 'Pays-Bas', 'pl', true, 'vocab-data'],
      [R.auxPlural, 'preposition', 'Pays-Bas', 'aux', true, 'plural'],
    ])
    expect(rows(prep('pays-bas', 'from')).slice(2)).toEqual([[R.desPlural, 'preposition', 'Pays-Bas', 'des', true, 'plural']])
  })

  it("à Paris and d'Amsterdam: cities", () => {
    expect(rows(prep('paris', 'to'))).toEqual([[R.aCity, 'preposition', 'Paris', 'à', true, 'city']])
    expect(rows(prep('amsterdam', 'from'))).toEqual([
      [R.deCity, 'preposition', 'Amsterdam', 'de', true, 'city'],
      [R.elisionDe, 'preposition', 'de', "d'", true, 'vowel'],
    ])
    expect(prep('amsterdam', 'from').steps[1].facts).toEqual({ next: 'Amsterdam' })
  })
})

describe('flipping rules', () => {
  it('prep-country-vs-city: the country taken for a city', () => {
    expect(phrase('portugal', 'to', [R.countryVsCity])).toBe('à Portugal')
    expect(phrase('belgique', 'to', [R.countryVsCity])).toBe('à Belgique')
    expect(phrase('pays-bas', 'to', [R.countryVsCity])).toBe('à Pays-Bas')
    expect(phrase('bresil', 'from', [R.countryVsCity])).toBe('de Brésil')
    expect(phrase('iran', 'from', [R.countryVsCity])).toBe("d'Iran")
    const result = prep('portugal', 'to', [R.countryVsCity])
    expect(result.steps.map((s) => s.rule)).toEqual([R.countryVsCity, R.aCity])
    expect(result.steps[0]).toMatchObject({ output: 'city', applied: false, flipped: true })
  })

  it('country-gender-e: the -e rule reversed', () => {
    expect(phrase('belgique', 'to', [R.countryGenderE])).toBe('au Belgique')
    expect(phrase('belgique', 'from', [R.countryGenderE])).toBe('du Belgique')
    expect(phrase('portugal', 'to', [R.countryGenderE])).toBe('en Portugal')
    expect(phrase('hongrie', 'to', [R.countryGenderE])).toBe('au Hongrie')
    // The exception still gives le Mexique its own gender.
    expect(phrase('mexique', 'to', [R.countryGenderE])).toBe('au Mexique')
  })

  it('country-gender-exceptions: the exception missed', () => {
    expect(phrase('mexique', 'to', [R.countryGenderExceptions])).toBe('en Mexique')
    expect(phrase('cambodge', 'to', [R.countryGenderExceptions])).toBe('en Cambodge')
    expect(phrase('mozambique', 'from', [R.countryGenderExceptions])).toBe('de Mozambique')
    expect(phrase('zimbabwe', 'to', [R.countryGenderExceptions])).toBe('en Zimbabwe')
    expect(phrase('bengale', 'to', [R.countryGenderExceptions])).toBe('en Bengale')
  })

  it('country-gender-exceptions cannot be flipped for a country that follows the -e rule', () => {
    expect(() => phrase('belgique', 'to', [R.countryGenderExceptions])).toThrow(/follows the -e rule/)
  })

  it('country-plural: the plural country taken as singular', () => {
    expect(phrase('pays-bas', 'to', [R.countryPlural])).toBe('au Pays-Bas')
    expect(phrase('pays-bas', 'from', [R.countryPlural])).toBe('du Pays-Bas')
    expect(phrase('etats-unis', 'to', [R.countryPlural])).toBe('en États-Unis')
  })

  it('prep-masculine-vowel: toggled', () => {
    expect(phrase('iran', 'to', [R.masculineVowel])).toBe('au Iran')
    expect(phrase('iran', 'from', [R.masculineVowel])).toBe('du Iran')
    expect(phrase('honduras', 'to', [R.masculineVowel])).toBe('en Honduras')
  })

  it('prep-du-masculine and prep-des-plural: contraction missed', () => {
    expect(phrase('bresil', 'from', [R.duMasculine])).toBe('de Brésil')
    expect(phrase('pays-bas', 'from', [R.desPlural])).toBe('de Pays-Bas')
    expect(phrase('etats-unis', 'from', [R.desPlural])).toBe("d'États-Unis")
  })

  it('elision-de: toggled', () => {
    expect(phrase('italie', 'from', [R.elisionDe])).toBe('de Italie')
    expect(phrase('amsterdam', 'from', [R.elisionDe])).toBe('de Amsterdam')
    expect(phrase('iran', 'from', [R.elisionDe])).toBe('de Iran')
    expect(phrase('hongrie', 'from', [R.elisionDe])).toBe("d'Hongrie")
    expect(phrase('paris', 'from', [R.elisionDe])).toBe("d'Paris")
  })

  it('combines flips', () => {
    // The other rules still apply to the changed form: the plain de elides before Iran.
    expect(phrase('iran', 'from', [R.masculineVowel, R.duMasculine])).toBe("d'Iran")
    expect(phrase('iran', 'from', [R.masculineVowel, R.duMasculine, R.elisionDe])).toBe('de Iran')
    expect(phrase('mexique', 'to', [R.countryGenderE, R.countryGenderExceptions])).toBe('au Mexique')
    expect(phrase('pays-bas', 'from', [R.countryPlural, R.duMasculine])).toBe('de Pays-Bas')
  })

  it('rejects rules that cannot be flipped or do not occur', () => {
    expect(() => phrase('belgique', 'to', [R.enFeminine])).toThrow(/cannot be flipped/)
    expect(() => phrase('paris', 'to', [R.countryVsCity])).toThrow(/does not occur/)
    expect(() => phrase('belgique', 'to', [R.countryPlural])).toThrow(/does not occur/)
    expect(() => phrase('pays-bas', 'to', [R.countryGenderE])).toThrow(/does not occur/)
    expect(() => phrase('portugal', 'to', [R.duMasculine])).toThrow(/does not occur/)
    expect(() => phrase('portugal', 'to', [R.masculineVowel])).toThrow(/does not occur/)
    expect(() => phrase('belgique', 'to', [R.elisionDe])).toThrow(/does not occur/)
  })
})

describe('rule variants', () => {
  it('reproduce the feedback table: au Belgique, en Mexique, à Portugal, de Brésil', () => {
    expect(variants('belgique', 'to')).toEqual([
      [R.countryVsCity, 'à Belgique'],
      [R.countryGenderE, 'au Belgique'],
    ])
    expect(variants('mexique', 'to')).toEqual([
      [R.countryVsCity, 'à Mexique'],
      [R.countryGenderExceptions, 'en Mexique'],
    ])
    expect(variants('portugal', 'to')).toEqual([
      [R.countryVsCity, 'à Portugal'],
      [R.countryGenderE, 'en Portugal'],
    ])
    expect(variants('bresil', 'from')).toEqual([[R.duMasculine, 'de Brésil']])
  })

  it('countries, to', () => {
    expect(variants('iran', 'to')).toEqual([
      [R.countryVsCity, 'à Iran'],
      [R.masculineVowel, 'au Iran'],
    ])
    expect(variants('honduras', 'to')).toEqual([
      [R.countryVsCity, 'à Honduras'],
      [R.masculineVowel, 'en Honduras'],
    ])
    expect(variants('italie', 'to')).toEqual([[R.countryVsCity, 'à Italie']])
    expect(variants('hongrie', 'to')).toEqual([
      [R.countryVsCity, 'à Hongrie'],
      [R.countryGenderE, 'au Hongrie'],
    ])
    expect(variants('pays-bas', 'to')).toEqual([
      [R.countryVsCity, 'à Pays-Bas'],
      [R.countryPlural, 'au Pays-Bas'],
    ])
    expect(variants('etats-unis', 'to')).toEqual([
      [R.countryVsCity, 'à États-Unis'],
      [R.countryPlural, 'en États-Unis'],
    ])
    expect(variants('philippines', 'to')).toEqual([
      [R.countryVsCity, 'à Philippines'],
      [R.countryPlural, 'en Philippines'],
    ])
  })

  it('countries, from', () => {
    expect(variants('belgique', 'from')).toEqual([
      [R.countryGenderE, 'du Belgique'],
      [R.elisionDe, "d'Belgique"],
    ])
    expect(variants('portugal', 'from')).toEqual([[R.duMasculine, 'de Portugal']])
    expect(variants('mexique', 'from')).toEqual([[R.duMasculine, 'de Mexique']])
    expect(variants('honduras', 'from')).toEqual([[R.duMasculine, 'de Honduras']])
    expect(variants('iran', 'from')).toEqual([
      [R.masculineVowel, 'du Iran'],
      [R.elisionDe, 'de Iran'],
    ])
    expect(variants('italie', 'from')).toEqual([[R.elisionDe, 'de Italie']])
    expect(variants('hongrie', 'from')).toEqual([
      [R.countryGenderE, 'du Hongrie'],
      [R.elisionDe, "d'Hongrie"],
    ])
    expect(variants('pays-bas', 'from')).toEqual([
      [R.countryPlural, 'du Pays-Bas'],
      [R.desPlural, 'de Pays-Bas'],
    ])
    expect(variants('etats-unis', 'from')).toEqual([[R.desPlural, "d'États-Unis"]])
  })

  it('cities', () => {
    expect(variants('paris', 'to')).toEqual([])
    expect(variants('amsterdam', 'to')).toEqual([])
    expect(variants('paris', 'from')).toEqual([[R.elisionDe, "d'Paris"]])
    expect(variants('amsterdam', 'from')).toEqual([[R.elisionDe, 'de Amsterdam']])
    expect(variants('hambourg', 'from')).toEqual([[R.elisionDe, "d'Hambourg"]])
  })

  it('never repeat a text or the correct answer, and each variant flips one rule', () => {
    for (const item of vocab) {
      if ((item.pos !== 'country' && item.pos !== 'city') || item.id === 'le-havre') continue
      for (const direction of ['to', 'from'] as const) {
        const correct = placePreposition({ place: item, direction })
        const list = placePrepositionVariants({ place: item, direction })
        const texts = list.map((v) => v.preposition.text)
        expect(new Set(texts).size).toBe(texts.length)
        expect(texts).not.toContain(correct.text)
        for (const v of list) expect(v.preposition.flipped).toEqual([v.rule])
      }
    }
  })

  it('start from the correct answer', () => {
    expect(() => placePrepositionVariants({ place: place('belgique'), direction: 'to', flip: [R.countryGenderE] })).toThrow(
      /without flip/,
    )
  })
})

describe('invalid input', () => {
  it('rejects items that are not a country or city', () => {
    expect(() => placePreposition({ place: place('echarpe'), direction: 'to' })).toThrow(/is a noun, not a country or city/)
  })

  it('rejects place names with an article', () => {
    expect(() => placePreposition({ place: place('le-havre'), direction: 'to' })).toThrow(/starts with an article/)
  })

  it('rejects an unknown direction', () => {
    const direction = 'into' as PlaceDirection
    expect(() => placePreposition({ place: place('paris'), direction })).toThrow(/unknown direction/)
  })

  it('rejects place names in y-, where the y can be a vowel or a consonant', () => {
    const yemen: VocabItem = { id: 'yemen', pos: 'country', fr: 'Yémen', nl: 'Jemen', gender: 'm', number: 'sg', topic: 'landen', page: 1 }
    expect(() => placePreposition({ place: yemen, direction: 'to' })).toThrow(/words in y- differ/)
  })
})

describe('rule ids', () => {
  it('are unique kebab-case ids, and the flippable ones are among them', () => {
    expect(new Set(PREPOSITION_RULE_IDS).size).toBe(PREPOSITION_RULE_IDS.length)
    for (const id of PREPOSITION_RULE_IDS) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    for (const id of PREPOSITION_FLIPPABLE_RULES) expect(PREPOSITION_RULE_IDS).toContain(id)
  })

  it('include the ids used in the feedback and rule card docs', () => {
    for (const id of [
      'prep-country-vs-city',
      'country-gender-e',
      'country-gender-exceptions',
      'prep-en-feminine',
      'prep-au-masculine',
      'prep-aux-plural',
    ]) {
      expect(PREPOSITION_RULE_IDS).toContain(id)
    }
  })

  it('ENGINE_RULE_IDS lists every id of every engine once, elision-de shared', () => {
    expect(new Set(ENGINE_RULE_IDS).size).toBe(ENGINE_RULE_IDS.length)
    expect(new Set(ENGINE_RULE_IDS)).toEqual(new Set([...CONJUGATION_RULE_IDS, ...PREPOSITION_RULE_IDS, ...ARTICLE_RULE_IDS]))
    expect(CONJUGATION_RULE_IDS).toContain(R.elisionDe)
    const shared = PREPOSITION_RULE_IDS.filter((id) => (CONJUGATION_RULE_IDS as readonly string[]).includes(id))
    expect(shared).toEqual(['elision-de'])
  })
})
