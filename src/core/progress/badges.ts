// Badges: achievements over all proefwerken, kept for good. A counting badge grows in five levels (brons to
// diamant), the others are earned once. The definitions, the counters they need and their evaluation at the end of
// a round are pure. See docs/PROGRESS.md, "Badges".
import { OUTCOME_POLICY } from '../checker/policy.ts'
import type { OutcomeKind } from '../checker/policy.ts'
import type { Seed } from '../generators/types.ts'
import type { Day } from './day.ts'
import { progressOf } from './leitner.ts'
import type { ExerciseInfo, RoundKind } from './quest.ts'
import type { BadgeLevel, BadgeProgress, GlobalProgress, ProefwerkProgress } from './schema.ts'

/** Finished rounds that earn "5 rondes per uur", and the time they must fit in. */
export const ROUNDS_IN_HOUR = 5
export const HOUR_MS = 60 * 60 * 1000

/** The names of the levels of a counting badge, lowest first. */
export const LEVEL_NAMES = ['brons', 'zilver', 'goud', 'platina', 'diamant'] as const
export type LevelName = (typeof LEVEL_NAMES)[number]

/** What the badge conditions look at. */
export interface BadgeStats {
  /** The highest total XP ever reached; buying tips lowers the total but not this. */
  bestXp: number
  /** The longest daily streak ever (days on which the daily goal was reached). */
  bestDailyStreak: number
  /** The longest run of correct answers in a row ever. */
  bestRun: number
  /** Mistakes answered correctly when the item came back later in the round. */
  corrected: number
  /** Finished rounds over all proefwerken. */
  rounds: number
  /** Finished rounds with every item right at the first answer. */
  perfectRounds: number
  /** End times (ms since the epoch) of the last ROUNDS_IN_HOUR finished rounds, oldest first. */
  roundEnds: readonly number[]
  /** The proefwerk the proefwerk badges are evaluated for. */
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
  /** What each level needs of `value`, ascending: one entry for a badge earned once, five for a counting badge. */
  levels: readonly number[]
  /** The counter the levels compare: 0 or 1 for a badge earned once. */
  value(stats: BadgeStats): number
  /** A counter in short form, as the progress shows it ("37", "50%"). */
  format(value: number): string
  /** What a level of a counting badge needs, in Dutch ("50 juist op rij"). */
  goal(target: number): string
}

const count = (value: number): string => String(Math.floor(value))
const percent = (share: number): string => `${Math.floor(share * 100 + 1e-9)}%`
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** A global badge earned once: level 1 while `earned` holds. */
function once(
  definition: Pick<BadgeDefinition, 'id' | 'icon' | 'name' | 'description'>,
  earned: (stats: BadgeStats) => boolean,
): BadgeDefinition {
  return {
    ...definition,
    scope: 'global',
    levels: [1],
    value: (stats) => (earned(stats) ? 1 : 0),
    format: count,
    goal: () => definition.description,
  }
}

/** Every badge, in the order the home shows them. */
export const BADGES: readonly BadgeDefinition[] = [
  {
    id: 'rondes',
    icon: '🎉',
    name: 'Rondes',
    description: 'Rondes helemaal uitgespeeld, over alle proefwerken samen.',
    scope: 'global',
    levels: [1, 10, 25, 50, 100],
    value: (stats) => stats.rounds,
    format: count,
    goal: (n) => `${plural(n, 'ronde', 'rondes')} uitgespeeld`,
  },
  {
    id: 'foutloze-rondes',
    icon: '⭐',
    name: 'Foutloze rondes',
    description: 'Rondes met elk antwoord in één keer juist.',
    scope: 'global',
    levels: [1, 5, 10, 25, 50],
    value: (stats) => stats.perfectRounds,
    format: count,
    goal: (n) => plural(n, 'foutloze ronde', 'foutloze rondes'),
  },
  {
    id: 'juist-op-rij',
    icon: '🎯',
    name: 'Juist op rij',
    description: 'Antwoorden na elkaar juist, ook over rondes heen.',
    scope: 'global',
    levels: [10, 25, 50, 100, 200],
    value: (stats) => stats.bestRun,
    format: count,
    goal: (n) => `${n} juist op rij`,
  },
  once(
    { id: 'vijf-per-uur', icon: '⏱️', name: '5 rondes per uur', description: 'Vijf rondes uitgespeeld binnen één uur.' },
    (stats) => roundsWithinHour(stats.roundEnds),
  ),
  once(
    {
      id: 'alles-geprobeerd',
      icon: '🧭',
      name: 'Alles geprobeerd',
      description: 'Van elke oefening van een proefwerk minstens één ronde uitgespeeld.',
    },
    (stats) => stats.proefwerk.allExercisesPlayed,
  ),
  {
    id: 'dagen-op-rij',
    icon: '📅',
    name: 'Dagen op rij',
    description: 'Dagen na elkaar je dagdoel gehaald.',
    scope: 'global',
    levels: [3, 7, 14, 30, 60],
    value: (stats) => stats.bestDailyStreak,
    format: count,
    goal: (n) => `${n} dagen op rij je dagdoel`,
  },
  {
    id: 'foutenjager',
    icon: '🔍',
    name: 'Foutenjager',
    description: 'Fouten die je later in de ronde alsnog juist beantwoordt.',
    scope: 'global',
    levels: [20, 50, 100, 250, 500],
    value: (stats) => stats.corrected,
    format: count,
    goal: (n) => `${n} fouten alsnog juist`,
  },
  {
    id: 'xp',
    icon: '⚡',
    name: 'XP',
    description: 'Alle XP die je in totaal verdiend hebt, ook als je er tips mee kocht.',
    scope: 'global',
    levels: [100, 500, 1000, 2500, 5000],
    value: (stats) => stats.bestXp,
    format: count,
    goal: (n) => `${n} XP`,
  },
  {
    id: 'proefwerk-pro',
    icon: '🎓',
    name: 'Proefwerk-pro',
    description: 'Hoe ver je zwakste onderwerp van dit proefwerk staat.',
    scope: 'proefwerk',
    levels: [0.25, 0.5, 0.7, 0.85, 1],
    value: (stats) => stats.proefwerk.lowestTopicShare,
    format: percent,
    goal: (share) => `elk onderwerp op minstens ${percent(share)}`,
  },
]

/** The badge with this id; throws for an unknown id. */
export function badgeDefinition(id: string): BadgeDefinition {
  const found = BADGES.find((badge) => badge.id === id)
  if (found === undefined) throw new Error(`unknown badge "${id}"`)
  return found
}

/** The stored id of a badge: its id, followed by `:<pwKey>` for a proefwerk badge. */
export function badgeKey(badge: BadgeDefinition, pwKey: string): string {
  return badge.scope === 'proefwerk' ? `${badge.id}:${pwKey}` : badge.id
}

/** The badge a stored key belongs to (`<id>`, or `<id>:<pwKey>` for a proefwerk badge), null for any other key. */
export function badgeOfKey(key: string): BadgeDefinition | null {
  const colon = key.indexOf(':')
  const id = colon === -1 ? key : key.slice(0, colon)
  const badge = BADGES.find((definition) => definition.id === id)
  if (badge === undefined) return null
  const pwKey = colon === -1 ? null : key.slice(colon + 1)
  if (badge.scope === 'proefwerk') return pwKey !== null && pwKey !== '' ? badge : null
  return pwKey === null ? badge : null
}

/** The level `value` reaches: the number of levels it meets, 0 below the first. */
export function levelOf(badge: BadgeDefinition, value: number): number {
  return badge.levels.filter((target) => value >= target).length
}

/** The name of level `level` (1 and up) of a counting badge, null for a badge earned once or level 0. */
export function levelName(badge: BadgeDefinition, level: number): LevelName | null {
  return badge.levels.length > 1 && level > 0 ? LEVEL_NAMES[level - 1] : null
}

/** A badge's name with the level reached, as the round summary and the wardrobe show it: "Juist op rij (zilver)". */
export function levelTitle(badge: BadgeDefinition, level: number): string {
  const name = levelName(badge, level)
  return name === null ? badge.name : `${badge.name} (${name})`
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

/** What the badges of one proefwerk look at: the global counters and that proefwerk's exercises and topics. */
export function badgeStats(
  global: Pick<GlobalProgress, 'bestXp' | 'streak' | 'badges'>,
  proefwerk: ProefwerkProgress,
  exerciseIds: readonly string[],
  seeds: readonly Seed[],
): BadgeStats {
  const state = global.badges
  return {
    bestXp: global.bestXp,
    bestDailyStreak: global.streak.best,
    bestRun: state.run.best,
    corrected: state.corrected,
    rounds: state.rounds,
    perfectRounds: state.perfectRounds,
    roundEnds: state.roundEnds,
    proefwerk: {
      allExercisesPlayed: exerciseIds.length > 0 && exerciseIds.every((id) => (proefwerk.exercises[id]?.plays ?? 0) > 0),
      lowestTopicShare: lowestTopicShare(seeds, proefwerk),
    },
  }
}

/**
 * `earned` with every badge whose level under `stats` is above the stored one raised to it on `day`. `pwKey` is the
 * proefwerk the stats describe; null leaves the proefwerk badges alone. A level is never lowered.
 */
function raiseLevels(
  earned: Readonly<Record<string, BadgeLevel>>,
  stats: BadgeStats,
  pwKey: string | null,
  day: Day,
): Record<string, BadgeLevel> {
  const raised = { ...earned }
  for (const badge of BADGES) {
    if (pwKey === null && badge.scope === 'proefwerk') continue
    const key = badgeKey(badge, pwKey ?? '')
    const level = levelOf(badge, badge.value(stats))
    if (level > (raised[key]?.level ?? 0)) raised[key] = { level, day }
  }
  return raised
}

/**
 * The global badge state after a round of the proefwerk `pwKey` ended at `now`: the round is counted (a perfect
 * one twice), its end time kept, and every badge whose level rose is raised on `today`. `proefwerk` already counts
 * the round's play. The rounds counter is at least the plays of the proefwerk, which counted rounds before the
 * counter existed.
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
  const plays = Object.values(proefwerk.exercises).reduce((sum, exercise) => sum + exercise.plays, 0)
  const counted: BadgeProgress = {
    ...state,
    rounds: Math.max(state.rounds + 1, plays),
    perfectRounds: state.perfectRounds + (end.perfect ? 1 : 0),
    roundEnds: [...state.roundEnds, now.getTime()].slice(-ROUNDS_IN_HOUR),
  }
  const stats = badgeStats({ ...global, badges: counted }, proefwerk, end.exercises.map(({ id }) => id), end.seeds)
  return { ...counted, earned: raiseLevels(counted.earned, stats, pwKey, today) }
}

/** A badge as the UI shows it. */
export interface BadgeView {
  key: string
  icon: string
  name: string
  description: string
  /** The levels the badge has: 1 for a badge earned once, 5 for a counting badge. */
  levelCount: number
  /** The level reached, 0 while locked. */
  level: number
  /** The name of the level reached; null for a badge earned once or while locked. */
  levelName: LevelName | null
  /** The day the level was reached, null while locked. */
  earnedOn: Day | null
  /** The next level of a counting badge; null for a badge earned once and at the highest level. */
  next: {
    name: LevelName
    /** What it needs ("50 juist op rij"). */
    goal: string
    /** The counter now and what the level needs, in short form ("37", "50"). */
    value: string
    target: string
  } | null
}

/** Every badge shown on the home of proefwerk `pwKey`, the global ones and its own, with `stats` for the progress. */
export function badgeViews(earned: Readonly<Record<string, BadgeLevel>>, stats: BadgeStats, pwKey: string): BadgeView[] {
  return BADGES.map((badge) => {
    const key = badgeKey(badge, pwKey)
    const stored = earned[key]
    const level = stored?.level ?? 0
    const target = badge.levels[level]
    const next =
      badge.levels.length > 1 && target !== undefined
        ? {
            name: LEVEL_NAMES[level],
            goal: badge.goal(target),
            value: badge.format(badge.value(stats)),
            target: badge.format(target),
          }
        : null
    return {
      key,
      icon: badge.icon,
      name: badge.name,
      description: badge.description,
      levelCount: badge.levels.length,
      level,
      levelName: levelName(badge, level),
      earnedOn: stored?.day ?? null,
      next,
    }
  })
}

/** A badge level reached in a round, as the round summary announces it. */
export interface NewBadge {
  key: string
  icon: string
  /** The name with the level reached: "Juist op rij (zilver)". */
  title: string
}

/**
 * The badges of proefwerk `pwKey` whose level rose between two states, in the order of BADGES, each with the
 * highest level reached: what the round summary announces and the signal for the mascot's celebrating mood.
 */
export function newBadges(
  before: Readonly<Record<string, BadgeLevel>>,
  after: Readonly<Record<string, BadgeLevel>>,
  pwKey: string,
): NewBadge[] {
  return BADGES.flatMap((badge) => {
    const key = badgeKey(badge, pwKey)
    const level = after[key]?.level ?? 0
    return level > (before[key]?.level ?? 0) ? [{ key, icon: badge.icon, title: levelTitle(badge, level) }] : []
  })
}

/** The badge and level every badge of version 6 of the global document stands for. */
const LEGACY_BADGES: Readonly<Record<string, readonly [id: string, level: number]>> = {
  'eerste-ronde': ['rondes', 1],
  'foutloze-ronde': ['foutloze-rondes', 1],
  'tien-op-rij': ['juist-op-rij', 1],
  'vijfentwintig-op-rij': ['juist-op-rij', 2],
  'vijf-per-uur': ['vijf-per-uur', 1],
  'alles-geprobeerd': ['alles-geprobeerd', 1],
  'zeven-dagen': ['dagen-op-rij', 2],
  foutenjager: ['foutenjager', 1],
  'xp-100': ['xp', 1],
  'xp-500': ['xp', 2],
  'xp-1000': ['xp', 3],
  'proefwerk-pro': ['proefwerk-pro', 1],
}

/** The badge state of version 6 of the global document: every badge earned once, by key, with its day. */
export interface LegacyBadges {
  earned: Readonly<Record<string, Day>>
  run: { current: number; best: number }
  corrected: number
  roundEnds: readonly number[]
}

/**
 * The badge state of version 7 from that of version 6: every earned badge becomes the level it stands for, with its
 * day; a round count of at least the kept round ends and the first round; a perfect round count of 1 for "Foutloze
 * ronde". A global badge whose stats reach a higher level gets it on `lastDay`, the latest day the document knows;
 * without one, the next finished round raises it. Throws for an unknown badge.
 */
export function levelsFromLegacy(
  legacy: LegacyBadges,
  global: Pick<GlobalProgress, 'bestXp' | 'streak'>,
  lastDay: Day | null,
): BadgeProgress {
  const earned: Record<string, BadgeLevel> = {}
  for (const [oldKey, day] of Object.entries(legacy.earned)) {
    const colon = oldKey.indexOf(':')
    const oldId = colon === -1 ? oldKey : oldKey.slice(0, colon)
    const mapped = LEGACY_BADGES[oldId]
    if (mapped === undefined) throw new Error(`unknown badge "${oldKey}"`)
    const key = mapped[0] + (colon === -1 ? '' : oldKey.slice(colon))
    if (badgeOfKey(key) === null) throw new Error(`unknown badge "${oldKey}"`)
    const stored = earned[key]
    if (stored === undefined || mapped[1] > stored.level) earned[key] = { level: mapped[1], day }
  }
  const counted: BadgeProgress = {
    earned,
    run: legacy.run,
    corrected: legacy.corrected,
    rounds: Math.max(
      legacy.roundEnds.length,
      legacy.earned['eerste-ronde'] !== undefined || legacy.earned['foutloze-ronde'] !== undefined ? 1 : 0,
    ),
    perfectRounds: legacy.earned['foutloze-ronde'] === undefined ? 0 : 1,
    roundEnds: [...legacy.roundEnds],
  }
  if (lastDay === null) return counted
  const stats = badgeStats({ ...global, badges: counted }, { xp: 0, items: {}, rules: {}, exercises: {} }, [], [])
  return { ...counted, earned: raiseLevels(earned, stats, null, lastDay) }
}
