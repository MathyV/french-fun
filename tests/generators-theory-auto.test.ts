import { describe, expect, it } from 'vitest'
import { checkAnswer, normalise } from '../src/core/checker/index.ts'
import { validateContentTree } from '../src/core/content/validate.ts'
import { frenchParts, textParts } from '../src/core/content/mixed-text.ts'
import type { Exercise, ProefwerkContent, Verb } from '../src/core/content/schema.ts'
import { conjugate, nounArticle, placePreposition } from '../src/core/engine/index.ts'
import type { PlaceDirection, SubjectPronoun } from '../src/core/engine/index.ts'
import { tipGivesAway } from '../src/core/feedback/index.ts'
import { checkExercise, GENERATOR_MODULES, MIN_SEEDS, mulberry32, prepareExercise, sortIssues } from '../src/core/generators/index.ts'
import { THEORY_AUTO_TIPS } from '../src/core/generators/theory-auto.ts'
import type { TheoryAutoFamily } from '../src/core/generators/theory-auto.ts'
import type { Item } from '../src/core/generators/index.ts'
import { unmarkedFrenchSpelling } from './support/french-markup.ts'
import { TEST_GENERATORS } from './support/test-generator.ts'

function load(glob: Record<string, string>, prefix: string): ProefwerkContent {
  const files = new Map(Object.entries(glob).map(([key, text]) => [key.slice(prefix.length), text]))
  return validateContentTree(files, { generators: TEST_GENERATORS }).proefwerken[0]
}

const real = load(
  import.meta.glob<string>('../content/**/*.json', { query: '?raw', import: 'default', eager: true }),
  '../content/',
)

// Every family together: the noun-gender questions follow the topics of their nouns, a few of which have fewer than
// MIN_SEEDS nouns, so the exercise is proefwerk-wide.
const ex: Exercise = {
  id: 'regels',
  title: 'Regels',
  icon: '🧩',
  scope: 'proefwerk',
  generator: 'theory-auto',
  interactions: ['choice', 'type'],
  config: {},
  baseXp: 8,
}

function exercise(fields: Partial<Exercise> = {}, config: Record<string, unknown> = {}): Exercise {
  return { ...ex, ...fields, config }
}

function build(key: string, content: ProefwerkContent = real, exerciseUsed: Exercise = ex): Item {
  return prepareExercise(content, exerciseUsed).build(key, mulberry32(1))
}

function verb(id: string): Verb {
  const found = real.verbs.find((v) => v.id === id)
  if (found === undefined) throw new Error(`no verb ${id}`)
  return found
}

function vocab(id: string) {
  const found = real.vocab.find((v) => v.id === id)
  if (found === undefined) throw new Error(`no word ${id}`)
  return found
}

/** The answer of a question, computed here straight from the engines. */
function engineAnswer(key: string): string {
  const [, family, id, extra] = key.split(':')
  const pc = (pronoun: SubjectPronoun) => conjugate(real.verbs, { verb: verb(id), tense: 'passe-compose', subject: { pronoun } })
  const present = (negation?: 'pas') =>
    conjugate(real.verbs, { verb: verb(id), tense: 'present', subject: { pronoun: 'je' }, ...(negation === undefined ? {} : { negation }) })
  const part = (parts: readonly { role: string; text: string }[], role: string) => parts.find((p) => p.role === role)?.text
  switch (family) {
    case 'auxiliary':
      return part(pc('il').parts, 'auxiliary') === 'a' ? 'avoir' : 'être'
    case 'agreement':
      return part(pc(extra as SubjectPronoun).parts, 'participle') ?? ''
    case 'country-gender': {
      const article = nounArticle({ item: vocab(id), kind: 'definite' })
      if (article.text === 'les') return 'meervoud'
      const country = vocab(id)
      return country.pos === 'country' && country.gender === 'f' ? 'vrouwelijk' : 'mannelijk'
    }
    case 'preposition': {
      // Every place of the kind gives the same preposition; the question's examples name some of them.
      const item = build(key)
      const example = frenchParts(item.why ?? '')[0] ?? ''
      const place = real.vocab.find((w) => (w.pos === 'country' || w.pos === 'city') && example.endsWith(w.fr))
      if (place === undefined) throw new Error(`no example place in ${item.why}`)
      return placePreposition({ place, direction: extra as PlaceDirection }).text
    }
    case 'elision-je':
      return part(present().parts, 'subject') ?? ''
    case 'elision-ne':
      return part(present('pas').parts, 'ne') ?? ''
    case 'elision-reflexive':
      return part(present().parts, 'reflexive') ?? ''
    case 'elision-article':
      return nounArticle({ item: vocab(id), kind: 'definite' }).text
    case 'noun-gender': {
      const noun = vocab(id)
      if (noun.pos !== 'noun') throw new Error(`${id} is no noun`)
      const kind = noun.article ?? 'indefinite'
      return nounArticle(extra === 'm' || extra === 'f' ? { item: noun, kind, form: extra } : { item: noun, kind }).text
    }
    default:
      throw new Error(`unknown family in ${key}`)
  }
}

describe('theory-auto generator on the real proefwerk-1 content', () => {
  const prepared = prepareExercise(real, ex)
  const cards = new Map(real.rules.map((rule) => [rule.id, rule]))

  it('is registered, and every family together is a valid exercise', () => {
    expect(GENERATOR_MODULES['theory-auto']?.name).toBe('theory-auto')
    expect(checkExercise(real, ex)).toEqual([])
  })

  it('the exercises of exercises.json that use it are valid', () => {
    const used = real.exercises.filter((e) => e.generator === 'theory-auto')
    expect(used.length).toBeGreaterThan(0)
    for (const e of used) expect(checkExercise(real, e)).toEqual([])
  })

  it('every seed builds, with the engine answer, one asked rule with a card, and the card topic or the word topic', () => {
    for (const seed of prepared.seeds) {
      const item = prepared.build(seed.key, mulberry32(1))
      expect(item.key).toBe(seed.key)
      expect(item.check.expected).toBe(engineAnswer(seed.key))
      expect(item.rules).toEqual(seed.rules)
      expect(seed.rules).toHaveLength(1)
      const card = cards.get(seed.rules[0])
      expect(card, seed.rules[0]).toBeDefined()
      const [, family, id] = seed.key.split(':')
      expect(seed.topic).toBe(family === 'noun-gender' ? vocab(id).topic : card?.topic)
      const sortable = ['auxiliary', 'country-gender', 'noun-gender'].includes(family)
      expect(item.interactions).toEqual(sortable ? ['choice', 'sort', 'type'] : ['choice', 'type'])
      expect(item.sort !== undefined).toBe(sortable)
      if (item.sort !== undefined) {
        expect(sortIssues(item.sort), seed.key).toEqual([])
        // The noun-gender groups name the gender, so nouns learnt with un or une and with le, la or l' mix.
        if (family === 'noun-gender') expect(item.sort.groups.map((g) => g.label)).toEqual(['mannelijk', 'vrouwelijk'])
        else expect(item.sort.group).toBe(item.check.expected)
      }
      expect(item.prompt.kind).toBe('question')
      expect(item.why).toBeTruthy()
    }
  })

  it('marks the French words, endings and letters of every question and explanation: the words of the derivation, the answer and the options', () => {
    const wordsOf = (text: string): string[] => text.toLowerCase().match(/\p{L}+'?/gu) ?? []
    // French words that are Dutch words too, as the Dutch text uses them.
    const DUTCH_HOMOGRAPHS = new Set(['de', 'en'])
    for (const seed of prepared.seeds) {
      const item = prepared.build(seed.key, mulberry32(1))
      const french = new Set(
        [
          // An ending (-e, -es) is spelling, not a French word.
          ...item.derivation.flatMap((s) => [s.input, s.output, ...Object.entries(s.facts).filter(([key]) => key !== 'ending').map(([, value]) => value)]),
          ...(item.sort === undefined ? [] : [item.sort.card]),
          ...(seed.key.includes(':country-gender:') ? [] : [item.check.expected, ...item.distractors.map((d) => d.text)]),
        ].flatMap(wordsOf),
      )
      const prompt = item.prompt.kind === 'question' ? item.prompt.text : ''
      for (const text of [prompt, item.why ?? '', item.tip ?? '']) {
        const unmarked = textParts(text)
          .filter((part) => !part.fr)
          .flatMap((part) => wordsOf(part.text))
          .filter((word) => word.length >= 2 && !DUTCH_HOMOGRAPHS.has(word) && french.has(word))
        expect(unmarked, `${seed.key}: ${text}`).toEqual([])
        expect(unmarkedFrenchSpelling(text), `${seed.key}: ${text}`).toEqual([])
      }
    }
  })

  it('gives every item its family tip, which names neither the answer nor a wrong option', () => {
    for (const seed of prepared.seeds) {
      const item = prepared.build(seed.key, mulberry32(1))
      expect(item.tip, seed.key).toBe(THEORY_AUTO_TIPS[seed.key.split(':')[1] as TheoryAutoFamily])
      const tip = item.tip ?? ''
      // A typed answer has no options, so the tip must not name any of them.
      for (const text of [item.check.expected, ...item.distractors.map((d) => d.text)]) {
        expect(tipGivesAway(tip, [text], []), `${seed.key}: ${text}`).toBe(false)
      }
    }
  })

  it('every distractor is distinct, never accepted, and diagnosed by a rule with a card when typed', () => {
    for (const seed of prepared.seeds) {
      const item = prepared.build(seed.key, mulberry32(1))
      const texts = item.distractors.map((d) => normalise(d.text))
      expect(texts.length, seed.key).toBeGreaterThan(0)
      expect(new Set(texts).size, seed.key).toBe(texts.length)
      expect(texts, seed.key).not.toContain(normalise(item.check.expected))
      for (const distractor of item.distractors) {
        expect(distractor.rules.length).toBeGreaterThan(0)
        for (const rule of distractor.rules) expect(cards.has(rule), rule).toBe(true)
        const result = checkAnswer(item.check, distractor.text)
        expect(result.kind, `${seed.key}: ${distractor.text}`).toBe('diagnosis')
      }
      expect(checkAnswer(item.check, item.check.expected).kind).toBe('exact')
    }
  })

  it('has at least MIN_SEEDS items per family, and per topic apart from the proefwerk-wide noun-gender family', () => {
    const perFamily = new Map<string, number>()
    const perTopic = new Map<string, number>()
    for (const seed of prepared.seeds) {
      const family = seed.key.split(':')[1]
      perFamily.set(family, (perFamily.get(family) ?? 0) + 1)
      if (family !== 'noun-gender') perTopic.set(seed.topic, (perTopic.get(seed.topic) ?? 0) + 1)
    }
    expect([...perFamily.keys()]).toEqual([
      'auxiliary',
      'agreement',
      'country-gender',
      'noun-gender',
      'preposition',
      'elision-je',
      'elision-ne',
      'elision-reflexive',
      'elision-article',
    ])
    for (const count of [...perFamily.values(), ...perTopic.values()]) expect(count).toBeGreaterThanOrEqual(MIN_SEEDS)
  })

  it('asks the auxiliary, with the rule that decides it', () => {
    expect(build('theory-auto:auxiliary:se-lever')).toMatchObject({
      topic: 'd1-er3-passe-compose',
      prompt: { text: 'Welk hulpwerkwoord gebruik je bij *se lever* in de *passé composé*?' },
      check: { expected: 'être' },
      rules: ['pc-auxiliary-pronominal'],
      distractors: [{ text: 'avoir', rules: ['pc-auxiliary-pronominal'] }],
      why: "Bijvoorbeeld: *il s'est levé*.",
    })
    expect(build('theory-auto:auxiliary:partir')).toMatchObject({ check: { expected: 'être' }, rules: ['pc-auxiliary-etre'] })
    expect(build('theory-auto:auxiliary:etre')).toMatchObject({ check: { expected: 'avoir' }, rules: ['pc-auxiliary-avoir'] })
    const typed = checkAnswer(build('theory-auto:auxiliary:se-lever').check, 'avoir')
    expect(typed).toMatchObject({ kind: 'diagnosis', rules: ['pc-auxiliary-pronominal'] })
    expect(checkAnswer(build('theory-auto:auxiliary:se-lever').check, 'etre').kind).toBe('accent')
  })

  it('sorts a verb into avoir or être, a wrong group breaking the rule that decides it', () => {
    expect(build('theory-auto:auxiliary:se-lever').sort).toEqual({
      card: 'se lever',
      group: 'être',
      groups: [
        { id: 'avoir', label: '*avoir*' },
        { id: 'être', label: '*être*' },
      ],
      wrong: { avoir: ['pc-auxiliary-pronominal'] },
    })
    expect(build('theory-auto:auxiliary:etre').sort).toMatchObject({ card: 'être', group: 'avoir', wrong: { être: ['pc-auxiliary-avoir'] } })
  })

  it('sorts a country into le, la or les, each wrong group with the rule its distractor breaks', () => {
    expect(build('theory-auto:country-gender:mexique').sort).toEqual({
      card: 'Mexique',
      group: 'mannelijk',
      groups: [
        { id: 'mannelijk', label: '*le* (mannelijk)' },
        { id: 'vrouwelijk', label: '*la* (vrouwelijk)' },
        { id: 'meervoud', label: '*les* (meervoud)' },
      ],
      wrong: { vrouwelijk: ['country-gender-exceptions'], meervoud: ['country-plural'] },
    })
    expect(build('theory-auto:country-gender:pays-bas').sort).toMatchObject({ card: 'Pays-Bas', group: 'meervoud' })
  })

  it('asks the agreement of the participle after être for il, elle, ils and elles only', () => {
    const item = build('theory-auto:agreement:partir:elles')
    expect(item).toMatchObject({
      prompt: { text: 'Vul de juiste vorm van het voltooid deelwoord in: *Elles sont* … (*partir*)' },
      check: { expected: 'parties' },
      rules: ['pc-agreement-etre'],
      why: '*elles* is vrouwelijk meervoud, dus komt er *-es* bij.',
    })
    expect(item.distractors.map((d) => d.text).sort()).toEqual(['parti', 'partie', 'partis'])
    const keys = prepared.seeds.map((s) => s.key)
    expect(keys).toContain('theory-auto:agreement:s-amuser:il')
    // Avoir verbs do not agree, and se brosser les dents has its direct object after the verb.
    expect(keys.filter((k) => k.startsWith('theory-auto:agreement:manger:'))).toEqual([])
    expect(keys.filter((k) => k.startsWith('theory-auto:agreement:se-brosser-les-dents:'))).toEqual([])
    expect(() => build('theory-auto:agreement:partir:je')).toThrow('unknown item key')
  })

  it('asks the gender of a country by the -e rule, its exceptions and the plural', () => {
    expect(build('theory-auto:country-gender:belgique')).toMatchObject({
      prompt: { text: 'Is *Belgique* mannelijk, vrouwelijk of meervoud?' },
      check: { expected: 'vrouwelijk' },
      rules: ['country-gender-e'],
      distractors: [
        { text: 'mannelijk', rules: ['country-gender-e'] },
        { text: 'meervoud', rules: ['country-plural'] },
      ],
      why: '*Belgique* eindigt op *-e*, dus vrouwelijk.',
    })
    expect(build('theory-auto:country-gender:mexique')).toMatchObject({
      check: { expected: 'mannelijk' },
      rules: ['country-gender-exceptions'],
      distractors: [
        { text: 'vrouwelijk', rules: ['country-gender-exceptions'] },
        { text: 'meervoud', rules: ['country-plural'] },
      ],
      why: '*Mexique* eindigt op *-e*, maar is een uitzondering: *le Mexique*.',
    })
    expect(build('theory-auto:country-gender:pays-bas')).toMatchObject({
      check: { expected: 'meervoud' },
      rules: ['country-plural'],
      why: '*Pays-Bas* staat in het meervoud: *les Pays-Bas*.',
    })
  })

  it('asks the preposition for a kind of place, with examples from the content', () => {
    expect(build('theory-auto:preposition:plural:to')).toMatchObject({
      topic: 'd1-er1-voorzetsels',
      prompt: { text: 'Je gaat naar een land in het meervoud of je bent er. Welk voorzetsel gebruik je?' },
      check: { expected: 'aux' },
      rules: ['prep-aux-plural'],
      derivation: [],
      why: 'Bijvoorbeeld: *aux États-Unis*, *aux Pays-Bas*.',
    })
    expect(build('theory-auto:preposition:feminine-vowel:from')).toMatchObject({
      prompt: { text: 'Je komt uit een vrouwelijk land dat met een klinker begint. Welk voorzetsel gebruik je?' },
      check: { expected: "d'" },
      rules: ['elision-de'],
    })
    expect(prepared.seeds.filter((s) => s.key.startsWith('theory-auto:preposition:')).map((s) => s.key)).toEqual([
      'theory-auto:preposition:feminine:to',
      'theory-auto:preposition:feminine:from',
      'theory-auto:preposition:feminine-vowel:from',
      'theory-auto:preposition:masculine:to',
      'theory-auto:preposition:masculine:from',
      'theory-auto:preposition:masculine-vowel:to',
      'theory-auto:preposition:masculine-vowel:from',
      'theory-auto:preposition:plural:to',
      'theory-auto:preposition:plural:from',
      'theory-auto:preposition:city:to',
      'theory-auto:preposition:city:from',
      'theory-auto:preposition:city-vowel:from',
    ])
    expect(() => build('theory-auto:preposition:city-vowel:to')).toThrow('unknown item key')
  })

  it('asks elision of je, ne and me with the engine step as explanation', () => {
    expect(build('theory-auto:elision-je:habiter')).toMatchObject({
      topic: 'd1-er2-wederkerende-werkwoorden',
      prompt: { text: "Vul *je* of *j'* in: … *habite*" },
      check: { expected: "j'" },
      rules: ['elision-je'],
      distractors: [{ text: 'je', rules: ['elision-je'] }],
      why: "*habite* begint met een stomme *h*, dus *j'*.",
    })
    expect(build('theory-auto:elision-ne:s-amuser')).toMatchObject({
      prompt: { text: "Vul *ne* of *n'* in: *Je* … *m'amuse pas*" },
      check: { expected: 'ne' },
      why: "*m'* begint met een medeklinker, dus *ne*.",
    })
    expect(build('theory-auto:elision-reflexive:s-amuser')).toMatchObject({
      prompt: { text: "Vul *me* of *m'* in: *Je* … *amuse*" },
      check: { expected: "m'" },
    })
    expect(() => build('theory-auto:elision-reflexive:habiter')).toThrow('unknown item key')
  })

  it('asks un or une before a noun learnt with un or une, in the topic of the noun, sorted by gender', () => {
    const item = build('theory-auto:noun-gender:echarpe')
    expect(item).toMatchObject({
      topic: 'd1-er2-kleding-weer',
      prompt: { kind: 'question', text: 'Vul *un* of *une* in: … *écharpe*' },
      check: { expected: 'une' },
      rules: ['noun-gender'],
      why: '*écharpe* is vrouwelijk: *une écharpe*.',
      sort: {
        card: 'écharpe',
        group: 'f',
        groups: [
          { id: 'm', label: 'mannelijk' },
          { id: 'f', label: 'vrouwelijk' },
        ],
        wrong: { m: ['noun-gender'] },
      },
    })
    expect(item.distractors.map((d) => [d.text, d.rules])).toEqual([['un', ['noun-gender']]])
    expect(build('theory-auto:noun-gender:pantalon').check.expected).toBe('un')
    // Plural-only, and a noun with a feminine form asked without its form.
    for (const id of ['vacances', 'acteur', 'acteur:x', 'echarpe:f']) {
      expect(() => build(`theory-auto:noun-gender:${id}`)).toThrow('unknown item key')
    }
  })

  it('asks both forms of a noun with a feminine form, marked when they are written alike', () => {
    expect(build('theory-auto:noun-gender:acteur:m')).toMatchObject({
      prompt: { text: 'Vul *un* of *une* in: … *acteur*' },
      check: { expected: 'un' },
      sort: { card: 'acteur', group: 'm' },
    })
    expect(build('theory-auto:noun-gender:acteur:f')).toMatchObject({
      prompt: { text: 'Vul *un* of *une* in: … *actrice*' },
      check: { expected: 'une' },
      why: '*actrice* is vrouwelijk: *une actrice*.',
      sort: { card: 'actrice', group: 'f', wrong: { m: ['noun-gender'] } },
    })
    expect(build('theory-auto:noun-gender:styliste:f')).toMatchObject({
      prompt: { text: 'Vul *un* of *une* in: … *styliste* (f.)' },
      check: { expected: 'une' },
      why: '*styliste* (f.) is vrouwelijk: *une styliste*.',
      sort: { card: 'styliste (f.)', group: 'f' },
    })
    expect(build('theory-auto:noun-gender:styliste:m').sort?.card).toBe('styliste (m.)')
  })

  it('keeps the French word in its own case at the start of the explanation', () => {
    expect(build('theory-auto:noun-gender:neige').why).toBe('*neige* is vrouwelijk: *la neige*.')
    expect(build('theory-auto:noun-gender:allemand-inwoner:m').why).toBe('*Allemand* is mannelijk: *un Allemand*.')
  })

  it('leaves languages out: always masculine, and written like their inhabitants', () => {
    expect(prepared.seeds.some((seed) => seed.key.startsWith('theory-auto:noun-gender:allemand-taal'))).toBe(false)
  })

  it("asks le, la or l' before a noun learnt with le, la or l', the rule of l' being elision", () => {
    expect(build('theory-auto:noun-gender:neige')).toMatchObject({
      prompt: { text: "Vul *le*, *la* of *l'* in: … *neige*" },
      check: { expected: 'la' },
      rules: ['noun-gender'],
      why: '*neige* is vrouwelijk: *la neige*.',
      distractors: [
        { text: "l'", rules: ['elision-article'] },
        { text: 'le', rules: ['noun-gender'] },
      ],
      sort: { card: 'neige', group: 'f', wrong: { m: ['noun-gender'] } },
    })
    expect(build('theory-auto:noun-gender:ete')).toMatchObject({
      prompt: { text: "Vul *le*, *la* of *l'* in: … *été*" },
      check: { expected: "l'" },
      rules: ['elision-article'],
      why: "*été* is mannelijk en begint met een klinker: *l'été*.",
      distractors: [
        { text: 'le', rules: ['elision-article'] },
        { text: 'la', rules: ['noun-gender', 'elision-article'] },
      ],
      sort: { card: 'été', group: 'm', wrong: { f: ['noun-gender'] } },
    })
  })

  it('needs the proefwerk scope for the noun-gender family, whose small topics fail the per-topic minimum', () => {
    const nouns = exercise({ scope: undefined }, { families: ['noun-gender'] })
    expect(checkExercise(real, nouns).map((issue) => issue.message)).toContain(
      'topic "d2-er1-film-kiezen" has 1 items; each topic needs at least 4',
    )
    expect(checkExercise(real, { ...nouns, scope: 'proefwerk' })).toEqual([])
    expect(checkExercise(real, { ...nouns, scope: 'proefwerk', topic: 'd1-er2-kleding-weer' })).toEqual([
      { path: ['scope'], message: 'a proefwerk-wide exercise practises every topic, so it has no topic' },
    ])
  })

  it('asks le, la or l\' only before nouns that start with a vowel or an h', () => {
    expect(build('theory-auto:elision-article:echarpe')).toMatchObject({
      topic: 'd1-er2-kleding-weer',
      prompt: { text: "Vul *le*, *la* of *l'* in: … *écharpe*" },
      check: { expected: "l'" },
      rules: ['elision-article'],
      distractors: [
        { text: 'la', rules: ['elision-article'] },
        { text: 'le', rules: ['noun-gender', 'elision-article'] },
      ],
    })
    expect(() => build('theory-auto:elision-article:chapeau')).toThrow('unknown item key')
  })
})

describe('theory-auto generator config', () => {
  it('asks only the listed families', () => {
    const keys = prepareExercise(real, exercise({}, { families: ['preposition'] })).seeds.map((s) => s.key)
    expect(keys).toHaveLength(12)
    expect(keys.every((k) => k.startsWith('theory-auto:preposition:'))).toBe(true)
    expect(() => build('theory-auto:auxiliary:se-lever', real, exercise({}, { families: ['preposition'] }))).toThrow(
      'unknown item key',
    )
  })

  it('limits an exercise with a topic to the questions of that topic', () => {
    const limited = exercise({ topic: 'd1-er1-voorzetsels' })
    const seeds = prepareExercise(real, limited).seeds
    expect(new Set(seeds.map((s) => s.topic))).toEqual(new Set(['d1-er1-voorzetsels']))
    expect(new Set(seeds.map((s) => s.key.split(':')[1]))).toEqual(new Set(['country-gender', 'noun-gender', 'preposition']))
    expect(() => build('theory-auto:auxiliary:se-lever', real, limited)).toThrow('unknown item key')
  })

  it('rejects unknown fields, an empty or repeated family list and unknown families', () => {
    expect(checkExercise(real, exercise({}, { famillies: ['auxiliary'] }))).toEqual([
      { path: ['config', 'famillies'], message: expect.any(String) },
    ])
    expect(checkExercise(real, exercise({}, { families: [] }))).toEqual([
      { path: ['config', 'families'], message: 'must list at least one family' },
    ])
    expect(checkExercise(real, exercise({}, { families: ['auxiliary', 'auxiliary'] }))).toEqual([
      { path: ['config', 'families'], message: 'must not list a family twice' },
    ])
    expect(checkExercise(real, exercise({}, { families: ['gender'] }))).toEqual([
      { path: ['config', 'families', 0], message: expect.any(String) },
    ])
  })

  it('reports a family without questions and a question the engine cannot derive', () => {
    const noCountries = { ...real, vocab: real.vocab.filter((w) => w.pos !== 'country') }
    expect(checkExercise(noCountries, exercise({}, { families: ['country-gender'] }))).toEqual([
      { path: ['config', 'families', 0], message: '"country-gender" has no questions in this proefwerk' },
    ])
    const noEtre = { ...real, verbs: real.verbs.filter((v) => v.id !== 'etre') }
    const issues = checkExercise(noEtre, exercise({}, { families: ['auxiliary'] }))
    expect(issues.length).toBeGreaterThan(0)
    expect(issues[0]).toEqual({
      path: ['config', 'families', 0],
      message: expect.stringContaining('helper verb "etre"'),
    })
  })

  it('throws for a key of another generator', () => {
    expect(() => build('theory:er3-etre-partir')).toThrow('unknown item key')
  })
})
