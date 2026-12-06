// The daily quest (dagopdracht): one task per day over all proefwerken, chosen from the day in a fixed order, with
// its progress counted from what happens that day and an XP reward once it is done. Pure. See docs/PROGRESS.md,
// "Daily quest".
import { OUTCOME_POLICY } from '../checker/policy.ts'
import type { OutcomeKind } from '../checker/policy.ts'
import type { Generator } from '../content/schema.ts'
import { daysBetween } from './day.ts'
import type { Day } from './day.ts'
import { rankMistakes } from './mistakes.ts'
import type { ProefwerkProgress, QuestProgress } from './schema.ts'

/** XP a completed quest earns, once per day. It counts toward the daily goal and the total XP. */
export const QUEST_REWARD_XP = 20

/** Days without practice after which an exercise can be today's "herhalen" quest. */
export const STALE_AFTER_DAYS = 7

/** Groups of exercises a quest can ask XP in, by the generator behind them. */
export type ExerciseFamily = 'woordenschat' | 'werkwoorden' | 'spreken' | 'theorie'

const FAMILY_OF: Readonly<Record<Generator, ExerciseFamily | null>> = {
  vocab: 'woordenschat',
  conjugation: 'werkwoorden',
  phrases: 'spreken',
  theory: 'theorie',
  'theory-auto': 'theorie',
  preposition: null,
  template: null,
  mapping: null,
  reading: null,
}

export function exerciseFamily(generator: Generator): ExerciseFamily | null {
  return FAMILY_OF[generator]
}

/** The family of the exercise an answer was given in; throws when the exercise is not in the context's list. */
export function exerciseFamilyOf(context: QuestContext): ExerciseFamily | null {
  const exercise = context.exercises.find((candidate) => candidate.id === context.exerciseId)
  if (exercise === undefined) throw new Error(`exercise "${context.exerciseId}" is not one of the proefwerk's exercises`)
  return exercise.family
}

/** What the quest needs to know about an exercise of the proefwerk. */
export interface ExerciseInfo {
  id: string
  family: ExerciseFamily | null
  /** The exercise can ask to type an answer. */
  typed: boolean
}

/** What the quest needs to know about the proefwerk to choose today's quest. */
export interface QuestCatalogue {
  /** Every exercise of the proefwerk. */
  exercises: readonly ExerciseInfo[]
  /** The rules "Mijn fouten" can offer "Oefen dit" for: rule cards that some exercise's items practise. */
  ruleIds: readonly string[]
}

/** The exercise an answer was given in, with the catalogue of its proefwerk. */
export interface QuestContext extends QuestCatalogue {
  exerciseId: string
}

/** What decides whether a quest can be done today: the proefwerk played, its catalogue and its stored progress. */
export interface QuestOptions extends QuestCatalogue {
  pwKey: string
  progress: Pick<ProefwerkProgress, 'exercises' | 'rules'>
}

export function questOptions(
  pwKey: string,
  catalogue: QuestCatalogue,
  progress: Pick<ProefwerkProgress, 'exercises' | 'rules'>,
): QuestOptions {
  return { pwKey, exercises: catalogue.exercises, ruleIds: catalogue.ruleIds, progress }
}

export const QUEST_IDS = [
  'oefeningen',
  'xp-woordenschat',
  'typen',
  'foutloos',
  'xp-werkwoorden',
  'op-rij',
  'xp-spreken',
  'fouten',
  'rondes',
  'herhalen',
  'xp-theorie',
] as const
export type QuestId = (typeof QUEST_IDS)[number]

export interface QuestDefinition {
  id: QuestId
  icon: string
  /** The count that completes the quest. */
  goal: number
  /** The Dutch task. `target` is the title of the "herhalen" exercise, null when it is in another proefwerk. */
  text(target: string | null): string
}

function xpQuest(id: QuestId, icon: string, goal: number, what: string): QuestDefinition {
  return { id, icon, goal, text: () => `Verdien ${goal} XP met ${what}` }
}

/** Every quest, in the order the days go through them. */
export const QUESTS: readonly QuestDefinition[] = [
  { id: 'oefeningen', icon: '🧩', goal: 3, text: () => 'Speel een ronde in 3 verschillende oefeningen' },
  xpQuest('xp-woordenschat', '📚', 40, 'woordenschat'),
  { id: 'typen', icon: '⌨️', goal: 10, text: () => 'Typ 10 antwoorden juist zonder tip' },
  { id: 'foutloos', icon: '⭐', goal: 1, text: () => 'Speel een ronde zonder fouten' },
  xpQuest('xp-werkwoorden', '✍️', 50, 'werkwoorden vervoegen'),
  { id: 'op-rij', icon: '🎯', goal: 8, text: () => 'Geef 8 juiste antwoorden op rij' },
  xpQuest('xp-spreken', '💬', 40, 'spreekoefeningen'),
  { id: 'fouten', icon: '🔧', goal: 1, text: () => 'Oefen een regel uit "Mijn fouten"' },
  { id: 'rondes', icon: '🏁', goal: 3, text: () => 'Speel 3 rondes uit' },
  {
    id: 'herhalen',
    icon: '🔁',
    goal: 1,
    text: (target) =>
      target === null ? 'Speel nog eens een ronde in je andere proefwerk' : `Speel nog eens een ronde van "${target}"`,
  },
  xpQuest('xp-theorie', '📘', 30, 'theorie'),
]

const XP_FAMILY: Partial<Record<QuestId, ExerciseFamily>> = {
  'xp-woordenschat': 'woordenschat',
  'xp-werkwoorden': 'werkwoorden',
  'xp-spreken': 'spreken',
  'xp-theorie': 'theorie',
}

export function questDefinition(id: QuestId): QuestDefinition {
  const definition = QUESTS.find((quest) => quest.id === id)
  if (definition === undefined) throw new Error(`unknown quest "${id}"`)
  return definition
}

const EPOCH: Day = '1970-01-01'

/** The quest the day starts from: the days go through QUESTS in order. */
export function questIndex(day: Day): number {
  const n = daysBetween(EPOCH, day)
  return ((n % QUESTS.length) + QUESTS.length) % QUESTS.length
}

/**
 * The exercise of the proefwerk practised longest ago, at least STALE_AFTER_DAYS days before `today`; null when
 * there is none. An exercise never practised does not count: the quest asks to come back to one.
 */
export function staleExercise(options: QuestOptions, today: Day): string | null {
  let found: { id: string; last: Day } | null = null
  for (const exercise of options.exercises) {
    const stored = options.progress.exercises[exercise.id]
    if (stored === undefined || daysBetween(stored.last, today) < STALE_AFTER_DAYS) continue
    if (found === null || stored.last < found.last) found = { id: exercise.id, last: stored.last }
  }
  return found?.id ?? null
}

/** The target of `id` when it can be done today in the proefwerk of `options`; undefined when it cannot. */
function feasible(id: QuestId, options: QuestOptions, today: Day): QuestProgress['target'] | undefined {
  const { exercises } = options
  const family = XP_FAMILY[id]
  if (family !== undefined) return exercises.some((exercise) => exercise.family === family) ? null : undefined
  switch (id) {
    case 'oefeningen':
      return exercises.length >= questDefinition(id).goal ? null : undefined
    case 'typen':
      return exercises.some((exercise) => exercise.typed) ? null : undefined
    case 'herhalen': {
      const exerciseId = staleExercise(options, today)
      return exerciseId === null ? undefined : { pwKey: options.pwKey, exerciseId }
    }
    case 'fouten':
      return rankMistakes(options.progress.rules, options.ruleIds, today).length > 0 ? null : undefined
    default:
      return null
  }
}

/**
 * Today's quest, not started: the quest of the day, or when it cannot be done in this proefwerk (no exercise of its
 * kind, nothing to come back to, nothing in "Mijn fouten") the next one in QUESTS that can. Null for a proefwerk without exercises.
 */
export function chooseQuest(today: Day, options: QuestOptions): QuestProgress | null {
  if (options.exercises.length === 0) return null
  const start = questIndex(today)
  for (let step = 0; step < QUESTS.length; step++) {
    const { id } = QUESTS[(start + step) % QUESTS.length]
    const target = feasible(id, options, today)
    if (target !== undefined) return { day: today, id, target, count: 0, run: 0, played: [], done: false }
  }
  throw new Error('no quest can be done, although the proefwerk has exercises')
}

/**
 * The quest of `today`: the stored one when it is today's, which fixes the choice for the whole day, otherwise a
 * new one chosen for the proefwerk of `options`.
 */
export function todayQuest(stored: QuestProgress | null, today: Day, options: QuestOptions): QuestProgress | null {
  if (stored !== null && stored.day === today) return stored
  return chooseQuest(today, options)
}

function withCount(quest: QuestProgress, count: number): QuestProgress {
  if (quest.done) return quest
  const capped = Math.min(count, questDefinition(quest.id).goal)
  return { ...quest, count: capped, done: capped >= questDefinition(quest.id).goal }
}

/** What the quest needs of one recorded answer. */
export interface QuestAnswer {
  outcome: OutcomeKind
  xp: number
  hints?: 1 | 2
  /** Set for a first typed answer: whether it was exact or an alternative (and not after the second tip). */
  typed?: { correct: boolean }
}

/** The quest after an answer in an exercise of `family`. A quest already done stays as it is. */
export function questAnswer(quest: QuestProgress, answer: QuestAnswer, family: ExerciseFamily | null): QuestProgress {
  if (quest.done) return quest
  const correct = !OUTCOME_POLICY[answer.outcome].countsAsMistake
  const xpFamily = XP_FAMILY[quest.id]
  if (xpFamily !== undefined) return xpFamily === family ? withCount(quest, quest.count + answer.xp) : quest
  switch (quest.id) {
    case 'typen':
      return answer.typed?.correct === true && answer.hints === undefined ? withCount(quest, quest.count + 1) : quest
    case 'op-rij': {
      const run = correct ? quest.run + 1 : 0
      return withCount({ ...quest, run }, Math.max(quest.count, run))
    }
    default:
      return quest
  }
}

/**
 * What a round practised: one exercise, one rule over several exercises ("Oefen dit" in "Mijn fouten"), or a mix of
 * several exercises.
 */
export type RoundKind = 'exercise' | 'rule' | 'mix'

/**
 * The quest after a finished round in proefwerk `pwKey`: of the exercise `exerciseId` for kind `exercise`, null for a
 * rule or mix round, which is no round of an exercise.
 */
export function questRoundEnd(
  quest: QuestProgress,
  pwKey: string,
  exerciseId: string | null,
  kind: RoundKind,
  perfect: boolean,
): QuestProgress {
  if ((kind === 'exercise') !== (exerciseId !== null)) {
    throw new Error(`a round of kind "${kind}" has ${exerciseId === null ? 'no exercise' : `exercise "${exerciseId}"`}`)
  }
  if (quest.done) return quest
  switch (quest.id) {
    case 'fouten':
      return kind === 'rule' ? withCount(quest, 1) : quest
    case 'oefeningen': {
      if (exerciseId === null) return quest
      const key = `${pwKey}#${exerciseId}`
      if (quest.played.includes(key)) return quest
      const played = [...quest.played, key]
      return withCount({ ...quest, played }, played.length)
    }
    case 'rondes':
      return withCount(quest, quest.count + 1)
    case 'foutloos':
      return perfect ? withCount(quest, 1) : quest
    case 'herhalen':
      return quest.target !== null && quest.target.pwKey === pwKey && quest.target.exerciseId === exerciseId
        ? withCount(quest, 1)
        : quest
    default:
      return quest
  }
}

/** The quest is done in `after` and was not in `before`: the moment its reward is paid. */
export function questCompleted(before: QuestProgress | null, after: QuestProgress | null): boolean {
  return after !== null && after.done && !(before !== null && before.day === after.day && before.done)
}

/** What the home shows. */
export interface QuestView {
  icon: string
  /** The Dutch task. */
  text: string
  count: number
  goal: number
  done: boolean
  reward: number
}

/**
 * Today's quest as the home of proefwerk `options.pwKey` shows it; `titles` gives the title of an exercise of that
 * proefwerk by id. Null for a proefwerk without exercises.
 */
export function questView(
  stored: QuestProgress | null,
  today: Day,
  options: QuestOptions,
  titles: ReadonlyMap<string, string>,
): QuestView | null {
  const quest = todayQuest(stored, today, options)
  if (quest === null) return null
  const definition = questDefinition(quest.id)
  const target =
    quest.target !== null && quest.target.pwKey === options.pwKey ? (titles.get(quest.target.exerciseId) ?? null) : null
  return {
    icon: definition.icon,
    text: definition.text(target),
    count: quest.count,
    goal: definition.goal,
    done: quest.done,
    reward: QUEST_REWARD_XP,
  }
}

/** The round that went from `before` (its start) to `after` (its end) completed today's quest. */
export function roundQuest(before: QuestProgress | null, after: QuestProgress | null, today: Day): boolean {
  return after !== null && after.day === today && questCompleted(before, after)
}
