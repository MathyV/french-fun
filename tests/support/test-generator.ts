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
})

const PREFIX = 'test:'

export function testGenerator(name: Generator): RegisteredGenerator {
  return defineGenerator({
    name,
    configSchema: TestConfigSchema,
    interactions: ['choice', 'truefalse', 'type'],
    seeds: (content, exercise) =>
      content.vocab
        .filter((word) => exercise.topic === undefined || word.topic === exercise.topic)
        .map((word) => ({ key: `${PREFIX}${word.id}`, topic: word.topic, rules: [] })),
    build: (content, exercise, config, key) => {
      const word = content.vocab.find((item) => `${PREFIX}${item.id}` === key)
      if (word === undefined) throw new Error(`unknown item key "${key}"`)
      if (config.broken.includes(word.id)) throw new Error(`"${word.id}" is broken on purpose`)
      return {
        key,
        topic: word.topic,
        exerciseId: exercise.id,
        prompt: { kind: 'translate', from: 'nl', text: word.nl },
        check: { expected: word.fr },
        derivation: [],
        rules: [],
        distractors: [],
        french: word.fr,
        interactions: ['choice', 'type'],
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
