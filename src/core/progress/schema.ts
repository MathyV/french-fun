// Stored progress documents: keys, current versions, schemas and migrations. The TypeScript types are inferred
// from the schemas. Changing a schema in a way that an existing stored document no longer matches needs a version
// bump and a migration; tests/progress-fixtures.test.ts loads one stored document of every version to enforce it.
// See docs/PROGRESS.md.
import * as v from 'valibot'
import { IdSchema } from '../content/schema.ts'
import { badgeOfKey, levelsFromLegacy, ROUNDS_IN_HOUR } from './badges.ts'
import {
  BACKGROUND_IDS,
  bestXpFloor,
  COLOUR_IDS,
  DANCE_IDS,
  earnedUnlocks,
  EYES_IDS,
  HEAD_IDS,
  NECK_IDS,
  SHOP_IDS,
  TITLE_IDS,
  WARDROBE_IDS,
} from './coco.ts'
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

// Global progress, shared by all proefwerken: version 10.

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

/** The level a badge reached (1 to its number of levels) and the day it was reached. */
export const BadgeLevelSchema = v.strictObject({
  level: v.pipe(v.number(), v.integer(), v.minValue(1)),
  day: DaySchema,
})

const RunSchema = v.pipe(
  v.strictObject({ current: CountSchema, best: CountSchema }),
  v.check((run) => run.best >= run.current, 'best must be at least current'),
)
const RoundEndsSchema = v.pipe(v.array(CountSchema), v.maxLength(ROUNDS_IN_HOUR))

/** Badge levels reached and the counters their conditions need (badges.ts). */
export const BadgeProgressSchema = v.pipe(
  v.strictObject({
    /** The highest level each badge reached, by stored badge key. */
    earned: v.pipe(
      v.record(v.pipe(v.string(), v.nonEmpty()), BadgeLevelSchema),
      v.check(
        (earned) =>
          Object.entries(earned).every(([key, { level }]) => level <= (badgeOfKey(key)?.levels.length ?? 0)),
        'every key must be a badge and every level one it has',
      ),
    ),
    /** Correct answers in a row, over rounds and proefwerken: the current run and the longest. */
    run: RunSchema,
    /** Mistakes answered correctly when the item came back later in the round. */
    corrected: CountSchema,
    /** Finished rounds over all proefwerken. */
    rounds: CountSchema,
    /** Finished rounds with every item right at the first answer. */
    perfectRounds: CountSchema,
    /** End times (ms since the epoch) of the last finished rounds, oldest first. */
    roundEnds: RoundEndsSchema,
  }),
  v.check((badges) => badges.rounds >= badges.roundEnds.length, 'rounds must count at least the kept round ends'),
  v.check((badges) => badges.rounds >= badges.perfectRounds, 'perfectRounds must be at most rounds'),
)

/** The badges of version 4 to 6: every badge earned once, with its day. */
const BadgeProgressV4Schema = v.strictObject({
  earned: v.record(v.pipe(v.string(), v.nonEmpty()), DaySchema),
  run: RunSchema,
  corrected: CountSchema,
  roundEnds: RoundEndsSchema,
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

const CocoOutfitV6Schema = v.strictObject({
  head: v.nullable(v.picklist(HEAD_IDS)),
  eyes: v.nullable(v.picklist(EYES_IDS)),
  neck: v.nullable(v.picklist(NECK_IDS)),
  colour: v.picklist(COLOUR_IDS),
  dance: v.picklist(DANCE_IDS),
})

const CocoOutfitV8Schema = v.strictObject({
  ...CocoOutfitV6Schema.entries,
  background: v.nullable(v.picklist(BACKGROUND_IDS)),
})

/**
 * What Coco wears (coco.ts): one accessory per anchor or none, a colour, a celebration dance, a background or none,
 * and a title or none.
 */
export const CocoOutfitSchema = v.strictObject({
  ...CocoOutfitV8Schema.entries,
  title: v.nullable(v.picklist(TITLE_IDS)),
})

/** The shop items bought (coco.ts, SHOP_IDS), each once, in the order they were bought. */
const BoughtSchema = v.pipe(
  v.array(v.picklist(SHOP_IDS)),
  v.check((bought) => new Set(bought).size === bought.length, 'an item is bought at most once'),
)

const GlobalProgressV8Entries = {
  totalXp: XpSchema,
  /** The highest total XP ever reached: tips and buying lower `totalXp`, never this. */
  bestXp: XpSchema,
  settings: SettingsSchema,
  /** Null before the first answer. */
  daily: v.nullable(DailyXpSchema),
  streak: StreakSchema,
  badges: BadgeProgressSchema,
  /** Null before the first answer or finished round. */
  quest: v.nullable(QuestProgressSchema),
  coco: CocoOutfitV8Schema,
}

/** The unlocked wardrobe items earned with XP or a badge that the student tapped since (coco.ts), each once. */
const SeenUnlocksSchema = v.pipe(
  v.array(v.picklist(WARDROBE_IDS)),
  v.check((seen) => new Set(seen).size === seen.length, 'an item is seen at most once'),
)

const GlobalProgressV9Entries = {
  ...GlobalProgressV8Entries,
  coco: CocoOutfitSchema,
  bought: BoughtSchema,
}

const GlobalProgressEntries = {
  ...GlobalProgressV9Entries,
  seenUnlocks: SeenUnlocksSchema,
}

export const GlobalProgressSchema = v.pipe(
  v.strictObject(GlobalProgressEntries),
  v.check((global) => global.bestXp >= global.totalXp, 'bestXp must be at least totalXp'),
)

export type Settings = v.InferOutput<typeof SettingsSchema>
export type DailyXp = v.InferOutput<typeof DailyXpSchema>
export type Streak = v.InferOutput<typeof StreakSchema>
export type BadgeLevel = v.InferOutput<typeof BadgeLevelSchema>
export type BadgeProgress = v.InferOutput<typeof BadgeProgressSchema>
export type QuestProgress = v.InferOutput<typeof QuestProgressSchema>
export type CocoOutfit = v.InferOutput<typeof CocoOutfitSchema>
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
  badges: BadgeProgressV4Schema,
})

const GlobalProgressV5Schema = v.strictObject({
  totalXp: XpSchema,
  settings: SettingsSchema,
  daily: v.nullable(DailyXpSchema),
  streak: StreakSchema,
  badges: BadgeProgressV4Schema,
  quest: v.nullable(QuestProgressSchema),
})

const GlobalProgressV6Schema = v.pipe(
  v.strictObject({
    totalXp: XpSchema,
    bestXp: XpSchema,
    settings: SettingsSchema,
    daily: v.nullable(DailyXpSchema),
    streak: StreakSchema,
    badges: BadgeProgressV4Schema,
    quest: v.nullable(QuestProgressSchema),
    coco: CocoOutfitV6Schema,
  }),
  v.check((global) => global.bestXp >= global.totalXp, 'bestXp must be at least totalXp'),
)

const GlobalProgressV7Schema = v.pipe(
  v.strictObject({ ...GlobalProgressV8Entries, coco: CocoOutfitV6Schema }),
  v.check((global) => global.bestXp >= global.totalXp, 'bestXp must be at least totalXp'),
)

const GlobalProgressV8Schema = v.pipe(
  v.strictObject(GlobalProgressV8Entries),
  v.check((global) => global.bestXp >= global.totalXp, 'bestXp must be at least totalXp'),
)

const GlobalProgressV9Schema = v.pipe(
  v.strictObject(GlobalProgressV9Entries),
  v.check((global) => global.bestXp >= global.totalXp, 'bestXp must be at least totalXp'),
)

export const GLOBAL_DOC_VERSION = 10

function defaultOutfitV6(): v.InferOutput<typeof CocoOutfitV6Schema> {
  return { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje' }
}

function defaultOutfit(): CocoOutfit {
  return { ...defaultOutfitV6(), background: null, title: null }
}

const NO_STREAK: Streak = { current: 0, best: 0, last: null }

function noBadges(): BadgeProgress {
  return { earned: {}, run: { current: 0, best: 0 }, corrected: 0, rounds: 0, perfectRounds: 0, roundEnds: [] }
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
    3: (old) => ({ ...v.parse(GlobalProgressV3Schema, old), badges: { earned: {}, run: { current: 0, best: 0 }, corrected: 0, roundEnds: [] } }),
    4: (old) => ({ ...v.parse(GlobalProgressV4Schema, old), quest: null }),
    5: (old) => {
      const data = v.parse(GlobalProgressV5Schema, old)
      const { totalXp, ...rest } = data
      return { totalXp, bestXp: Math.max(totalXp, bestXpFloor(data.badges.earned)), ...rest, coco: defaultOutfitV6() }
    },
    6: (old) => {
      const data = v.parse(GlobalProgressV6Schema, old)
      const days = [...Object.values(data.badges.earned), ...(data.daily === null ? [] : [data.daily.day])].sort()
      return { ...data, badges: levelsFromLegacy(data.badges, data, days.at(-1) ?? null) }
    },
    7: (old) => {
      const data = v.parse(GlobalProgressV7Schema, old)
      return { ...data, coco: { ...data.coco, background: null } }
    },
    8: (old) => {
      const data = v.parse(GlobalProgressV8Schema, old)
      return { ...data, coco: { ...data.coco, title: null }, bought: [] }
    },
    // What a student had unlocked before the wardrobe marked new items counts as seen, so nothing old shows as new.
    9: (old) => {
      const data = v.parse(GlobalProgressV9Schema, old)
      return { ...data, seenUnlocks: earnedUnlocks(data) }
    },
  },
  empty: () => ({
    totalXp: 0,
    bestXp: 0,
    settings: { muted: false, autoSpeak: true, onlyTyping: false },
    daily: null,
    streak: { ...NO_STREAK },
    badges: noBadges(),
    quest: null,
    coco: defaultOutfit(),
    bought: [],
    seenUnlocks: [],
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
