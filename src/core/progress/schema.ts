// Stored progress documents: keys, current versions, schemas and migrations. The TypeScript types are inferred
// from the schemas. Changing a schema in a way that an existing stored document no longer matches needs a version
// bump and a migration; tests/progress-fixtures.test.ts loads one stored document of every version to enforce it.
// See docs/PROGRESS.md.
import * as v from 'valibot'
import { IdSchema } from '../content/schema.ts'
import { ROUNDS_IN_HOUR } from './badges.ts'
import { isDay } from './day.ts'
import { QUEST_IDS } from './quest.ts'
import type { VersionedDoc } from './storage.ts'

export const GLOBAL_KEY = 'french-fun/global'
export const PROGRESS_PREFIX = 'french-fun/progress/'

const PROEFWERK_KEY_PATTERN = /^\d{4}-\d{4}\/[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Storage key of the progress of one proefwerk; `pwKey` is `<schoolyear>/<proefwerk id>`. */
export function progressKey(pwKey: string): string {
  if (!PROEFWERK_KEY_PATTERN.test(pwKey)) {
    throw new Error(`not a proefwerk key (<schoolyear>/<id>): ${JSON.stringify(pwKey)}`)
  }
  return `${PROGRESS_PREFIX}${pwKey}`
}

const DaySchema = v.pipe(
  v.string(),
  v.check(isDay, 'must be a calendar day YYYY-MM-DD'),
)
const CountSchema = v.pipe(v.number(), v.integer(), v.minValue(0))
const XpSchema = v.pipe(v.number(), v.finite(), v.minValue(0))
/** Leitner box, 1 (new or just missed) to 5. */
const BoxSchema = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(5))
const ItemKeySchema = v.pipe(v.string(), v.nonEmpty())

// Global progress, shared by all proefwerken: version 5.

export const SettingsSchema = v.strictObject({
  muted: v.boolean(),
  autoSpeak: v.boolean(),
  /** "Alleen typen": every item that can be typed is typed, and a round has no match step. */
  onlyTyping: v.boolean(),
})

/** XP earned over all proefwerken on `day`, the last day an answer was recorded. */
export const DailyXpSchema = v.strictObject({
  day: DaySchema,
  xp: XpSchema,
})

/** The daily streak: `current` consecutive days on which the daily goal was reached, the last of them `last`. */
export const StreakSchema = v.pipe(
  v.strictObject({
    current: CountSchema,
    best: CountSchema,
    last: v.nullable(DaySchema),
  }),
  v.check((streak) => streak.best >= streak.current, 'best must be at least current'),
  v.check((streak) => (streak.last === null) === (streak.current === 0), 'last is set exactly when current is above 0'),
)

/** Earned badges and the counters their conditions need (badges.ts). */
export const BadgeProgressSchema = v.strictObject({
  /** The day each badge was earned, by stored badge id. */
  earned: v.record(v.pipe(v.string(), v.nonEmpty()), DaySchema),
  /** Correct answers in a row, over rounds and proefwerken: the current run and the longest. */
  run: v.pipe(
    v.strictObject({ current: CountSchema, best: CountSchema }),
    v.check((run) => run.best >= run.current, 'best must be at least current'),
  ),
  /** Mistakes answered correctly when the item came back later in the round. */
  corrected: CountSchema,
  /** End times (ms since the epoch) of the last finished rounds, oldest first. */
  roundEnds: v.pipe(v.array(CountSchema), v.maxLength(ROUNDS_IN_HOUR)),
})

/** The daily quest of `day` (quest.ts) and what was counted toward it on that day. */
export const QuestProgressSchema = v.strictObject({
  day: DaySchema,
  id: v.picklist(QUEST_IDS),
  /** The exercise to come back to, for the quest "herhalen"; null for every other quest. */
  target: v.nullable(v.strictObject({ pwKey: v.pipe(v.string(), v.nonEmpty()), exerciseId: IdSchema })),
  /** Progress toward the quest's goal, at most the goal. */
  count: CountSchema,
  /** Correct answers in a row today, for the quest "op-rij". */
  run: CountSchema,
  /** Exercises finished today as `<pwKey>#<exerciseId>`, for the quest "oefeningen". */
  played: v.array(v.pipe(v.string(), v.nonEmpty())),
  /** The goal was reached and the reward paid. */
  done: v.boolean(),
})

export const GlobalProgressSchema = v.strictObject({
  totalXp: XpSchema,
  settings: SettingsSchema,
  /** Null before the first answer. */
  daily: v.nullable(DailyXpSchema),
  streak: StreakSchema,
  badges: BadgeProgressSchema,
  /** Null before the first answer or finished round. */
  quest: v.nullable(QuestProgressSchema),
})

export type Settings = v.InferOutput<typeof SettingsSchema>
export type DailyXp = v.InferOutput<typeof DailyXpSchema>
export type Streak = v.InferOutput<typeof StreakSchema>
export type BadgeProgress = v.InferOutput<typeof BadgeProgressSchema>
export type QuestProgress = v.InferOutput<typeof QuestProgressSchema>
export type GlobalProgress = v.InferOutput<typeof GlobalProgressSchema>

const GlobalProgressV1Schema = v.strictObject({
  totalXp: XpSchema,
  settings: v.strictObject({ muted: v.boolean(), autoSpeak: v.boolean() }),
})

const GlobalProgressV2Schema = v.strictObject({
  totalXp: XpSchema,
  settings: SettingsSchema,
})

const GlobalProgressV3Schema = v.strictObject({
  totalXp: XpSchema,
  settings: SettingsSchema,
  daily: v.nullable(DailyXpSchema),
  streak: StreakSchema,
})

const GlobalProgressV4Schema = v.strictObject({
  totalXp: XpSchema,
  settings: SettingsSchema,
  daily: v.nullable(DailyXpSchema),
  streak: StreakSchema,
  badges: BadgeProgressSchema,
})

export const GLOBAL_DOC_VERSION = 5

const NO_STREAK: Streak = { current: 0, best: 0, last: null }

function noBadges(): BadgeProgress {
  return { earned: {}, run: { current: 0, best: 0 }, corrected: 0, roundEnds: [] }
}

export const GLOBAL_DOC: VersionedDoc<GlobalProgress> = {
  key: GLOBAL_KEY,
  version: GLOBAL_DOC_VERSION,
  schema: GlobalProgressSchema,
  migrations: {
    1: (old) => {
      const data = v.parse(GlobalProgressV1Schema, old)
      return { ...data, settings: { ...data.settings, onlyTyping: false } }
    },
    2: (old) => {
      const data = v.parse(GlobalProgressV2Schema, old)
      return { ...data, daily: null, streak: { ...NO_STREAK } }
    },
    3: (old) => ({ ...v.parse(GlobalProgressV3Schema, old), badges: noBadges() }),
    4: (old) => ({ ...v.parse(GlobalProgressV4Schema, old), quest: null }),
  },
  empty: () => ({
    totalXp: 0,
    settings: { muted: false, autoSpeak: true, onlyTyping: false },
    daily: null,
    streak: { ...NO_STREAK },
    badges: noBadges(),
    quest: null,
  }),
}

// Progress of one proefwerk: version 2.

export const ItemProgressSchema = v.strictObject({
  box: BoxSchema,
  due: DaySchema,
  last: DaySchema,
  seen: CountSchema,
  wrong: CountSchema,
})

export const RuleProgressSchema = v.strictObject({
  box: BoxSchema,
  due: DaySchema,
  last: DaySchema,
  wrong: CountSchema,
  right: CountSchema,
})

/** First typed answers an exercise remembers for adapting the answer mode (docs/SESSION.md). */
export const TYPED_HISTORY_LENGTH = 10

export const ExerciseProgressSchema = v.strictObject({
  /** Finished rounds. */
  plays: CountSchema,
  /** The last day the exercise was practised: a finished round or a first typed answer. */
  last: DaySchema,
  /** Results of the last first typed answers, oldest first: true for an exact answer or an alternative. */
  typed: v.pipe(v.array(v.boolean()), v.maxLength(TYPED_HISTORY_LENGTH)),
})

export const ProefwerkProgressSchema = v.strictObject({
  xp: XpSchema,
  items: v.record(ItemKeySchema, ItemProgressSchema),
  rules: v.record(IdSchema, RuleProgressSchema),
  exercises: v.record(IdSchema, ExerciseProgressSchema),
})

export type ItemProgress = v.InferOutput<typeof ItemProgressSchema>
export type RuleProgress = v.InferOutput<typeof RuleProgressSchema>
export type ExerciseProgress = v.InferOutput<typeof ExerciseProgressSchema>
export type ProefwerkProgress = v.InferOutput<typeof ProefwerkProgressSchema>

/** `history` with the result of one more first typed answer, keeping the last TYPED_HISTORY_LENGTH. */
export function appendTyped(history: readonly boolean[], correct: boolean): boolean[] {
  return [...history, correct].slice(-TYPED_HISTORY_LENGTH)
}

const ProefwerkProgressV1Schema = v.strictObject({
  xp: XpSchema,
  items: v.record(ItemKeySchema, ItemProgressSchema),
  rules: v.record(IdSchema, RuleProgressSchema),
  exercises: v.record(IdSchema, v.strictObject({ plays: CountSchema, last: DaySchema })),
})

export const PROEFWERK_DOC_VERSION = 2

export function proefwerkDoc(pwKey: string): VersionedDoc<ProefwerkProgress> {
  return {
    key: progressKey(pwKey),
    version: PROEFWERK_DOC_VERSION,
    schema: ProefwerkProgressSchema,
    migrations: {
      1: (old) => {
        const data = v.parse(ProefwerkProgressV1Schema, old)
        const exercises = Object.fromEntries(Object.entries(data.exercises).map(([id, exercise]) => [id, { ...exercise, typed: [] }]))
        return { ...data, exercises }
      },
    },
    empty: () => ({ xp: 0, items: {}, rules: {}, exercises: {} }),
  }
}
