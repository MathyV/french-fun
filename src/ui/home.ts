// What the proefwerk home shows: progress per topic and the exercise tiles for the selected topic. Pure functions
// over the prepared exercises and the stored item progress, so they can be tested without a browser.
import type { Exercise, Rule, Topic } from '../core/content/schema.ts'
import { MIN_SEEDS } from '../core/generators/registry.ts'
import type { PreparedExercise } from '../core/generators/types.ts'
import {
  badgeStats,
  badgeViews,
  progressOf,
  rankMistakes,
  type BadgeView,
  type GlobalProgress,
  type ProefwerkProgress,
  type DailyStatus,
  type Day,
  type LearningState,
  type Progress,
  type QuestView,
} from '../core/progress/index.ts'

/** The parts of a prepared exercise the home needs. */
export type HomeExercise = Pick<PreparedExercise, 'exercise' | 'seeds'>
type Items = Pick<LearningState, 'items'>

/** The icon of a topic without its own icon in meta.json. */
export const DEFAULT_TOPIC_ICON = '📌'

export interface TopicBox {
  topic: Topic
  /** The topic's icon, or DEFAULT_TOPIC_ICON. */
  icon: string
  /** Over the seeds of this topic of every exercise shown as a tile for it; a seed shared by two exercises counts once. */
  progress: Progress
}

export interface Tile {
  exercise: Exercise
  /** Over the exercise's seeds of the selected topic, or all its seeds when no topic is selected. */
  progress: Progress
}

/**
 * One box per topic of the proefwerk that has exercise seeds, in the order of meta.json. A box counts the seeds of
 * the tiles its topic shows, so a proefwerk-wide exercise with too few items of the topic does not count there. A
 * topic without such seeds has nothing to practise, so it gets no box.
 */
export function topicBoxes(topics: readonly Topic[], exercises: readonly HomeExercise[], progress: Items): TopicBox[] {
  return topics
    .map((topic) => {
      const seeds = shownFor(exercises, topic.id).flatMap((prepared) => prepared.seeds)
      return { topic, icon: topic.icon ?? DEFAULT_TOPIC_ICON, progress: progressOf(seeds, progress, topic.id) }
    })
    .filter((box) => box.progress.total > 0)
}

/** The exercises with at least MIN_SEEDS seeds of the topic, since a round of fewer would repeat items right away. */
function shownFor(exercises: readonly HomeExercise[], topicId: string): readonly HomeExercise[] {
  return exercises.filter((prepared) => prepared.seeds.filter((seed) => seed.topic === topicId).length >= MIN_SEEDS)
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
  const shown = topicId === null ? exercises : shownFor(exercises, topicId)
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

/** The badges of the home of proefwerk `pwKey`, with the progress of its exercises and topics. */
export function homeBadges(
  global: GlobalProgress,
  progress: ProefwerkProgress,
  exercises: readonly HomeExercise[],
  pwKey: string,
): BadgeView[] {
  const stats = badgeStats(
    global,
    progress,
    exercises.map((prepared) => prepared.exercise.id),
    exercises.flatMap((prepared) => prepared.seeds),
  )
  return badgeViews(global.badges.earned, stats, pwKey)
}

const capitalise = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** The progress a badge square shows toward the next level ("37/50"), null without a next level. */
export function badgeProgress(badge: BadgeView): string | null {
  return badge.next === null ? null : `${badge.next.value}/${badge.next.target}`
}

/** The accessible name of a badge square: its name, the level reached and the progress toward the next. */
export function badgeLabel(badge: BadgeView): string {
  if (badge.levelCount === 1) return `${badge.name}: ${badge.earnedOn === null ? 'nog niet behaald' : 'behaald'}`
  const level = badge.levelName ?? 'nog niet behaald'
  const next = badge.next === null ? 'hoogste niveau' : `${badge.next.value} van ${badge.next.target} voor ${badge.next.name}`
  return `${badge.name}: ${level}, ${next}`
}

/** The line under the badge squares for the tapped badge: what it is for, the level reached and when, and the next. */
export function badgeText(badge: BadgeView): string {
  const reached =
    badge.earnedOn === null
      ? 'Nog niet behaald.'
      : `${badge.levelName === null ? 'Behaald' : `${capitalise(badge.levelName)} behaald`} op ${dayText(badge.earnedOn)}${badge.levelCount > 1 && badge.next === null ? ', het hoogste niveau' : ''}.`
  const next = badge.next === null ? '' : ` ${capitalise(badge.next.name)}: ${badge.next.goal} (nu ${badge.next.value}).`
  return `${badge.name}: ${badge.description} ${reached}${next}`
}

/** One row of "Mijn fouten". */
export interface MistakeRow {
  rule: Rule
  /** Diagnosed mistakes against the rule, ever. */
  wrong: number
  /** Distinct items over all exercises that practise the rule: "Oefen dit" is offered when there is one. */
  items: number
}

/**
 * The rows of "Mijn fouten": the rules with a card that the student struggles with most (rankMistakes), each with
 * the number of items that practise it. Empty when there is nothing to show, and the section is then hidden.
 */
export function mistakeRows(
  rules: readonly Rule[],
  exercises: readonly HomeExercise[],
  progress: Pick<LearningState, 'rules'>,
  today: Day,
): MistakeRow[] {
  const byId = new Map(rules.map((rule) => [rule.id, rule]))
  return rankMistakes(progress.rules, [...byId.keys()], today).map((mistake) => {
    const keys = new Set<string>()
    for (const prepared of exercises) {
      for (const seed of prepared.seeds) if (seed.rules.includes(mistake.ruleId)) keys.add(seed.key)
    }
    const rule = byId.get(mistake.ruleId)
    if (rule === undefined) throw new Error(`rule "${mistake.ruleId}" has no card`)
    return { rule, wrong: mistake.wrong, items: keys.size }
  })
}

/** The indicator of a "Mijn fouten" row, as shown and as read by a screen reader. */
export function mistakeText(wrong: number): { shown: string; label: string } {
  return { shown: `${wrong}× fout`, label: `${wrong} keer fout` }
}

/** The progress of today's quest as shown: "2/3", or that it is done with its reward. */
export function questProgressText(quest: QuestView): string {
  return quest.done ? `Gehaald! +${quest.reward} XP` : `${quest.count}/${quest.goal}`
}

/** The progress of today's quest in the parts that stay on one line each: a check mark with "Gehaald!" and the reward, or "2/3". */
export function questCountParts(quest: QuestView): string[] {
  return quest.done ? ['✓ Gehaald!', `+${quest.reward} XP`] : [questProgressText(quest)]
}

/** The screen-reader text of today's quest. */
export function questLabel(quest: QuestView): string {
  const state = quest.done ? `gehaald, +${quest.reward} XP verdiend` : `${quest.count} van ${quest.goal}, beloning ${quest.reward} XP`
  return `Dagopdracht: ${quest.text}. ${state[0].toUpperCase()}${state.slice(1)}.`
}
