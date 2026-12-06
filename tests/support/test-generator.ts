// A minimal generator for tests: one item per vocab word of the exercise's topic (all vocab without a topic).
// Its config exposes knobs to trigger each check of checkExercise.
import * as v from 'valibot'
import { defineGenerator, GENERATOR_MODULES, ItemsPerRoundSchema } from '../../src/core/generators/index.ts'
import type { GeneratorRegistry, RegisteredGenerator } from '../../src/core/generators/index.ts'
import type { Generator } from '../../src/core/content/schema.ts'

// Not strict: it stands in for generators whose fixture configs hold fields of their own, such as theory's rules.
const TestConfigSchema = v.object({
  itemsPerRound: ItemsPerRoundSchema,
  /** Rule ids the exercise claims to diagnose. */
  diagnoses: v.optional(v.array(v.string()), []),
  /** Vocab ids that must exist (checked by the generator's own check). */
  requires: v.optional(v.array(v.string()), []),
  /** Vocab ids whose item fails to build. */
  broken: v.optional(v.array(v.string()), []),
  /** Rule ids every seed lists while no item practises them. */
  unpractised: v.optional(v.array(v.string()), []),
  /**
   * Gives the first `cards` items (all when absent) a sort into `groups` groups (2 when absent), the n-th item in
   * group n modulo groups, each wrong group breaking `rule`.
   */
  sort: v.optional(v.object({ rule: v.string(), groups: v.optional(v.number(), 2), cards: v.optional(v.number()) })),
  /** Every item fits listen, reading its answer (`answer`) or another text (`other`). */
  listen: v.optional(v.picklist(['answer', 'other'])),
})

const PREFIX = 'test:'

export function testGenerator(name: Generator): RegisteredGenerator {
  return defineGenerator({
    name,
    configSchema: TestConfigSchema,
    interactions: ['choice', 'sort', 'truefalse', 'type', 'listen'],
    seeds: (content, exercise, config) =>
      content.vocab
        .filter((word) => exercise.topic === undefined || word.topic === exercise.topic)
        .map((word) => ({ key: `${PREFIX}${word.id}`, topic: word.topic, rules: config.unpractised })),
    build: (content, exercise, config, key) => {
      const word = content.vocab.find((item) => `${PREFIX}${item.id}` === key)
      if (word === undefined) throw new Error(`unknown item key "${key}"`)
      if (config.broken.includes(word.id)) throw new Error(`"${word.id}" is broken on purpose`)
      const index = content.vocab.filter((item) => exercise.topic === undefined || item.topic === exercise.topic).indexOf(word)
      const sorted = config.sort !== undefined && index < (config.sort.cards ?? Infinity)
      const groups = Array.from({ length: config.sort?.groups ?? 0 }, (_, g) => ({ id: `g${g}`, label: `groep ${g}` }))
      const group = groups[index % Math.max(groups.length, 1)]?.id ?? ''
      const wrong = Object.fromEntries(groups.filter((g) => g.id !== group).map((g) => [g.id, [config.sort?.rule ?? '']]))
      return {
        key,
        topic: word.topic,
        exerciseId: exercise.id,
        prompt: { kind: 'translate', from: 'nl', text: word.nl },
        check: { expected: word.fr },
        derivation: [],
        rules: [],
        distractors: [],
        french: config.listen === 'other' ? word.nl : word.fr,
        ...(sorted ? { sort: { card: word.fr, group, groups, wrong } } : {}),
        interactions: [...(sorted ? ['choice', 'sort', 'type'] as const : ['choice', 'type'] as const), ...(config.listen === undefined ? [] : ['listen' as const])],
      }
    },
    check: (content, config) =>
      config.requires.flatMap((id, i) =>
        content.vocab.some((word) => word.id === id)
          ? []
          : [{ path: ['config', 'requires', i], message: `unknown vocab id "${id}"` }],
      ),
    diagnosableRules: (_content, _exercise, config) => config.diagnoses,
  })
}

/**
 * The shipped generators, with the test generator standing in for every generator not implemented yet and for
 * the generator of the fixture's first exercise (preposition), whose config knobs trigger each check of
 * checkExercise.
 */
export const TEST_GENERATORS: GeneratorRegistry = {
  vocab: testGenerator('vocab'),
  conjugation: testGenerator('conjugation'),
  theory: testGenerator('theory'),
  ...GENERATOR_MODULES,
  preposition: testGenerator('preposition'),
}
