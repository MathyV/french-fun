// The shipped content, loaded the way the build does, for the tests that run over every registered proefwerk.
import { validateContentTree } from '../../src/core/content/validate.ts'
import type { ProefwerkContent } from '../../src/core/content/schema.ts'
import { GENERATOR_MODULES } from '../../src/core/generators/index.ts'

const PREFIX = '../../content/'
const files = new Map(
  Object.entries(import.meta.glob<string>('../../content/**/*.json', { query: '?raw', import: 'default', eager: true })).map(
    ([path, text]) => [path.slice(PREFIX.length), text],
  ),
)

/** Every proefwerk of content/index.json, hidden ones included. Throws a ContentError on any problem. */
export const ALL_PROEFWERKEN: readonly ProefwerkContent[] = validateContentTree(files, { generators: GENERATOR_MODULES }).proefwerken

/** The key a proefwerk has in progress and in test names, e.g. `2026-2027/proefwerk-1`. */
export function proefwerkKey(content: ProefwerkContent): string {
  return `${content.entry.schoolyear}/${content.entry.id}`
}
