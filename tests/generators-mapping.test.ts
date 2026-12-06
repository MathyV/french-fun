// The mapping generator on the real proefwerk-1 content (weather to clothing) and on small changes of it.
import { describe, expect, it } from 'vitest'
import { validateContentTree } from '../src/core/content/validate.ts'
import type { Exercise, Mapping, ProefwerkContent } from '../src/core/content/schema.ts'
import {
  checkExercise,
  checkItemAnswer,
  GENERATOR_MODULES,
  mulberry32,
  prepareExercise,
  sortIssues,
} from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'

const PREFIX = '../content/'

const real: ProefwerkContent = validateContentTree(
  new Map(
    Object.entries(
      import.meta.glob<string>('../content/**/*.json', { query: '?raw', import: 'default', eager: true }),
    ).map(([key, text]) => [key.slice(PREFIX.length), text]),
  ),
).proefwerken[0]

const TOPIC = 'd1-er2-kleding-weer'
const SEEDS = [1, 2, 3, 4, 5]

const exercise = real.exercises.find((candidate) => candidate.generator === 'mapping') as Exercise
const table = real.mappings.find((mapping) => mapping.id === 'weer-kleding') as Mapping

function build(content: ProefwerkContent, ex: Exercise, key: string, seed = 1): Item {
  return prepareExercise(content, ex).build(key, mulberry32(seed))
}

function withTable(change: (mapping: Mapping) => Mapping): ProefwerkContent {
  return { ...real, mappings: real.mappings.map((mapping) => (mapping.id === table.id ? change(mapping) : mapping)) }
}

describe('mapping generator on the real content', () => {
  it('is registered and the exercise is valid', () => {
    expect(GENERATOR_MODULES.mapping?.name).toBe('mapping')
    expect(exercise).toMatchObject({ topic: TOPIC, config: { table: 'weer-kleding' } })
    expect(checkExercise(real, exercise)).toEqual([])
  })

  it('seeds one item per situation and fitting item, keyed mapping:<table>:<situation>:<item>', () => {
    const { seeds } = prepareExercise(real, exercise)
    const expected = table.situations.flatMap((situation) => situation.fits.map((item) => `mapping:weer-kleding:${situation.id}:${item}`))
    expect(seeds.map((seed) => seed.key)).toEqual(expected)
    expect(seeds.length).toBeGreaterThanOrEqual(4)
    for (const seed of seeds) {
      // A plural's Dutch has no article: it also practises that French needs one, and des.
      const rules = table.plural.some((id) => seed.key.endsWith(`:${id}`))
        ? ['kleding-bij-weer', 'article-required', 'plural-des-les']
        : ['kleding-bij-weer']
      expect(seed).toMatchObject({ topic: TOPIC, rules })
    }
  })

  it('builds every seed: the expected answer is exact, every wrong option clashes and is not accepted', () => {
    const vocab = new Map(real.vocab.map((word) => [word.id, word]))
    for (const seed of prepareExercise(real, exercise).seeds) {
      const [, , situationId] = seed.key.split(':')
      const situation = table.situations.find((candidate) => candidate.id === situationId)
      if (situation === undefined) throw new Error(`no situation ${situationId}`)
      const clashing = situation.clashes.flatMap((id) => {
        const word = vocab.get(id)
        return word?.pos === 'noun' ? [word.fr, ...(word.plural === undefined ? [] : [word.plural])] : []
      })
      for (const rngSeed of SEEDS) {
        const item = build(real, exercise, seed.key, rngSeed)
        expect(item.key).toBe(seed.key)
        expect(checkItemAnswer(item, item.check.expected).result.kind).toBe('exact')
        const texts = item.distractors.map((distractor) => distractor.text)
        expect(texts.length).toBeGreaterThanOrEqual(3)
        expect(new Set(texts).size).toBe(texts.length)
        for (const distractor of item.distractors) {
          expect(distractor.rules).toEqual(['kleding-bij-weer'])
          expect(clashing.some((fr) => distractor.text.endsWith(fr))).toBe(true)
          expect(['exact', 'alternative']).not.toContain(checkItemAnswer(item, distractor.text).result.kind)
        }
        for (const candidate of item.check.candidates ?? []) {
          expect(checkItemAnswer(item, candidate.text).result.kind).not.toBe('exact')
        }
        if (item.sort !== undefined) expect(sortIssues(item.sort)).toEqual([])
      }
    }
  })

  it('asks the gap with the situation, and names the Dutch item only when typed', () => {
    const item = build(real, exercise, 'mapping:weer-kleding:sneeuw:bonnet')
    expect(item.prompt).toEqual({
      kind: 'gap',
      before: 'Il neige. Je porte ',
      after: '.',
      nl: 'Het sneeuwt. Wat draag je?',
      nlTyped: 'Het sneeuwt. Ik draag een muts.',
    })
    expect(item.check.expected).toBe('un bonnet')
    expect(item.check.candidates?.map((candidate) => candidate.text)).toEqual(['une bonnet'])
    expect(item.withoutArticle).toEqual(['bonnet'])
    expect(item.nlBare).toBeUndefined()
    expect(item.french).toBe('Il neige. Je porte un bonnet.')
    expect(item.interactions).toEqual(['choice', 'type'])
    expect(checkItemAnswer(item, 'bonnet').kind).toBe('article')
  })

  it('joins the sentences of a situation and asks a plural item in the plural', () => {
    const gloves = build(real, exercise, 'mapping:weer-kleding:koud:gant')
    expect(gloves.check.expected).toBe('des gants')
    expect(gloves.prompt).toMatchObject({ nlTyped: 'Het is koud. Ik draag handschoenen.' })
    expect(gloves.nlBare).toBe('handschoenen')
    expect(gloves.check.candidates).toContainEqual(expect.objectContaining({ text: 'les gants', rules: ['plural-des-les'] }))
    expect(checkItemAnswer(gloves, 'gants')).toMatchObject({ kind: 'article', rules: ['article-required'] })
    expect(checkItemAnswer(gloves, 'les gants')).toMatchObject({ kind: 'diagnosis', rules: ['plural-des-les'] })
    const sun = build(real, exercise, 'mapping:weer-kleding:warm-zon:lunettes-de-soleil')
    expect(sun.prompt).toMatchObject({ before: 'Il fait chaud. Il y a du soleil. Je porte ', nlTyped: 'Het is warm. De zon schijnt. Ik draag een zonnebril.' })
    expect(sun.check.expected).toBe('des lunettes de soleil')
  })

  it('sorts the items of two contrasting situations that clash with the other one', () => {
    const groups = [
      { id: 'warm-zon', label: 'Il fait chaud. Il y a du soleil.' },
      { id: 'koud', label: 'Il fait froid.' },
    ]
    expect(build(real, exercise, 'mapping:weer-kleding:koud:echarpe').sort).toEqual({
      card: 'une écharpe',
      group: 'koud',
      groups,
      wrong: { 'warm-zon': ['kleding-bij-weer'] },
    })
    expect(build(real, exercise, 'mapping:weer-kleding:warm-zon:short').sort).toEqual({
      card: 'un short',
      group: 'warm-zon',
      groups,
      wrong: { koud: ['kleding-bij-weer'] },
    })
    // A hat does not clash with the cold, and a situation outside a contrast has no sort.
    const hat = build(real, exercise, 'mapping:weer-kleding:warm-zon:chapeau')
    expect(hat.sort).toBeUndefined()
    expect(hat.interactions).toEqual(['choice', 'type'])
    expect(build(real, exercise, 'mapping:weer-kleding:sneeuw:bonnet').sort).toBeUndefined()
  })

  it('builds the same item for the same rng', () => {
    const key = 'mapping:weer-kleding:warm-zon:t-shirt'
    expect(build(real, exercise, key, 7)).toEqual(build(real, exercise, key, 7))
  })

  it('diagnoses the table rule and the article rules of its items', () => {
    const bound = GENERATOR_MODULES.mapping?.bind(real, exercise)
    if (bound === undefined || !bound.ok) throw new Error('expected a bound generator')
    expect(new Set(bound.generator.diagnosableRules())).toEqual(
      new Set(['kleding-bij-weer', 'noun-gender', 'noun-plural-only', 'article-required', 'plural-des-les']),
    )
  })
})

describe('mapping generator config', () => {
  it('reports an unknown table', () => {
    expect(checkExercise(real, { ...exercise, config: { table: 'bestaat-niet' } })).toEqual([
      { path: ['config', 'table'], message: 'unknown mapping id "bestaat-niet"' },
    ])
  })

  it('reports a missing table field and unknown fields', () => {
    const paths = checkExercise(real, { ...exercise, config: { tabel: 'weer-kleding' } }).map((issue) => issue.path.join('.'))
    expect(paths).toContain('config.table')
    expect(paths).toContain('config.tabel')
  })

  it('asks nothing for an exercise of another topic than the table', () => {
    expect(prepareExercise(real, { ...exercise, topic: 'd1-er1-landen' }).seeds).toEqual([])
  })

  it('throws for an unknown key', () => {
    expect(() => build(real, exercise, 'mapping:weer-kleding:koud:short')).toThrow(/unknown item key/)
  })

  it('reports a sort that cannot be built when no contrast is left', () => {
    const content = withTable((mapping) => ({ ...mapping, contrasts: [] }))
    expect(checkExercise(content, exercise)).toEqual([
      { path: ['interactions', 1], message: 'lists sort, but no 4 items with different cards share their groups' },
    ])
  })
})
