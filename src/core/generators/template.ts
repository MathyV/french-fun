// Generator `template`: full sentences from the templates of templates.json. A Dutch sentence is translated into
// French (Gisteren ben ik vroeg opgestaan. -> Hier, je me suis levé tôt.), chosen, built from tiles or typed. The verb
// form comes from the conjugation engine, so a wrong form is diagnosed with the rule the engine reversed, and a time
// expression of the wrong tense with the exercise's time rule.
// Node-runnable (see src/core/content/schema.ts). See docs/CONTENT-SCHEMA.md "template".
//
// Item key: `tpl:<template id>:<verb or activity id>`, e.g. `tpl:pc-vroeg-opgestaan:se-lever`. The subject, the time
// expression and the word order are drawn when the item is built, so progress is kept per template and verb.
import * as v from 'valibot'
import { conjugationCandidates, normalise } from '../checker/index.ts'
import type { ConjugationCandidate } from '../checker/index.ts'
import { IdSchema } from '../content/schema.ts'
import type { Exercise, ProefwerkContent, Template, TemplateSubject, VocabItem } from '../content/schema.ts'
import { dutchSentence, frenchSentence, resolveTemplateVerb, subjectVariants, withSubject } from '../content/templates.ts'
import type { SubjectVariant, TemplateVerb, TimePosition } from '../content/templates.ts'
import { conjugate, CONJUGATION_RULES, ruleVariants } from '../engine/index.ts'
import type { Conjugation, ConjugationRequest } from '../engine/index.ts'
import { ItemsPerRoundSchema } from './common.ts'
import { defineGenerator } from './define.ts'
import { pick } from './rng.ts'
import { tileSet, tilesOf, tokenise } from './tiles.ts'
import type { BuildOptions, DiagnosedCandidate, Distractor, ExerciseIssue, Item, ItemKey, Rng, Seed } from './types.ts'

const ConfigSchema = v.strictObject({
  itemsPerRound: ItemsPerRoundSchema,
  /** Template ids; default the templates of the exercise's topic, or all templates for an exercise without one. */
  templates: v.optional(v.pipe(v.array(IdSchema), v.minLength(1, 'must list at least one template'))),
  /**
   * Rule card of the time expressions. With it, a sentence with a time expression is also offered with one of
   * another tense (Demain, je me suis levé tôt.), diagnosed with this rule.
   */
  timeRule: v.optional(IdSchema),
})

type Config = v.InferOutput<typeof ConfigSchema>

const PREFIX = 'tpl'

/** Fewest options a choice needs besides the correct one. */
const MIN_DISTRACTORS = 3

export const templateGenerator = defineGenerator<Config>({
  name: 'template',
  configSchema: ConfigSchema,
  interactions: ['choice', 'tiles', 'type'],
  seeds,
  build,
  check,
  diagnosableRules,
})

/** One template filled with one of its verbs: an item of the exercise. */
interface Entry {
  key: ItemKey
  template: Template
  verb: TemplateVerb
  /** Time expressions of the template, in its order; empty without. */
  times: readonly VocabItem[]
  /** Time expressions of other tenses: the wrong ones, when the config has a time rule. */
  wrongTimes: readonly VocabItem[]
}

function selected(content: ProefwerkContent, exercise: Exercise, config: Config): Template[] {
  if (config.templates !== undefined) {
    const ids = config.templates
    return content.templates.filter((template) => ids.includes(template.id))
  }
  return content.templates.filter((template) => exercise.topic === undefined || template.topic === exercise.topic)
}

function entries(content: ProefwerkContent, exercise: Exercise, config: Config): Entry[] {
  const vocab = new Map(content.vocab.map((item) => [item.id, item]))
  return selected(content, exercise, config).flatMap((template) => {
    const times = (template.time ?? []).map((id) => vocabItem(vocab, id))
    const wrongTimes =
      config.timeRule === undefined || times.length === 0
        ? []
        : content.vocab.filter((item) => item.pos === 'other' && item.time !== undefined && !item.time.includes(template.tense))
    return template.verbs.map((id) => {
      const verb = resolveTemplateVerb(id, content.verbs, vocab)
      if (typeof verb === 'string') throw new Error(`template "${template.id}": ${verb}`)
      return { key: `${PREFIX}:${template.id}:${id}`, template, verb, times, wrongTimes }
    })
  })
}

function vocabItem(vocab: ReadonlyMap<string, VocabItem>, id: string): VocabItem {
  const item = vocab.get(id)
  if (item === undefined) throw new Error(`unknown vocab id "${id}"`)
  return item
}

function seeds(content: ProefwerkContent, exercise: Exercise, config: Config): Seed[] {
  return entries(content, exercise, config).map((entry) => ({
    key: entry.key,
    topic: entry.template.topic,
    rules: seedRules(content, entry, config),
  }))
}

/** A subject of the template, one of the French subjects that write it, and the others that are just as right. */
interface Draw {
  subject: TemplateSubject
  variant: SubjectVariant
  group: readonly SubjectVariant[]
}

/** Every subject the template can be built with, each French way of writing it once. */
function draws(entry: Entry): Draw[] {
  return entry.template.subjects.flatMap((subject) => {
    const group = subjectVariants(subject, entry.template.tense)
    // ils and elles share their Dutch, so each lists the other as its second variant: only the first is drawn.
    const own = typeof subject === 'string' && (subject === 'ils' || subject === 'elles') ? group.slice(0, 1) : group
    return own.map((variant) => ({ subject, variant, group }))
  })
}

function request(entry: Entry, variant: SubjectVariant): ConjugationRequest {
  return { verb: entry.verb.verb, tense: entry.template.tense, subject: variant.subject, negation: entry.template.negation }
}

/**
 * The engine rules a draw practises: the flippable rules of the correct form whose reversal gives a form that is
 * not right for any subject of the group (je me suis levé is right for a boy, so a girl's levée does not practise
 * the agreement).
 */
function practisedRules(content: ProefwerkContent, entry: Entry, draw: Draw): string[] {
  const accepted = new Set(draw.group.map((variant) => conjugate(content.verbs, request(entry, variant)).text))
  return ruleVariants(content.verbs, request(entry, draw.variant))
    .filter((variant) => !accepted.has(variant.conjugation.text))
    .map((variant) => variant.rule)
}

function timeRuleOf(entry: Entry, config: Config): string | null {
  return config.timeRule !== undefined && entry.wrongTimes.length > 0 ? config.timeRule : null
}

function seedRules(content: ProefwerkContent, entry: Entry, config: Config): string[] {
  const rules = new Set(draws(entry).flatMap((draw) => practisedRules(content, entry, draw)))
  const time = timeRuleOf(entry, config)
  return [...rules, ...(time === null ? [] : [time])]
}

function diagnosableRules(content: ProefwerkContent, exercise: Exercise, config: Config): string[] {
  const rules = new Set<string>([CONJUGATION_RULES.personForm])
  for (const entry of entries(content, exercise, config)) {
    for (const draw of draws(entry)) {
      for (const candidate of conjugationCandidates(content.verbs, request(entry, draw.variant))) {
        for (const rule of candidate.rules) rules.add(rule)
      }
    }
    const time = timeRuleOf(entry, config)
    if (time !== null) rules.add(time)
  }
  return [...rules]
}

function check(content: ProefwerkContent, config: Config): ExerciseIssue[] {
  const ids = new Set(content.templates.map((template) => template.id))
  return (config.templates ?? []).flatMap((id, i) =>
    ids.has(id) ? [] : [{ path: ['config', 'templates', i], message: `unknown template id "${id}"` }],
  )
}

/** A French sentence of the item with what makes it wrong, for the checker and the choice. */
interface Sentence {
  text: string
  rules: readonly string[]
  derivation: Conjugation['steps']
  facts: Readonly<Record<string, string>>
}

/**
 * Builds the item. The draws are, in this order: the subject (and the French way of writing it), the time expression,
 * whether the sentence starts with it, and the wrong time expression of the choice. With `rule`, only subjects that
 * practise it are drawn.
 */
function build(
  content: ProefwerkContent,
  exercise: Exercise,
  config: Config,
  key: ItemKey,
  rng: Rng,
  options?: BuildOptions,
): Item {
  const entry = entries(content, exercise, config).find((candidate) => candidate.key === key)
  if (entry === undefined) throw new Error(`unknown item key "${key}" in exercise "${exercise.id}"`)
  const { template } = entry
  const timeRule = timeRuleOf(entry, config)

  let choices = draws(entry)
  const rule = options?.rule
  if (rule !== undefined && rule !== timeRule) {
    choices = choices.filter((draw) => practisedRules(content, entry, draw).includes(rule))
    if (choices.length === 0) throw new Error(`item "${key}" cannot practise rule "${rule}"`)
  }
  const subject = pick([...new Set(choices.map((draw) => draw.subject))], rng)
  const draw = pick(choices.filter((candidate) => candidate.subject === subject), rng)
  const time = entry.times.length === 0 ? null : pick(entry.times, rng)
  const front = time !== null && rng() < 0.5
  const position: TimePosition = front ? 'front' : 'end'
  const positions: TimePosition[] = time === null ? ['end'] : front ? ['front', 'end'] : ['end', 'front']
  const offeredTime = timeRule === null ? null : pick(entry.wrongTimes, rng)

  const sentence = (form: string, variant: SubjectVariant, timeFr: string | null, at: TimePosition): string =>
    frenchSentence(template, withSubject(form, variant), entry.verb.object, timeFr, at)

  // Accepted: every French subject of the Dutch one, with the time expression at the start or the end.
  const variants = [draw.variant, ...draw.group.filter((variant) => variant !== draw.variant)]
  const correct = new Map(variants.map((variant) => [variant, conjugate(content.verbs, request(entry, variant))]))
  const own = correct.get(draw.variant) as Conjugation
  const accepted = new Set<string>()
  const acceptedTexts: string[] = []
  for (const variant of variants) {
    for (const at of positions) {
      const text = sentence((correct.get(variant) as Conjugation).text, variant, time?.fr ?? null, at)
      if (accepted.has(option(text))) continue
      accepted.add(option(text))
      acceptedTexts.push(text)
    }
  }
  const [expected, ...alternatives] = acceptedTexts

  // Wrong sentences: the engine's wrong forms of every accepted subject, then the right form with a time expression
  // of another tense; each text once, with the fewest rules, never an accepted one.
  const wrong = new Map<string, Sentence>()
  const add = (candidate: Sentence): void => {
    const text = option(candidate.text)
    if (accepted.has(text)) return
    const known = wrong.get(text)
    if (known === undefined || candidate.rules.length < known.rules.length) wrong.set(text, candidate)
  }
  const ownForms: { candidate: ConjugationCandidate; text: string }[] = []
  for (const variant of variants) {
    for (const candidate of conjugationCandidates(content.verbs, request(entry, variant))) {
      for (const at of positions) {
        const text = sentence(candidate.text, variant, time?.fr ?? null, at)
        add({ text, rules: candidate.rules, derivation: candidate.conjugation.steps, facts: candidate.facts })
        if (variant === draw.variant && at === position) ownForms.push({ candidate, text })
      }
    }
  }
  let timeSentence: Sentence | null = null
  if (timeRule !== null) {
    for (const wrongTime of entry.wrongTimes) {
      for (const variant of variants) {
        for (const at of positions) {
          const text = sentence((correct.get(variant) as Conjugation).text, variant, wrongTime.fr, at)
          const candidate = { text, rules: [timeRule], derivation: own.steps, facts: {} }
          add(candidate)
          if (variant === draw.variant && at === position && wrongTime === offeredTime) timeSentence = candidate
        }
      }
    }
  }

  const distractors = choiceDistractors(key, ownForms, timeSentence, accepted)
  // Wrong tiles: the words of the wrong forms, then the offered wrong time expression when it is one word (demain);
  // never a word of an accepted sentence, so no wrong tile makes another right sentence.
  const banned = new Set(acceptedTexts.flatMap(tokenise).map((tile) => tile.toLowerCase()))
  const timeTiles = offeredTime === null ? [] : tokenise(offeredTime.fr)
  const preferred = [
    ...tilesOf(distractors.filter((d) => d.text !== timeSentence?.text).map((d) => d.text)),
    ...(timeTiles.length === 1 ? timeTiles : []),
  ].filter((tile) => !banned.has(tile.toLowerCase()))
  const tiles = tileSet(expected, preferred)
  const tileDistractors = tiles?.distractors.filter((tile) => !banned.has(tile.toLowerCase())) ?? []
  if (tiles !== null && tileDistractors.length === 0) throw new Error(`item "${key}" has no wrong tile for "${expected}"`)

  const rules = [...practisedRules(content, entry, draw), ...(timeRule === null || time === null ? [] : [timeRule])]
  const nl = dutchSentence(template, draw.subject, entry.verb.nl, time?.nl ?? null, front)
  return {
    key,
    topic: template.topic,
    exerciseId: exercise.id,
    prompt: { kind: 'translate', from: 'nl', text: nl },
    check: {
      expected,
      ...(alternatives.length === 0 ? {} : { alternatives }),
      candidates: [...wrong.values()].map(diagnosed),
    },
    derivation: own.steps,
    rules,
    distractors,
    french: expected,
    ...(tiles === null
      ? { interactions: ['choice', 'type'] }
      : { tiles: { answer: tiles.answer, distractors: tileDistractors }, interactions: ['choice', 'tiles', 'type'] }),
  }
}

/** How sentences are told apart: as the checker compares them, ignoring the case of the sentence start. */
function option(text: string): string {
  return normalise(text).toLowerCase()
}

function diagnosed(sentence: Sentence): DiagnosedCandidate {
  return { text: sentence.text, rules: sentence.rules, derivation: sentence.derivation, facts: sentence.facts }
}

/**
 * The wrong options of a choice, in the drawn subject and word order: the forms with one rule reversed (and the verb
 * of another person), with one sentence with a time expression of another tense second, then forms with two rules
 * reversed while there are fewer than three. Each text once and never an accepted one.
 */
function choiceDistractors(
  key: ItemKey,
  forms: readonly { candidate: ConjugationCandidate; text: string }[],
  timeSentence: Sentence | null,
  accepted: ReadonlySet<string>,
): Distractor[] {
  const toSentence = ({ candidate, text }: { candidate: ConjugationCandidate; text: string }): Sentence => ({
    text,
    rules: candidate.rules,
    derivation: candidate.conjugation.steps,
    facts: candidate.facts,
  })
  const singles = forms.filter((form) => form.candidate.rules.length === 1).map(toSentence)
  const doubles = forms.filter((form) => form.candidate.rules.length > 1).map(toSentence)
  const ordered = [...singles.slice(0, 1), ...(timeSentence === null ? [] : [timeSentence]), ...singles.slice(1)]
  const seen = new Set(accepted)
  const result: Distractor[] = []
  for (const sentence of [...ordered, ...doubles]) {
    const text = option(sentence.text)
    if (seen.has(text)) continue
    if (result.length >= MIN_DISTRACTORS && sentence.rules.length > 1) break
    seen.add(text)
    result.push({ text: sentence.text, rules: sentence.rules, derivation: sentence.derivation, facts: sentence.facts })
  }
  if (result.length < MIN_DISTRACTORS) {
    throw new Error(`item "${key}" has ${result.length} wrong sentences; a choice needs at least ${MIN_DISTRACTORS}`)
  }
  return result
}
