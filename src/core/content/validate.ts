// Parses and validates content files: schema per file plus cross-reference checks per proefwerk.
// Shared by the browser loader and `node scripts/validate-content.ts`, so it stays Node-runnable
// (explicit `.ts` imports, `import type`, erasable syntax only) and works on file text, not on the file system.
import * as v from 'valibot'
import { IssueCollector } from './issues.ts'
import { checkExercise, GENERATOR_MODULES } from '../generators/registry.ts'
import { joinsDirectly, startsWithPrefix } from '../generators/answer.ts'
import { tipGivesAway } from '../feedback/hint.ts'
import type { GeneratorRegistry } from '../generators/types.ts'
import {
  ContentIndexSchema,
  ExercisesSchema,
  MappingsSchema,
  MetaSchema,
  PhrasesSchema,
  RulesSchema,
  TemplatesSchema,
  TextsSchema,
  VerbsSchema,
  VocabSchema,
  dutchMeanings,
  startsWithDutchArticle,
} from './schema.ts'
import { conjugate, ENGINE_RULE_IDS, ruleVariants, SUBJECT_PRONOUNS } from '../engine/index.ts'
import type { Subject } from '../engine/index.ts'
import { linkedWords, slotFitProblem } from './slots.ts'
import {
  activityVerb,
  DIRECT_OBJECT_START,
  FRAME_START,
  INDEFINITE_START,
  NL_ANY_NEGATION,
  NL_NEGATION,
  resolveTemplateVerb,
  subjectVariants,
  VERB_END,
} from './templates.ts'
import type { ContentIndex, ProefwerkContent, ProefwerkEntry, Tense, Verb, VocabItem } from './schema.ts'

export const INDEX_FILE = 'index.json'

export const PROEFWERK_FILES = [
  'meta.json',
  'vocab.json',
  'verbs.json',
  'phrases.json',
  'rules.json',
  'mappings.json',
  'templates.json',
  'texts.json',
  'exercises.json',
] as const

/** Folder of a proefwerk relative to the content root, e.g. `2026-2027/proefwerk-1`. */
export function proefwerkDir(entry: Pick<ProefwerkEntry, 'schoolyear' | 'id'>): string {
  return `${entry.schoolyear}/${entry.id}`
}

/** Parses `index.json`. `filePaths` lists every content file (relative to the content root). */
export function parseIndex(text: string, filePaths: Iterable<string>): ContentIndex {
  const issues = new IssueCollector()
  const index = collectIndex(text, new Set(filePaths), issues)
  issues.throwIfAny()
  if (index === undefined) throw new Error('index.json yielded no result without reporting a problem')
  return index
}

export interface ValidateOptions {
  /** Generators the exercises are checked against; tests pass their own. */
  generators?: GeneratorRegistry
}

/** Parses all files of one proefwerk. `files` maps a file name such as `vocab.json` to its text. */
export function parseProefwerk(
  entry: ProefwerkEntry,
  files: ReadonlyMap<string, string>,
  options: ValidateOptions = {},
): ProefwerkContent {
  const issues = new IssueCollector()
  const content = collectProefwerk(entry, files, issues, options.generators ?? GENERATOR_MODULES)
  issues.throwIfAny()
  if (content === undefined) throw new Error(`${proefwerkDir(entry)} yielded no result without reporting a problem`)
  return content
}

export interface ValidatedContent {
  index: ContentIndex
  proefwerken: ProefwerkContent[]
}

/**
 * Validates the whole content tree. `files` maps every file path relative to the content root to its text.
 * Throws a ContentError listing every problem in every file.
 */
export function validateContentTree(files: ReadonlyMap<string, string>, options: ValidateOptions = {}): ValidatedContent {
  const generators = options.generators ?? GENERATOR_MODULES
  const issues = new IssueCollector()
  const indexText = files.get(INDEX_FILE)
  if (indexText === undefined) {
    issues.add(INDEX_FILE, [], 'file is missing')
    issues.throwIfAny()
  }
  const index = collectIndex(indexText ?? '', new Set(files.keys()), issues)

  const proefwerken: ProefwerkContent[] = []
  const claimed = new Set<string>([INDEX_FILE])
  const seen = new Set<string>()
  for (const entry of index?.proefwerken ?? []) {
    const dir = proefwerkDir(entry)
    const prefix = `${dir}/`
    const own = new Map<string, string>()
    for (const [path, text] of files) {
      if (path.startsWith(prefix)) {
        own.set(path.slice(prefix.length), text)
        claimed.add(path)
      }
    }
    // Duplicates and folders without meta.json are already reported against index.json.
    if (seen.has(dir) || !own.has('meta.json')) continue
    seen.add(dir)
    const content = collectProefwerk(entry, own, issues, generators)
    if (content !== undefined) proefwerken.push(content)
  }
  if (index !== undefined) {
    for (const path of files.keys()) {
      if (!claimed.has(path)) issues.add(path, [], 'file is not part of a proefwerk registered in index.json')
    }
  }

  issues.throwIfAny()
  if (index === undefined) throw new Error('index.json yielded no result without reporting a problem')
  return { index, proefwerken }
}

function parseFile<S extends v.GenericSchema>(
  schema: S,
  text: string,
  file: string,
  issues: IssueCollector,
): v.InferOutput<S> | undefined {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    issues.add(file, [], `invalid JSON: ${error instanceof Error ? error.message : String(error)}`)
    return undefined
  }
  const result = v.safeParse(schema, raw)
  if (result.success) return result.output
  for (const issue of result.issues) {
    issues.add(file, issue.path?.map((item) => pathKey(item.key)) ?? [], issue.message)
  }
  return undefined
}

function pathKey(key: unknown): string | number {
  return typeof key === 'number' ? key : String(key)
}

/** Returns the index when its schema is valid, even if cross-checks reported issues, so the proefwerken still get checked. */
function collectIndex(text: string, filePaths: ReadonlySet<string>, issues: IssueCollector): ContentIndex | undefined {
  const index = parseFile(ContentIndexSchema, text, INDEX_FILE, issues)
  if (index === undefined) return undefined

  const dirs = new Map<string, number>()
  let current: number | undefined
  index.proefwerken.forEach((entry, i) => {
    const dir = proefwerkDir(entry)
    const first = dirs.get(dir)
    if (first !== undefined) {
      issues.add(INDEX_FILE, ['proefwerken', i], `duplicate proefwerk ${dir} (also at $.proefwerken[${first}])`)
    } else {
      dirs.set(dir, i)
    }
    if (entry.current) {
      if (current !== undefined) {
        issues.add(INDEX_FILE, ['proefwerken', i, 'current'], `only one proefwerk can be current ($.proefwerken[${current}] is too)`)
      } else {
        current = i
      }
      if (!entry.visible) {
        // The production build drops hidden proefwerken, so the start screen would have no current one.
        issues.add(INDEX_FILE, ['proefwerken', i, 'current'], 'a hidden proefwerk cannot be current; move current when publishing it')
      }
    }
    if (!filePaths.has(`${dir}/meta.json`)) {
      issues.add(INDEX_FILE, ['proefwerken', i], `folder ${dir} does not exist or has no meta.json`)
    }
  })

  return index
}

function collectProefwerk(
  entry: ProefwerkEntry,
  files: ReadonlyMap<string, string>,
  issues: IssueCollector,
  generators: GeneratorRegistry,
): ProefwerkContent | undefined {
  const dir = proefwerkDir(entry)
  const before = issues.issues.length
  const known: ReadonlySet<string> = new Set(PROEFWERK_FILES)
  for (const name of files.keys()) {
    if (!known.has(name)) {
      issues.add(`${dir}/${name}`, [], `unexpected file; a proefwerk folder holds only ${PROEFWERK_FILES.join(', ')}`)
    }
  }

  const metaText = files.get('meta.json')
  if (metaText === undefined) issues.add(`${dir}/meta.json`, [], 'file is missing')
  const meta = metaText === undefined ? undefined : parseFile(MetaSchema, metaText, `${dir}/meta.json`, issues)
  const optional = <S extends v.GenericSchema>(name: string, schema: S): v.InferOutput<S> | [] | undefined => {
    const text = files.get(name)
    return text === undefined ? [] : parseFile(schema, text, `${dir}/${name}`, issues)
  }
  const vocab = optional('vocab.json', VocabSchema)
  const verbs = optional('verbs.json', VerbsSchema)
  const phrases = optional('phrases.json', PhrasesSchema)
  const rules = optional('rules.json', RulesSchema)
  const mappings = optional('mappings.json', MappingsSchema)
  const templates = optional('templates.json', TemplatesSchema)
  const texts = optional('texts.json', TextsSchema)
  const exercises = optional('exercises.json', ExercisesSchema)

  if (
    meta === undefined ||
    vocab === undefined ||
    verbs === undefined ||
    phrases === undefined ||
    rules === undefined ||
    mappings === undefined ||
    templates === undefined ||
    texts === undefined ||
    exercises === undefined
  ) {
    return undefined
  }
  const content: ProefwerkContent = { entry, meta, vocab, verbs, phrases, rules, mappings, templates, texts, exercises }
  checkProefwerk(content, issues)
  // Generators rely on consistent content, so the exercises are checked against them only after it passed.
  if (issues.issues.length === before) {
    const file = `${dir}/exercises.json`
    content.exercises.forEach((exercise, i) => {
      for (const issue of checkExercise(content, exercise, generators)) issues.add(file, [i, ...issue.path], issue.message)
    })
  }
  return issues.issues.length === before ? content : undefined
}

function checkProefwerk(content: ProefwerkContent, issues: IssueCollector): void {
  const before = issues.issues.length
  const dir = proefwerkDir(content.entry)
  const file = (name: string): string => `${dir}/${name}`

  const topics = new Set<string>()
  const topicIcons = new Map<string, string>()
  content.meta.topics.forEach((topic, i) => {
    if (topics.has(topic.id)) issues.add(file('meta.json'), ['topics', i, 'id'], `duplicate topic id "${topic.id}"`)
    topics.add(topic.id)
    if (topic.icon !== undefined) {
      // Emoji with and without the emoji presentation selector look the same, so they count as one icon.
      const icon = topic.icon.replaceAll('\uFE0F', '')
      const first = topicIcons.get(icon)
      if (first !== undefined) {
        issues.add(file('meta.json'), ['topics', i, 'icon'], `duplicate topic icon "${topic.icon}" (also at ${first})`)
      } else topicIcons.set(icon, `$.topics[${i}].icon`)
    }
  })
  const checkTopic = (name: string, i: number, topic: string | undefined): void => {
    if (topic !== undefined && !topics.has(topic)) {
      issues.add(file(name), [i, 'topic'], `unknown topic "${topic}"; topics are defined in meta.json`)
    }
  }

  // Vocab, verbs and phrases share one id space: progress is stored per item id.
  const itemIds = new Map<string, string>()
  const claimItem = (name: string, i: number, id: string): void => {
    const first = itemIds.get(id)
    if (first !== undefined) issues.add(file(name), [i, 'id'], `duplicate item id "${id}" (also at ${first})`)
    else itemIds.set(id, `${name} $[${i}]`)
  }

  const vocabIds = new Set<string>()
  content.vocab.forEach((item, i) => {
    claimItem('vocab.json', i, item.id)
    vocabIds.add(item.id)
    checkTopic('vocab.json', i, item.topic)
    if ((item.pos === 'noun' || item.pos === 'country' || item.pos === 'city') && item.aspiratedH && !startsWithH(item.fr)) {
      issues.add(file('vocab.json'), [i, 'aspiratedH'], 'only words starting with h can have an aspirated h')
    }
    if (item.pos === 'noun' || item.pos === 'adjective') {
      if (item.nlFeminine !== undefined && item.feminine === undefined) {
        issues.add(file('vocab.json'), [i, 'nlFeminine'], 'a Dutch feminine form needs a French feminine form (feminine)')
      }
      if (item.nlFeminine !== undefined && item.nlFeminine === item.nl) {
        issues.add(file('vocab.json'), [i, 'nlFeminine'], 'the Dutch feminine form must differ from nl; leave it out when Dutch has one form')
      }
    }
    if (item.pos === 'noun') {
      if (item.feminine !== undefined && item.gender !== 'm') {
        issues.add(file('vocab.json'), [i, 'feminine'], 'a noun with a feminine form is listed by its masculine form (gender "m")')
      }
      if (item.number === 'pl' && item.plural !== undefined) {
        issues.add(file('vocab.json'), [i, 'plural'], 'a plural-only noun has no separate plural form')
      }
      if (item.plural !== undefined && item.nlPlural === undefined) {
        issues.add(file('vocab.json'), [i, 'nlPlural'], 'a noun with a plural form needs its Dutch plural (nlPlural)')
      }
      if (item.nlPlural !== undefined && item.plural === undefined) {
        issues.add(file('vocab.json'), [i, 'nlPlural'], 'a Dutch plural form needs a French plural form (plural)')
      }
      if (item.nlPlural !== undefined && item.nlPlural === item.nl) {
        issues.add(file('vocab.json'), [i, 'nlPlural'], 'the Dutch plural form must differ from nl')
      }
      const needsArticle = item.article === 'definite' && !startsWithDutchArticle(item.nl)
      if (needsArticle && item.nlArticle === undefined) {
        issues.add(file('vocab.json'), [i, 'nlArticle'], 'a noun with article "definite" needs its Dutch article (nlArticle: "de" or "het")')
      }
      if (!needsArticle && item.nlArticle !== undefined) {
        issues.add(
          file('vocab.json'),
          [i, 'nlArticle'],
          'only a noun with article "definite" whose nl has no article of its own takes a Dutch article (nlArticle)',
        )
      }
      if (Array.isArray(item.nlArticle) && item.nlArticle.length !== dutchMeanings(item.nl).length) {
        issues.add(file('vocab.json'), [i, 'nlArticle'], 'a list of Dutch articles names one per meaning of nl')
      }
    }
    if (item.pos === 'other') {
      if (item.time !== undefined && new Set(item.time).size !== item.time.length) {
        issues.add(file('vocab.json'), [i, 'time'], 'tenses must be unique')
      }
      if (item.time !== undefined && /[,/(]/.test(item.nl)) {
        issues.add(file('vocab.json'), [i, 'nl'], 'a time expression goes into Dutch sentences, so its nl has one meaning')
      }
      if (item.nlVerb !== undefined) {
        const activity = activityVerb(item.fr, content.verbs)
        if (typeof activity === 'string') issues.add(file('vocab.json'), [i, 'nlVerb'], `only an activity has Dutch verb forms: ${activity}`)
      }
    }
  })

  content.verbs.forEach((verb, i) => {
    claimItem('verbs.json', i, verb.id)
    checkTopic('verbs.json', i, verb.topic)
    checkVerb(verb, (segments, message) => issues.add(file('verbs.json'), [i, ...segments], message))
  })
  checkHelperVerbs(content.verbs, (segments, message) => issues.add(file('verbs.json'), segments, message))
  // Conjugating needs consistent verbs and the helper verbs, so it only runs once those checks passed.
  if (issues.issues.length === before) {
    content.verbs.forEach((verb, i) => {
      checkConjugation(content.verbs, verb, (segments, message) => issues.add(file('verbs.json'), [i, ...segments], message))
    })
  }

  const phraseIds = new Set(content.phrases.map((phrase) => phrase.id))
  content.phrases.forEach((phrase, i) => {
    claimItem('phrases.json', i, phrase.id)
    checkTopic('phrases.json', i, phrase.topic)
    const slots = phrase.slots ?? {}
    const texts: { path: (string | number)[]; text: string }[] = [
      { path: ['fr'], text: phrase.fr },
      { path: ['nl'], text: phrase.nl },
      ...(phrase.alternatives ?? []).map((text, j) => ({ path: ['alternatives', j], text })),
    ]
    for (const { path, text } of texts) {
      const used = placeholders(text)
      if (used === undefined) {
        issues.add(file('phrases.json'), [i, ...path], 'braces are only allowed around a slot name, e.g. {reason}')
        continue
      }
      for (const name of used) {
        if (!(name in slots)) issues.add(file('phrases.json'), [i, ...path], `placeholder {${name}} has no slot`)
      }
      for (const name of Object.keys(slots)) {
        if (!used.has(name)) issues.add(file('phrases.json'), [i, 'slots', name], `slot is not used in ${path.join('.')}`)
      }
    }
    for (const [name, slot] of Object.entries(slots)) {
      slot.vocab.forEach((id, j) => {
        if (!vocabIds.has(id)) issues.add(file('phrases.json'), [i, 'slots', name, 'vocab', j], `unknown vocab id "${id}"`)
      })
    }
    phrase.answers?.forEach((id, j) => {
      if (id === phrase.id) issues.add(file('phrases.json'), [i, 'answers', j], 'a phrase cannot answer itself')
      else if (!phraseIds.has(id)) issues.add(file('phrases.json'), [i, 'answers', j], `unknown phrase id "${id}"`)
    })
  })
  // Filling slots needs known words and well-formed placeholders, so it only runs once those checks passed.
  if (issues.issues.length === before) {
    checkSlotWords(content, (i, segments, message) => issues.add(file('phrases.json'), [i, ...segments], message))
  }

  // Question ids are unique across all rules of the proefwerk: progress is stored per question id.
  const ruleIds = new Set<string>()
  const questionIds = new Map<string, string>()
  content.rules.forEach((rule, i) => {
    if (ruleIds.has(rule.id)) issues.add(file('rules.json'), [i, 'id'], `duplicate rule id "${rule.id}"`)
    ruleIds.add(rule.id)
    rule.questions?.forEach((question, j) => {
      const first = questionIds.get(question.id)
      if (first !== undefined) {
        issues.add(file('rules.json'), [i, 'questions', j, 'id'], `duplicate question id "${question.id}" (also at ${first})`)
      } else {
        questionIds.set(question.id, `$[${i}].questions[${j}]`)
      }
    })
  })
  content.rules.forEach((rule, i) => {
    checkTopic('rules.json', i, rule.topic)
    const isEngineRule = (ENGINE_RULE_IDS as readonly string[]).includes(rule.id)
    if (rule.theoryOnly === true && isEngineRule) {
      issues.add(file('rules.json'), [i, 'id'], `"${rule.id}" is an engine rule id; remove "theoryOnly": true`)
    } else if (rule.theoryOnly !== true && !isEngineRule) {
      issues.add(
        file('rules.json'),
        [i, 'id'],
        `unknown engine rule id "${rule.id}"; mark the card "theoryOnly": true if it explains no engine step`,
      )
    }
    rule.related?.forEach((id, j) => {
      if (id === rule.id) issues.add(file('rules.json'), [i, 'related', j], 'a rule cannot be related to itself')
      else if (!ruleIds.has(id)) issues.add(file('rules.json'), [i, 'related', j], `unknown rule id "${id}"`)
    })
    rule.questions?.forEach((question, j) => {
      if (question.kind === 'type' && question.prefix !== undefined && !startsWithPrefix(question.a, question.prefix)) {
        const join = joinsDirectly(question.prefix) ? '' : ' and a space'
        issues.add(file('rules.json'), [i, 'questions', j, 'a'], `must start with the prefix "${question.prefix}"${join}, followed by more text`)
      }
      // A true/false answer cannot be found in a text; a choice or typed answer can.
      if (question.kind === 'type') {
        const prefix = question.prefix
        const rest = prefix !== undefined && question.a.startsWith(prefix) ? question.a.slice(prefix.length) : question.a
        if (tipGivesAway(question.tip, [rest], [])) {
          issues.add(file('rules.json'), [i, 'questions', j, 'tip'], `must not name the answer "${question.a}"`)
        }
      }
      if (question.kind !== 'choice') return
      const others = question.options.filter((option) => option !== question.a)
      if (tipGivesAway(question.tip, [question.a], others)) {
        issues.add(file('rules.json'), [i, 'questions', j, 'tip'], `must not name the answer "${question.a}" without every other option`)
      }
      if (!question.options.includes(question.a)) {
        issues.add(file('rules.json'), [i, 'questions', j, 'options'], `options must include the answer "${question.a}"`)
      }
      if (new Set(question.options).size !== question.options.length) {
        issues.add(file('rules.json'), [i, 'questions', j, 'options'], 'options must be unique')
      }
    })
  })

  checkMappings(content, ruleIds, checkTopic, (segments, message) => issues.add(file('mappings.json'), segments, message))
  // Question ids are unique within their text: progress is stored per text and question id.
  const textIds = new Set<string>()
  content.texts.forEach((text, i) => {
    if (textIds.has(text.id)) issues.add(file('texts.json'), [i, 'id'], `duplicate text id "${text.id}"`)
    textIds.add(text.id)
    checkTopic('texts.json', i, text.topic)
    const questionIds = new Set<string>()
    text.questions.forEach((question, j) => {
      const path = [i, 'questions', j]
      if (questionIds.has(question.id)) {
        issues.add(file('texts.json'), [...path, 'id'], `duplicate question id "${question.id}" in this text`)
      }
      questionIds.add(question.id)
      if (question.kind === 'choice') {
        if (!question.options.includes(question.a)) {
          issues.add(file('texts.json'), [...path, 'options'], `options must include the answer "${question.a}"`)
        }
        if (new Set(question.options).size !== question.options.length) {
          issues.add(file('texts.json'), [...path, 'options'], 'options must be unique')
        }
      }
      if (question.kind === 'type' && question.alternatives !== undefined) {
        const answers = [question.a, ...question.alternatives]
        if (new Set(answers).size !== answers.length) {
          issues.add(file('texts.json'), [...path, 'alternatives'], 'alternatives must be unique and differ from the answer')
        }
      }
    })
  })
  // Templates conjugate their verbs, so they are checked once the verbs passed.
  if (issues.issues.length === before) {
    checkTemplates(content, checkTopic, (segments, message) => issues.add(file('templates.json'), segments, message))
  }

  const exerciseIds = new Set<string>()
  content.exercises.forEach((exercise, i) => {
    if (exerciseIds.has(exercise.id)) issues.add(file('exercises.json'), [i, 'id'], `duplicate exercise id "${exercise.id}"`)
    exerciseIds.add(exercise.id)
    checkTopic('exercises.json', i, exercise.topic)
    if (new Set(exercise.interactions).size !== exercise.interactions.length) {
      issues.add(file('exercises.json'), [i, 'interactions'], 'interactions must be unique')
    }
  })
  if (content.entry.visible && content.exercises.length === 0) {
    issues.add(file('exercises.json'), [], 'a visible proefwerk needs at least one exercise')
  }
}

type Report = (segments: (string | number)[], message: string) => void

/** The `{item}` placeholder of a mapping frame. */
const MAPPING_PLACEHOLDER = '{item}'

/**
 * Cross-checks of mappings.json: unique table and situation ids, a known topic and rule card, situations described
 * by `other` expressions, items that are nouns and never both fit and clash, plural items that have a plural, a frame
 * with one `{item}`, and contrasts between two different situations, each situation in at most one contrast.
 */
function checkMappings(
  content: ProefwerkContent,
  ruleIds: ReadonlySet<string>,
  checkTopic: (name: string, i: number, topic: string | undefined) => void,
  report: Report,
): void {
  const vocab = new Map(content.vocab.map((item) => [item.id, item]))
  const tableIds = new Set<string>()
  content.mappings.forEach((table, i) => {
    if (tableIds.has(table.id)) report([i, 'id'], `duplicate mapping id "${table.id}"`)
    tableIds.add(table.id)
    checkTopic('mappings.json', i, table.topic)
    if (!ruleIds.has(table.rule)) report([i, 'rule'], `unknown rule id "${table.rule}"; every mapping needs a rule card`)
    for (const field of ['fr', 'nl'] as const) {
      const text = table.frame[field]
      const others = text.split(MAPPING_PLACEHOLDER).join('')
      if (text.split(MAPPING_PLACEHOLDER).length !== 2 || /[{}]/.test(others)) {
        report([i, 'frame', field], `must hold ${MAPPING_PLACEHOLDER} exactly once and no other braces`)
      }
    }
    const nouns = new Set<string>()
    const noun = (id: string, segments: (string | number)[]): void => {
      const item = vocab.get(id)
      if (item === undefined) report(segments, `unknown vocab id "${id}"`)
      else if (item.pos !== 'noun') report(segments, `"${id}" is not a noun; a mapping maps to nouns`)
      else nouns.add(id)
    }
    const situationIds = new Set<string>()
    table.situations.forEach((situation, j) => {
      const at = [i, 'situations', j]
      if (situationIds.has(situation.id)) report([...at, 'id'], `duplicate situation id "${situation.id}"`)
      situationIds.add(situation.id)
      situation.vocab.forEach((id, k) => {
        const item = vocab.get(id)
        if (item === undefined) report([...at, 'vocab', k], `unknown vocab id "${id}"`)
        else if (item.pos !== 'other') report([...at, 'vocab', k], `"${id}" is not an expression; a situation is described by vocab of pos "other"`)
      })
      for (const field of ['fits', 'clashes'] as const) {
        const seen = new Set<string>()
        situation[field].forEach((id, k) => {
          if (seen.has(id)) report([...at, field, k], `"${id}" occurs more than once`)
          seen.add(id)
          noun(id, [...at, field, k])
        })
      }
      situation.clashes.forEach((id, k) => {
        if (situation.fits.includes(id)) report([...at, 'clashes', k], `"${id}" cannot both fit and clash`)
      })
    })
    table.plural.forEach((id, j) => {
      const item = vocab.get(id)
      if (item === undefined) report([i, 'plural', j], `unknown vocab id "${id}"`)
      else if (item.pos !== 'noun' || item.plural === undefined) report([i, 'plural', j], `"${id}" has no plural form`)
      else if (!nouns.has(id)) report([i, 'plural', j], `"${id}" is not an item of this mapping`)
    })
    const contrasted = new Set<string>()
    table.contrasts.forEach((pair, j) => {
      if (pair[0] === pair[1]) report([i, 'contrasts', j], 'a contrast needs two different situations')
      pair.forEach((id, k) => {
        if (!situationIds.has(id)) report([i, 'contrasts', j, k], `unknown situation id "${id}"`)
        else if (contrasted.has(id)) report([i, 'contrasts', j, k], `situation "${id}" is already in a contrast`)
        contrasted.add(id)
      })
    })
  })
}

/**
 * Cross-checks of templates.json: unique ids, a known topic, frames that start with `{subject} {verb}` and end with a
 * full stop, a Dutch frame with `{verbEnd}` once and the negation the template asks for, verbs and activities that
 * resolve, have Dutch verb forms, are practised in the tense and take a direct object only when they can, time
 * expressions that fit the tense, and every verb conjugated for every subject.
 */
function checkTemplates(
  content: ProefwerkContent,
  checkTopic: (name: string, i: number, topic: string | undefined) => void,
  report: Report,
): void {
  const vocab = new Map(content.vocab.map((item) => [item.id, item]))
  const ids = new Set<string>()
  content.templates.forEach((template, i) => {
    if (ids.has(template.id)) report([i, 'id'], `duplicate template id "${template.id}"`)
    ids.add(template.id)
    checkTopic('templates.json', i, template.topic)

    const frRest = template.fr.startsWith(FRAME_START) ? template.fr.slice(FRAME_START.length) : null
    if (frRest === null || /[{}]/.test(frRest) || !/^(\s.*)?\.$/su.test(frRest)) {
      report([i, 'fr'], `must start with ${FRAME_START}, end with a full stop and hold no other braces`)
    }
    const nlRest = template.nl.startsWith(FRAME_START) ? template.nl.slice(FRAME_START.length) : null
    if (
      nlRest === null ||
      nlRest.split(VERB_END).length !== 2 ||
      /[{}]/.test(nlRest.replace(VERB_END, '')) ||
      !/^\s.*\.$/su.test(nlRest)
    ) {
      report([i, 'nl'], `must start with ${FRAME_START}, hold ${VERB_END} once and no other braces, and end with a full stop`)
    }
    if (template.negation !== undefined && !NL_NEGATION[template.negation].test(template.nl)) {
      report([i, 'nl'], `the template is negated with ${template.negation}, so the Dutch says so too`)
    }
    if (template.negation === undefined && NL_ANY_NEGATION.test(template.nl)) {
      report([i, 'nl'], 'the Dutch is negated, so the template needs a negation')
    }
    if (template.tense === 'passe-recent' && template.negation !== undefined) {
      report([i, 'negation'], 'a sentence in the passé récent is not negated')
    }
    const complement = (frRest ?? '').replace(/\.$/, '').trim()
    if (template.negation !== undefined && INDEFINITE_START.test(complement)) {
      report([i, 'fr'], 'negation turns the article into de (pas de), which the engine does not derive')
    }

    const seenSubjects = new Set<string>()
    template.subjects.forEach((subject, j) => {
      const key = typeof subject === 'string' ? subject : subject.fr.toLowerCase()
      if (seenSubjects.has(key)) report([i, 'subjects', j], 'subjects must be unique')
      seenSubjects.add(key)
    })

    if (template.time !== undefined) {
      if (template.tense === 'passe-recent') report([i, 'time'], 'a sentence in the passé récent takes no time expression')
      if (new Set(template.time).size !== template.time.length) report([i, 'time'], 'time expressions must be unique')
      template.time.forEach((id, j) => {
        const word = vocab.get(id)
        if (word === undefined) report([i, 'time', j], `unknown vocab id "${id}"`)
        else if (word.pos !== 'other' || word.time === undefined) report([i, 'time', j], `"${id}" is not a time expression (an expression with time)`)
        else if (!word.time.includes(template.tense)) report([i, 'time', j], `"${id}" does not go with the ${template.tense}; it goes with ${word.time.join(', ')}`)
      })
    }

    if (new Set(template.verbs).size !== template.verbs.length) report([i, 'verbs'], 'verbs must be unique')
    template.verbs.forEach((id, j) => {
      const resolved = resolveTemplateVerb(id, content.verbs, vocab)
      if (typeof resolved === 'string') {
        report([i, 'verbs', j], resolved)
        return
      }
      const { verb, object } = resolved
      if (!verb.tenses.includes(template.tense)) {
        report([i, 'verbs', j], `verb "${verb.id}" is not practised in the ${template.tense}; verbs.json lists ${verb.tenses.join(', ')}`)
        return
      }
      if (template.tense === 'passe-compose' && verb.directObject !== undefined) {
        report([i, 'verbs', j], `the participle of "${verb.id}" does not agree in the passé composé, an exception the book does not teach`)
      }
      if (DIRECT_OBJECT_START.test(complement)) {
        if (object !== null) report([i, 'verbs', j], `activity "${id}" has its own object, so the frame cannot add a direct object`)
        else if (verb.pronominal || verb.auxiliary !== 'avoir') {
          report([i, 'verbs', j], `"${verb.id}" takes no direct object: the frame adds "${complement}"`)
        }
      }
      if (template.negation !== undefined && object !== null && INDEFINITE_START.test(object)) {
        report([i, 'verbs', j], `negation turns the article of "${object}" into de (pas de), which the engine does not derive`)
      }
      const problems = new Set<string>()
      for (const subject of template.subjects) {
        for (const variant of subjectVariants(subject, template.tense)) {
          try {
            conjugate(content.verbs, { verb, tense: template.tense, subject: variant.subject, negation: template.negation })
            ruleVariants(content.verbs, { verb, tense: template.tense, subject: variant.subject, negation: template.negation })
          } catch (error) {
            if (!(error instanceof Error)) throw error
            problems.add(error.message)
          }
        }
      }
      for (const problem of problems) report([i, 'verbs', j], `cannot conjugate "${verb.id}": ${problem}`)
    })
  })
}

const STEM_CHANGE_PATTERNS: Record<NonNullable<Verb['stemChange']>, { pattern: RegExp; hint: string }> = {
  acheter: { pattern: /e[^aeiouyéèêë]+er$/, hint: 'e + consonant + -er, like acheter or lever' },
  repeter: { pattern: /é[^aeiouyéèêë]+er$/, hint: 'é + consonant + -er, like répéter' },
  payer: { pattern: /yer$/, hint: '-yer, like payer' },
  appeler: { pattern: /e[lt]er$/, hint: '-eler or -eter, like appeler or jeter' },
}

function checkVerb(verb: Verb, report: Report): void {
  if (/^(se\s|s')/i.test(verb.infinitive)) {
    report(['infinitive'], 'write the infinitive without se/s\' and set pronominal: true')
  }
  if (verb.group !== 'irregular' && !verb.infinitive.endsWith(verb.group)) {
    report(['group'], `a regular -${verb.group} verb must end in -${verb.group}`)
  }
  if (verb.stemChange !== undefined) {
    const { pattern, hint } = STEM_CHANGE_PATTERNS[verb.stemChange]
    if (verb.group !== 'er') report(['stemChange'], 'only regular -er verbs have a stem change')
    else if (!pattern.test(verb.infinitive)) report(['stemChange'], `type ${verb.stemChange} needs an infinitive in ${hint}`)
  }
  if (verb.pronominal && verb.auxiliary !== 'etre') {
    report(['auxiliary'], 'pronominal verbs take être in the passé composé')
  }
  if (verb.present !== undefined && verb.group !== 'irregular') {
    report(['present'], 'only irregular verbs list their présent forms; regular forms are derived')
  }
  if (verb.group === 'irregular' && verb.tenses.includes('present') && verb.present === undefined) {
    report(['present'], 'an irregular verb practised in the présent needs its présent forms')
  }
  if (new Set(verb.tenses).size !== verb.tenses.length) report(['tenses'], 'tenses must be unique')
  if (verb.aspiratedH && !startsWithH(verb.infinitive)) {
    report(['aspiratedH'], 'only verbs starting with h can have an aspirated h')
  }
  if (verb.directObject !== undefined && !verb.pronominal) {
    report(['directObject'], 'only pronominal verbs have a direct object (se brosser les dents)')
  }
  if (verb.pronominal && verb.directObject === undefined && ALWAYS_INDIRECT_PRONOMINALS.has(verb.infinitive)) {
    report(
      ['infinitive'],
      `the pronominal verb "se ${verb.infinitive}" has an indirect reflexive pronoun, so its past participle never agrees; this is not supported yet`,
    )
  }
}

/**
 * Infinitives of pronominal verbs whose reflexive pronoun is always an indirect object (parler à, plaire à),
 * so the participle stays invariable (elles se sont parlé). The engine would make them agree.
 * Se rendre compte is not listed: it cannot be told apart from se rendre by infinitive, and it is covered by
 * `directObject: "compte"`.
 */
const ALWAYS_INDIRECT_PRONOMINALS: ReadonlySet<string> = new Set([
  'parler',
  'téléphoner',
  'plaire',
  'sourire',
  'mentir',
  'ressembler',
  'succéder',
  'nuire',
  'dire',
  'écrire',
  'demander',
])

/** One valid gender and number per pronoun, which the passé composé needs, mixed so each value is exercised. */
const CONJUGATION_SUBJECTS: readonly Subject[] = SUBJECT_PRONOUNS.map((pronoun): Subject => {
  switch (pronoun) {
    case 'je':
      return { pronoun, gender: 'm' }
    case 'tu':
      return { pronoun, gender: 'f' }
    case 'nous':
      return { pronoun, gender: 'f' }
    case 'vous':
      return { pronoun, gender: 'm', number: 'pl' }
    default:
      return { pronoun }
  }
})

/** Conjugates the verb in each of its tenses for every subject pronoun, plus the rule variants. */
function checkConjugation(verbs: readonly Verb[], verb: Verb, report: Report): void {
  const reported = new Set<string>()
  for (const tense of verb.tenses) {
    for (const subject of CONJUGATION_SUBJECTS) {
      try {
        conjugate(verbs, { verb, tense, subject })
        ruleVariants(verbs, { verb, tense, subject })
      } catch (error) {
        if (!(error instanceof Error)) throw error
        const message = `cannot conjugate in "${tense}": ${error.message}`
        if (!reported.has(message)) {
          reported.add(message)
          report([], message)
        }
      }
    }
  }
}

/** Verbs the conjugation engine needs as helpers, by verb id. */
const HELPERS: Record<'aller' | 'venir' | 'avoir' | 'etre', { infinitive: string; purpose: string }> = {
  aller: { infinitive: 'aller', purpose: 'the futur proche' },
  venir: { infinitive: 'venir', purpose: 'the passé récent' },
  avoir: { infinitive: 'avoir', purpose: 'the passé composé, which needs both avoir and être' },
  etre: { infinitive: 'être', purpose: 'the passé composé, which needs both avoir and être' },
}

function helpersFor(tense: Tense): (keyof typeof HELPERS)[] {
  if (tense === 'futur-proche') return ['aller']
  if (tense === 'passe-recent') return ['venir']
  // ruleVariants builds the wrong-auxiliary variant from the other helper, so both are needed.
  if (tense === 'passe-compose') return ['avoir', 'etre']
  return []
}

function checkHelperVerbs(verbs: readonly Verb[], report: Report): void {
  const needed = new Map<keyof typeof HELPERS, number>()
  verbs.forEach((verb, i) => {
    for (const tense of verb.tenses) {
      for (const helper of helpersFor(tense)) {
        if (!needed.has(helper)) needed.set(helper, i)
      }
    }
  })
  for (const [id, usedBy] of needed) {
    const { infinitive, purpose } = HELPERS[id]
    const index = verbs.findIndex((verb) => verb.id === id)
    if (index === -1) {
      report([], `verb "${id}" (${infinitive}) is required for ${purpose}, used by $[${usedBy}]`)
      continue
    }
    const helper = verbs[index]
    if (helper.infinitive !== infinitive) {
      report([index, 'infinitive'], `verb id "${id}" is reserved for ${infinitive}`)
    }
    if (helper.present === undefined) {
      report([index, 'present'], `needs its présent forms: it is the helper verb for ${purpose}`)
    }
  }
}

/**
 * Checks the words of every slot: each fits its place in the French frame (slotFitProblem), each slot lists more
 * words than there are other slots that share a word with it, so every slot can get a different word,
 * and every way to fill a question's slots leaves at least one of its answers that can repeat the question's words
 * (linkedWords).
 */
function checkSlotWords(
  content: ProefwerkContent,
  report: (i: number, segments: (string | number)[], message: string) => void,
): void {
  const vocab = new Map(content.vocab.map((item) => [item.id, item]))
  const phrases = new Map(content.phrases.map((phrase) => [phrase.id, phrase]))
  content.phrases.forEach((phrase, i) => {
    const slots = Object.entries(phrase.slots ?? {})
    for (const [name, slot] of slots) {
      // Every other slot that shares a word with this one may take one of its words first.
      const sharing = slots.filter(([other, { vocab }]) => other !== name && vocab.some((id) => slot.vocab.includes(id))).length
      if (new Set(slot.vocab).size < sharing + 1) {
        report(i, ['slots', name, 'vocab'], `needs at least ${sharing + 1} different words: it shares words with ${sharing} other slots, and each slot gets a different word`)
      }
      slot.vocab.forEach((id, j) => {
        const word = vocab.get(id)
        for (const text of [phrase.fr, ...(phrase.alternatives ?? [])]) {
          const problem = word === undefined ? null : slotFitProblem(text, name, word)
          const frame = text === phrase.fr ? 'the French frame' : `the alternative "${text}"`
          if (problem !== null) report(i, ['slots', name, 'vocab', j], `"${id}" does not fit ${frame}: ${problem}`)
        }
      })
    }
    if (phrase.answers === undefined || slots.length === 0) return
    const answers = phrase.answers.map((id) => phrases.get(id)).filter((answer) => answer !== undefined)
    for (const words of slotCombinations(slots, vocab)) {
      if (answers.some((answer) => linkedWords(words, answer) !== null)) continue
      const shown = [...words].map(([name, word]) => `${name} = ${word.id}`).join(', ')
      report(i, ['answers'], `no answer can repeat the words of the question when ${shown}`)
    }
  })
}

/** Every way to give each slot a different word of its list. */
function slotCombinations(
  slots: readonly (readonly [string, { vocab: readonly string[] }])[],
  vocab: ReadonlyMap<string, VocabItem>,
): Map<string, VocabItem>[] {
  let combinations: Map<string, VocabItem>[] = [new Map()]
  for (const [name, slot] of slots) {
    combinations = combinations.flatMap((words) =>
      slot.vocab.flatMap((id) => {
        const word = vocab.get(id)
        if (word === undefined || [...words.values()].includes(word)) return []
        return [new Map([...words, [name, word]])]
      }),
    )
  }
  return combinations
}

function startsWithH(word: string): boolean {
  return /^h/i.test(word)
}

/** Slot names used as `{name}` in a phrase, or undefined when braces are malformed. */
function placeholders(text: string): Set<string> | undefined {
  const names = new Set<string>()
  const rest = text.replace(/\{([a-z][a-zA-Z0-9]*)\}/g, (_, name: string) => {
    names.add(name)
    return ''
  })
  return /[{}]/.test(rest) ? undefined : names
}
