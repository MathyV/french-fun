// The theory generator: the questions on the rule cards in rules.json, one item per question.
// Node-runnable (see src/core/content/schema.ts). See docs/CONTENT-SCHEMA.md, "exercises.json config".
import * as v from 'valibot'
import { IdSchema } from '../content/schema.ts'
import type { Exercise, Interaction, ProefwerkContent, Rule, TheoryQuestion } from '../content/schema.ts'
import { ItemsPerRoundSchema, NO_TOPIC } from './common.ts'
import { defineGenerator } from './define.ts'
import { shuffle } from './rng.ts'
import type { Distractor, ExerciseIssue, Item, ItemKey, Seed } from './types.ts'

const ConfigSchema = v.strictObject({
  itemsPerRound: ItemsPerRoundSchema,
  /** The rule cards whose questions the exercise asks: every card, or the listed ones. */
  rules: v.optional(v.union([v.literal('all'), v.pipe(v.array(IdSchema), v.minLength(1))]), 'all'),
})

type Config = v.InferOutput<typeof ConfigSchema>

const PREFIX = 'theory:'

/** The options of a true/false question, in the order they are shown. */
export const TRUE_FALSE_OPTIONS = ['waar', 'niet waar'] as const

interface Selected {
  rule: Rule
  question: TheoryQuestion
  topic: string
}

/**
 * The questions the exercise asks, in rules.json order: those of the configured cards whose kind the exercise
 * lists as an interaction (each question kind is the interaction of the same name). An exercise with a topic asks
 * only the questions of cards with that topic. A question of a card without a topic gets NO_TOPIC, so it is asked
 * only when no topic is chosen.
 */
function select(content: ProefwerkContent, exercise: Exercise, config: Config): Selected[] {
  const wanted = config.rules === 'all' ? null : new Set(config.rules)
  const interactions: readonly Interaction[] = exercise.interactions
  return content.rules.flatMap((rule) => {
    if (wanted !== null && !wanted.has(rule.id)) return []
    if (exercise.topic !== undefined && rule.topic !== exercise.topic) return []
    const topic = rule.topic ?? NO_TOPIC
    return (rule.questions ?? [])
      .filter((question) => interactions.includes(question.kind))
      .map((question) => ({ rule, question, topic }))
  })
}

function build(content: ProefwerkContent, exercise: Exercise, config: Config, key: ItemKey, rng: () => number): Item {
  const selected = select(content, exercise, config).find(({ question }) => `${PREFIX}${question.id}` === key)
  if (selected === undefined) throw new Error(`unknown item key "${key}"`)
  const { rule, question, topic } = selected
  const rules = [rule.id]

  let expected: string
  let distractors: Distractor[]
  let fixedOptions: string[] | undefined
  if (question.kind === 'choice') {
    expected = question.a
    // A wrong option points at the card the question belongs to, so its rule card can be shown.
    distractors = question.options.filter((option) => option !== question.a).map((text) => ({ text, rules }))
    fixedOptions = shuffle(question.options, rng)
  } else if (question.kind === 'truefalse') {
    expected = question.a ? TRUE_FALSE_OPTIONS[0] : TRUE_FALSE_OPTIONS[1]
    distractors = TRUE_FALSE_OPTIONS.filter((option) => option !== expected).map((text) => ({ text, rules }))
    fixedOptions = [...TRUE_FALSE_OPTIONS]
  } else {
    expected = question.a
    distractors = []
  }

  return {
    key,
    topic,
    exerciseId: exercise.id,
    prompt: { kind: 'question', text: question.q },
    // Choice and true/false items are judged by the option chosen, so options that differ only in capitals are
    // told apart by the tap. The checker serves typed answers only, and a type question has no known wrong answers.
    check: { expected },
    ...(question.kind === 'type' && question.prefix !== undefined ? { answerPrefix: question.prefix } : {}),
    derivation: [],
    rules,
    distractors,
    ...(fixedOptions === undefined ? {} : { fixedOptions }),
    // The question asks about its own rule card, so the first tip is the question's neutral tip, not the card.
    tip: question.tip,
    ...(question.why === undefined ? {} : { why: question.why }),
    // Theory answers mix Dutch and French; nothing is spoken.
    french: '',
    interactions: [question.kind],
  }
}

export const theoryGenerator = defineGenerator<Config>({
  name: 'theory',
  configSchema: ConfigSchema,
  interactions: ['choice', 'truefalse', 'type'],
  seeds: (content, exercise, config): Seed[] =>
    select(content, exercise, config).map(({ rule, question, topic }) => ({
      key: `${PREFIX}${question.id}`,
      topic,
      rules: [rule.id],
    })),
  build,
  check: (content, config): ExerciseIssue[] => {
    if (config.rules === 'all') return []
    return config.rules.flatMap((id, i) => {
      const rule = content.rules.find((card) => card.id === id)
      if (rule === undefined) return [{ path: ['config', 'rules', i], message: `unknown rule id "${id}"` }]
      if ((rule.questions ?? []).length === 0) {
        return [{ path: ['config', 'rules', i], message: `rule "${id}" has no theory questions` }]
      }
      return []
    })
  },
  diagnosableRules: (content, exercise, config) => [
    ...new Set(select(content, exercise, config).map(({ rule }) => rule.id)),
  ],
})
