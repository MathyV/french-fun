// Registry of generator modules and the per-exercise checks that content validation runs.
// Node-runnable (see src/core/content/schema.ts). See docs/EXERCISE-SYSTEM.md.
import { NO_TOPIC } from './common.ts'
import { conjugationGenerator } from './conjugation.ts'
import { mappingGenerator } from './mapping.ts'
import { phrasesGenerator } from './phrases.ts'
import { templateGenerator } from './template.ts'
import { theoryGenerator } from './theory.ts'
import { theoryAutoGenerator } from './theory-auto.ts'
import { mulberry32 } from './rng.ts'
import { SORT_MIN_CARDS, sortCardKey, sortGroupsKey, sortIssues } from './sort.ts'
import { prepositionGenerator } from './preposition.ts'
import { readingGenerator } from './reading.ts'
import { vocabGenerator } from './vocab.ts'
import { CIRCUMFLEX_TENSES } from '../checker/index.ts'
import type { CircumflexTense } from '../checker/index.ts'
import type { Exercise, ProefwerkContent } from '../content/schema.ts'
import type {
  ExerciseIssue,
  GeneratorRegistry,
  Item,
  PreparedExercise,
  RegisteredGenerator,
  Seed,
} from './types.ts'

/**
 * An exercise needs this many items, also per topic it covers, so a round never repeats an item right away. An
 * exercise with `scope: "proefwerk"` needs them overall only: the home and the mix round take it for a topic only
 * when it has this many items of that topic.
 */
export const MIN_SEEDS = 4

/** Seed of the random generator checkExercise builds every item with. */
const CHECK_RNG_SEED = 1

/** The generators the app ships, by name. */
export const GENERATOR_MODULES: GeneratorRegistry = {
  conjugation: conjugationGenerator,
  mapping: mappingGenerator,
  phrases: phrasesGenerator,
  preposition: prepositionGenerator,
  reading: readingGenerator,
  template: templateGenerator,
  theory: theoryGenerator,
  'theory-auto': theoryAutoGenerator,
  vocab: vocabGenerator,
}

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
  const tenses = circumflexTenses(content)
  return {
    exercise,
    seeds: generator.seeds(),
    build: (key, rng, options) => {
      const item = generator.build(key, rng, options)
      return tenses.length === 0 ? item : { ...item, check: { ...item.check, circumflexTenses: tenses } }
    },
  }
}

/**
 * The tenses of the proefwerk whose verb endings keep the circumflex on i or u (see `significantAccentDiff`): those
 * among the tenses its verbs are practised in (verbs.json) and its templates use.
 */
export function circumflexTenses(content: ProefwerkContent): CircumflexTense[] {
  const used = new Set<string>([...content.verbs.flatMap((verb) => verb.tenses), ...content.templates.map((t) => t.tense)])
  return CIRCUMFLEX_TENSES.filter((tense) => used.has(tense))
}

/**
 * Checks one exercise against its generator: the generator exists, the config fits its schema and its own
 * check, the generator supports every interaction, there are enough seeds overall and per topic (overall only with
 * `scope: "proefwerk"`, which excludes `topic`), every seed
 * builds, also for every rule it lists so that the item practises that rule, and every rule the exercise can
 * diagnose has a rule card. An exercise that lists `sort` needs sound sort
 * data on every item that fits it, and SORT_MIN_CARDS items with different cards that share their groups, so a
 * round can build a sort step. An exercise that lists `listen` lists `type` too, the mode a listen step falls back
 * to without a French voice, and an item that fits listen reads its answer (`french` is `check.expected`). Paths are
 * relative to the exercise.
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
  if (exercise.scope === 'proefwerk' && exercise.topic !== undefined) {
    issues.push({ path: ['scope'], message: 'a proefwerk-wide exercise practises every topic, so it has no topic' })
  }
  exercise.interactions.forEach((interaction, i) => {
    if (!module.interactions.includes(interaction)) {
      issues.push({
        path: ['interactions', i],
        message: `generator "${module.name}" does not support "${interaction}"; it supports ${module.interactions.join(', ')}`,
      })
    }
  })
  if (exercise.interactions.includes('listen') && !exercise.interactions.includes('type')) {
    issues.push({
      path: ['interactions', exercise.interactions.indexOf('listen')],
      message: 'lists listen but not type, which a listen step falls back to without a French voice',
    })
  }
  const bound = module.bind(content, exercise)
  if (!bound.ok) return [...issues, ...bound.issues]
  const { generator } = bound
  // Seeds may rely on what the generator's own check guarantees, such as ids that exist.
  const own = generator.check()
  if (own.length > 0) return [...issues, ...own]

  const seeds = generator.seeds()
  issues.push(...checkSeeds(seeds, exercise.scope !== 'proefwerk'))
  const sorting = exercise.interactions.includes('sort')
  /** Different cards per set of groups, and the rules a wrong card can break. */
  const sortCards = new Map<string, Set<string>>()
  const sortRules = new Set<string>()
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
    for (const rule of seed.rules) {
      try {
        generator.build(seed.key, mulberry32(CHECK_RNG_SEED), { rule })
      } catch (error) {
        if (!(error instanceof Error)) throw error
        issues.push({ path: [], message: `item "${seed.key}" lists rule "${rule}" but no build practises it: ${error.message}` })
      }
    }
    if (item.interactions.includes('listen') && (item.french === '' || item.french !== item.check.expected)) {
      issues.push({ path: [], message: `item "${seed.key}" fits listen, but what it reads ("${item.french}") is not its answer` })
    }
    if (!sorting || !item.interactions.includes('sort')) continue
    if (item.sort === undefined) {
      issues.push({ path: [], message: `item "${seed.key}" fits sort but has no sort data` })
      continue
    }
    const problems = sortIssues(item.sort)
    for (const problem of problems) issues.push({ path: [], message: `item "${seed.key}": ${problem}` })
    if (problems.length > 0) continue
    const key = sortGroupsKey(item.sort)
    sortCards.set(key, (sortCards.get(key) ?? new Set()).add(sortCardKey(item)))
    for (const rules of Object.values(item.sort.wrong)) for (const rule of rules) sortRules.add(rule)
  }
  if (sorting && ![...sortCards.values()].some((cards) => cards.size >= SORT_MIN_CARDS)) {
    issues.push({
      path: ['interactions', exercise.interactions.indexOf('sort')],
      message: `lists sort, but no ${SORT_MIN_CARDS} items with different cards share their groups`,
    })
  }

  const cards = new Set(content.rules.map((rule) => rule.id))
  for (const rule of new Set([...generator.diagnosableRules(), ...sortRules])) {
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

/** Unique keys and MIN_SEEDS seeds overall, and with `perTopic` also per topic. */
function checkSeeds(seeds: readonly Seed[], perTopic: boolean): ExerciseIssue[] {
  const issues: ExerciseIssue[] = []
  const keys = new Set<string>()
  const counts = new Map<string, number>()
  for (const seed of seeds) {
    if (keys.has(seed.key)) issues.push({ path: [], message: `item "${seed.key}" occurs more than once` })
    keys.add(seed.key)
    counts.set(seed.topic, (counts.get(seed.topic) ?? 0) + 1)
  }
  if (seeds.length < MIN_SEEDS) {
    issues.push({ path: [], message: `has ${seeds.length} items; an exercise needs at least ${MIN_SEEDS}` })
  } else if (perTopic) {
    for (const [topic, count] of counts) {
      if (topic !== NO_TOPIC && count < MIN_SEEDS) {
        issues.push({ path: [], message: `topic "${topic}" has ${count} items; each topic needs at least ${MIN_SEEDS}` })
      }
    }
  }
  return issues
}
