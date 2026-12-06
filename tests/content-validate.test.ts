import { describe, expect, it } from 'vitest'
import { ContentError } from '../src/core/content/issues.ts'
import type { ContentIssue } from '../src/core/content/issues.ts'
import { parseProefwerk, validateContentTree } from '../src/core/content/validate.ts'
import { TEST_GENERATORS } from './support/test-generator.ts'

const PREFIX = './fixtures/content/'
const PW = '2026-2027/proefwerk-test'

const fixture: ReadonlyMap<string, string> = new Map(
  Object.entries(
    import.meta.glob<string>('./fixtures/content/**/*.json', { query: '?raw', import: 'default', eager: true }),
  ).map(([key, text]) => [key.slice(PREFIX.length), text]),
)

/** Validates with the test generator standing in for the generators the fixture uses that are not implemented yet. */
function validate(files: ReadonlyMap<string, string>): ReturnType<typeof validateContentTree> {
  return validateContentTree(files, { generators: TEST_GENERATORS })
}

type Json = Record<string, unknown> & unknown[]

/** Returns a copy of the fixture with one JSON file changed by `change`. */
function withJson(path: string, change: (json: Json) => void, files = fixture): Map<string, string> {
  const text = files.get(path)
  if (text === undefined) throw new Error(`fixture has no ${path}`)
  const json = JSON.parse(text) as Json
  change(json)
  return new Map(files).set(path, JSON.stringify(json))
}

function issuesOf(files: ReadonlyMap<string, string>, run = validate): readonly ContentIssue[] {
  try {
    run(files)
  } catch (error) {
    if (error instanceof ContentError) return error.issues
    throw error
  }
  throw new Error('expected the content to be invalid')
}

function expectIssue(files: ReadonlyMap<string, string>, file: string, path: string, message: string | RegExp): void {
  expect(issuesOf(files)).toContainEqual({ file, path, message: expect.stringMatching(message) })
}

describe('validateContentTree', () => {
  it('accepts the valid fixture and applies defaults', () => {
    const { index, proefwerken } = validate(fixture)
    expect(index.proefwerken).toHaveLength(1)
    expect(proefwerken).toHaveLength(1)
    const [content] = proefwerken
    expect(content.vocab.find((item) => item.id === 'echarpe')).toMatchObject({ pos: 'noun', number: 'sg' })
    expect(content.verbs.map((verb) => verb.id)).toContain('se-lever')
  })

  describe('index.json', () => {
    it('reports a registered proefwerk whose folder does not exist', () => {
      const files = withJson('index.json', (json) => {
        ;(json.proefwerken as unknown[]).push({
          id: 'bestaat-niet',
          title: 'Bestaat niet',
          schoolyear: '2026-2027',
          visible: false,
          current: false,
        })
      })
      expectIssue(files, 'index.json', '$.proefwerken[1]', /2026-2027\/bestaat-niet does not exist/)
    })

    it('reports duplicate proefwerken and more than one current', () => {
      const files = withJson('index.json', (json) => {
        const list = json.proefwerken as Record<string, unknown>[]
        list.push({ ...list[0] })
      })
      expectIssue(files, 'index.json', '$.proefwerken[1]', /duplicate proefwerk/)
      expectIssue(files, 'index.json', '$.proefwerken[1].current', /only one proefwerk can be current/)
    })

    it('reports a hidden proefwerk that is current', () => {
      const files = withJson('index.json', (json) => {
        ;(json.proefwerken as Record<string, unknown>[])[0].visible = false
      })
      expectIssue(files, 'index.json', '$.proefwerken[0].current', /hidden proefwerk cannot be current/)
    })

    it('reports an invalid schoolyear', () => {
      const files = withJson('index.json', (json) => {
        ;(json.proefwerken as Record<string, unknown>[])[0].schoolyear = '2026-2028'
      })
      expectIssue(files, 'index.json', '$.proefwerken[0].schoolyear', /second year must follow/)
    })

    it('reports a missing index.json', () => {
      const files = new Map(fixture)
      files.delete('index.json')
      expectIssue(files, 'index.json', '$', /missing/)
    })
  })

  describe('files and folders', () => {
    it('reports files outside a registered proefwerk', () => {
      const files = new Map(fixture).set('2026-2027/proefwerk-2/meta.json', '{}')
      expectIssue(files, '2026-2027/proefwerk-2/meta.json', '$', /not part of a proefwerk registered/)
    })

    it('reports unexpected files in a proefwerk folder', () => {
      const files = new Map(fixture).set(`${PW}/notes.json`, '[]')
      expectIssue(files, `${PW}/notes.json`, '$', /unexpected file/)
    })

    it('reports a missing meta.json', () => {
      const files = new Map(fixture)
      files.delete(`${PW}/meta.json`)
      expect(issuesOf(files)).toEqual([
        { file: 'index.json', path: '$.proefwerken[0]', message: `folder ${PW} does not exist or has no meta.json` },
      ])
      const own = new Map([...files].filter(([path]) => path.startsWith(`${PW}/`)).map(([path, text]) => [path.slice(PW.length + 1), text]))
      const entry = validate(fixture).index.proefwerken[0]
      expect(() => parseProefwerk(entry, own)).toThrow(/proefwerk-test\/meta\.json \$: file is missing/)
    })

    it('still checks the proefwerken when index.json has cross-reference problems', () => {
      let files = withJson('index.json', (json) => {
        const list = json.proefwerken as Record<string, unknown>[]
        list.push({ ...list[0], id: 'bestaat-niet' })
      })
      files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[0] as Record<string, unknown>).topic = 'bestaat-niet'
      }, files)
      expect(issuesOf(files).map((issue) => `${issue.file} ${issue.path}`)).toEqual([
        'index.json $.proefwerken[1].current',
        'index.json $.proefwerken[1]',
        `${PW}/vocab.json $[0].topic`,
      ])
    })

    it('reports invalid JSON', () => {
      const files = new Map(fixture).set(`${PW}/vocab.json`, '[{')
      expectIssue(files, `${PW}/vocab.json`, '$', /invalid JSON/)
    })

    it('treats missing optional files as empty, but a visible proefwerk needs exercises', () => {
      const files = new Map(fixture)
      files.delete(`${PW}/exercises.json`)
      expect(issuesOf(files)).toEqual([
        { file: `${PW}/exercises.json`, path: '$', message: 'a visible proefwerk needs at least one exercise' },
      ])
    })

    it('reports every problem in every file at once', () => {
      let files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[0] as Record<string, unknown>).gender = 'x'
      })
      files = withJson(`${PW}/rules.json`, (json) => {
        ;(json[0] as Record<string, unknown>).titel = 'typo'
      }, files)
      const issues = issuesOf(files)
      expect(issues.map((issue) => `${issue.file} ${issue.path}`)).toEqual([
        `${PW}/vocab.json $[0].gender`,
        `${PW}/rules.json $[0].titel`,
      ])
    })
  })

  describe('topic references', () => {
    it.each(['vocab.json', 'verbs.json', 'phrases.json', 'rules.json', 'texts.json', 'exercises.json'])(
      'reports an unknown topic in %s',
      (name) => {
        const files = withJson(`${PW}/${name}`, (json) => {
          ;(json[0] as Record<string, unknown>).topic = 'bestaat-niet'
        })
        expectIssue(files, `${PW}/${name}`, '$[0].topic', /unknown topic "bestaat-niet"/)
      },
    )

    it('reports duplicate topic ids', () => {
      const files = withJson(`${PW}/meta.json`, (json) => {
        const topics = json.topics as Record<string, unknown>[]
        topics.push({ ...topics[0] })
      })
      expectIssue(files, `${PW}/meta.json`, '$.topics[4].id', /duplicate topic id "landen"/)
    })

    it('reports a topic icon used twice, also when only the emoji selector differs', () => {
      const files = withJson(`${PW}/meta.json`, (json) => {
        const topics = json.topics as Record<string, unknown>[]
        topics[0].icon = '\u{1F5FA}\uFE0F'
        topics[2].icon = '\u{1F5FA}'
      })
      expectIssue(files, `${PW}/meta.json`, '$.topics[2].icon', /duplicate topic icon ".*" \(also at \$\.topics\[0\]\.icon\)/)
    })
  })

  describe('unique ids', () => {
    it('reports an item id used in both vocab and verbs', () => {
      const files = withJson(`${PW}/verbs.json`, (json) => {
        ;(json[9] as Record<string, unknown>).id = 'echarpe'
      })
      expectIssue(files, `${PW}/verbs.json`, '$[9].id', /duplicate item id "echarpe" \(also at vocab\.json \$\[0\]\)/)
    })

    it('reports duplicate rule ids', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        ;(json[1] as Record<string, unknown>).id = 'country-gender-e'
      })
      expectIssue(files, `${PW}/rules.json`, '$[1].id', /duplicate rule id/)
    })

    it('reports duplicate exercise ids', () => {
      const files = withJson(`${PW}/exercises.json`, (json) => {
        ;(json[1] as Record<string, unknown>).id = 'landen-voorzetsels'
      })
      expectIssue(files, `${PW}/exercises.json`, '$[1].id', /duplicate exercise id/)
    })

    it('reports ids that are not kebab-case', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[0] as Record<string, unknown>).id = 'Écharpe'
      })
      expectIssue(files, `${PW}/vocab.json`, '$[0].id', /kebab-case/)
    })

    it.each(['constructor', 'prototype'])('rejects the reserved id %s', (id) => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[0] as Record<string, unknown>).id = id
      })
      expectIssue(files, `${PW}/vocab.json`, '$[0].id', /reserved/)
    })
  })

  describe('texts.json', () => {
    const TX = `${PW}/texts.json`

    /** The fixture with the first text's questions changed by `change`. */
    function withQuestions(change: (questions: Record<string, unknown>[]) => void): Map<string, string> {
      return withJson(TX, (json) => change((json[0] as Record<string, unknown>).questions as Record<string, unknown>[]))
    }

    it('loads the texts with the default answer language', () => {
      const [content] = validate(fixture).proefwerken
      expect(content.texts.map((text) => text.id)).toEqual(['affiche-test'])
      expect(content.texts[0].questions[0]).toMatchObject({ kind: 'choice', lang: 'nl' })
    })

    it('reports a duplicate text id', () => {
      const files = withJson(TX, (json) => {
        json.push({ ...(json[0] as Record<string, unknown>) })
      })
      expectIssue(files, TX, '$[1].id', /duplicate text id "affiche-test"/)
    })

    it('reports a duplicate question id within a text', () => {
      const files = withQuestions((questions) => {
        questions[1].id = 'genre'
      })
      expectIssue(files, TX, '$[0].questions[1].id', /duplicate question id "genre" in this text/)
    })

    it('reports a choice question whose answer is not an option, and repeated options', () => {
      expectIssue(withQuestions((questions) => { questions[0].a = 'een western' }), TX, '$[0].questions[0].options', /must include the answer "een western"/)
      expectIssue(
        withQuestions((questions) => { questions[0].options = ['een komedie', 'een drama', 'een drama'] }),
        TX,
        '$[0].questions[0].options',
        'options must be unique',
      )
    })

    it('reports a choice question with fewer than 3 options', () => {
      expectIssue(withQuestions((questions) => { questions[0].options = ['een komedie', 'een drama'] }), TX, '$[0].questions[0].options', /3 or 4 options/)
    })

    it('reports a type question whose alternatives repeat the answer', () => {
      expectIssue(
        withQuestions((questions) => { questions[3].alternatives = ['un chat'] }),
        TX,
        '$[0].questions[3].alternatives',
        /must be unique and differ from the answer/,
      )
    })

    it('requires why on every question', () => {
      expectIssue(withQuestions((questions) => { delete questions[1].why }), TX, '$[0].questions[1].why', /.+/)
    })

    it('reports a section without fields or paragraphs', () => {
      const files = withJson(TX, (json) => {
        ;(json[0] as Record<string, unknown>).sections = [{ heading: 'Leeg' }]
      })
      expectIssue(files, TX, '$[0].sections[0]', 'needs fields or paragraphs')
    })
  })

  describe('rules.json', () => {
    it('reports an unknown related rule', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        ;(json[0] as Record<string, unknown>).related = ['bestaat-niet']
      })
      expectIssue(files, `${PW}/rules.json`, '$[0].related[0]', /unknown rule id "bestaat-niet"/)
    })

    it('accepts French words marked in the Dutch texts of a card and its questions', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        const rule = json[0] as { title: string; summary: string; examples: { nl: string }[]; questions: Record<string, unknown>[] }
        rule.title = 'Land of stad: *en* of *à*?'
        rule.summary = 'Zo zeg je het: *Je vais en France.*'
        rule.examples[0].nl = 'land: *en*'
        rule.questions[0].q = 'Welk voorzetsel hoort bij *France*?'
      })
      expect(() => validate(files)).not.toThrow()
    })

    it('reports broken French markup in a Dutch text, and markup in a field that is not a Dutch text', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        const rule = json[0] as { title: string; summary: string; examples: { fr: string; nl: string }[]; questions: Record<string, unknown>[] }
        rule.title = 'Land of *stad'
        rule.summary = 'Een lege ** markering.'
        rule.examples[0].nl = 'land: * en*'
        rule.examples[0].fr = '*Je vais en France.*'
        rule.questions[0].q = 'Welk *voorzetsel?'
      })
      expectIssue(files, `${PW}/rules.json`, '$[0].title', /a French part is not closed/)
      expectIssue(files, `${PW}/rules.json`, '$[0].summary', /an empty French part/)
      expectIssue(files, `${PW}/rules.json`, '$[0].examples[0].nl', /starts or ends with whitespace/)
      expectIssue(files, `${PW}/rules.json`, '$[0].examples[0].fr', /must not contain \*/)
      expectIssue(files, `${PW}/rules.json`, '$[0].questions[0].q', /a French part is not closed/)
    })

    it('requires a tip on every theory question', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        delete ((json[0] as { questions: Record<string, unknown>[] }).questions[0]).tip
      })
      expectIssue(files, `${PW}/rules.json`, '$[0].questions[0].tip', /.+/)
    })

    it('reports a tip that names the answer of a typed question, or of a choice without every other option', () => {
      const questions = (json: unknown[], i: number) => (json[i] as { questions: Record<string, unknown>[] }).questions
      const typed = withJson(`${PW}/rules.json`, (json) => {
        questions(json, 0)[2].tip = 'Het is een vrouwelijk land.'
      })
      expectIssue(typed, `${PW}/rules.json`, '$[0].questions[2].tip', /must not name the answer "vrouwelijk"/)
      const choice = withJson(`${PW}/rules.json`, (json) => {
        questions(json, 0)[0].tip = 'Denk aan vrouwelijk of mannelijk.'
      })
      expectIssue(choice, `${PW}/rules.json`, '$[0].questions[0].tip', /without every other option/)
      const neutral = withJson(`${PW}/rules.json`, (json) => {
        questions(json, 0)[0].tip = 'Vrouwelijk, mannelijk of meervoud?'
        questions(json, 1)[0].tip = 'Kijk en beslis.'
      })
      expect(() => validate(neutral)).not.toThrow()
    })

    it('accepts a card whose id is an engine rule id', () => {
      expect(() => validate(fixture)).not.toThrow()
    })

    it('reports a card with an unknown id that is not marked theoryOnly', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        ;(json[1] as Record<string, unknown>).id = 'prep-au'
        ;(json[0] as Record<string, unknown>).related = ['prep-au']
      })
      expectIssue(files, `${PW}/rules.json`, '$[1].id', /unknown engine rule id "prep-au"; mark the card "theoryOnly": true/)
    })

    it('accepts a theoryOnly card with a non-engine id', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        Object.assign(json[1] as Record<string, unknown>, { id: 'alleen-theorie', theoryOnly: true })
        ;(json[0] as Record<string, unknown>).related = ['alleen-theorie']
      })
      expect(() => validate(files)).not.toThrow()
    })

    it('reports a theoryOnly card whose id is an engine rule id', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        ;(json[1] as Record<string, unknown>).theoryOnly = true
      })
      expectIssue(files, `${PW}/rules.json`, '$[1].id', /"prep-en-feminine" is an engine rule id/)
    })

    it('reports a choice question whose answer is not an option', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        const questions = (json[0] as Record<string, unknown>).questions as Record<string, unknown>[]
        questions[0].a = 'onzijdig'
      })
      expectIssue(files, `${PW}/rules.json`, '$[0].questions[0].options', /must include the answer "onzijdig"/)
    })

    /** The fixture with the typed question en-belgique given answer `a` and `prefix`. */
    function withPrefix(a: string, prefix: unknown): Map<string, string> {
      return withJson(`${PW}/rules.json`, (json) => {
        const questions = (json[1] as Record<string, unknown>).questions as Record<string, unknown>[]
        Object.assign(questions[0], { a, prefix })
      })
    }

    it('accepts a type question whose answer starts with its prefix and a space, or directly after an apostrophe', () => {
      expect(() => validate(withPrefix('je m\'ennuie', 'je'))).not.toThrow()
      expect(() => validate(withPrefix('j\'habite en Belgique', 'j\''))).not.toThrow()
      expect(() => validate(withPrefix('j’habite en Belgique', 'j’'))).not.toThrow()
    })

    it.each([
      ['tu t\'appelles', 'je'],
      ['jette', 'je'],
      ['je', 'je'],
      ['j\'', 'j\''],
    ])('reports a type question with answer "%s" that does not go on after its prefix "%s"', (a, prefix) => {
      expectIssue(withPrefix(a, prefix), `${PW}/rules.json`, '$[1].questions[0].a', /must start with the prefix/)
    })

    it('allows a prefix only on a type question', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        const questions = (json[0] as Record<string, unknown>).questions as Record<string, unknown>[]
        questions[0].prefix = 'un'
      })
      expectIssue(files, `${PW}/rules.json`, '$[0].questions[0].prefix', /Invalid key|prefix/)
    })

    it('requires a question id', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        const questions = (json[0] as Record<string, unknown>).questions as Record<string, unknown>[]
        delete questions[2].id
      })
      expectIssue(files, `${PW}/rules.json`, '$[0].questions[2].id', /Expected "id"/)
    })

    it('reports a question id that is not kebab-case', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        const questions = (json[0] as Record<string, unknown>).questions as Record<string, unknown>[]
        questions[0].id = 'Vraag 1'
      })
      expectIssue(files, `${PW}/rules.json`, '$[0].questions[0].id', /kebab-case/)
    })

    it('reports a question id used twice within one rule', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        const questions = (json[0] as Record<string, unknown>).questions as Record<string, unknown>[]
        questions[2].id = 'land-op-e-geslacht'
      })
      expectIssue(files, `${PW}/rules.json`, '$[0].questions[2].id', /duplicate question id "land-op-e-geslacht" \(also at \$\[0\]\.questions\[0\]\)/)
    })

    it('reports a question id used in two rules of the same proefwerk', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        const questions = (json[1] as Record<string, unknown>).questions as Record<string, unknown>[]
        questions[0].id = 'mexique-geslacht'
      })
      expectIssue(files, `${PW}/rules.json`, '$[1].questions[0].id', /duplicate question id "mexique-geslacht" \(also at \$\[0\]\.questions\[1\]\)/)
    })

    it('reports a truefalse question with a text answer', () => {
      const files = withJson(`${PW}/rules.json`, (json) => {
        const questions = (json[0] as Record<string, unknown>).questions as Record<string, unknown>[]
        questions[1].a = 'niet waar'
      })
      expectIssue(files, `${PW}/rules.json`, '$[0].questions[1].a', /boolean/)
    })
  })

  describe('mappings.json', () => {
    const MAP = `${PW}/mappings.json`

    /** The fixture with three more nouns and a valid mapping, changed by `change`. */
    function withMapping(change: (table: Record<string, unknown>) => void = () => {}): Map<string, string> {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        json.push(
          { id: 'bonnet', pos: 'noun', fr: 'bonnet', nl: 'muts', gender: 'm', topic: 'kleding', page: 40 },
          { id: 'short', pos: 'noun', fr: 'short', nl: 'korte broek', gender: 'm', topic: 'kleding', page: 39 },
          { id: 'jupe', pos: 'noun', fr: 'jupe', nl: 'rok', gender: 'f', topic: 'kleding', page: 39 },
        )
      })
      const table: Record<string, unknown> = {
        id: 'weer-kleding',
        frame: { fr: 'Je porte {item}.', nl: 'Ik draag {item}.', question: 'Wat draag je?' },
        rule: 'country-gender-e',
        plural: ['echarpe'],
        situations: [
          { id: 'koud', vocab: ['hier'], fits: ['bonnet', 'echarpe'], clashes: ['short', 'jupe', 'acteur'] },
          { id: 'warm', vocab: ['hier'], fits: ['short'], clashes: ['bonnet', 'echarpe', 'jupe'] },
        ],
        contrasts: [['koud', 'warm']],
        topic: 'kleding',
        page: 40,
      }
      change(table)
      return new Map(files).set(MAP, JSON.stringify([table]))
    }

    function situation(table: Record<string, unknown>, i: number): Record<string, unknown> {
      return (table.situations as Record<string, unknown>[])[i]
    }

    it('accepts a valid mapping and defaults plural and contrasts', () => {
      const [content] = validate(withMapping()).proefwerken
      expect(content.mappings.map((table) => table.id)).toEqual(['weer-kleding'])
      const [bare] = validate(withMapping((table) => {
        delete table.plural
        delete table.contrasts
      })).proefwerken
      expect(bare.mappings[0]).toMatchObject({ plural: [], contrasts: [] })
    })

    it('needs at least 3 clashing items per situation', () => {
      expectIssue(withMapping((table) => {
        situation(table, 0).clashes = ['short', 'jupe']
      }), MAP, '$[0].situations[0].clashes', /at least 3/)
    })

    it('reports an unknown topic and rule card', () => {
      const files = withMapping((table) => {
        table.topic = 'bestaat-niet'
        table.rule = 'bestaat-niet'
      })
      expectIssue(files, MAP, '$[0].topic', /unknown topic "bestaat-niet"/)
      expectIssue(files, MAP, '$[0].rule', /unknown rule id "bestaat-niet"/)
    })

    it('reports a frame without exactly one {item}', () => {
      expectIssue(withMapping((table) => {
        table.frame = { fr: 'Je porte.', nl: 'Ik draag {item} en {item}.', question: 'Wat draag je?' }
      }), MAP, '$[0].frame.fr', /exactly once/)
      expectIssue(withMapping((table) => {
        table.frame = { fr: 'Je porte {item}.', nl: 'Ik draag {iets}.', question: 'Wat draag je?' }
      }), MAP, '$[0].frame.nl', /exactly once/)
    })

    it('reports situations described by unknown words or words that are no expressions', () => {
      const files = withMapping((table) => {
        situation(table, 0).vocab = ['bestaat-niet', 'bonnet']
      })
      expectIssue(files, MAP, '$[0].situations[0].vocab[0]', /unknown vocab id "bestaat-niet"/)
      expectIssue(files, MAP, '$[0].situations[0].vocab[1]', /"bonnet" is not an expression/)
    })

    it('reports items that are unknown, no nouns, repeated, or both fit and clash', () => {
      const files = withMapping((table) => {
        situation(table, 0).fits = ['bonnet', 'bonnet', 'belge', 'bestaat-niet']
        situation(table, 0).clashes = ['short', 'jupe', 'bonnet']
      })
      expectIssue(files, MAP, '$[0].situations[0].fits[1]', /"bonnet" occurs more than once/)
      expectIssue(files, MAP, '$[0].situations[0].fits[2]', /"belge" is not a noun/)
      expectIssue(files, MAP, '$[0].situations[0].fits[3]', /unknown vocab id "bestaat-niet"/)
      expectIssue(files, MAP, '$[0].situations[0].clashes[2]', /"bonnet" cannot both fit and clash/)
    })

    it('reports duplicate mapping and situation ids', () => {
      const files = withMapping((table) => {
        situation(table, 1).id = 'koud'
        table.contrasts = []
      })
      expectIssue(files, MAP, '$[0].situations[1].id', /duplicate situation id "koud"/)
      const twice = withMapping()
      const text = twice.get(MAP) ?? ''
      const json = JSON.parse(text) as unknown[]
      expectIssue(new Map(twice).set(MAP, JSON.stringify([...json, ...json])), MAP, '$[1].id', /duplicate mapping id "weer-kleding"/)
    })

    it('reports plural items without a plural form or outside the mapping', () => {
      const files = withMapping((table) => {
        table.plural = ['bonnet', 'echarpe']
        situation(table, 0).fits = ['bonnet']
        situation(table, 1).clashes = ['bonnet', 'jupe', 'acteur']
      })
      expectIssue(files, MAP, '$[0].plural[0]', /"bonnet" has no plural form/)
      expectIssue(files, MAP, '$[0].plural[1]', /"echarpe" is not an item of this mapping/)
    })

    it('reports contrasts of unknown or repeated situations', () => {
      expectIssue(withMapping((table) => {
        table.contrasts = [['koud', 'lente']]
      }), MAP, '$[0].contrasts[0][1]', /unknown situation id "lente"/)
      expectIssue(withMapping((table) => {
        table.contrasts = [['koud', 'koud']]
      }), MAP, '$[0].contrasts[0]', /two different situations/)
      expectIssue(withMapping((table) => {
        table.contrasts = [['koud', 'warm'], ['warm', 'koud']]
      }), MAP, '$[0].contrasts[1][0]', /situation "warm" is already in a contrast/)
    })
  })

  describe('templates.json', () => {
    const TPL = `${PW}/templates.json`

    /**
     * The fixture with Dutch verb forms for se-lever, s-habiller and finir, an activity (finir le film), time
     * expressions (hier, demain) and one valid template, changed by `change`.
     */
    function withTemplate(change: (template: Record<string, unknown>) => void = () => {}): Map<string, string> {
      const verbs = withJson(`${PW}/verbs.json`, (json) => {
        const forms: Record<string, unknown> = {
          'se-lever': { infinitive: 'opstaan', participle: 'opgestaan', auxiliary: 'zijn' },
          's-habiller': { infinitive: 'zich aankleden', participle: 'aangekleed', auxiliary: 'hebben' },
          finir: { infinitive: 'afmaken', participle: 'afgemaakt', auxiliary: 'hebben' },
          'se-brosser-les-dents': { infinitive: 'zijn tanden poetsen', participle: 'zijn tanden gepoetst', auxiliary: 'hebben' },
        }
        for (const verb of json as Record<string, unknown>[]) {
          if (typeof verb.id === 'string' && verb.id in forms) verb.nlVerb = forms[verb.id]
        }
      })
      const files = withJson(`${PW}/vocab.json`, (json) => {
        const hier = (json as Record<string, unknown>[]).find((item) => item.id === 'hier') as Record<string, unknown>
        hier.time = ['passe-compose']
        json.push(
          { id: 'demain', pos: 'other', fr: 'demain', nl: 'morgen', time: ['futur-proche'], topic: 'routine', page: 74 },
          {
            id: 'finir-le-film', pos: 'other', fr: 'finir le film', nl: 'de film afmaken',
            nlVerb: { infinitive: 'de film afmaken', participle: 'de film afgemaakt', auxiliary: 'hebben' }, topic: 'film', page: 74,
          },
        )
      }, verbs)
      const template: Record<string, unknown> = {
        id: 'opgestaan', tense: 'passe-compose', verbs: ['se-lever', 's-habiller'],
        subjects: ['je', 'elles', { fr: 'ma cousine', nl: 'mijn nicht', gender: 'f', number: 'sg' }],
        time: ['hier'], fr: '{subject} {verb}.', nl: '{subject} {verb} {verbEnd}.', topic: 'routine',
      }
      change(template)
      return new Map(files).set(TPL, JSON.stringify([template]))
    }

    it('accepts a valid template, a verb and an activity with Dutch verb forms, and time expressions', () => {
      const [content] = validate(withTemplate()).proefwerken
      expect(content.templates.map((template) => template.id)).toEqual(['opgestaan'])
      expect(() => validate(withTemplate((t) => {
        t.verbs = ['finir', 'finir-le-film']
      }))).not.toThrow()
    })

    it('defaults to no templates without the file', () => {
      expect(validate(fixture).proefwerken[0].templates).toEqual([])
    })

    it('reports frames that do not start with the subject and the verb or misplace {verbEnd}', () => {
      expectIssue(withTemplate((t) => {
        t.fr = 'Hier, {subject} {verb}.'
      }), TPL, '$[0].fr', /must start with \{subject\} \{verb\}/)
      expectIssue(withTemplate((t) => {
        t.fr = '{subject} {verb} {time}.'
      }), TPL, '$[0].fr', /no other braces/)
      expectIssue(withTemplate((t) => {
        t.nl = '{subject} {verb} vroeg.'
      }), TPL, '$[0].nl', /\{verbEnd\} once/)
    })

    it('reports a negation the Dutch does not show, and Dutch negation without one', () => {
      expectIssue(withTemplate((t) => {
        t.negation = 'pas'
      }), TPL, '$[0].nl', /negated with pas/)
      expectIssue(withTemplate((t) => {
        t.nl = '{subject} {verb} niet {verbEnd}.'
      }), TPL, '$[0].nl', /needs a negation/)
    })

    it('reports a negated indefinite object, which would need pas de', () => {
      expectIssue(withTemplate((t) => {
        t.verbs = ['finir']
        t.negation = 'pas'
        t.fr = '{subject} {verb} un film.'
        t.nl = '{subject} {verb} geen film {verbEnd}.'
      }), TPL, '$[0].fr', /pas de/)
    })

    it('reports a time expression of another tense and one in the passé récent', () => {
      expectIssue(withTemplate((t) => {
        t.time = ['demain']
      }), TPL, '$[0].time[0]', /"demain" does not go with the passe-compose; it goes with futur-proche/)
      expectIssue(withTemplate((t) => {
        t.time = ['belge']
      }), TPL, '$[0].time[0]', /not a time expression/)
      expectIssue(withTemplate((t) => {
        t.tense = 'passe-recent'
        t.verbs = ['se-lever']
      }), TPL, '$[0].time', /passé récent takes no time expression/)
    })

    it('reports verbs without Dutch forms, unknown ids, tenses the verb lacks and the passé composé of a verb with a direct object', () => {
      expectIssue(withTemplate((t) => {
        t.verbs = ['payer']
      }), TPL, '$[0].verbs[0]', /no Dutch verb forms/)
      expectIssue(withTemplate((t) => {
        t.verbs = ['bestaat-niet']
      }), TPL, '$[0].verbs[0]', /unknown verb or activity id/)
      expectIssue(withTemplate((t) => {
        t.verbs = ['hier']
      }), TPL, '$[0].verbs[0]', /no words after its verb/)
      expectIssue(withTemplate((t) => {
        t.tense = 'futur-proche'
        t.time = ['demain']
        t.verbs = ['s-habiller']
      }), TPL, '$[0].verbs[0]', /not practised in the futur-proche/)
      expectIssue(withTemplate((t) => {
        t.verbs = ['se-brosser-les-dents']
      }), TPL, '$[0].verbs[0]', /does not agree in the passé composé/)
    })

    it('reports a direct object after a verb that takes none', () => {
      expectIssue(withTemplate((t) => {
        t.fr = '{subject} {verb} le film.'
        t.nl = '{subject} {verb} de film {verbEnd}.'
      }), TPL, '$[0].verbs[0]', /"se-lever" takes no direct object/)
      expectIssue(withTemplate((t) => {
        t.verbs = ['finir-le-film']
        t.fr = '{subject} {verb} le film.'
        t.nl = '{subject} {verb} de film {verbEnd}.'
      }), TPL, '$[0].verbs[0]', /has its own object/)
    })

    it('reports Dutch verb forms on a vocab word that is no activity, and a time expression with several meanings', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        const hier = (json as Record<string, unknown>[]).find((item) => item.id === 'hier') as Record<string, unknown>
        hier.nlVerb = { infinitive: 'gisteren', participle: 'gisteren', auxiliary: 'hebben' }
        hier.time = ['passe-compose']
        hier.nl = 'gisteren, eergisteren'
      })
      expectIssue(files, `${PW}/vocab.json`, '$[11].nlVerb', /only an activity has Dutch verb forms/)
      expectIssue(files, `${PW}/vocab.json`, '$[11].nl', /one meaning/)
    })

    it('reports duplicate ids and subjects, and on as a subject', () => {
      const files = withTemplate()
      const twice = new Map(files).set(TPL, JSON.stringify([...JSON.parse(files.get(TPL) as string), ...JSON.parse(files.get(TPL) as string)]))
      expectIssue(twice, TPL, '$[1].id', /duplicate template id/)
      expectIssue(withTemplate((t) => {
        t.subjects = ['je', 'je']
      }), TPL, '$[0].subjects[1]', /unique/)
      expectIssue(withTemplate((t) => {
        t.subjects = ['on']
      }), TPL, '$[0].subjects[0]', /Invalid/)
    })
  })

  describe('phrases.json', () => {
    it('reports a slot that references an unknown vocab id', () => {
      const files = withJson(`${PW}/phrases.json`, (json) => {
        ;(json[1] as Record<string, unknown>).slots = { reason: { vocab: ['bestaat-niet'] } }
      })
      expectIssue(files, `${PW}/phrases.json`, '$[1].slots.reason.vocab[0]', /unknown vocab id "bestaat-niet"/)
    })

    it('reports a placeholder without a slot', () => {
      const files = withJson(`${PW}/phrases.json`, (json) => {
        ;(json[0] as Record<string, unknown>).fr = 'Tu recommandes {film} ?'
      })
      expectIssue(files, `${PW}/phrases.json`, '$[0].fr', /placeholder \{film\} has no slot/)
    })

    it('reports a slot missing from the Dutch meaning', () => {
      const files = withJson(`${PW}/phrases.json`, (json) => {
        ;(json[1] as Record<string, unknown>).nl = 'Ik raad deze film aan.'
      })
      expectIssue(files, `${PW}/phrases.json`, '$[1].slots.reason', /not used in nl/)
    })

    it('reports an unknown answer phrase', () => {
      const files = withJson(`${PW}/phrases.json`, (json) => {
        ;(json[0] as Record<string, unknown>).answers = ['bestaat-niet']
      })
      expectIssue(files, `${PW}/phrases.json`, '$[0].answers[0]', /unknown phrase id/)
    })

    /** The fixture with one more phrase, with the given French frame and slots. */
    function withPhrase(fr: string, slots: Record<string, string[]>, extra: Record<string, unknown> = {}): Map<string, string> {
      return withJson(`${PW}/phrases.json`, (json) => {
        const names = Object.keys(slots)
        json.push({
          id: 'extra',
          fr,
          nl: names.map((name) => `{${name}}`).join(' en '),
          situation: 'Op reis',
          slots: Object.fromEntries(Object.entries(slots).map(([name, vocab]) => [name, { vocab }])),
          topic: 'landen',
          page: 20,
          ...extra,
        })
      })
    }

    it('reports a country after the wrong preposition or article, as the engines derive them', () => {
      const issues = issuesOf(withPhrase('Je vais en {pays}, je viens de {pays}. Mon pays est la {pays}.', { pays: ['belgique', 'mexique', 'pays-bas'] }))
      expect(issues).toEqual([
        { file: `${PW}/phrases.json`, path: '$[3].slots.pays.vocab[1]', message: '"mexique" does not fit the French frame: "en Mexique" should be "au Mexique"' },
        { file: `${PW}/phrases.json`, path: '$[3].slots.pays.vocab[2]', message: '"pays-bas" does not fit the French frame: "en Pays-Bas" should be "aux Pays-Bas"' },
      ])
      expectIssue(withPhrase('Je viens de {pays}.', { pays: ['belgique', 'mexique'] }), `${PW}/phrases.json`, '$[3].slots.pays.vocab[1]', /"de Mexique" should be "du Mexique"/)
      expectIssue(withPhrase('Mon pays est la {pays}.', { pays: ['mexique'] }), `${PW}/phrases.json`, '$[3].slots.pays.vocab[0]', /"la Mexique" should be "le Mexique"/)
    })

    it('checks the alternatives of a phrase like its French: every slot, no unknown one, and words that fit', () => {
      expectIssue(
        withPhrase('Je vais en Europe, au {pays}.', { pays: ['mexique'] }, { alternatives: ['Je vais au {pays}, en {land}.'] }),
        `${PW}/phrases.json`,
        '$[3].alternatives[0]',
        /placeholder \{land\} has no slot/,
      )
      expectIssue(
        withPhrase('Je vais au {pays}.', { pays: ['mexique'] }, { alternatives: ['Je vais au Mexique.'] }),
        `${PW}/phrases.json`,
        '$[3].slots.pays',
        /slot is not used in alternatives\.0/,
      )
      expectIssue(
        withPhrase('Je viens de {pays}.', { pays: ['belgique'] }, { alternatives: ['Je viens du {pays}.'] }),
        `${PW}/phrases.json`,
        '$[3].slots.pays.vocab[0]',
        /"belgique" does not fit the alternative "Je viens du \{pays\}.": "du Belgique" should be "de Belgique"/,
      )
    })

    it('accepts places and nouns after the preposition or article the engines derive', () => {
      expect(() => validate(withPhrase("J'habite à {ville}, je viens du {pays}.", { ville: ['paris'], pays: ['mexique'] }))).not.toThrow()
      expect(() => validate(withPhrase("C'est l'{mot}.", { mot: ['echarpe'] }))).not.toThrow()
      expect(() => validate(withPhrase("Je viens de {pays}, c'est la {pays}.", { pays: ['hongrie'] }))).not.toThrow()
    })

    it('reports a missing or wrong elision before a slot', () => {
      expectIssue(withPhrase('Je trouve que {mot}.', { mot: ['echarpe'] }), `${PW}/phrases.json`, '$[3].slots.mot.vocab[0]', /"que écharpe": "que" is elided/)
      expectIssue(withPhrase("Je pense qu'{mot}.", { mot: ['paris'] }), `${PW}/phrases.json`, '$[3].slots.mot.vocab[0]', /"qu'Paris": "qu'" stands only before a vowel/)
      expectIssue(withPhrase("Je parle l'{mot}.", { mot: ['acteur', 'drole'] }), `${PW}/phrases.json`, '$[3].slots.mot.vocab[1]', /"l'drôle": "l'" stands only before a vowel/)
    })

    it('reports a slot of a phrase with several slots that has too few words to give each slot a different one', () => {
      expectIssue(withPhrase('{a} et {b}', { a: ['drole'], b: ['drole', 'previsible'] }), `${PW}/phrases.json`, '$[3].slots.a.vocab', /needs at least 2 different words/)
      expect(() => validate(withPhrase('{a} et {b}', { a: ['drole', 'previsible'], b: ['drole', 'previsible'] }))).not.toThrow()
    })

    it('reports a question whose words no answer can repeat', () => {
      const files = withJson(`${PW}/phrases.json`, (json) => {
        json.push(
          { id: 'q', fr: 'Tu vas en {pays1} ou à {ville} ?', nl: '{pays1} of {ville}?', situation: 'Op reis', slots: { pays1: { vocab: ['belgique'] }, ville: { vocab: ['paris'] } }, answers: ['a'], topic: 'landen', page: 20 },
          { id: 'a', fr: 'Je vais en {pays}.', nl: 'Naar {pays}.', situation: 'Op reis', slots: { pays: { vocab: ['belgique'] } }, topic: 'landen', page: 20 },
        )
      })
      expect(() => validate(files)).not.toThrow()
      const broken = withJson(`${PW}/phrases.json`, (json) => {
        json.push(
          { id: 'q', fr: 'Tu vas en {pays1} ?', nl: '{pays1}?', situation: 'Op reis', slots: { pays1: { vocab: ['belgique', 'hongrie'] } }, answers: ['a'], topic: 'landen', page: 20 },
          { id: 'a', fr: 'Je vais en {pays}.', nl: 'Naar {pays}.', situation: 'Op reis', slots: { pays: { vocab: ['belgique'] } }, topic: 'landen', page: 20 },
        )
      })
      expectIssue(broken, `${PW}/phrases.json`, '$[3].answers', /no answer can repeat the words of the question when pays1 = hongrie/)
    })
  })

  describe('vocab.json', () => {
    it('reports a wrong gender and unknown fields', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        Object.assign(json[0] as Record<string, unknown>, { gender: 'n', gendre: 'f' })
      })
      expectIssue(files, `${PW}/vocab.json`, '$[0].gender', /"m" \| "f"/)
      expectIssue(files, `${PW}/vocab.json`, '$[0].gendre', /Invalid key/)
    })

    it('reports an aspirated h on a word without h', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[3] as Record<string, unknown>).aspiratedH = true
      })
      expectIssue(files, `${PW}/vocab.json`, '$[3].aspiratedH', /starting with h/)
    })

    it('accepts a Dutch feminine form next to a French one, and the definite article on a noun', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[1] as Record<string, unknown>).nlFeminine = 'actrice'
        Object.assign(json[0] as Record<string, unknown>, { article: 'definite', nlArticle: 'de' })
      })
      const vocab = validate(files).proefwerken[0].vocab
      expect(vocab[1]).toMatchObject({ id: 'acteur', nlFeminine: 'actrice' })
      expect(vocab[0]).toMatchObject({ id: 'echarpe', article: 'definite', nlArticle: 'de' })
    })

    it('accepts a Dutch article per meaning, and none where Dutch uses no article', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        Object.assign(json[0] as Record<string, unknown>, { nl: 'sjaal, halsdoek', article: 'definite', nlArticle: ['de', 'de'] })
        Object.assign(json[1] as Record<string, unknown>, { article: 'definite', nlArticle: 'none' })
      })
      const vocab = validate(files).proefwerken[0].vocab
      expect(vocab[0]).toMatchObject({ nlArticle: ['de', 'de'] })
      expect(vocab[1]).toMatchObject({ nlArticle: 'none' })
    })

    it('reports a definite noun without a Dutch article, one where it does not belong, and a list of the wrong length', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[0] as Record<string, unknown>).article = 'definite'
        ;(json[1] as Record<string, unknown>).nlArticle = 'de'
        Object.assign(json[2] as Record<string, unknown>, { nl: 'vakantie', article: 'definite', nlArticle: ['de', 'het'] })
      })
      expectIssue(files, `${PW}/vocab.json`, '$[0].nlArticle', /needs its Dutch article/)
      expectIssue(files, `${PW}/vocab.json`, '$[1].nlArticle', /only a noun with article "definite"/)
      expectIssue(files, `${PW}/vocab.json`, '$[2].nlArticle', /one per meaning/)
      const own = withJson(`${PW}/vocab.json`, (json) => {
        Object.assign(json[0] as Record<string, unknown>, { nl: 'de sjaal', article: 'definite', nlArticle: 'de' })
      })
      expectIssue(own, `${PW}/vocab.json`, '$[0].nlArticle', /only a noun with article "definite"/)
    })

    it('reports a Dutch feminine form without a French one, or equal to nl', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[0] as Record<string, unknown>).nlFeminine = 'sjaaltje'
        ;(json[1] as Record<string, unknown>).nlFeminine = 'acteur'
      })
      expectIssue(files, `${PW}/vocab.json`, '$[0].nlFeminine', /needs a French feminine form/)
      expectIssue(files, `${PW}/vocab.json`, '$[1].nlFeminine', /must differ from nl/)
    })

    it('reports a French plural without a Dutch one, a Dutch plural without a French one, or one equal to nl', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        delete (json[0] as Record<string, unknown>).nlPlural
        ;(json[1] as Record<string, unknown>).nlPlural = 'acteurs'
      })
      expectIssue(files, `${PW}/vocab.json`, '$[0].nlPlural', /needs its Dutch plural/)
      expectIssue(files, `${PW}/vocab.json`, '$[1].nlPlural', /needs a French plural form/)
      const equal = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[0] as Record<string, unknown>).nlPlural = 'sjaal'
      })
      expectIssue(equal, `${PW}/vocab.json`, '$[0].nlPlural', /must differ from nl/)
    })

    it('reports an article other than definite', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[0] as Record<string, unknown>).article = 'indefinite'
      })
      expectIssue(files, `${PW}/vocab.json`, '$[0].article', /"definite"/)
    })

    it('accepts kind language on a noun, with or without the definite article', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        Object.assign(json[0] as Record<string, unknown>, { article: 'definite', nlArticle: 'het', kind: 'language' })
        ;(json[1] as Record<string, unknown>).kind = 'language'
      })
      const vocab = validate(files).proefwerken[0].vocab
      expect(vocab[0]).toMatchObject({ id: 'echarpe', article: 'definite', kind: 'language' })
      expect(vocab[1]).toMatchObject({ id: 'acteur', kind: 'language' })
    })

    it('reports a kind other than language, and a kind on a word that is not a noun', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[0] as Record<string, unknown>).kind = 'region'
        ;(json[3] as Record<string, unknown>).kind = 'language'
        ;(json[9] as Record<string, unknown>).kind = 'language'
      })
      expectIssue(files, `${PW}/vocab.json`, '$[0].kind', /"language"/)
      expectIssue(files, `${PW}/vocab.json`, '$[3].kind', /Invalid key/)
      expectIssue(files, `${PW}/vocab.json`, '$[9].kind', /Invalid key/)
    })

    it('reports a country without number', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        delete (json[3] as Record<string, unknown>).number
      })
      expectIssue(files, `${PW}/vocab.json`, '$[3].number', /Expected "number"/)
    })
  })

  describe('verbs.json', () => {
    const verb = (i: number, change: (verb: Record<string, unknown>) => void): Map<string, string> =>
      withJson(`${PW}/verbs.json`, (json) => change(json[i] as Record<string, unknown>))

    it('requires the présent forms of an irregular verb practised in the présent', () => {
      const files = verb(3, (v) => {
        delete v.present
      })
      expectIssue(files, `${PW}/verbs.json`, '$[3].present', /présent forms/)
    })

    it('rejects présent forms on a regular verb', () => {
      const files = verb(9, (v) => {
        v.present = { je: 'finis', tu: 'finis', il: 'finit', nous: 'finissons', vous: 'finissez', ils: 'finissent' }
      })
      expectIssue(files, `${PW}/verbs.json`, '$[9].present', /only irregular verbs/)
    })

    it('requires être for pronominal verbs', () => {
      const files = verb(4, (v) => {
        v.auxiliary = 'avoir'
      })
      expectIssue(files, `${PW}/verbs.json`, '$[4].auxiliary', /take être/)
    })

    it('rejects a stem change that does not fit the infinitive', () => {
      const files = verb(9, (v) => {
        Object.assign(v, { group: 'er', infinitive: 'finer', stemChange: 'payer' })
      })
      expectIssue(files, `${PW}/verbs.json`, '$[9].stemChange', /-yer/)
    })

    it('rejects an infinitive written with its reflexive pronoun', () => {
      const files = verb(4, (v) => {
        v.infinitive = 'se lever'
      })
      expectIssue(files, `${PW}/verbs.json`, '$[4].infinitive', /without se/)
    })

    it('accepts a direct object on a pronominal verb', () => {
      const content = validate(fixture).proefwerken[0]
      expect(content.verbs.find((v) => v.id === 'se-brosser-les-dents')).toMatchObject({ directObject: 'les dents' })
    })

    it('rejects a direct object on a non-pronominal verb', () => {
      const files = verb(9, (v) => {
        v.directObject = 'le travail'
      })
      expectIssue(files, `${PW}/verbs.json`, '$[9].directObject', /only pronominal verbs/)
    })

    it('requires the helper verbs of the tenses in use', () => {
      const files = withJson(`${PW}/verbs.json`, (json) => {
        json.splice(2, 1)
      })
      expectIssue(files, `${PW}/verbs.json`, '$', /verb "aller" \(aller\) is required for the futur proche/)
    })

    it('requires the présent forms of a helper verb', () => {
      const files = verb(1, (v) => {
        delete v.present
        v.tenses = ['passe-compose']
      })
      expectIssue(files, `${PW}/verbs.json`, '$[1].present', /helper verb for the passé composé/)
    })

    it('requires both avoir and être as soon as a verb practises the passé composé', () => {
      for (const [id, infinitive] of [['avoir', 'avoir'], ['etre', 'être']]) {
        const files = withJson(`${PW}/verbs.json`, (json) => {
          const list = json as unknown as Record<string, unknown>[]
          list.splice(list.findIndex((v) => v.id === id), 1)
        })
        expectIssue(files, `${PW}/verbs.json`, '$', new RegExp(`verb "${id}" \\(${infinitive}\\) is required for the passé composé.*used by \\$\\[`))
      }
    })

    it('does not require avoir and être when no verb practises the passé composé', () => {
      const files = withJson(`${PW}/verbs.json`, (json) => {
        const list = json as unknown as Record<string, unknown>[]
        for (const v of list) v.tenses = (v.tenses as string[]).filter((t) => t !== 'passe-compose')
        json.splice(0, 2)
      })
      expect(() => validate(files)).not.toThrow()
    })

    it('rejects pronominal verbs whose reflexive pronoun is always indirect', () => {
      const files = verb(5, (v) => {
        Object.assign(v, { id: 'se-parler', infinitive: 'parler', participle: 'parlé' })
      })
      expectIssue(files, `${PW}/verbs.json`, '$[5].infinitive', /"se parler".*not supported yet/)
    })

    it('accepts the same infinitive when it is not pronominal or has a direct object', () => {
      const plain = verb(9, (v) => {
        Object.assign(v, { id: 'parler', group: 'er', infinitive: 'parler', participle: 'parlé' })
      })
      expect(() => validate(plain)).not.toThrow()
      const withObject = verb(10, (v) => {
        Object.assign(v, { id: 'se-parler-poliment', infinitive: 'parler', participle: 'parlé', directObject: 'bonjour' })
      })
      expect(() => validate(withObject)).not.toThrow()
    })

    it('reports the engine error of a verb that cannot be conjugated, once per message', () => {
      const files = verb(9, (v) => {
        Object.assign(v, { group: 'er', infinitive: 'yoler', participle: 'yolé' })
      })
      const issues = issuesOf(files).filter((i) => i.path === '$[9]')
      expect(issues.length).toBeGreaterThan(0)
      expect(issues[0].message).toMatch(/cannot decide elision before "yole/)
      expect(new Set(issues.map((i) => i.message)).size).toBe(issues.length)
    })

    it('skips the conjugation check when another check failed', () => {
      const files = verb(3, (v) => {
        delete v.present
      })
      const issues = issuesOf(files)
      expect(issues.every((i) => !i.message.startsWith('cannot conjugate'))).toBe(true)
    })
  })

  describe('exercises.json against the generators', () => {
    const EX = `${PW}/exercises.json`

    /** The fixture with the first exercise (landen-voorzetsels, topic landen) changed by `change`. */
    function exercise(change: (exercise: Record<string, unknown>) => void): Map<string, string> {
      return withJson(EX, (json) => {
        change(json[0] as Record<string, unknown>)
      })
    }

    function config(values: Record<string, unknown>): Map<string, string> {
      return exercise((ex) => {
        ex.config = { ...(ex.config as Record<string, unknown>), ...values }
      })
    }

    it('accepts the fixture with the shipped generators', () => {
      expect(() => validateContentTree(fixture)).not.toThrow()
    })

    it('reports an exercise whose generator is not implemented', () => {
      const issues = issuesOf(fixture, (files) => validateContentTree(files, { generators: {} }))
      expect(issues).toEqual([
        { file: EX, path: '$[0].generator', message: 'generator "preposition" is not implemented' },
        { file: EX, path: '$[1].generator', message: 'generator "theory" is not implemented' },
      ])
    })

    it('reports config that fails the generator schema, under config', () => {
      expectIssue(config({ itemsPerRound: 3 }), EX, '$[0].config.itemsPerRound', /Invalid value/)
    })

    it('reports an interaction the generator does not support', () => {
      const files = exercise((ex) => {
        ex.interactions = ['choice', 'type', 'match']
      })
      expectIssue(files, EX, '$[0].interactions[2]', /does not support "match"; it supports choice, sort, truefalse, type/)
    })

    it("reports the generator's own check", () => {
      expectIssue(config({ requires: ['bestaat-niet'] }), EX, '$[0].config.requires[0]', 'unknown vocab id "bestaat-niet"')
    })

    it('reports an exercise with fewer than 4 items', () => {
      const files = exercise((ex) => {
        ex.topic = 'kleding'
      })
      expectIssue(files, EX, '$[0]', 'has 1 items; an exercise needs at least 4')
    })

    it('reports each covered topic with fewer than 4 items', () => {
      const files = exercise((ex) => {
        delete ex.topic
      })
      const messages = issuesOf(files).map((issue) => `${issue.path} ${issue.message}`)
      expect(messages).toEqual([
        '$[0] topic "kleding" has 1 items; each topic needs at least 4',
        '$[0] topic "film" has 3 items; each topic needs at least 4',
        '$[0] topic "routine" has 1 items; each topic needs at least 4',
      ])
    })

    it('reports an item that cannot be built', () => {
      expectIssue(config({ broken: ['belgique'] }), EX, '$[0]', 'item "test:belgique" cannot be built: "belgique" is broken on purpose')
    })

    it('reports a diagnosable rule without a rule card (D7)', () => {
      const files = config({ diagnoses: ['country-gender-e', 'noun-gender'] })
      expect(issuesOf(files)).toEqual([
        { file: EX, path: '$[0]', message: 'rule "noun-gender" can be diagnosed in this exercise but has no rule card in rules.json' },
      ])
    })

    it('accepts diagnosable rules that all have a card', () => {
      expect(() => validate(config({ diagnoses: ['country-gender-e', 'prep-en-feminine'] }))).not.toThrow()
    })

    it('checks the exercises only once the rest of the proefwerk is valid', () => {
      const files = withJson(`${PW}/vocab.json`, (json) => {
        ;(json[0] as Record<string, unknown>).topic = 'bestaat-niet'
      }, config({ itemsPerRound: 3 }))
      expect(issuesOf(files).map((issue) => `${issue.file} ${issue.path}`)).toEqual([`${PW}/vocab.json $[0].topic`])
    })
  })
})
