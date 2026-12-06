// Generator `preposition`: fill in the preposition before a country or city in a sentence (J'habite ___ Belgique.).
// The sentence frames come from the exercise config, the places from vocab.json, the answer and the plausible
// mistakes from the preposition engine. Node-runnable (see src/core/content/schema.ts).
// See docs/CONTENT-SCHEMA.md "exercises.json config".
import * as v from 'valibot'
import { prepositionCandidates } from '../checker/index.ts'
import { IdSchema, TextSchema } from '../content/schema.ts'
import type { City, Country, Exercise, ProefwerkContent } from '../content/schema.ts'
import { PLACE_DIRECTIONS, placePreposition, placePrepositionVariants } from '../engine/index.ts'
import type { PlaceDirection, PlacePrepositionRequest } from '../engine/index.ts'
import { ItemsPerRoundSchema } from './common.ts'
import { defineGenerator } from './define.ts'
import { pick } from './rng.ts'
import type { DiagnosedCandidate, Distractor, ExerciseIssue, Item, Seed } from './types.ts'

/** Placeholder for the place, together with its preposition, in a sentence frame. */
const PLACE = '{place}'

const PLACE_KINDS = ['country', 'city'] as const

/** Every preposition of a direction, the pool for distractors beyond the engine's variants. */
export const DIRECTION_PREPOSITIONS: Readonly<Record<PlaceDirection, readonly string[]>> = {
  to: ['en', 'au', 'aux', 'à'],
  from: ['de', "d'", 'du', 'des'],
}

function occurrences(text: string): number {
  return text.split(PLACE).length - 1
}

/** A text with `{place}` exactly once. */
const TextWithOnePlaceSchema = v.pipe(
  TextSchema,
  v.check((text) => occurrences(text) === 1, `must contain ${PLACE} exactly once`),
)

/**
 * A sentence with `{place}` once. In French the place follows a word and a space, so the preposition is not the
 * first word of the sentence and needs no capital.
 */
const FrameSchema = v.strictObject({
  fr: v.pipe(
    TextWithOnePlaceSchema,
    v.check((text) => text.includes(` ${PLACE}`), `${PLACE} must follow a word and a space`),
  ),
  nl: v.optional(TextWithOnePlaceSchema),
})

type Frame = v.InferOutput<typeof FrameSchema>

const PrepositionConfigSchema = v.strictObject({
  itemsPerRound: ItemsPerRoundSchema,
  /** Kinds of places asked. */
  places: v.optional(v.array(v.picklist(PLACE_KINDS)), ['country', 'city']),
  /** `to`: going to or being in (en Belgique); `from`: coming from (de Belgique). */
  directions: v.optional(v.array(v.picklist(PLACE_DIRECTIONS)), ['to', 'from']),
  /** Vocab topics whose countries and cities are asked; all topics when absent. */
  topics: v.optional(v.array(IdSchema)),
  /** Sentence frames per direction; every direction in `directions` needs at least one. */
  frames: v.strictObject({
    to: v.optional(v.array(FrameSchema)),
    from: v.optional(v.array(FrameSchema)),
  }),
})

type PrepositionConfig = v.InferOutput<typeof PrepositionConfigSchema>

const KEY_PREFIX = 'prep'

/** Item key `prep:<place id>:<direction>`, e.g. `prep:belgique:to`. */
function itemKey(placeId: string, direction: PlaceDirection): string {
  return `${KEY_PREFIX}:${placeId}:${direction}`
}

/** The countries and cities the config selects, in vocab.json order. */
function placesOf(content: ProefwerkContent, config: PrepositionConfig): (Country | City)[] {
  const kinds: readonly string[] = config.places
  return content.vocab.filter(
    (item): item is Country | City =>
      (item.pos === 'country' || item.pos === 'city') &&
      kinds.includes(item.pos) &&
      (config.topics === undefined || config.topics.includes(item.topic)),
  )
}

function framesOf(config: PrepositionConfig, direction: PlaceDirection): readonly Frame[] {
  return config.frames[direction] ?? []
}

/** The rule ids of a derivation, each once, in derivation order. */
function rulesOf(request: PlacePrepositionRequest): string[] {
  return [...new Set(placePreposition(request).steps.map((s) => s.rule))]
}

/** An exercise's item topic: its own topic when it has one, else the topic of the place. */
function topicOf(exercise: Exercise, place: Country | City): string {
  return exercise.topic ?? place.topic
}

function seeds(content: ProefwerkContent, exercise: Exercise, config: PrepositionConfig): Seed[] {
  return placesOf(content, config).flatMap((place) =>
    config.directions.map((direction) => ({
      key: itemKey(place.id, direction),
      topic: topicOf(exercise, place),
      rules: rulesOf({ place, direction }),
    })),
  )
}

function build(
  content: ProefwerkContent,
  exercise: Exercise,
  config: PrepositionConfig,
  key: string,
  rng: () => number,
): Item {
  const [prefix, placeId, direction, ...rest] = key.split(':')
  const place = placesOf(content, config).find((item) => item.id === placeId)
  if (
    prefix !== KEY_PREFIX ||
    rest.length > 0 ||
    place === undefined ||
    !(config.directions as readonly string[]).includes(direction)
  ) {
    throw new Error(`unknown item key "${key}"`)
  }
  const request: PlacePrepositionRequest = { place, direction: direction as PlaceDirection }
  const correct = placePreposition(request)
  const variants = placePrepositionVariants(request)
  const frame = pick(framesOf(config, request.direction), rng)

  // A typed answer is the preposition alone (en, d') or with the place (en Belgique, d'Italie).
  const derivations = new Map(variants.map((variant) => [variant.rule, variant.preposition.steps]))
  const candidates: DiagnosedCandidate[] = [
    ...prepositionCandidates(request, { target: 'preposition' }),
    ...prepositionCandidates(request, { target: 'phrase' }),
  ].map((candidate) => ({ text: candidate.text, rules: candidate.rules, derivation: candidate.preposition.steps }))

  const accepted = new Set([correct.text, ...correct.alternatives])
  const distractors: Distractor[] = []
  const add = (text: string, rules: readonly string[], derivation?: Distractor['derivation']): void => {
    if (accepted.has(text) || distractors.some((d) => d.text === text)) return
    distractors.push(derivation === undefined ? { text, rules } : { text, rules, derivation })
  }
  for (const variant of variants) add(variant.preposition.text, [variant.rule], derivations.get(variant.rule))
  // No engine rule produces these (aux before a singular country): plain wrong answers.
  for (const text of DIRECTION_PREPOSITIONS[request.direction]) add(text, [])

  const at = frame.fr.indexOf(PLACE)
  const before = frame.fr.slice(0, at)
  const after = frame.fr.slice(at + PLACE.length)
  const rules = rulesOf(request)
  return {
    key,
    topic: topicOf(exercise, place),
    exerciseId: exercise.id,
    prompt: {
      kind: 'gap',
      before,
      after: `${place.fr}${after}`,
      ...(frame.nl === undefined ? {} : { nl: frame.nl.replace(PLACE, place.nl) }),
    },
    check: { expected: correct.text, alternatives: [correct.phrase, ...correct.alternatives], candidates },
    derivation: correct.steps,
    rules,
    distractors,
    french: `${before}${correct.phrase}${after}`,
    interactions: ['choice', 'type'],
  }
}

function check(content: ProefwerkContent, config: PrepositionConfig): ExerciseIssue[] {
  const issues: ExerciseIssue[] = []
  const topics = new Set(content.meta.topics.map((topic) => topic.id))
  config.topics?.forEach((topic, i) => {
    if (!topics.has(topic)) issues.push({ path: ['config', 'topics', i], message: `unknown topic "${topic}"` })
  })
  for (const direction of new Set(config.directions)) {
    if (framesOf(config, direction).length === 0) {
      issues.push({
        path: ['config', 'frames', direction],
        message: `direction "${direction}" is asked, so it needs at least one frame`,
      })
    }
  }
  if (issues.length > 0) return issues
  const places = placesOf(content, config)
  if (places.length === 0) {
    issues.push({ path: ['config'], message: `selects no ${config.places.join(' or ')} in vocab.json` })
  }
  // Seeds derive every selected place, so a place the engine rejects (Le Havre) is reported here.
  for (const place of places) {
    for (const direction of new Set(config.directions)) {
      try {
        placePreposition({ place, direction })
      } catch (error) {
        if (!(error instanceof Error)) throw error
        issues.push({ path: ['config'], message: `cannot ask "${place.id}" (${direction}): ${error.message}` })
      }
    }
  }
  return issues
}

function diagnosableRules(content: ProefwerkContent, _exercise: Exercise, config: PrepositionConfig): string[] {
  const rules = new Set<string>()
  for (const place of placesOf(content, config)) {
    for (const direction of config.directions) {
      for (const variant of placePrepositionVariants({ place, direction })) rules.add(variant.rule)
    }
  }
  return [...rules]
}

export const prepositionGenerator = defineGenerator<PrepositionConfig>({
  name: 'preposition',
  configSchema: PrepositionConfigSchema,
  interactions: ['choice', 'type'],
  seeds,
  build,
  check,
  diagnosableRules,
})
