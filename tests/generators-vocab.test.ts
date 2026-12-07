import { describe, expect, it } from 'vitest'
import { checkAnswer, normalise } from '../src/core/checker/index.ts'
import { validateContentTree } from '../src/core/content/validate.ts'
import type { Exercise, ProefwerkContent, VocabItem } from '../src/core/content/schema.ts'
import {
  checkExercise,
  checkItemAnswer,
  GENERATOR_MODULES,
  missingArticleMatch,
  mulberry32,
  withListen,
  prepareExercise,
  sortIssues,
} from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import { TEST_GENERATORS } from './support/test-generator.ts'

function load(glob: Record<string, string>, prefix: string): ProefwerkContent {
  const files = new Map(Object.entries(glob).map(([key, text]) => [key.slice(prefix.length), text]))
  return validateContentTree(files, { generators: TEST_GENERATORS }).proefwerken[0]
}

const fixture = load(
  import.meta.glob<string>('./fixtures/content/**/*.json', { query: '?raw', import: 'default', eager: true }),
  './fixtures/content/',
)
const real = load(
  import.meta.glob<string>('../content/**/*.json', { query: '?raw', import: 'default', eager: true }),
  '../content/',
)

function exercise(config: Record<string, unknown> = {}, fields: Partial<Exercise> = {}): Exercise {
  return {
    id: 'woorden',
    title: 'Woorden',
    icon: '📚',
    generator: 'vocab',
    interactions: ['choice', 'match', 'type'],
    config,
    baseXp: 10,
    ...fields,
  }
}

const landen = exercise({ pos: ['country'] }, { topic: 'landen' })

function noun(id: string, fr: string, nl: string, gender: 'm' | 'f', extra: Partial<VocabItem> = {}): VocabItem {
  return { id, pos: 'noun', fr, nl, gender, number: 'sg', topic: 'kleding', page: 40, ...extra } as VocabItem
}

/** The fixture with enough clothing nouns and nationalities for choice items. */
const clothing: ProefwerkContent = {
  ...fixture,
  vocab: [
    ...fixture.vocab,
    noun('bonnet', 'bonnet', 'muts', 'm'),
    noun('cravate', 'cravate', 'das', 'f'),
    noun('vetements', 'vêtements', 'kleding', 'm', { number: 'pl' }),
    noun('gant', 'gant', 'handschoen', 'm', { plural: 'gants', nlPlural: 'handschoenen' }),
    noun('montre', 'montre', 'horloge', 'f'),
    noun('meteo', 'météo', 'weerbericht', 'f'),
    noun('bulletin-meteo', 'bulletin météo', 'weerbericht', 'm'),
    noun('belge-inwoner', 'Belge', 'Belg', 'm', { feminine: 'Belge', topic: 'landen' }),
    noun('allemand-inwoner', 'Allemand', 'Duitser', 'm', { feminine: 'Allemande', topic: 'landen' }),
  ],
}

function build(content: ProefwerkContent, ex: Exercise, key: string, seed = 1): Item {
  return prepareExercise(content, ex).build(key, mulberry32(seed))
}

function keys(content: ProefwerkContent, ex: Exercise): string[] {
  return prepareExercise(content, ex).seeds.map((seed) => seed.key)
}

describe('vocab generator on the fixture', () => {
  it('is registered and a country exercise is valid apart from the missing rule cards', () => {
    expect(GENERATOR_MODULES.vocab?.name).toBe('vocab')
    expect(checkExercise(fixture, landen)).toEqual([
      { path: [], message: 'rule "elision-article" can be diagnosed in this exercise but has no rule card in rules.json' },
      { path: [], message: 'rule "article-required" can be diagnosed in this exercise but has no rule card in rules.json' },
    ])
  })

  it('keys items by word and direction and lists the rules each one practises', () => {
    expect(prepareExercise(fixture, landen).seeds).toEqual([
      { key: 'vocab:belgique:nl-fr', topic: 'landen', rules: ['country-gender-e', 'country-gender-exceptions', 'elision-article', 'article-required'] },
      { key: 'vocab:belgique:fr-nl', topic: 'landen', rules: [] },
      { key: 'vocab:mexique:nl-fr', topic: 'landen', rules: ['country-gender-e', 'country-gender-exceptions', 'elision-article', 'article-required'] },
      { key: 'vocab:mexique:fr-nl', topic: 'landen', rules: [] },
      { key: 'vocab:pays-bas:nl-fr', topic: 'landen', rules: ['country-plural', 'article-required'] },
      { key: 'vocab:pays-bas:fr-nl', topic: 'landen', rules: [] },
      { key: 'vocab:hongrie:nl-fr', topic: 'landen', rules: ['country-gender-e', 'country-gender-exceptions', 'elision-article', 'article-required'] },
      { key: 'vocab:hongrie:fr-nl', topic: 'landen', rules: [] },
    ])
  })

  it('asks a country with its definite article and diagnoses the wrong articles', () => {
    const item = build(fixture, landen, 'vocab:mexique:nl-fr')
    expect(item.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'Mexico' })
    expect(item.french).toBe('le Mexique')
    expect(item.pair).toEqual({ left: 'Mexico', right: 'le Mexique' })
    expect(item.interactions).toEqual(['choice', 'match', 'type', 'listen'])
    expect(item.check.expected).toBe('le Mexique')
    // l'Mexique: elision-article toggled, as the article engine derives it.
    expect(item.check.candidates?.map((c) => [c.text, c.rules])).toEqual([
      ['la Mexique', ['country-gender-exceptions']],
      ["l'Mexique", ['elision-article']],
    ])
    expect(checkAnswer(item.check, 'la Mexique')).toMatchObject({ kind: 'diagnosis', rules: ['country-gender-exceptions'] })
    expect(build(fixture, landen, 'vocab:pays-bas:nl-fr').check.candidates?.map((c) => c.text)).toEqual(['le Pays-Bas'])
    expect(build(fixture, landen, 'vocab:hongrie:nl-fr').check.candidates?.map((c) => [c.text, c.rules])).toEqual([
      ['le Hongrie', ['country-gender-e']],
      ["l'Hongrie", ['elision-article']],
    ])
  })

  it('puts the article mistakes first among the distractors, then other words of the same kind', () => {
    const item = build(fixture, landen, 'vocab:mexique:nl-fr')
    expect(item.distractors[0]).toMatchObject({ text: 'la Mexique', rules: ['country-gender-exceptions'] })
    expect(item.distractors[0].derivation).toBeDefined()
    expect(item.distractors[1]).toMatchObject({ text: "l'Mexique", rules: ['elision-article'] })
    expect(item.distractors.slice(2).map((d) => d.text).sort()).toEqual(['la Belgique', 'la Hongrie', 'les Pays-Bas'])
    expect(item.distractors[2].gloss).toEqual({ fr: item.distractors[2].text, nl: expect.any(String) })
  })

  it('calls a word typed without its article an article outcome, also with accent or case errors only', () => {
    const item = build(fixture, landen, 'vocab:belgique:nl-fr')
    expect(item.withoutArticle).toEqual(['Belgique'])
    expect(checkItemAnswer(item, ' belgique ')).toEqual({
      result: { kind: 'wrong', answer: 'belgique', expected: 'la Belgique' },
      kind: 'article',
      rules: ['article-required'],
    })
    expect(item.nlBare).toBe('België')
    expect(checkItemAnswer(item, 'BELGIQUE')).toMatchObject({ kind: 'article' })
    expect(missingArticleMatch(item, 'belgique')?.diffs).toEqual([])
    const wrongArticle = checkAnswer(item.check, 'le Belgique')
    expect(checkItemAnswer(item, 'le Belgique')).toEqual({ result: wrongArticle, kind: wrongArticle.kind, rules: ['country-gender-e'] })
  })

  it('keeps a misspelled word without its article wrong or a typo', () => {
    const item = build(fixture, landen, 'vocab:belgique:nl-fr')
    expect(checkItemAnswer(item, 'Belgiqe').kind).not.toBe('article')
    expect(missingArticleMatch(item, 'Belgiqe')).toBeNull()
  })

  it('calls a long word without its article wrong, not a typo', () => {
    const afghanistan = { id: 'afghanistan', pos: 'country', fr: 'Afghanistan', nl: 'Afghanistan', gender: 'm', number: 'sg', topic: 'landen', page: 21 }
    const content = { ...fixture, vocab: [...fixture.vocab, afghanistan as VocabItem] }
    const item = build(content, landen, 'vocab:afghanistan:nl-fr')
    expect(item.check.expected).toBe("l'Afghanistan")
    expect(checkAnswer(item.check, 'Afghanistan').kind).toBe('typo')
    expect(checkItemAnswer(item, 'Afghanistan')).toMatchObject({ result: { kind: 'wrong' }, kind: 'article' })
  })

  it('asks French to Dutch as choice and match only', () => {
    const item = build(fixture, landen, 'vocab:pays-bas:fr-nl')
    expect(item.prompt).toEqual({ kind: 'translate', from: 'fr', text: 'les Pays-Bas' })
    expect(item.check).toEqual({ expected: 'Nederland' })
    expect(item.interactions).toEqual(['choice', 'match'])
    expect(item.rules).toEqual([])
    expect(item.distractors.map((d) => d.text).sort()).toEqual(['België', 'Hongarije', 'Mexico'])
    expect(item.distractors.every((d) => d.rules.length === 0 && d.gloss !== undefined)).toBe(true)
  })

  it('leaves the article out when articles is false', () => {
    const ex = exercise({ pos: ['country'], articles: false }, { topic: 'landen' })
    const item = build(fixture, ex, 'vocab:belgique:nl-fr')
    expect(item.check).toEqual({ expected: 'Belgique' })
    expect(item.withoutArticle).toBeUndefined()
    expect(item.rules).toEqual([])
    expect(item.derivation).toEqual([])
  })

  it('asks nouns with the indefinite article: un, une, and des for a plural-only noun', () => {
    const ex = exercise({ pos: ['noun'] }, { topic: 'kleding' })
    expect(build(clothing, ex, 'vocab:echarpe:nl-fr').check.expected).toBe('une écharpe')
    const vetements = build(clothing, ex, 'vocab:vetements:nl-fr')
    expect(vetements.check.expected).toBe('des vêtements')
    expect(vetements.check.candidates).toEqual([
      expect.objectContaining({ text: 'un vêtements', rules: ['noun-plural-only'] }),
      expect.objectContaining({ text: 'les vêtements', rules: ['plural-des-les'] }),
    ])
  })

  it('sorts a singular noun with one form by gender, un or une, from Dutch to French only', () => {
    const ex = exercise({ pos: ['noun'] }, { topic: 'kleding' })
    const echarpe = build(clothing, ex, 'vocab:echarpe:nl-fr')
    expect(echarpe.interactions).toEqual(['choice', 'match', 'sort', 'type', 'listen'])
    expect(echarpe.sort).toEqual({
      card: 'écharpe',
      group: 'f',
      groups: [
        { id: 'm', label: '*un* (mannelijk)' },
        { id: 'f', label: '*une* (vrouwelijk)' },
      ],
      wrong: { m: ['noun-gender'] },
    })
    expect(sortIssues(echarpe.sort!)).toEqual([])
    expect(build(clothing, ex, 'vocab:bonnet:nl-fr').sort).toMatchObject({ card: 'bonnet', group: 'm', wrong: { f: ['noun-gender'] } })
    // No sort: the way back, a plural-only noun, the plural form, a noun with two forms, words without article.
    for (const key of ['vocab:echarpe:fr-nl', 'vocab:vetements:nl-fr', 'vocab:gant:nl-fr:pl']) {
      const item = build(clothing, ex, key)
      expect(item.sort, key).toBeUndefined()
      expect(item.interactions, key).not.toContain('sort')
    }
    const people = exercise({ pos: ['noun'], forms: ['m', 'f'] }, { topic: 'landen' })
    expect(build(clothing, people, 'vocab:belge-inwoner:nl-fr:m').sort).toBeUndefined()
    expect(build(clothing, exercise({ pos: ['noun'], articles: false }, { topic: 'kleding' }), 'vocab:echarpe:nl-fr').sort).toBeUndefined()
  })

  it('asks a noun with plural in its listed form and in the plural', () => {
    const ex = exercise({ pos: ['noun'] }, { topic: 'kleding' })
    expect(keys(clothing, ex).filter((key) => key.startsWith('vocab:gant:'))).toEqual([
      'vocab:gant:nl-fr',
      'vocab:gant:fr-nl',
      'vocab:gant:nl-fr:pl',
      'vocab:gant:fr-nl:pl',
    ])
    const gant = build(clothing, ex, 'vocab:gant:nl-fr')
    expect(gant.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'een handschoen' })
    expect(gant.check.expected).toBe('un gant')
    expect(gant.distractors.map((d) => d.text)).toContain('des gants')

    const gants = build(clothing, ex, 'vocab:gant:nl-fr:pl')
    expect(gants.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'handschoenen' })
    expect(gants.check).toEqual({ expected: 'des gants', candidates: [expect.objectContaining({ text: 'les gants', rules: ['plural-des-les'] })] })
    expect(gants.rules).toEqual(['plural-des-les', 'article-required'])
    expect(gants.withoutArticle).toEqual(['gants'])
    expect(gants.nlBare).toBe('handschoenen')
    expect(checkItemAnswer(gants, 'les gants')).toMatchObject({ kind: 'diagnosis', rules: ['plural-des-les'] })
    expect(gant.nlBare).toBeUndefined()
    expect(gants.distractors.map((d) => d.text)).toContain('un gant')
    expect(checkAnswer(gants.check, 'un gants').kind).toBe('wrong')

    const back = build(clothing, ex, 'vocab:gant:fr-nl:pl')
    expect(back.prompt).toEqual({ kind: 'translate', from: 'fr', text: 'des gants' })
    expect(back.check).toEqual({ expected: 'handschoenen' })
  })

  it('offers plural words first for a plural answer', () => {
    const ex = exercise({ pos: ['noun'], directions: ['fr-nl'] }, { topic: 'kleding' })
    for (let seed = 1; seed <= 10; seed++) {
      const texts = build(clothing, ex, 'vocab:gant:fr-nl:pl', seed).distractors.map((d) => d.text)
      expect(texts.slice(0, 3).sort()).toEqual(['kleding', 'sjaals', 'vakantie'])
    }
  })

  it('leaves the plural out when plurals is false', () => {
    const ex = exercise({ pos: ['noun'], plurals: false }, { topic: 'kleding' })
    expect(keys(clothing, ex).filter((key) => key.endsWith(':pl'))).toEqual([])
    expect(build(clothing, ex, 'vocab:gant:nl-fr').distractors.map((d) => d.text)).toContain('des gants')
  })

  it('asks the plural without article when articles is false', () => {
    const ex = exercise({ pos: ['noun'], articles: false }, { topic: 'kleding' })
    expect(build(clothing, ex, 'vocab:gant:nl-fr:pl').check).toEqual({ expected: 'gants' })
  })

  it('accepts every word of the same kind with the same Dutch text, and diagnoses its mistakes too', () => {
    const ex = exercise({ pos: ['noun'] }, { topic: 'kleding' })
    const item = build(clothing, ex, 'vocab:meteo:nl-fr')
    expect(item.check.expected).toBe('une météo')
    expect(item.check.alternatives).toEqual(['un bulletin météo'])
    expect(item.check.candidates?.map((c) => c.text)).toEqual(['un météo', 'une bulletin météo'])
    expect(item.withoutArticle).toEqual(['météo', 'bulletin météo'])
    expect(item.distractors.map((d) => d.text)).not.toContain('un bulletin météo')
    expect(checkAnswer(item.check, 'un bulletin météo').kind).toBe('alternative')
  })

  it('never offers a word with the same Dutch or French text as a wrong option', () => {
    const ex = exercise({ pos: ['noun'], directions: ['fr-nl'] }, { topic: 'kleding' })
    const item = build(clothing, ex, 'vocab:meteo:fr-nl')
    expect(item.distractors.map((d) => d.text)).not.toContain('weerbericht')
  })

  it('offers words of the same topic before words of other topics', () => {
    const ex = exercise({ pos: ['noun'] }, { topic: 'kleding' })
    for (let seed = 1; seed <= 10; seed++) {
      const item = build(clothing, ex, 'vocab:bonnet:fr-nl', seed)
      const topics = item.distractors.map((d) => clothing.vocab.find((w) => w.nl === d.text)?.topic)
      const firstOther = topics.findIndex((topic) => topic !== 'kleding')
      if (firstOther >= 0) expect(topics.slice(firstOther).every((topic) => topic !== 'kleding')).toBe(true)
    }
  })

  it('builds the same item for the same rng and varies the distractor order with it', () => {
    const ex = exercise({ pos: ['noun'] }, { topic: 'kleding' })
    expect(build(clothing, ex, 'vocab:bonnet:nl-fr', 5)).toEqual(build(clothing, ex, 'vocab:bonnet:nl-fr', 5))
    const orders = new Set(
      Array.from({ length: 10 }, (_, seed) => build(clothing, ex, 'vocab:bonnet:fr-nl', seed).distractors.map((d) => d.text).join()),
    )
    expect(orders.size).toBeGreaterThan(1)
  })

  it('asks both forms of a word with a feminine form when forms lists both, with the form in the Dutch text', () => {
    const ex = exercise({ pos: ['noun'], forms: ['m', 'f'] }, { topic: 'landen' })
    expect(keys(clothing, ex)).toEqual([
      'vocab:vacances:nl-fr',
      'vocab:vacances:fr-nl',
      'vocab:belge-inwoner:nl-fr:m',
      'vocab:belge-inwoner:fr-nl:m',
      'vocab:belge-inwoner:nl-fr:f',
      'vocab:belge-inwoner:fr-nl:f',
      'vocab:allemand-inwoner:nl-fr:m',
      'vocab:allemand-inwoner:fr-nl:m',
      'vocab:allemand-inwoner:nl-fr:f',
      'vocab:allemand-inwoner:fr-nl:f',
    ])
    const item = build(clothing, ex, 'vocab:belge-inwoner:nl-fr:f')
    // The prompt shows the form from `form`; the pair and the glosses have it in the text.
    expect(item.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'een Belg', form: 'f' })
    expect(item.check.expected).toBe('une Belge')
    expect(item.pair).toEqual({ left: 'een Belg (vrouwelijk)', right: 'une Belge' })
    // The masculine form, un Belge, is also the gender mistake; it is offered once, with its rule.
    expect(item.distractors[0]).toMatchObject({ text: 'un Belge', rules: ['noun-gender'] })
    expect(item.distractors.map((d) => d.text)).toContain('une Allemande')
    const allemande = build(clothing, ex, 'vocab:allemand-inwoner:nl-fr:f')
    expect(allemande.distractors.slice(0, 2)).toMatchObject([
      { text: 'un Allemande', rules: ['noun-gender'] },
      { text: 'un Allemand', rules: [], gloss: { fr: 'un Allemand', nl: 'een Duitser (mannelijk)' } },
    ])
    expect(build(clothing, ex, 'vocab:allemand-inwoner:fr-nl:f').check.expected).toBe('Duitser')
  })

  it('asks only the masculine form by default, without a form in the Dutch text', () => {
    const ex = exercise({ pos: ['noun'] }, { topic: 'landen' })
    expect(keys(clothing, ex)).toEqual([
      'vocab:vacances:nl-fr',
      'vocab:vacances:fr-nl',
      'vocab:belge-inwoner:nl-fr:m',
      'vocab:belge-inwoner:fr-nl:m',
      'vocab:allemand-inwoner:nl-fr:m',
      'vocab:allemand-inwoner:fr-nl:m',
    ])
    expect(build(clothing, ex, 'vocab:allemand-inwoner:nl-fr:m').prompt).toEqual({
      kind: 'translate',
      from: 'nl',
      text: 'een Duitser',
      form: 'm',
    })
  })

  it('asks a noun with article definite with le, la or l', () => {
    const content = {
      ...clothing,
      vocab: [
        ...clothing.vocab,
        noun('francais-taal', 'français', 'Frans', 'm', { article: 'definite', nlArticle: 'het', kind: 'language', topic: 'landen' }),
        noun('anglais-taal', 'anglais', 'Engels', 'm', { article: 'definite', nlArticle: 'het', kind: 'language', topic: 'landen' }),
      ],
    }
    const ex = exercise({ pos: ['noun'] }, { topic: 'landen' })
    const francais = build(content, ex, 'vocab:francais-taal:nl-fr')
    expect(francais.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'het Frans' })
    expect(francais.check.expected).toBe('le français')
    expect(francais.check.candidates?.map((c) => [c.text, c.rules])).toEqual([
      ['la français', ['noun-gender']],
      ["l'français", ['elision-article']],
    ])
    expect(francais.withoutArticle).toEqual(['français'])
    const anglais = build(content, ex, 'vocab:anglais-taal:nl-fr')
    expect(anglais.check.expected).toBe("l'anglais")
    expect(anglais.check.candidates?.map((c) => [c.text, c.rules])).toEqual([['le anglais', ['elision-article']]])
    expect(build(content, ex, 'vocab:francais-taal:fr-nl').prompt).toEqual({ kind: 'translate', from: 'fr', text: 'le français' })
  })

  it('asks any noun with article definite with its definite article, and cues taal only for kind language', () => {
    const content = {
      ...clothing,
      vocab: [
        ...clothing.vocab,
        noun('neige', 'neige', 'sneeuw', 'f', { article: 'definite', nlArticle: 'de' }),
        noun('chinois-inwoner', 'Chinois', 'Chinees', 'm', { feminine: 'Chinoise', topic: 'landen' }),
        noun('chinois-taal', 'chinois', 'Chinees', 'm', { article: 'definite', nlArticle: 'het', topic: 'landen' }),
      ],
    }
    const neige = build(content, exercise({ pos: ['noun'] }, { topic: 'kleding' }), 'vocab:neige:nl-fr')
    expect(neige.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'de sneeuw' })
    expect(neige.check.expected).toBe('la neige')
    expect(neige.check.candidates?.map((c) => [c.text, c.rules])).toEqual([
      ['le neige', ['noun-gender']],
      ["l'neige", ['elision-article']],
    ])
    // Without kind language the definite noun is no language: the Dutch article tells it from the person.
    const ex = exercise({ pos: ['noun'] }, { topic: 'landen' })
    expect(build(content, ex, 'vocab:chinois-taal:nl-fr').prompt).toEqual({ kind: 'translate', from: 'nl', text: 'het Chinees' })
    const bare = exercise({ pos: ['noun'], articles: false }, { topic: 'landen' })
    expect(build(content, bare, 'vocab:chinois-taal:nl-fr').prompt).toMatchObject({ text: 'Chinees', cues: ['le/la'] })
    expect(build(content, ex, 'vocab:chinois-inwoner:nl-fr:m').prompt).toMatchObject({ text: 'een Chinees', cues: ['persoon'] })
  })

  it('does not accept a noun for another with the same Dutch text that takes the other kind of article', () => {
    const content = {
      ...clothing,
      vocab: [
        ...clothing.vocab,
        noun('chinois-inwoner', 'Chinois', 'Chinees', 'm', { feminine: 'Chinoise', topic: 'landen' }),
        noun('chinois-taal', 'chinois', 'Chinees', 'm', { article: 'definite', nlArticle: 'het', kind: 'language', topic: 'landen' }),
      ],
    }
    const ex = exercise({ pos: ['noun'] }, { topic: 'landen' })
    const taal = build(content, ex, 'vocab:chinois-taal:nl-fr')
    expect(taal.check.alternatives).toBeUndefined()
    expect(checkAnswer(taal.check, 'un Chinois').kind).not.toMatch(/^(exact|alternative)$/)
    expect(taal.distractors.map((d) => d.text)).not.toContain('un Chinois')
    const inwoner = build(content, ex, 'vocab:chinois-inwoner:nl-fr:m')
    expect(inwoner.check.alternatives).toBeUndefined()
    expect(inwoner.withoutArticle).toEqual(['Chinois'])
  })

  it('tells words with the same Dutch text apart by a cue, and adds none without a clash', () => {
    const content = {
      ...clothing,
      vocab: [
        ...clothing.vocab,
        noun('chinois-inwoner', 'Chinois', 'Chinees', 'm', { feminine: 'Chinoise', topic: 'landen' }),
        noun('chinois-taal', 'chinois', 'Chinees', 'm', { article: 'definite', nlArticle: 'het', kind: 'language', topic: 'landen' }),
        noun('anglais-taal', 'anglais', 'Engels', 'm', { article: 'definite', nlArticle: 'het', kind: 'language', topic: 'landen' }),
      ],
    }
    const ex = exercise({ pos: ['noun'] }, { topic: 'landen' })
    const taal = build(content, ex, 'vocab:chinois-taal:nl-fr')
    expect(taal.prompt).toMatchObject({ text: 'het Chinees', cues: ['taal'] })
    expect(taal.pair).toEqual({ left: 'het Chinees (taal)', right: 'le chinois' })
    const inwoner = build(content, ex, 'vocab:chinois-inwoner:nl-fr:m')
    expect(inwoner.prompt).toMatchObject({ text: 'een Chinees', cues: ['persoon'] })
    expect(inwoner.pair?.left).toBe('een Chinees (persoon)')
    const both = exercise({ pos: ['noun'], forms: ['m', 'f'] }, { topic: 'landen' })
    const male = build(content, both, 'vocab:chinois-inwoner:nl-fr:m')
    expect(male.prompt).toMatchObject({ text: 'een Chinees', cues: ['persoon'], form: 'm' })
    expect(male.pair?.left).toBe('een Chinees (persoon, mannelijk)')
    const female = build(content, both, 'vocab:chinois-inwoner:nl-fr:f')
    expect(female.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'een Chinees', form: 'f' })
    expect(female.pair?.left).toBe('een Chinees (vrouwelijk)')
    // Without a clash: no sense cue, also for a word that is a language or a person.
    expect(build(content, ex, 'vocab:anglais-taal:nl-fr').prompt).toEqual({ kind: 'translate', from: 'nl', text: 'het Engels' })
    expect(build(content, ex, 'vocab:belge-inwoner:nl-fr:m').prompt).toEqual({ kind: 'translate', from: 'nl', text: 'een Belg', form: 'm' })
    // Accepted alternatives clash with nothing.
    const meteo = build(clothing, exercise({ pos: ['noun'] }, { topic: 'kleding' }), 'vocab:meteo:nl-fr')
    expect(meteo.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'een weerbericht' })
    expect(meteo.pair?.left).toBe('een weerbericht')
    // The cue is also in the gloss of an option.
    expect(build(content, ex, 'vocab:anglais-taal:nl-fr').distractors.map((d) => d.gloss?.nl)).toContain('het Chinees (taal)')
  })

  it('falls back to the kind of French article when the sense does not tell two words apart', () => {
    const content = {
      ...clothing,
      vocab: [
        ...clothing.vocab,
        noun('a', 'chinois', 'Chinees', 'm', { article: 'definite', nlArticle: 'het', kind: 'language', topic: 'landen' }),
        noun('b', 'chinois', 'Chinees', 'm', { article: 'definite', nlArticle: 'het', kind: 'language', topic: 'landen' }),
        noun('c', 'Chinois', 'Chinees', 'm', { topic: 'landen' }),
      ],
    }
    const ex = exercise({ pos: ['noun'] }, { topic: 'landen' })
    // With articles, een and het already name the kind of article.
    expect(build(content, ex, 'vocab:c:nl-fr').prompt).toEqual({ kind: 'translate', from: 'nl', text: 'een Chinees' })
    expect(build(content, ex, 'vocab:a:nl-fr').prompt).toMatchObject({ text: 'het Chinees', cues: ['taal'] })
    const bare = exercise({ pos: ['noun'], articles: false }, { topic: 'landen' })
    expect(build(content, bare, 'vocab:c:nl-fr').prompt).toMatchObject({ text: 'Chinees', cues: ['un/une'] })
  })

  it('uses nlFeminine as the Dutch text of the feminine form, without the form in brackets', () => {
    const content = {
      ...clothing,
      vocab: clothing.vocab.map((item) => (item.id === 'allemand-inwoner' ? { ...item, nlFeminine: 'Duitse' } : item)),
    }
    const ex = exercise({ pos: ['noun'], forms: ['m', 'f'] }, { topic: 'landen' })
    const allemande = build(content, ex, 'vocab:allemand-inwoner:nl-fr:f')
    expect(allemande.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'een Duitse', form: 'f' })
    expect(allemande.pair).toEqual({ left: 'een Duitse', right: 'une Allemande' })
    expect(allemande.distractors).toContainEqual({ text: 'un Allemand', rules: [], gloss: { fr: 'un Allemand', nl: 'een Duitser' } })
    expect(build(content, ex, 'vocab:allemand-inwoner:nl-fr:m').prompt).toMatchObject({ text: 'een Duitser' })
    expect(build(content, ex, 'vocab:allemand-inwoner:fr-nl:f').check.expected).toBe('Duitse')
    // Without nlFeminine the form stays in brackets.
    expect(build(content, ex, 'vocab:belge-inwoner:nl-fr:f').pair?.left).toBe('een Belg (vrouwelijk)')
  })

  it('treats a word whose two forms are written the same as a word with one form', () => {
    const ex = exercise({ pos: ['adjective'], forms: ['m', 'f'] })
    expect(keys(fixture, ex)).toEqual([
      'vocab:belge:nl-fr',
      'vocab:belge:fr-nl',
      'vocab:drole:nl-fr',
      'vocab:drole:fr-nl',
      'vocab:previsible:nl-fr',
      'vocab:previsible:fr-nl',
    ])
    const noArticles = exercise({ pos: ['noun'], forms: ['m', 'f'], articles: false }, { topic: 'landen' })
    expect(keys(clothing, noArticles)).toContain('vocab:belge-inwoner:nl-fr')
    expect(keys(clothing, noArticles)).toContain('vocab:allemand-inwoner:nl-fr:f')
  })

  it('asks verbs as infinitive with se or elided s', () => {
    const ex = exercise({ sources: ['verbs'] })
    const habiller = build(fixture, ex, 'vocab:s-habiller:nl-fr')
    expect(habiller.check.expected).toBe("s'habiller")
    expect(habiller.check.candidates).toEqual([
      { text: 'se habiller', rules: ['elision-reflexive'] },
      { text: 'habiller', rules: ['reflexive-pronoun'] },
    ])
    expect(habiller.rules).toEqual(['reflexive-pronoun', 'elision-reflexive'])
    const lever = build(fixture, ex, 'vocab:se-lever:nl-fr')
    expect(lever.check).toEqual({ expected: 'se lever', candidates: [{ text: 'lever', rules: ['reflexive-pronoun'] }] })
    expect(lever.distractors.map((d) => d.text)).toContain('lever')
    expect(build(fixture, ex, 'vocab:payer:nl-fr').check).toEqual({ expected: 'payer' })
    const brosser = build(fixture, ex, 'vocab:se-brosser-les-dents:nl-fr')
    expect(brosser.check).toEqual({ expected: 'se brosser les dents', candidates: [{ text: 'brosser les dents', rules: ['reflexive-pronoun'] }] })
    expect(build(fixture, ex, 'vocab:se-brosser-les-dents:fr-nl').prompt).toMatchObject({ text: 'se brosser les dents' })
    expect(checkExercise(fixture, ex)).toEqual([
      expect.objectContaining({ message: expect.stringMatching(/^rule "reflexive-pronoun" can be diagnosed/) }),
      expect.objectContaining({ message: expect.stringMatching(/^rule "elision-reflexive" can be diagnosed/) }),
    ])
  })

  describe('Dutch text that announces the article or reflexive pronoun of the answer', () => {
    const content = {
      ...clothing,
      vocab: [
        ...clothing.vocab,
        noun('comedie', 'comédie', 'komedie', 'f'),
        noun('veste', 'veste', 'vest, jasje', 'f'),
        noun('lunettes', 'lunettes de soleil', 'zonnebril', 'f', { number: 'pl' }),
        noun('energie', 'énergie', 'energie', 'f', { article: 'definite', nlArticle: 'de' }),
        noun('cuisine', 'cuisine', 'keuken, koken', 'f', { article: 'definite', nlArticle: ['de', 'het'] }),
        noun('vacances', 'vacances', 'vakantie', 'f', { number: 'pl', article: 'definite', nlArticle: 'de' }),
        noun('flandre', 'Flandre', 'Vlaanderen', 'f', { article: 'definite', nlArticle: 'none' }),
        noun('soleil', 'soleil', 'zon', 'm', { article: 'definite', nlArticle: 'de', plural: 'soleils', nlPlural: 'zonnen' }),
        {
          id: 'royaume-uni',
          pos: 'country',
          fr: 'Royaume-Uni',
          nl: 'het Verenigd Koninkrijk',
          gender: 'm',
          number: 'sg',
          topic: 'landen',
          page: 21,
        } as VocabItem,
      ],
    }
    const kleding = exercise({ pos: ['noun'] }, { topic: 'kleding' })

    it('puts een before a singular noun with un or une, before each of its meanings', () => {
      const comedie = build(content, kleding, 'vocab:comedie:nl-fr')
      expect(comedie.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'een komedie' })
      expect(comedie.pair).toEqual({ left: 'een komedie', right: 'une comédie' })
      expect(comedie.check.expected).toBe('une comédie')
      expect(build(content, kleding, 'vocab:veste:nl-fr').prompt).toMatchObject({ text: 'een vest, een jasje' })
      expect(build(content, kleding, 'vocab:bonnet:nl-fr').distractors.map((d) => d.gloss?.nl)).toContain('een komedie')
    })

    it('shows the bare Dutch of a plural with des and of a plural-only noun with des', () => {
      const lunettes = build(content, kleding, 'vocab:lunettes:nl-fr')
      expect(lunettes.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'zonnebril' })
      expect(lunettes.pair).toEqual({ left: 'zonnebril', right: 'des lunettes de soleil' })
      expect(lunettes.withoutArticle).toEqual(['lunettes de soleil'])
      expect(build(content, kleding, 'vocab:vetements:nl-fr').prompt).toEqual({ kind: 'translate', from: 'nl', text: 'kleding' })
      expect(build(content, kleding, 'vocab:gant:nl-fr:pl').pair?.left).toBe('handschoenen')
    })

    it('puts the Dutch article before a noun with article definite, before each of its meanings', () => {
      const energie = build(content, kleding, 'vocab:energie:nl-fr')
      expect(energie.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'de energie' })
      expect(energie.pair).toEqual({ left: 'de energie', right: "l'énergie" })
      expect(build(content, kleding, 'vocab:cuisine:nl-fr').prompt).toMatchObject({ text: 'de keuken, het koken' })
      expect(build(content, kleding, 'vocab:vacances:nl-fr').prompt).toMatchObject({ text: 'de vakantie' })
      expect(build(content, kleding, 'vocab:soleil:nl-fr:pl').prompt).toMatchObject({ text: 'de zonnen' })
      expect(build(content, kleding, 'vocab:flandre:nl-fr').prompt).toEqual({ kind: 'translate', from: 'nl', text: 'Vlaanderen' })
      // French to Dutch keeps the bare Dutch.
      expect(build(content, kleding, 'vocab:bonnet:fr-nl').distractors.map((d) => d.text)).not.toContain('de energie')
    })

    it('shows the bare Dutch of a country, unless the Dutch has an article of its own', () => {
      const countries = exercise({ pos: ['country'] }, { topic: 'landen' })
      const belgique = build(content, countries, 'vocab:belgique:nl-fr')
      expect(belgique.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'België' })
      expect(belgique.withoutArticle).toEqual(['Belgique'])
      expect(build(content, countries, 'vocab:pays-bas:nl-fr').pair?.left).toBe('Nederland')
      expect(build(content, countries, 'vocab:royaume-uni:nl-fr').prompt).toEqual({
        kind: 'translate',
        from: 'nl',
        text: 'het Verenigd Koninkrijk',
      })
    })

    it('cues wederkerend for a pronominal verb whose Dutch has no zich', () => {
      const verbs = exercise({ sources: ['verbs'] })
      const lever = build(fixture, verbs, 'vocab:se-lever:nl-fr')
      expect(lever.prompt).toEqual({ kind: 'translate', from: 'nl', text: 'opstaan', cues: ['wederkerend'] })
      expect(lever.pair).toEqual({ left: 'opstaan (wederkerend)', right: 'se lever' })
      expect(build(fixture, verbs, 'vocab:se-brosser-les-dents:nl-fr').prompt).toMatchObject({ cues: ['wederkerend'] })
      expect(build(fixture, verbs, 'vocab:s-habiller:nl-fr').prompt).toEqual({ kind: 'translate', from: 'nl', text: 'zich aankleden' })
      expect(build(fixture, verbs, 'vocab:payer:nl-fr').prompt).toEqual({ kind: 'translate', from: 'nl', text: 'betalen' })
      const glosses = Array.from({ length: 10 }, (_, seed) => build(fixture, verbs, 'vocab:payer:nl-fr', seed).distractors)
        .flat()
        .map((d) => d.gloss?.nl)
      expect(glosses).toContain('opstaan (wederkerend)')
    })

    it('keeps the Dutch of a French to Dutch item bare, as the student only reads the article there', () => {
      const back = build(content, kleding, 'vocab:comedie:fr-nl')
      expect(back.check.expected).toBe('komedie')
      expect(back.pair).toEqual({ left: 'een komedie', right: 'une comédie' })
      expect(back.distractors.every((d) => !d.text.startsWith('een ') && d.gloss?.nl === d.text)).toBe(true)
      expect(build(content, kleding, 'vocab:gant:fr-nl:pl').check.expected).toBe('handschoenen')
    })

    it('announces no article when articles is false', () => {
      const bare = exercise({ pos: ['noun', 'country'], articles: false })
      expect(build(content, bare, 'vocab:comedie:nl-fr').prompt).toEqual({ kind: 'translate', from: 'nl', text: 'komedie' })
      expect(build(content, bare, 'vocab:gant:nl-fr:pl').pair).toEqual({ left: 'handschoenen', right: 'gants' })
      expect(build(content, bare, 'vocab:belgique:nl-fr').prompt).toEqual({ kind: 'translate', from: 'nl', text: 'België' })
    })
  })

  it('rejects an invalid config', () => {
    const issues = (config: Record<string, unknown>) => checkExercise(fixture, exercise(config, { topic: 'landen' }))
    expect(issues({ directions: ['nl-fr', 'nl-fr'] })).toEqual([{ path: ['config', 'directions'], message: 'must not repeat a direction' }])
    expect(issues({ forms: [] })).toEqual([{ path: ['config', 'forms'], message: 'must list at least one form' }])
    expect(issues({ adjectiveForms: ['m'] })).toEqual([{ path: ['config', 'adjectiveForms'], message: expect.any(String) }])
    expect(issues({ pos: ['verb'] })).toEqual([{ path: ['config', 'pos', 0], message: expect.any(String) }])
  })

  it('reports an id used in both vocab.json and verbs.json when both are sources', () => {
    const content = { ...fixture, vocab: [...fixture.vocab, noun('payer', 'paye', 'loon', 'f')] }
    expect(checkExercise(content, exercise({ sources: ['vocab', 'verbs'] }))).toEqual([
      { path: ['config', 'sources'], message: 'id "payer" occurs in vocab.json and verbs.json, so their items would share a key' },
    ])
  })

  it('reports only the items of a word the article engine rejects, and never offers it', () => {
    const content = { ...clothing, vocab: [...clothing.vocab, noun('yaourt', 'yaourt', 'yoghurt', 'm')] }
    const ex = exercise({ pos: ['noun'] }, { topic: 'kleding' })
    expect(checkExercise(content, ex).filter((issue) => /cannot be built/.test(issue.message))).toEqual([
      { path: [], message: expect.stringMatching(/^item "vocab:yaourt:nl-fr" cannot be built: cannot decide elision/) },
      { path: [], message: expect.stringMatching(/^item "vocab:yaourt:fr-nl" cannot be built: cannot decide elision/) },
    ])
    expect(build(content, ex, 'vocab:bonnet:fr-nl').distractors.map((d) => d.text)).not.toContain('yoghurt')
  })

  it('throws for an unknown key', () => {
    expect(() => build(fixture, landen, 'vocab:belgique:nl-de')).toThrow('unknown item key "vocab:belgique:nl-de"')
  })
})

describe('vocab generator on the real content of proefwerk 1', () => {
  const configs: Record<string, unknown>[] = [
    {},
    { forms: ['m', 'f'] },
    { forms: ['f'], articles: false },
    { sources: ['vocab', 'verbs'] },
  ]

  // Every item of the whole proefwerk, built twice: seconds, not the default 5.
  for (const config of configs) {
    it(`builds every item with sound answers and distractors (${JSON.stringify(config)})`, () => {
      const ex = exercise(config)
      const prepared = prepareExercise(real, ex)
      expect(prepared.seeds.length).toBeGreaterThan(0)
      for (const seed of prepared.seeds) {
        for (const rngSeed of [1, 2]) {
          const item = prepared.build(seed.key, mulberry32(rngSeed))
          expect(item.key).toBe(seed.key)
          expect(checkAnswer(item.check, item.check.expected).kind).toBe('exact')
          for (const alternative of item.check.alternatives ?? []) {
            expect(checkAnswer(item.check, alternative).kind).toBe('alternative')
          }
          for (const candidate of item.check.candidates ?? []) {
            expect(checkAnswer(item.check, candidate.text)).toMatchObject({ kind: 'diagnosis', rules: candidate.rules })
          }
          for (const answer of item.withoutArticle ?? []) {
            expect(checkItemAnswer(item, answer)).toMatchObject({ result: { kind: 'wrong' }, kind: 'article' })
          }
          const texts = item.distractors.map((d) => normalise(d.text).toLowerCase())
          expect(texts.length).toBeGreaterThanOrEqual(3)
          expect(new Set(texts).size).toBe(texts.length)
          for (const distractor of item.distractors) {
            expect(['exact', 'alternative']).not.toContain(checkAnswer(item.check, distractor.text).kind)
          }
        }
      }
    }, 30_000)
  }

  it('is a valid exercise: every rule it can diagnose has a card', () => {
    expect(checkExercise(real, exercise())).toEqual([])
  })

  it('offers listen for the Dutch to French items written in words, which read their answer', () => {
    const prepared = prepareExercise(real, exercise())
    const items = prepared.seeds.map((seed) => prepared.build(seed.key, mulberry32(1)))
    const listening = items.filter((item) => item.interactions.includes('listen'))
    expect(listening.length).toBeGreaterThan(0)
    for (const item of listening) {
      expect(item.prompt).toMatchObject({ kind: 'translate', from: 'nl' })
      expect(item.french).toBe(item.check.expected)
    }
    const fait20 = items.find((item) => item.french === 'il fait 20 degrés')
    expect(fait20).toBeDefined()
    expect(fait20?.interactions).not.toContain('listen')
    expect(items.filter((item) => item.prompt.kind === 'translate' && item.prompt.from === 'fr').every((item) => !item.interactions.includes('listen'))).toBe(true)
  })

  it('yields at least 4 items in every topic with words', () => {
    const counts = new Map<string, number>()
    for (const seed of prepareExercise(real, exercise()).seeds) counts.set(seed.topic, (counts.get(seed.topic) ?? 0) + 1)
    expect(Math.min(...counts.values())).toBeGreaterThanOrEqual(4)
    const plurals = real.vocab.filter((item) => item.pos === 'noun' && item.plural !== undefined).length
    expect([...counts.values()].reduce((a, b) => a + b)).toBe(2 * (real.vocab.length + plurals))
  })
})

describe('withListen', () => {
  it('adds listen for French written in words, not for digits or nothing', () => {
    expect(withListen(['choice', 'type'], "je m'habille")).toEqual(['choice', 'type', 'listen'])
    expect(withListen(['choice', 'type'], 'il fait 20 degrés')).toEqual(['choice', 'type'])
    expect(withListen(['choice', 'type'], ' ')).toEqual(['choice', 'type'])
  })
})
