// The reading generator: the questions on the original texts of texts.json, one item per question.
// Node-runnable (see src/core/content/schema.ts). See docs/CONTENT-SCHEMA.md, "exercises.json config".
import * as v from 'valibot'
import { IdSchema } from '../content/schema.ts'
import type { Exercise, Interaction, ProefwerkContent, ReadingQuestion, ReadingText } from '../content/schema.ts'
import { ItemsPerRoundSchema } from './common.ts'
import { defineGenerator } from './define.ts'
import { shuffle } from './rng.ts'
import { TRUE_FALSE_OPTIONS } from './theory.ts'
import type { Distractor, ExerciseIssue, Item, ItemKey, ReadingPassage, Seed } from './types.ts'

const ConfigSchema = v.strictObject({
  itemsPerRound: ItemsPerRoundSchema,
  /** The texts whose questions the exercise asks: every text, or the listed ones. */
  texts: v.optional(v.union([v.literal('all'), v.pipe(v.array(IdSchema), v.minLength(1))]), 'all'),
})

type Config = v.InferOutput<typeof ConfigSchema>

const PREFIX = 'reading:'

/** The item key of a question: `reading:<text id>:<question id>`. */
export function readingKey(text: ReadingText, question: ReadingQuestion): ItemKey {
  return `${PREFIX}${text.id}:${question.id}`
}

interface Selected {
  text: ReadingText
  question: ReadingQuestion
}

/**
 * The questions the exercise asks, in texts.json order: those of the configured texts whose kind the exercise lists
 * as an interaction. An exercise with a topic asks only the questions of texts with that topic.
 */
function select(content: ProefwerkContent, exercise: Exercise, config: Config): Selected[] {
  const wanted = config.texts === 'all' ? null : new Set(config.texts)
  const interactions: readonly Interaction[] = exercise.interactions
  return content.texts.flatMap((text) => {
    if (wanted !== null && !wanted.has(text.id)) return []
    if (exercise.topic !== undefined && text.topic !== exercise.topic) return []
    return text.questions.filter((question) => interactions.includes(question.kind)).map((question) => ({ text, question }))
  })
}

function passage(text: ReadingText): ReadingPassage {
  return {
    id: text.id,
    kind: text.kind,
    title: text.title,
    ...(text.intro === undefined ? {} : { intro: text.intro }),
    sections: text.sections,
  }
}

function build(content: ProefwerkContent, exercise: Exercise, config: Config, key: ItemKey, rng: () => number): Item {
  const selected = select(content, exercise, config).find(({ text, question }) => readingKey(text, question) === key)
  if (selected === undefined) throw new Error(`unknown item key "${key}"`)
  const { text, question } = selected

  let expected: string
  let alternatives: readonly string[] = []
  let distractors: Distractor[]
  let fixedOptions: string[] | undefined
  let answerLang: 'nl' | 'fr' = 'nl'
  if (question.kind === 'choice') {
    expected = question.a
    // A wrong option breaks no rule: the feedback shows `why`, the place in the text.
    distractors = question.options.filter((option) => option !== question.a).map((option) => ({ text: option, rules: [] }))
    fixedOptions = shuffle(question.options, rng)
    answerLang = question.lang
  } else if (question.kind === 'truefalse') {
    expected = question.a ? TRUE_FALSE_OPTIONS[0] : TRUE_FALSE_OPTIONS[1]
    distractors = TRUE_FALSE_OPTIONS.filter((option) => option !== expected).map((option) => ({ text: option, rules: [] }))
    fixedOptions = [...TRUE_FALSE_OPTIONS]
  } else {
    expected = question.a
    alternatives = question.alternatives ?? []
    distractors = []
    answerLang = question.lang
  }

  return {
    key,
    topic: text.topic,
    exerciseId: exercise.id,
    prompt: { kind: 'reading', text: passage(text), question: question.q, answerLang },
    // Choice and true/false items are judged by the option chosen; the checker serves typed answers only.
    check: { expected, ...(alternatives.length === 0 ? {} : { alternatives }) },
    derivation: [],
    rules: [],
    distractors,
    ...(fixedOptions === undefined ? {} : { fixedOptions }),
    ...(question.tip === undefined ? {} : { tip: question.tip }),
    why: question.why,
    french: answerLang === 'fr' ? expected : '',
    interactions: [question.kind],
  }
}

export const readingGenerator = defineGenerator<Config>({
  name: 'reading',
  configSchema: ConfigSchema,
  interactions: ['choice', 'truefalse', 'type'],
  seeds: (content, exercise, config): Seed[] =>
    select(content, exercise, config).map(({ text, question }) => ({ key: readingKey(text, question), topic: text.topic, rules: [] })),
  build,
  check: (content, config): ExerciseIssue[] => {
    if (config.texts === 'all') return []
    return config.texts.flatMap((id, i) =>
      content.texts.some((text) => text.id === id) ? [] : [{ path: ['config', 'texts', i], message: `unknown text id "${id}"` }],
    )
  },
  // Reading questions diagnose no grammar rule, so they need no rule card.
  diagnosableRules: () => [],
})
