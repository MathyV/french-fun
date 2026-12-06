// What the proefwerk home shows: mastery per topic and the exercise tiles for the selected topic. Pure functions
// over the prepared exercises and the stored item progress, so they can be tested without a browser.
import type { Exercise, Topic } from '../core/content/schema.ts'
import { MIN_SEEDS } from '../core/generators/registry.ts'
import type { PreparedExercise } from '../core/generators/types.ts'
import { masteryOf, type LearningState, type Mastery } from '../core/progress/index.ts'

/** The parts of a prepared exercise the home needs. */
export type HomeExercise = Pick<PreparedExercise, 'exercise' | 'seeds'>
type Items = Pick<LearningState, 'items'>

export interface TopicRow {
  topic: Topic
  /** Over the seeds of every exercise with this topic; a seed shared by two exercises counts once. */
  mastery: Mastery
}

export interface Tile {
  exercise: Exercise
  /** Over the exercise's seeds of the selected topic, or all its seeds when no topic is selected. */
  mastery: Mastery
}

/** One row per topic of the proefwerk, in the order of meta.json. */
export function topicRows(topics: readonly Topic[], exercises: readonly HomeExercise[], progress: Items): TopicRow[] {
  const seeds = exercises.flatMap((prepared) => prepared.seeds)
  return topics.map((topic) => ({ topic, mastery: masteryOf(seeds, progress, topic.id) }))
}

/** Mastery over every seed of the proefwerk, for "Alle onderwerpen". */
export function overallMastery(exercises: readonly HomeExercise[], progress: Items): Mastery {
  return masteryOf(
    exercises.flatMap((prepared) => prepared.seeds),
    progress,
  )
}

/**
 * The tiles to show for `topicId` (null: all topics). With a topic, an exercise with fewer than MIN_SEEDS seeds of
 * that topic is left out, since a round of it would repeat items right away.
 */
export function tiles(exercises: readonly HomeExercise[], topicId: string | null, progress: Items): Tile[] {
  const shown =
    topicId === null
      ? exercises
      : exercises.filter((prepared) => prepared.seeds.filter((seed) => seed.topic === topicId).length >= MIN_SEEDS)
  return shown.map((prepared) => ({
    exercise: prepared.exercise,
    mastery: masteryOf(prepared.seeds, progress, topicId ?? undefined),
  }))
}

/** The mastery as words, so the bar never relies on colour or length alone. */
export function masteryText(mastery: Mastery): string {
  if (mastery.total === 0) return 'Nog geen oefeningen'
  return `${mastery.mastered} van ${mastery.total} onder de knie`
}
