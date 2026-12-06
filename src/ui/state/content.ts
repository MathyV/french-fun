// Loaded proefwerken with their prepared exercises and progress, cached for the session so going back and forth neither
// reloads nor re-prepares a proefwerk. A failure rejects the promise, so the caller shows ErrorScreen.
import { loadProefwerk } from '../../core/content/loader.ts'
import type { ProefwerkContent, ProefwerkEntry } from '../../core/content/schema.ts'
import { prepareExercise } from '../../core/generators/registry.ts'
import type { PreparedExercise } from '../../core/generators/types.ts'
import { progress } from './progress.svelte.ts'

export interface LoadedProefwerk {
  /** `<schoolyear>/<id>`, the key of the proefwerk's progress. */
  pwKey: string
  content: ProefwerkContent
  /** The exercises of exercises.json, in their order. */
  exercises: readonly PreparedExercise[]
}

export function proefwerkKey(entry: Pick<ProefwerkEntry, 'schoolyear' | 'id'>): string {
  return `${entry.schoolyear}/${entry.id}`
}

const cache = new Map<string, Promise<LoadedProefwerk>>()

/**
 * Loads, validates and prepares one proefwerk once per session. `prepareExercise` throws only on content that
 * validation rejects, so a throw here is a bug that ErrorScreen reports.
 */
export function loadPrepared(entry: ProefwerkEntry): Promise<LoadedProefwerk> {
  const pwKey = proefwerkKey(entry)
  let loaded = cache.get(pwKey)
  if (loaded === undefined) {
    loaded = loadProefwerk(entry).then((content) => {
      const exercises = content.exercises.map((exercise) => prepareExercise(content, exercise))
      // Its progress loads here, outside rendering, so a storage notice it raises can update the UI state.
      progress.open(pwKey)
      return { pwKey, content, exercises }
    })
    cache.set(pwKey, loaded)
  }
  return loaded
}
