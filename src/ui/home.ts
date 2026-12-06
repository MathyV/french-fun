// What the proefwerk home shows: progress per topic and the exercise tiles for the selected topic. Pure functions
// over the prepared exercises and the stored item progress, so they can be tested without a browser.
import type { Exercise, Topic } from '../core/content/schema.ts'
import { MIN_SEEDS } from '../core/generators/registry.ts'
import type { PreparedExercise } from '../core/generators/types.ts'
import { progressOf, type BadgeView, type DailyStatus, type Day, type LearningState, type Progress } from '../core/progress/index.ts'

/** The parts of a prepared exercise the home needs. */
export type HomeExercise = Pick<PreparedExercise, 'exercise' | 'seeds'>
type Items = Pick<LearningState, 'items'>

/** The icon of a topic without its own icon in meta.json. */
export const DEFAULT_TOPIC_ICON = '📌'

export interface TopicBox {
  topic: Topic
  /** The topic's icon, or DEFAULT_TOPIC_ICON. */
  icon: string
  /** Over the seeds of every exercise with this topic; a seed shared by two exercises counts once. */
  progress: Progress
}

export interface Tile {
  exercise: Exercise
  /** Over the exercise's seeds of the selected topic, or all its seeds when no topic is selected. */
  progress: Progress
}

/**
 * One box per topic of the proefwerk that has exercise seeds, in the order of meta.json. A topic without seeds has
 * nothing to practise, so it gets no box.
 */
export function topicBoxes(topics: readonly Topic[], exercises: readonly HomeExercise[], progress: Items): TopicBox[] {
  const seeds = exercises.flatMap((prepared) => prepared.seeds)
  return topics
    .map((topic) => ({ topic, icon: topic.icon ?? DEFAULT_TOPIC_ICON, progress: progressOf(seeds, progress, topic.id) }))
    .filter((box) => box.progress.total > 0)
}

/** Progress over every seed of the proefwerk, for the bar of all topics. */
export function overallProgress(exercises: readonly HomeExercise[], progress: Items): Progress {
  return progressOf(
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
    progress: progressOf(prepared.seeds, progress, topicId ?? undefined),
  }))
}

/**
 * The progress as a whole percentage. It is rounded down, so 100% means every item is in the last box, but any
 * progress shows at least 1%, so the first correct answer is visible.
 */
export function percentText(progress: Progress): string {
  const percent = Math.floor(progress.share * 100)
  return `${progress.share > 0 && percent === 0 ? 1 : percent}%`
}

/** The screen-reader text of today's goal ring. */
export function dailyGoalText(status: DailyStatus): string {
  return `${status.reached ? 'Dagdoel gehaald' : 'Dagdoel'}: ${status.xp} van ${status.goal} XP`
}

/** The screen-reader text of the streak. */
export function streakText(streak: number): string {
  if (streak === 0) return 'Nog geen reeks'
  return `Reeks: ${streak} ${streak === 1 ? 'dag' : 'dagen'} op rij`
}

/** The line under the topic boxes that names the selection; without a topic it names the whole proefwerk. */
export function selectionText(boxes: readonly TopicBox[], selected: string | null, proefwerkTitle: string): string {
  const box = boxes.find((candidate) => candidate.topic.id === selected)
  return `Gekozen: ${box === undefined ? proefwerkTitle : box.topic.label}`
}

const MONTHS = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
] as const

/** A calendar day in Dutch, e.g. 5 oktober 2026. */
export function dayText(day: Day): string {
  const [year, month, date] = day.split('-').map(Number)
  return `${date} ${MONTHS[month - 1]} ${year}`
}

/** The accessible name of a badge square: its name and whether it is earned. */
export function badgeLabel(badge: BadgeView): string {
  return `${badge.name}: ${badge.earnedOn === null ? 'nog niet behaald' : 'behaald'}`
}

/** The line under the badge squares for the tapped badge: what it is for and when it was earned. */
export function badgeText(badge: BadgeView): string {
  const state = badge.earnedOn === null ? 'Nog niet behaald.' : `Behaald op ${dayText(badge.earnedOn)}.`
  return `${badge.name}: ${badge.description} ${state}`
}
