import { describe, expect, it } from 'vitest'
import { checkAnswer } from '../src/core/checker/index.ts'
import { validateContentTree } from '../src/core/content/validate.ts'
import type { Exercise, ProefwerkContent } from '../src/core/content/schema.ts'
import { generalHint, hintExplanation } from '../src/core/feedback/index.ts'
import { checkExercise, GENERATOR_MODULES, MIN_SEEDS, mulberry32, prepareExercise } from '../src/core/generators/index.ts'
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

const lezen: Exercise = {
  id: 'lezen',
  title: 'Lezen',
  icon: '🔎',
  generator: 'reading',
  interactions: ['choice', 'truefalse', 'type'],
  config: {},
  baseXp: 10,
}

function exercise(fields: Partial<Exercise> = {}, config: Record<string, unknown> = {}): Exercise {
  return { ...lezen, ...fields, config: { ...lezen.config, ...config } }
}

function keys(content: ProefwerkContent, ex: Exercise): string[] {
  return prepareExercise(content, ex).seeds.map((seed) => seed.key)
}

describe('reading generator on the fixture', () => {
  it('is registered, valid and needs no rule card', () => {
    expect(GENERATOR_MODULES.reading?.name).toBe('reading')
    expect(checkExercise(fixture, lezen)).toEqual([])
    const bound = GENERATOR_MODULES.reading?.bind(fixture, lezen)
    if (bound === undefined || !bound.ok) throw new Error('expected a valid config')
    expect(bound.generator.diagnosableRules()).toEqual([])
  })

  it('seeds one item per question, keyed by text and question id, with the text topic and no rules', () => {
    expect(prepareExercise(fixture, lezen).seeds).toEqual([
      { key: 'reading:affiche-test:genre', topic: 'film', rules: [] },
      { key: 'reading:affiche-test:stad', topic: 'film', rules: [] },
      { key: 'reading:affiche-test:minuten', topic: 'film', rules: [] },
      { key: 'reading:affiche-test:dier', topic: 'film', rules: [] },
    ])
  })

  it('asks only the question kinds the exercise lists', () => {
    expect(keys(fixture, exercise({ interactions: ['truefalse', 'type'] }))).toEqual([
      'reading:affiche-test:stad',
      'reading:affiche-test:minuten',
      'reading:affiche-test:dier',
    ])
  })

  it('asks only the texts of the exercise topic and the listed texts', () => {
    expect(keys(fixture, exercise({ topic: 'landen' }))).toEqual([])
    expect(keys(fixture, exercise({ topic: 'film' }))).toHaveLength(4)
    expect(keys(fixture, exercise({}, { texts: ['affiche-test'] }))).toHaveLength(4)
  })

  it('reports an unknown text id and unknown config fields', () => {
    expect(checkExercise(fixture, exercise({}, { texts: ['affiche-test', 'bestaat-niet'] }))).toEqual([
      { path: ['config', 'texts', 1], message: 'unknown text id "bestaat-niet"' },
    ])
    expect(checkExercise(fixture, exercise({}, { teksten: 'all' }))).toEqual([
      { path: ['config', 'teksten'], message: expect.any(String) },
    ])
  })

  it('builds a choice item with the text in the prompt and the options shuffled', () => {
    const item = prepareExercise(fixture, lezen).build('reading:affiche-test:genre', mulberry32(3))
    expect(item).toMatchObject({
      key: 'reading:affiche-test:genre',
      topic: 'film',
      exerciseId: 'lezen',
      prompt: {
        kind: 'reading',
        question: 'Wat voor film is het?',
        answerLang: 'nl',
        text: { id: 'affiche-test', kind: 'poster', title: 'Le chat de Paris', intro: 'Une comédie pour toute la famille.' },
      },
      check: { expected: 'een komedie' },
      rules: [],
      distractors: [
        { text: 'een drama', rules: [] },
        { text: 'een horrorfilm', rules: [] },
      ],
      tip: 'Kijk bij Genre.',
      why: 'Er staat: Genre : comédie.',
      french: '',
      interactions: ['choice'],
    })
    expect(item.prompt).not.toHaveProperty('text.questions')
    expect([...(item.fixedOptions ?? [])].sort()).toEqual(['een drama', 'een horrorfilm', 'een komedie'])
    const orders = new Set(
      Array.from({ length: 20 }, (_, seed) => prepareExercise(fixture, lezen).build(item.key, mulberry32(seed)).fixedOptions?.join('|')),
    )
    expect(orders.size).toBeGreaterThan(1)
  })

  it('builds a true/false item with waar / niet waar', () => {
    const item = prepareExercise(fixture, lezen).build('reading:affiche-test:stad', mulberry32(1))
    expect(item).toMatchObject({
      check: { expected: 'niet waar' },
      fixedOptions: ['waar', 'niet waar'],
      distractors: [{ text: 'waar', rules: [] }],
      interactions: ['truefalse'],
    })
  })

  it('builds a type item that accepts the alternatives and speaks a French answer', () => {
    const item = prepareExercise(fixture, lezen).build('reading:affiche-test:dier', mulberry32(1))
    expect(item).toMatchObject({
      prompt: { kind: 'reading', answerLang: 'fr' },
      check: { expected: 'un chat', alternatives: ['chat', 'le chat'] },
      distractors: [],
      french: 'un chat',
      interactions: ['type'],
    })
    expect(item.fixedOptions).toBeUndefined()
    expect(checkAnswer(item.check, 'Chat').kind).toBe('alternative')
    expect(checkAnswer(item.check, 'un chien').kind).toBe('wrong')
  })

  it('gives a number answer no alternatives, and the first tip says it is a number', () => {
    const item = prepareExercise(fixture, lezen).build('reading:affiche-test:minuten', mulberry32(1))
    expect(item.check).toEqual({ expected: '90' })
    expect(checkAnswer(item.check, '90').kind).toBe('exact')
    expect(checkAnswer(item.check, '09').kind).toBe('wrong')
    expect(generalHint(item)).toEqual(['Het antwoord is een getal van 2 cijfers.'])
  })

  it('shows the question tip as the first tip', () => {
    const item = prepareExercise(fixture, lezen).build('reading:affiche-test:genre', mulberry32(1))
    expect(hintExplanation(item, new Map())).toEqual({ cards: [], general: ['Kijk bij Genre.'] })
  })

  it('throws for an unknown key', () => {
    expect(() => prepareExercise(fixture, lezen).build('reading:affiche-test:bestaat-niet', mulberry32(1))).toThrow(
      'unknown item key "reading:affiche-test:bestaat-niet"',
    )
  })
})

describe('reading generator on the real proefwerk-1 content', () => {
  const ex = real.exercises.find((candidate) => candidate.generator === 'reading')
  if (ex === undefined) throw new Error('proefwerk 1 has no reading exercise')

  it('is a valid exercise over every question of every text', () => {
    expect(checkExercise(real, ex)).toEqual([])
    const questions = real.texts.flatMap((text) => text.questions)
    expect(prepareExercise(real, ex).seeds).toHaveLength(questions.length)
  })

  it('has at least 4 texts with at least 6 questions each, every question with a tip', () => {
    expect(real.texts.length).toBeGreaterThanOrEqual(4)
    for (const text of real.texts) {
      expect(text.questions.length, text.id).toBeGreaterThanOrEqual(6)
      for (const question of text.questions) expect(question.tip, `${text.id}:${question.id}`).toBeDefined()
    }
  })

  it('builds every seed: the answer is accepted exactly and every wrong option differs from it', () => {
    const prepared = prepareExercise(real, ex)
    for (const seed of prepared.seeds) {
      for (const rngSeed of [1, 2, 3]) {
        const item = prepared.build(seed.key, mulberry32(rngSeed))
        expect(item.prompt.kind).toBe('reading')
        expect(checkAnswer(item.check, item.check.expected).kind).toBe('exact')
        for (const alternative of item.check.alternatives ?? []) {
          expect(checkAnswer(item.check, alternative).kind, `${seed.key}: ${alternative}`).toMatch(/^(exact|alternative)$/)
        }
        const texts = item.distractors.map((d) => d.text)
        expect(new Set(texts).size).toBe(texts.length)
        expect(texts).not.toContain(item.check.expected)
        for (const text of texts) expect(checkAnswer(item.check, text).kind, `${seed.key}: ${text}`).toBe('wrong')
        if (item.interactions.includes('choice')) expect(texts.length, seed.key).toBeGreaterThanOrEqual(2)
        if (item.fixedOptions !== undefined) {
          expect([...item.fixedOptions].sort()).toEqual([item.check.expected, ...texts].sort())
        }
      }
    }
  })

  it('yields these seeds per topic, each at least the minimum', () => {
    const perTopic = new Map<string, number>()
    for (const seed of prepareExercise(real, ex).seeds) perTopic.set(seed.topic, (perTopic.get(seed.topic) ?? 0) + 1)
    expect(Object.fromEntries(perTopic)).toEqual({
      'd1-er3-advertenties': 8,
      'd2-er1-affiche': 7,
      'd1-er3-vakantie-verleden': 8,
      'd1-er2-infographic': 7,
      'd1-er1-vragenlijst': 7,
    })
    for (const count of perTopic.values()) expect(count).toBeGreaterThanOrEqual(MIN_SEEDS)
  })
})
