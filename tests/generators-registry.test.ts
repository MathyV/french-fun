import { describe, expect, it } from 'vitest'
import * as v from 'valibot'
import { validateContentTree } from '../src/core/content/validate.ts'
import type { Exercise } from '../src/core/content/schema.ts'
import {
  checkExercise,
  circumflexTenses,
  defineGenerator,
  GENERATOR_MODULES,
  ItemsPerRoundSchema,
  mulberry32,
  pick,
  prepareExercise,
  shuffle,
  sortIssues,
} from '../src/core/generators/index.ts'
import type { GeneratorRegistry } from '../src/core/generators/index.ts'
import { TEST_GENERATORS, testGenerator } from './support/test-generator.ts'

const PREFIX = './fixtures/content/'
const files: ReadonlyMap<string, string> = new Map(
  Object.entries(
    import.meta.glob<string>('./fixtures/content/**/*.json', { query: '?raw', import: 'default', eager: true }),
  ).map(([key, text]) => [key.slice(PREFIX.length), text]),
)
const content = validateContentTree(files, { generators: TEST_GENERATORS }).proefwerken[0]
const landen = content.exercises[0]
const registry: GeneratorRegistry = { preposition: testGenerator('preposition') }

function withConfig(exercise: Exercise, config: Record<string, unknown>): Exercise {
  return { ...exercise, config: { ...exercise.config, ...config } }
}

describe('rng', () => {
  it('mulberry32 is deterministic per seed and stays in [0, 1)', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    const values = Array.from({ length: 1000 }, () => a())
    expect(values).toEqual(Array.from({ length: 1000 }, () => b()))
    expect(values.every((x) => x >= 0 && x < 1)).toBe(true)
    expect(mulberry32(43)()).not.toBe(mulberry32(42)())
  })

  it('shuffle returns a permutation and leaves the input alone', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8]
    const shuffled = shuffle(input, mulberry32(7))
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect([...shuffled].sort((x, y) => x - y)).toEqual(input)
    expect(shuffled).toEqual(shuffle(input, mulberry32(7)))
  })

  it('pick returns an element and throws on an empty list', () => {
    expect(['a', 'b', 'c']).toContain(pick(['a', 'b', 'c'], mulberry32(1)))
    expect(() => pick([], mulberry32(1))).toThrow(/empty list/)
  })
})

describe('ItemsPerRoundSchema', () => {
  it('defaults to 10 and accepts 4 to 20', () => {
    expect(v.parse(ItemsPerRoundSchema, undefined)).toBe(10)
    expect(v.parse(ItemsPerRoundSchema, 4)).toBe(4)
    expect(v.parse(ItemsPerRoundSchema, 20)).toBe(20)
    for (const bad of [3, 21, 8.5, '8']) expect(v.safeParse(ItemsPerRoundSchema, bad).success).toBe(false)
  })
})

describe('GENERATOR_MODULES', () => {
  it('registers every generator under its own name', () => {
    for (const [name, module] of Object.entries(GENERATOR_MODULES)) expect(module?.name).toBe(name)
  })
})

describe('defineGenerator', () => {
  it('passes the parsed config, defaults included, to the module', () => {
    const seen: number[] = []
    const generator = defineGenerator({
      name: 'preposition',
      configSchema: v.object({ itemsPerRound: ItemsPerRoundSchema }),
      interactions: ['choice'],
      seeds: (_content, _exercise, config) => {
        seen.push(config.itemsPerRound)
        return []
      },
      build: () => {
        throw new Error('not used')
      },
    })
    const bound = generator.bind(content, { ...landen, config: {} })
    if (!bound.ok) throw new Error('expected a valid config')
    expect(bound.generator.seeds()).toEqual([])
    expect(seen).toEqual([10])
    expect(bound.generator.check()).toEqual([])
    expect(bound.generator.diagnosableRules()).toEqual([])
  })

  it('reports config issues with paths under config', () => {
    const bound = testGenerator('preposition').bind(content, withConfig(landen, { diagnoses: [1] }))
    expect(bound).toEqual({ ok: false, issues: [{ path: ['config', 'diagnoses', 0], message: expect.any(String) }] })
  })
})

describe('prepareExercise', () => {
  it('lists the seeds and builds items deterministically', () => {
    const prepared = prepareExercise(content, landen, registry)
    expect(prepared.exercise).toBe(landen)
    expect(prepared.seeds.length).toBeGreaterThanOrEqual(4)
    expect(prepared.seeds.every((seed) => seed.topic === 'landen')).toBe(true)
    const item = prepared.build('test:belgique', mulberry32(1))
    expect(item).toMatchObject({ key: 'test:belgique', topic: 'landen', exerciseId: landen.id, french: 'Belgique' })
  })

  it('throws for a generator that is not implemented', () => {
    expect(() => prepareExercise(content, landen, {})).toThrow(
      'exercise "landen-voorzetsels": generator "preposition" is not implemented',
    )
  })

  it('throws for an invalid config', () => {
    expect(() => prepareExercise(content, withConfig(landen, { itemsPerRound: 30 }), registry)).toThrow(
      /exercise "landen-voorzetsels" has an invalid config: config\.itemsPerRound: /,
    )
  })

  it('passes the circumflex tenses of the proefwerk to the checker request', () => {
    expect(circumflexTenses(content)).toEqual([])
    expect(prepareExercise(content, landen, registry).build('test:belgique', mulberry32(1)).check).not.toHaveProperty(
      'circumflexTenses',
    )
    // The schema has no passé simple yet; a proefwerk whose verbs list it gets its endings checked.
    const verb = { ...content.verbs[0], tenses: [...content.verbs[0].tenses, 'passe-simple'] } as (typeof content.verbs)[number]
    const withPasseSimple = { ...content, verbs: [verb, ...content.verbs.slice(1)] }
    expect(circumflexTenses(withPasseSimple)).toEqual(['passe-simple'])
    const item = prepareExercise(withPasseSimple, landen, registry).build('test:belgique', mulberry32(1))
    expect(item.check.circumflexTenses).toEqual(['passe-simple'])
  })
})

describe('checkExercise', () => {
  it('accepts a valid exercise', () => {
    expect(checkExercise(content, landen, registry)).toEqual([])
  })

  describe('an exercise that lists sort', () => {
    const sorting = (sort: Record<string, unknown>): Exercise => ({ ...withConfig(landen, { sort }), interactions: ['choice', 'sort', 'type'] })

    it('accepts sound sorts of enough different cards whose rules have cards', () => {
      expect(checkExercise(content, sorting({ rule: 'country-gender-e' }), registry)).toEqual([])
    })

    it('reports a rule a wrong group breaks without a rule card', () => {
      expect(checkExercise(content, sorting({ rule: 'geen-kaart' }), registry)).toEqual([
        { path: [], message: 'rule "geen-kaart" can be diagnosed in this exercise but has no rule card in rules.json' },
      ])
    })

    it('reports fewer than four items that share their groups', () => {
      expect(checkExercise(content, sorting({ rule: 'country-gender-e', cards: 3 }), registry)).toEqual([
        { path: ['interactions', 1], message: 'lists sort, but no 4 items with different cards share their groups' },
      ])
    })

    it('reports every item whose sort is unsound', () => {
      const issues = checkExercise(content, sorting({ rule: 'country-gender-e', groups: 5 }), registry)
      expect(issues).toContainEqual({ path: [], message: 'item "test:vacances": the sort has 5 groups; it needs 2 to 4' })
      expect(issues.at(-1)).toEqual({ path: ['interactions', 1], message: 'lists sort, but no 4 items with different cards share their groups' })
    })

    it('checks sorts only when the exercise lists sort', () => {
      expect(checkExercise(content, withConfig(landen, { sort: { rule: 'geen-kaart', groups: 5 } }), registry)).toEqual([])
    })
  })

  it('reports every item that lists a rule no build practises', () => {
    const seeds = prepareExercise(content, landen, registry).seeds
    const issues = checkExercise(content, withConfig(landen, { unpractised: ['country-gender-e'] }), registry)
    expect(issues).toEqual(
      seeds.map((seed) => ({
        path: [],
        message:
          `item "${seed.key}" lists rule "country-gender-e" but no build practises it: ` +
          `generator "preposition" built item "${seed.key}" without rule "country-gender-e"`,
      })),
    )
  })

  describe('an exercise that lists listen', () => {
    it('accepts items that read their answer', () => {
      expect(checkExercise(content, { ...withConfig(landen, { listen: 'answer' }), interactions: ['choice', 'type', 'listen'] }, registry)).toEqual([])
    })

    it('reports listen without type, which a listen step falls back to', () => {
      expect(checkExercise(content, { ...withConfig(landen, { listen: 'answer' }), interactions: ['choice', 'listen'] }, registry)).toEqual([
        { path: ['interactions', 1], message: 'lists listen but not type, which a listen step falls back to without a French voice' },
      ])
    })

    it('reports an item that fits listen but reads something else than its answer', () => {
      const issues = checkExercise(content, { ...withConfig(landen, { listen: 'other' }), interactions: ['choice', 'type', 'listen'] }, registry)
      expect(issues.length).toBeGreaterThan(0)
      expect(issues[0]?.message).toMatch(/^item "test:.*" fits listen, but what it reads \(".*"\) is not its answer$/)
    })
  })

  it('reports duplicate seed keys', () => {
    const base = testGenerator('preposition')
    const duplicating: GeneratorRegistry = {
      preposition: {
        ...base,
        bind: (c, e) => {
          const bound = base.bind(c, e)
          if (!bound.ok) return bound
          const { generator } = bound
          return { ok: true, generator: { ...generator, seeds: () => [...generator.seeds(), generator.seeds()[0]] } }
        },
      },
    }
    expect(checkExercise(content, landen, duplicating)).toEqual([
      { path: [], message: 'item "test:vacances" occurs more than once' },
    ])
  })

  it('throws when the registry holds a generator under another name', () => {
    expect(() => checkExercise(content, landen, { preposition: testGenerator('vocab') })).toThrow(
      'generator registered as "preposition" is named "vocab"',
    )
  })

  it('throws when the generator builds an item for another key', () => {
    const base = testGenerator('preposition')
    const wrongKey: GeneratorRegistry = {
      preposition: {
        ...base,
        bind: (c, e) => {
          const bound = base.bind(c, e)
          if (!bound.ok) return bound
          const { generator } = bound
          return { ok: true, generator: { ...generator, build: (key, rng) => ({ ...generator.build(key, rng), key: 'x' }) } }
        },
      },
    }
    expect(() => checkExercise(content, landen, wrongKey)).toThrow(/built item "x".*for seed "test:vacances"/)
  })
})

describe('sortIssues', () => {
  const groups = [
    { id: 'm', label: 'un' },
    { id: 'f', label: 'une' },
  ]

  it('accepts a sound sort', () => {
    expect(sortIssues({ card: 'écharpe', group: 'f', groups, wrong: { m: ['noun-gender'] } })).toEqual([])
  })

  it('reports an empty card, a group that is not one, repeated groups and wrong rules that do not fit', () => {
    expect(sortIssues({ card: ' ', group: 'x', groups: [groups[0], groups[0]], wrong: { f: [] } })).toEqual([
      'the sort card is empty',
      'a sort group id occurs more than once',
      'a sort group label occurs more than once',
      'the sort group "x" is not one of m, m',
      'putting the card into "m" breaks no rule',
      'putting the card into "m" breaks no rule',
      'the sort names wrong rules for "f", which is no other group',
    ])
    expect(sortIssues({ card: 'a', group: 'm', groups: [groups[0]], wrong: {} })).toEqual(['the sort has 1 groups; it needs 2 to 4'])
  })
})
