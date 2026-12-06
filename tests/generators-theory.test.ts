import { describe, expect, it } from 'vitest'
import { checkAnswer } from '../src/core/checker/index.ts'
import { validateContentTree } from '../src/core/content/validate.ts'
import type { Exercise, Interaction, ProefwerkContent } from '../src/core/content/schema.ts'
import { checkExercise, checkItemAnswer, GENERATOR_MODULES, mulberry32, NO_TOPIC, prepareExercise, typedAnswer } from '../src/core/generators/index.ts'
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

const theorie = fixture.exercises.find((exercise) => exercise.id === 'theorie') as Exercise

function exercise(fields: Partial<Exercise> = {}, config: Record<string, unknown> = {}): Exercise {
  return { ...theorie, ...fields, config: { ...theorie.config, ...config } }
}

function keys(content: ProefwerkContent, ex: Exercise): string[] {
  return prepareExercise(content, ex).seeds.map((seed) => seed.key)
}

describe('theory generator on the fixture', () => {
  it('is registered and the fixture exercise is valid', () => {
    expect(GENERATOR_MODULES.theory?.name).toBe('theory')
    expect(checkExercise(fixture, theorie)).toEqual([])
  })

  it('seeds one item per question, keyed by question id, with the card as rule and topic', () => {
    expect(prepareExercise(fixture, theorie).seeds).toEqual([
      { key: 'theory:land-op-e-geslacht', topic: 'landen', rules: ['country-gender-e'] },
      { key: 'theory:mexique-geslacht', topic: 'landen', rules: ['country-gender-e'] },
      { key: 'theory:belgique-geslacht', topic: 'landen', rules: ['country-gender-e'] },
      { key: 'theory:en-belgique', topic: 'landen', rules: ['prep-en-feminine'] },
    ])
  })

  it('asks only the question kinds the exercise lists', () => {
    expect(keys(fixture, exercise({ interactions: ['truefalse', 'type'] }))).toEqual([
      'theory:mexique-geslacht',
      'theory:belgique-geslacht',
      'theory:en-belgique',
    ])
  })

  it('asks only the listed cards', () => {
    expect(keys(fixture, exercise({}, { rules: ['prep-en-feminine'] }))).toEqual(['theory:en-belgique'])
  })

  it('limits an exercise with a topic to the cards of that topic', () => {
    const content = { ...fixture, rules: fixture.rules.map((rule, i) => (i === 1 ? { ...rule, topic: 'kleding' } : rule)) }
    expect(keys(content, exercise({ topic: 'landen' }))).toEqual([
      'theory:land-op-e-geslacht',
      'theory:mexique-geslacht',
      'theory:belgique-geslacht',
    ])
  })

  it('gives questions of a card without a topic NO_TOPIC, which has no minimum of its own', () => {
    const content = {
      ...fixture,
      rules: fixture.rules.map((rule, i) => (i === 1 ? { ...rule, topic: undefined } : rule)),
    }
    const seed = prepareExercise(content, theorie).seeds.find((s) => s.key === 'theory:en-belgique')
    expect(seed?.topic).toBe(NO_TOPIC)
    // Only landen, left with 3 questions, falls short; the single question without a topic does not.
    expect(checkExercise(content, theorie)).toEqual([
      { path: [], message: 'topic "landen" has 3 items; each topic needs at least 4' },
    ])
    expect(keys(content, exercise({ topic: 'landen' }))).not.toContain('theory:en-belgique')
  })

  it('builds a choice item with the content options, shuffled', () => {
    const item = prepareExercise(fixture, theorie).build('theory:land-op-e-geslacht', mulberry32(3))
    expect(item).toMatchObject({
      key: 'theory:land-op-e-geslacht',
      topic: 'landen',
      exerciseId: 'theorie',
      prompt: { kind: 'question', text: 'Een land dat eindigt op -e is meestal …' },
      check: { expected: 'vrouwelijk' },
      tip: 'Denk aan een land dat je kent en dat op -e eindigt.',
      rules: ['country-gender-e'],
      distractors: [
        { text: 'mannelijk', rules: ['country-gender-e'] },
        { text: 'meervoud', rules: ['country-gender-e'] },
      ],
      interactions: ['choice'],
    })
    expect([...(item.fixedOptions ?? [])].sort()).toEqual(['mannelijk', 'meervoud', 'vrouwelijk'])
  })

  it('builds the same item for the same rng', () => {
    const prepared = prepareExercise(fixture, theorie)
    const options = (seed: number) => prepared.build('theory:land-op-e-geslacht', mulberry32(seed)).fixedOptions
    expect(options(5)).toEqual(options(5))
    const orders = new Set(Array.from({ length: 20 }, (_, seed) => options(seed)?.join('|')))
    expect(orders.size).toBeGreaterThan(1)
  })

  it('builds a true/false item with waar / niet waar and carries why', () => {
    const item = prepareExercise(fixture, theorie).build('theory:mexique-geslacht', mulberry32(1))
    expect(item).toMatchObject({
      check: { expected: 'niet waar' },
      fixedOptions: ['waar', 'niet waar'],
      distractors: [{ text: 'waar', rules: ['country-gender-e'] }],
      why: 'Mexique is een uitzondering: le Mexique is mannelijk.',
      interactions: ['truefalse'],
    })
  })

  it('builds a type item checked with the usual normalisation', () => {
    const item = prepareExercise(fixture, theorie).build('theory:belgique-geslacht', mulberry32(1))
    expect(item).toMatchObject({ check: { expected: 'vrouwelijk' }, distractors: [], interactions: ['type'] })
    expect(item.fixedOptions).toBeUndefined()
    expect(item.why).toBeUndefined()
    expect(checkAnswer(item.check, 'Vrouwelijk.').kind).toBe('exact')
    expect(checkAnswer(item.check, 'vrouwlijk').kind).toBe('typo')
    expect(checkAnswer(item.check, 'mannelijk').kind).toBe('wrong')
  })

  it('carries the prefix of a type question as the answer prefix, and none without one', () => {
    const content = {
      ...fixture,
      rules: fixture.rules.map((rule, i) =>
        i === 1
          ? { ...rule, questions: [{ id: 'en-belgique', kind: 'type' as const, q: 'Vul in: … habite en Belgique.', tip: 'Met welke letter begint habite?', a: "j'habite", prefix: "j'" }] }
          : rule,
      ),
    }
    const item = prepareExercise(content, theorie).build('theory:en-belgique', mulberry32(1))
    expect(item).toMatchObject({ answerPrefix: "j'", check: { expected: "j'habite" } })
    expect(prepareExercise(fixture, theorie).build('theory:belgique-geslacht', mulberry32(1))).not.toHaveProperty('answerPrefix')
  })

  it('throws for an unknown key', () => {
    expect(() => prepareExercise(fixture, theorie).build('theory:bestaat-niet', mulberry32(1))).toThrow(
      'unknown item key "theory:bestaat-niet"',
    )
  })

  it('reports listed rule ids that do not exist or have no questions', () => {
    const content = { ...fixture, rules: fixture.rules.map((rule, i) => (i === 1 ? { ...rule, questions: [] } : rule)) }
    expect(checkExercise(content, exercise({}, { rules: ['country-gender-e', 'bestaat-niet', 'prep-en-feminine'] }))).toEqual([
      { path: ['config', 'rules', 1], message: 'unknown rule id "bestaat-niet"' },
      { path: ['config', 'rules', 2], message: 'rule "prep-en-feminine" has no theory questions' },
    ])
  })

  it('rejects a config with unknown fields or an empty rule list', () => {
    expect(checkExercise(fixture, exercise({}, { regels: 'all' }))).toEqual([
      { path: ['config', 'regels'], message: expect.any(String) },
    ])
    expect(checkExercise(fixture, exercise({}, { rules: [] }))).toEqual([
      { path: ['config', 'rules'], message: expect.any(String) },
    ])
  })

  it('diagnoses the rules of the cards it asks', () => {
    const bound = GENERATOR_MODULES.theory?.bind(fixture, exercise({ interactions: ['choice'] }))
    if (bound === undefined || !bound.ok) throw new Error('expected a valid config')
    expect(bound.generator.diagnosableRules()).toEqual(['country-gender-e'])
  })
})

describe('theory generator on the real proefwerk-1 content', () => {
  const all: Interaction[] = ['choice', 'truefalse', 'type']
  const ex: Exercise = {
    id: 'theorie',
    title: 'Theorie-quiz',
    icon: '📘',
    generator: 'theory',
    interactions: all,
    config: {},
    baseXp: 8,
  }

  it('is a valid exercise', () => {
    expect(checkExercise(real, ex)).toEqual([])
  })

  it('builds every seed with distinct distractors that differ from the answer', () => {
    const prepared = prepareExercise(real, ex)
    const questions = real.rules.flatMap((rule) => rule.questions ?? [])
    expect(prepared.seeds).toHaveLength(questions.length)
    for (const seed of prepared.seeds) {
      for (const rngSeed of [1, 2, 3]) {
        const item = prepared.build(seed.key, mulberry32(rngSeed))
        expect(checkAnswer(item.check, item.check.expected).kind).toBe('exact')
        const texts = item.distractors.map((d) => d.text)
        expect(new Set(texts).size).toBe(texts.length)
        // Choice items are judged by the option chosen, so distractors must differ exactly, not after normalisation.
        expect(texts).not.toContain(item.check.expected)
        if (item.interactions.includes('type')) expect(texts).toEqual([])
        if (item.fixedOptions !== undefined) {
          expect([...item.fixedOptions].sort()).toEqual([item.check.expected, ...texts].sort())
        }
      }
    }
  })

  it('gives the typed conjugation questions their subject as answer prefix, which completes the answer', () => {
    const prepared = prepareExercise(real, ex)
    const items = prepared.seeds.map((seed) => prepared.build(seed.key, mulberry32(1))).filter((item) => item.answerPrefix !== undefined)
    expect(items.map((item) => [item.key, item.answerPrefix])).toEqual([
      ['theory:er2-fp-ils', 'ils'],
      ['theory:er2-pr-nous', 'nous'],
      ['theory:er2-lever-ils', 'ils'],
      ['theory:er2-ennuyer-je', 'je'],
      ['theory:er2-appeler-tu', 'tu'],
      ['theory:er2-persoon-elles', 'elles'],
      ['theory:er3-ger-voyager', 'nous'],
    ])
    for (const item of items) {
      const rest = item.check.expected.slice(`${item.answerPrefix} `.length)
      expect(checkItemAnswer(item, typedAnswer(item, rest)).kind).toBe('exact')
    }
  })

  it('yields these seeds per topic', () => {
    const perTopic = new Map<string, number>()
    for (const seed of prepareExercise(real, ex).seeds) perTopic.set(seed.topic, (perTopic.get(seed.topic) ?? 0) + 1)
    expect(perTopic.has(NO_TOPIC)).toBe(false)
    expect(Object.fromEntries(perTopic)).toEqual({
      'd1-er1-voorzetsels': 32,
      'd1-er1-landen': 4,
      'd1-er2-kleding-weer': 9,
      'd1-er2-wederkerende-werkwoorden': 39,
      'd1-er3-activiteiten': 4,
      'd1-er3-passe-compose': 27,
    })
  })
})
