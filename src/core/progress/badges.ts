// Badges: achievements over all proefwerken, earned once and kept. The definitions, the counters they need and
// their evaluation at the end of a round are pure. See docs/PROGRESS.md, "Badges".
import { OUTCOME_POLICY } from '../checker/policy.ts'
import type { OutcomeKind } from '../checker/policy.ts'
import type { Seed } from '../generators/types.ts'
import type { Day } from './day.ts'
import { progressOf } from './leitner.ts'
import type { ExerciseInfo, RoundKind } from './quest.ts'
import type { BadgeProgress, GlobalProgress, ProefwerkProgress } from './schema.ts'

/** Finished rounds that earn "5 rondes per uur", and the time they must fit in. */
export const ROUNDS_IN_HOUR = 5
export const HOUR_MS = 60 * 60 * 1000

/** Progress every topic of a proefwerk needs for its mastery badge: the share its ring on the home shows. */
export const MASTERY_BADGE_SHARE = 0.25

/** What the badge conditions look at when a round ends. */
export interface BadgeStats {
  /** The highest total XP ever reached; buying tips lowers the total but not this. */
  bestXp: number
  /** The longest daily streak ever (days on which the daily goal was reached). */
  bestDailyStreak: number
  /** The longest run of correct answers in a row ever. */
  bestRun: number
  /** Mistakes answered correctly when the item came back later in the round. */
  corrected: number
  /** End times (ms since the epoch) of the last ROUNDS_IN_HOUR finished rounds, oldest first. */
  roundEnds: readonly number[]
  /** The round that just ended: every item right at the first answer. */
  perfectRound: boolean
  /** The proefwerk of that round. */
  proefwerk: {
    /** Every exercise of the proefwerk has at least one finished round. */
    allExercisesPlayed: boolean
    /** The lowest progress share over the proefwerk's topics, 0 without topics. */
    lowestTopicShare: number
  }
}

export interface BadgeDefinition {
  /** Kebab-case; the stored id of a proefwerk badge adds the proefwerk key (badgeKey). */
  id: string
  icon: string
  /** Dutch, one to four words. */
  name: string
  /** One Dutch sentence, shown when the badge is tapped. */
  description: string
  /** `proefwerk`: earned separately in every proefwerk. */
  scope: 'global' | 'proefwerk'
  earned(stats: BadgeStats): boolean
}

/** Every badge, in the order the home shows them. */
export const BADGES: readonly BadgeDefinition[] = [
  {
    id: 'eerste-ronde',
    icon: '🎉',
    name: 'Eerste ronde',
    description: 'Je hebt je eerste ronde helemaal uitgespeeld.',
    scope: 'global',
    earned: (stats) => stats.roundEnds.length > 0,
  },
  {
    id: 'foutloze-ronde',
    icon: '⭐',
    name: 'Foutloze ronde',
    description: 'Een hele ronde met elk antwoord in één keer juist.',
    scope: 'global',
    earned: (stats) => stats.perfectRound,
  },
  {
    id: 'tien-op-rij',
    icon: '🎯',
    name: '10 juist op rij',
    description: 'Tien antwoorden na elkaar juist.',
    scope: 'global',
    earned: (stats) => stats.bestRun >= 10,
  },
  {
    id: 'vijfentwintig-op-rij',
    icon: '🚀',
    name: '25 juist op rij',
    description: 'Vijfentwintig antwoorden na elkaar juist, ook over rondes heen.',
    scope: 'global',
    earned: (stats) => stats.bestRun >= 25,
  },
  {
    id: 'vijf-per-uur',
    icon: '⏱️',
    name: '5 rondes per uur',
    description: 'Vijf rondes uitgespeeld binnen één uur.',
    scope: 'global',
    earned: (stats) => roundsWithinHour(stats.roundEnds),
  },
  {
    id: 'alles-geprobeerd',
    icon: '🧭',
    name: 'Alles geprobeerd',
    description: 'Van elke oefening van een proefwerk minstens één ronde uitgespeeld.',
    scope: 'global',
    earned: (stats) => stats.proefwerk.allExercisesPlayed,
  },
  {
    id: 'zeven-dagen',
    icon: '📅',
    name: '7 dagen op rij',
    description: 'Zeven dagen na elkaar je dagdoel gehaald.',
    scope: 'global',
    earned: (stats) => stats.bestDailyStreak >= 7,
  },
  {
    id: 'foutenjager',
    icon: '🔍',
    name: 'Foutenjager',
    description: 'Twintig fouten later in de ronde alsnog juist beantwoord.',
    scope: 'global',
    earned: (stats) => stats.corrected >= 20,
  },
  {
    id: 'xp-100',
    icon: '🥉',
    name: '100 XP',
    description: 'In totaal 100 XP verdiend.',
    scope: 'global',
    earned: (stats) => stats.bestXp >= 100,
  },
  {
    id: 'xp-500',
    icon: '🥈',
    name: '500 XP',
    description: 'In totaal 500 XP verdiend.',
    scope: 'global',
    earned: (stats) => stats.bestXp >= 500,
  },
  {
    id: 'xp-1000',
    icon: '🥇',
    name: '1000 XP',
    description: 'In totaal 1000 XP verdiend.',
    scope: 'global',
    earned: (stats) => stats.bestXp >= 1000,
  },
  {
    id: 'proefwerk-pro',
    icon: '🎓',
    name: 'Proefwerk-pro',
    description: `Elk onderwerp van dit proefwerk staat op minstens ${MASTERY_BADGE_SHARE * 100}%.`,
    scope: 'proefwerk',
    earned: (stats) => stats.proefwerk.lowestTopicShare >= MASTERY_BADGE_SHARE,
  },
]

/** The stored id of a badge: its id, followed by `:<pwKey>` for a proefwerk badge. */
export function badgeKey(badge: BadgeDefinition, pwKey: string): string {
  return badge.scope === 'proefwerk' ? `${badge.id}:${pwKey}` : badge.id
}

/** True when the last ROUNDS_IN_HOUR round ends lie within one hour. */
export function roundsWithinHour(roundEnds: readonly number[]): boolean {
  if (roundEnds.length < ROUNDS_IN_HOUR) return false
  const recent = roundEnds.slice(-ROUNDS_IN_HOUR)
  const span = recent[recent.length - 1] - recent[0]
  return span >= 0 && span <= HOUR_MS
}

/** The counters after one recorded answer: the run of correct answers and the corrected mistakes. */
export function badgeAnswer(state: BadgeProgress, outcome: OutcomeKind, repeat: boolean): BadgeProgress {
  const correct = !OUTCOME_POLICY[outcome].countsAsMistake
  const current = correct ? state.run.current + 1 : 0
  return {
    ...state,
    run: { current, best: Math.max(state.run.best, current) },
    corrected: state.corrected + (correct && repeat ? 1 : 0),
  }
}

/** What the round screen tells the store about a finished round. */
export interface RoundEnd {
  /** Every item of the round was right at its first answer. */
  perfect: boolean
  /** What the round practised, for the daily quest. */
  kind: RoundKind
  /** Every exercise of the proefwerk. */
  exercises: readonly ExerciseInfo[]
  /** The rules "Mijn fouten" can offer "Oefen dit" for, for choosing today's quest (QuestCatalogue). */
  ruleIds: readonly string[]
  /** The seeds of every exercise of the proefwerk, for the topic progress. */
  seeds: readonly Seed[]
}

/** The lowest progress share over the topics of `seeds`, 0 when there are none. */
export function lowestTopicShare(seeds: readonly Seed[], progress: Pick<ProefwerkProgress, 'items'>): number {
  const topics = new Set(seeds.map((seed) => seed.topic))
  if (topics.size === 0) return 0
  return Math.min(...[...topics].map((topic) => progressOf(seeds, progress, topic).share))
}

/**
 * The global progress after a round of the proefwerk `pwKey` ended at `now`: the end time is kept and every badge
 * whose condition holds and that is not earned yet is earned on `today`. `proefwerk` already counts the round's play.
 */
export function badgeRoundEnd(
  global: GlobalProgress,
  pwKey: string,
  proefwerk: ProefwerkProgress,
  end: RoundEnd,
  now: Date,
  today: Day,
): BadgeProgress {
  const state = global.badges
  const roundEnds = [...state.roundEnds, now.getTime()].slice(-ROUNDS_IN_HOUR)
  const stats: BadgeStats = {
    bestXp: global.bestXp,
    bestDailyStreak: global.streak.best,
    bestRun: state.run.best,
    corrected: state.corrected,
    roundEnds,
    perfectRound: end.perfect,
    proefwerk: {
      allExercisesPlayed:
        end.exercises.length > 0 && end.exercises.every(({ id }) => (proefwerk.exercises[id]?.plays ?? 0) > 0),
      lowestTopicShare: lowestTopicShare(end.seeds, proefwerk),
    },
  }
  const earned = { ...state.earned }
  for (const badge of BADGES) {
    const key = badgeKey(badge, pwKey)
    if (earned[key] === undefined && badge.earned(stats)) earned[key] = today
  }
  return { ...state, roundEnds, earned }
}

/** A badge as the UI shows it. */
export interface BadgeView {
  key: string
  icon: string
  name: string
  description: string
  /** The day it was earned, null while locked. */
  earnedOn: Day | null
}

/** Every badge shown on the home of proefwerk `pwKey`: the global ones and that proefwerk's own. */
export function badgeViews(earned: Readonly<Record<string, Day>>, pwKey: string): BadgeView[] {
  return BADGES.map((badge) => {
    const key = badgeKey(badge, pwKey)
    return { key, icon: badge.icon, name: badge.name, description: badge.description, earnedOn: earned[key] ?? null }
  })
}

/**
 * The badges of proefwerk `pwKey` earned between two states, in the order of BADGES: what the round summary
 * announces and the signal for the mascot's celebrating mood.
 */
export function newBadges(
  before: Readonly<Record<string, Day>>,
  after: Readonly<Record<string, Day>>,
  pwKey: string,
): BadgeView[] {
  return badgeViews(after, pwKey).filter((view) => view.earnedOn !== null && before[view.key] === undefined)
}
