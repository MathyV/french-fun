// Registry of generator modules and the per-exercise checks that content validation runs.
// Node-runnable (see src/core/content/schema.ts). See docs/EXERCISE-SYSTEM.md.
import * as v from 'valibot'
import { mulberry32 } from './rng.ts'
import type { Exercise, ProefwerkContent } from '../content/schema.ts'
import type {
  ExerciseIssue,
  GeneratorModule,
  GeneratorRegistry,
  Item,
  PreparedExercise,
  RegisteredGenerator,
  Seed,
} from './types.ts'

/** An exercise needs this many items, also per topic it covers, so a round never repeats an item right away. */
export const MIN_SEEDS = 4

/** Seed of the random generator checkExercise builds every item with. */
const CHECK_RNG_SEED = 1

/** Registers a generator module. The returned value keeps the config type inside a closure. */
export function defineGenerator<C>(module: GeneratorModule<C>): RegisteredGenerator {
  return {
    name: module.name,
    interactions: module.interactions,
    bind(content, exercise) {
      const parsed = v.safeParse(module.configSchema, exercise.config)
      if (!parsed.success) {
        return {
          ok: false,
          issues: parsed.issues.map((issue) => ({
            path: ['config', ...(issue.path?.map((item) => pathKey(item.key)) ?? [])],
            message: issue.message,
          })),
        }
      }
      const config = parsed.output
      return {
        ok: true,
        generator: {
          seeds: () => module.seeds(content, exercise, config),
          build: (key, rng) => module.build(content, exercise, config, key, rng),
          check: () => module.check?.(content, config) ?? [],
          diagnosableRules: () => module.diagnosableRules?.(content, exercise, config) ?? [],
        },
      }
    },
  }
}

/** The generators the app ships, by name. */
export const GENERATOR_MODULES: GeneratorRegistry = {}

/**
 * Parses the exercise's config and lists its seeds. Throws when the generator is not implemented or the config
 * is invalid; validated content never does. `registry` is replaceable for tests.
 */
export function prepareExercise(
  content: ProefwerkContent,
  exercise: Exercise,
  registry: GeneratorRegistry = GENERATOR_MODULES,
): PreparedExercise {
  const module = lookup(registry, exercise)
  if (module === undefined) throw new Error(`exercise "${exercise.id}": generator "${exercise.generator}" is not implemented`)
  const bound = module.bind(content, exercise)
  if (!bound.ok) {
    const details = bound.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
    throw new Error(`exercise "${exercise.id}" has an invalid config: ${details}`)
  }
  const { generator } = bound
  return { exercise, seeds: generator.seeds(), build: (key, rng) => generator.build(key, rng) }
}

/**
 * Checks one exercise against its generator: the generator exists, the config fits its schema and its own
 * check, the generator supports every interaction, there are enough seeds overall and per topic, every seed
 * builds, and every rule the exercise can diagnose has a rule card. Paths are relative to the exercise.
 * `registry` is replaceable for tests.
 */
export function checkExercise(
  content: ProefwerkContent,
  exercise: Exercise,
  registry: GeneratorRegistry = GENERATOR_MODULES,
): ExerciseIssue[] {
  const module = lookup(registry, exercise)
  if (module === undefined) {
    return [{ path: ['generator'], message: `generator "${exercise.generator}" is not implemented` }]
  }
  const issues: ExerciseIssue[] = []
  exercise.interactions.forEach((interaction, i) => {
    if (!module.interactions.includes(interaction)) {
      issues.push({
        path: ['interactions', i],
        message: `generator "${module.name}" does not support "${interaction}"; it supports ${module.interactions.join(', ')}`,
      })
    }
  })
  const bound = module.bind(content, exercise)
  if (!bound.ok) return [...issues, ...bound.issues]
  const { generator } = bound
  // Seeds may rely on what the generator's own check guarantees, such as ids that exist.
  const own = generator.check()
  if (own.length > 0) return [...issues, ...own]

  const seeds = generator.seeds()
  issues.push(...checkSeeds(seeds))
  for (const seed of seeds) {
    let item: Item
    try {
      item = generator.build(seed.key, mulberry32(CHECK_RNG_SEED))
    } catch (error) {
      if (!(error instanceof Error)) throw error
      issues.push({ path: [], message: `item "${seed.key}" cannot be built: ${error.message}` })
      continue
    }
    if (item.key !== seed.key || item.topic !== seed.topic || item.exerciseId !== exercise.id) {
      throw new Error(
        `generator "${module.name}" built item "${item.key}" (topic "${item.topic}", exercise "${item.exerciseId}") ` +
          `for seed "${seed.key}" (topic "${seed.topic}", exercise "${exercise.id}")`,
      )
    }
  }

  const cards = new Set(content.rules.map((rule) => rule.id))
  for (const rule of new Set(generator.diagnosableRules())) {
    if (!cards.has(rule)) {
      issues.push({ path: [], message: `rule "${rule}" can be diagnosed in this exercise but has no rule card in rules.json` })
    }
  }
  return issues
}

function lookup(registry: GeneratorRegistry, exercise: Exercise): RegisteredGenerator | undefined {
  const module = registry[exercise.generator]
  if (module !== undefined && module.name !== exercise.generator) {
    throw new Error(`generator registered as "${exercise.generator}" is named "${module.name}"`)
  }
  return module
}

function checkSeeds(seeds: readonly Seed[]): ExerciseIssue[] {
  const issues: ExerciseIssue[] = []
  const keys = new Set<string>()
  const perTopic = new Map<string, number>()
  for (const seed of seeds) {
    if (keys.has(seed.key)) issues.push({ path: [], message: `item "${seed.key}" occurs more than once` })
    keys.add(seed.key)
    perTopic.set(seed.topic, (perTopic.get(seed.topic) ?? 0) + 1)
  }
  if (seeds.length < MIN_SEEDS) {
    issues.push({ path: [], message: `has ${seeds.length} items; an exercise needs at least ${MIN_SEEDS}` })
  } else {
    for (const [topic, count] of perTopic) {
      if (count < MIN_SEEDS) {
        issues.push({ path: [], message: `topic "${topic}" has ${count} items; each topic needs at least ${MIN_SEEDS}` })
      }
    }
  }
  return issues
}

function pathKey(key: unknown): string | number {
  return typeof key === 'number' ? key : String(key)
}
