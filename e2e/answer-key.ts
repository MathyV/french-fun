// The correct answers of an exercise, built in Node from the content on disk with the app's own generators, so a
// test can answer a question it reads on the screen without any hook in the app.
import { readFile, readdir } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { plainText } from '../src/core/content/mixed-text.ts'
import { validateContentTree } from '../src/core/content/validate.ts'
import { mulberry32, prepareExercise } from '../src/core/generators/index.ts'
import type { Prompt } from '../src/core/generators/index.ts'
import { promptText } from '../src/ui/interactions/prompt-text.ts'

const CONTENT_ROOT = fileURLToPath(new URL('../content/', import.meta.url))

/** An item a shown prompt can belong to: its answer and, when they do not depend on the round, its options. */
export interface Candidate {
  expected: string
  options: readonly string[] | null
}

export interface AnswerKey {
  /**
   * The items a translate or question prompt can belong to, by `promptId` of what the screen shows. A prompt whose
   * slots are filled at random is known with the words drawn for the key only.
   */
  answers: ReadonlyMap<string, readonly Candidate[]>
  /** The right sides of match pairs by their left side. */
  pairs: ReadonlyMap<string, string>
  /** The label of the group a sort card belongs in, by the card's text. */
  groups: ReadonlyMap<string, string>
  /** Every item of the exercise's pool. */
  items: readonly { key: string; expected: string; interactions: readonly string[]; answerPrefix?: string }[]
}

/**
 * Identifies a prompt by its visible text: the shown text and, for a translation, its form cue (`mannelijk`), or
 * null. Several items can share it; `resolveAnswer` tells them apart by the options shown.
 */
export function promptId(text: string, cue: string | null): string {
  return cue === null ? text : `${text} (${cue})`
}

/**
 * The prompt id of a translate, question or reading prompt (its question); null for the other kinds, which the key
 * does not answer.
 */
function idOf(prompt: Prompt): string | null {
  const shown = promptText(prompt)
  if (shown.kind === 'translate') return promptId(shown.text, shown.cue)
  // The screen shows a Dutch question without its French markup.
  if (shown.kind === 'question') return promptId(plainText(shown.text), null)
  if (shown.kind === 'reading') return promptId(plainText(shown.question), null)
  return null
}

/** Builds the key of one exercise of a proefwerk; throws when either does not exist. */
export async function answerKey(proefwerkId: string, exerciseId: string): Promise<AnswerKey> {
  const { proefwerken } = validateContentTree(await readContentTree())
  const content = proefwerken.find((candidate) => candidate.entry.id === proefwerkId)
  if (content === undefined) throw new Error(`no proefwerk "${proefwerkId}" in content/`)
  const exercise = content.exercises.find((candidate) => candidate.id === exerciseId)
  if (exercise === undefined) throw new Error(`no exercise "${exerciseId}" in ${proefwerkId}`)
  const prepared = prepareExercise(content, exercise)

  const answers = new Map<string, Candidate[]>()
  const pairs = new Map<string, string | null>()
  const groups = new Map<string, string | null>()
  const add = (map: Map<string, string | null>, id: string, value: string) => {
    map.set(id, map.has(id) && map.get(id) !== value ? null : value)
  }
  // The prompt, answer and pair of an item do not depend on the rng; only the order of options does.
  const rng = mulberry32(1)
  const items: AnswerKey['items'][number][] = []
  for (const seed of prepared.seeds) {
    const item = prepared.build(seed.key, rng)
    items.push({
      key: item.key,
      expected: item.check.expected,
      interactions: item.interactions,
      ...(item.answerPrefix === undefined ? {} : { answerPrefix: item.answerPrefix }),
    })
    const id = idOf(item.prompt)
    const candidate = { expected: item.check.expected, options: item.fixedOptions ?? null }
    if (id !== null) answers.set(id, [...(answers.get(id) ?? []), candidate])
    if (item.pair !== undefined) add(pairs, item.pair.left, item.pair.right)
    const sort = item.sort
    if (sort !== undefined) add(groups, sort.card, plainText(sort.groups.find((group) => group.id === sort.group)?.label ?? ''))
  }
  return { answers, pairs: unambiguous(pairs), groups: unambiguous(groups), items }
}

/** One key over several exercises, for a round that mixes them (a rule round): prompts shared by both keep both items. */
export function mergeKeys(keys: readonly AnswerKey[]): AnswerKey {
  const answers = new Map<string, Candidate[]>()
  const pairs = new Map<string, string>()
  const groups = new Map<string, string>()
  for (const key of keys) {
    for (const [id, candidates] of key.answers) answers.set(id, [...(answers.get(id) ?? []), ...candidates])
    for (const [left, right] of key.pairs) pairs.set(left, right)
    for (const [card, group] of key.groups) groups.set(card, group)
  }
  return { answers, pairs, groups, items: keys.flatMap((key) => key.items) }
}

const fold = (text: string) => text.trim().toLocaleLowerCase('fr')

/**
 * The answer to the prompt `id`, with `shown` the texts of the options on screen, or null for a typed step.
 * Candidates that share the prompt are narrowed to those whose fixed options are the ones shown, or whose answer
 * is among them; throws when no single answer is left.
 */
export function resolveAnswer(key: AnswerKey, id: string, shown: readonly string[] | null): string {
  const all = key.answers.get(id)
  if (all === undefined) throw new Error(`the answer key has no item with the prompt "${id}"`)
  let candidates = all
  if (shown !== null) {
    // Options can differ in a capital only ("une Brésilienne", "une brésilienne"), so they are compared as lists.
    const sorted = (texts: readonly string[]) => texts.map(fold).sort().join('\n')
    const shownFolded = new Set(shown.map(fold))
    const fits = (candidate: Candidate) =>
      candidate.options === null ? shownFolded.has(fold(candidate.expected)) : sorted(candidate.options) === sorted(shown)
    candidates = all.filter(fits)
  }
  const expected = new Set(candidates.map((candidate) => candidate.expected))
  if (expected.size !== 1) {
    const options = shown === null ? 'a typed step' : `options ${shown.join(', ')}`
    throw new Error(`the answer key has ${expected.size} answers for "${id}" with ${options}`)
  }
  return [...expected][0]!
}

function unambiguous(map: ReadonlyMap<string, string | null>): Map<string, string> {
  const result = new Map<string, string>()
  for (const [id, value] of map) if (value !== null) result.set(id, value)
  return result
}

/** A question of phrases.json and its answers, in French as written (slots unfilled); throws when it does not exist. */
export async function replyAnswers(proefwerkId: string, questionId: string): Promise<{ question: string; answers: string[] }> {
  const { proefwerken } = validateContentTree(await readContentTree())
  const phrases = proefwerken.find((candidate) => candidate.entry.id === proefwerkId)?.phrases ?? []
  const question = phrases.find((phrase) => phrase.id === questionId)
  if (question?.answers === undefined) throw new Error(`no question "${questionId}" with answers in ${proefwerkId}`)
  const answers = question.answers.map((id) => phrases.find((phrase) => phrase.id === id)?.fr ?? '')
  return { question: question.fr, answers }
}

async function readContentTree(): Promise<Map<string, string>> {
  const entries = await readdir(CONTENT_ROOT, { recursive: true, withFileTypes: true })
  const files = new Map<string, string>()
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    files.set(relative(CONTENT_ROOT, path).split(sep).join('/'), await readFile(path, 'utf8'))
  }
  return files
}
