// The correct answers of an exercise, built in Node from the content on disk with the app's own generators, so a
// test can answer a question it reads on the screen without any hook in the app.
import { readFile, readdir } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateContentTree } from '../src/core/content/validate.ts'
import { mulberry32, prepareExercise } from '../src/core/generators/index.ts'
import type { Prompt } from '../src/core/generators/index.ts'
import { promptText } from '../src/ui/interactions/prompt-text.ts'

const CONTENT_ROOT = fileURLToPath(new URL('../content/', import.meta.url))

export interface AnswerKey {
  /** The expected answer of a translate or question prompt, by `promptId` of what the screen shows. */
  answers: ReadonlyMap<string, string>
  /** The right sides of match pairs by their left side. */
  pairs: ReadonlyMap<string, string>
  /** Every item of the exercise's pool. */
  items: readonly { key: string; expected: string; interactions: readonly string[] }[]
}

/**
 * Identifies a prompt by its visible text: the shown text and, for a translation, its form cue (`mannelijk`), or
 * null. The same text with different answers is ambiguous and left out of the key.
 */
export function promptId(text: string, cue: string | null): string {
  return cue === null ? text : `${text} (${cue})`
}

function idOf(prompt: Prompt): string {
  const shown = promptText(prompt)
  if (shown.kind === 'translate') return promptId(shown.text, shown.cue)
  if (shown.kind === 'question') return promptId(shown.text, null)
  throw new Error(`the answer key supports translate and question prompts, not ${shown.kind}`)
}

/** Builds the key of one exercise of a proefwerk; throws when either does not exist. */
export async function answerKey(proefwerkId: string, exerciseId: string): Promise<AnswerKey> {
  const { proefwerken } = validateContentTree(await readContentTree())
  const content = proefwerken.find((candidate) => candidate.entry.id === proefwerkId)
  if (content === undefined) throw new Error(`no proefwerk "${proefwerkId}" in content/`)
  const exercise = content.exercises.find((candidate) => candidate.id === exerciseId)
  if (exercise === undefined) throw new Error(`no exercise "${exerciseId}" in ${proefwerkId}`)
  const prepared = prepareExercise(content, exercise)

  const answers = new Map<string, string | null>()
  const pairs = new Map<string, string | null>()
  const add = (map: Map<string, string | null>, id: string, value: string) => {
    map.set(id, map.has(id) && map.get(id) !== value ? null : value)
  }
  // The prompt, answer and pair of an item do not depend on the rng; only the order of options does.
  const rng = mulberry32(1)
  const items: AnswerKey['items'][number][] = []
  for (const seed of prepared.seeds) {
    const item = prepared.build(seed.key, rng)
    items.push({ key: item.key, expected: item.check.expected, interactions: item.interactions })
    add(answers, idOf(item.prompt), item.check.expected)
    if (item.pair !== undefined) add(pairs, item.pair.left, item.pair.right)
  }
  return { answers: unambiguous(answers), pairs: unambiguous(pairs), items }
}

function unambiguous(map: ReadonlyMap<string, string | null>): Map<string, string> {
  const result = new Map<string, string>()
  for (const [id, value] of map) if (value !== null) result.set(id, value)
  return result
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
