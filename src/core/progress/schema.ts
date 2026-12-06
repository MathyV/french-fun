// Stored progress documents: keys, current versions, schemas and migrations. The TypeScript types are inferred
// from the schemas. Changing a schema in a way that an existing stored document no longer matches needs a version
// bump and a migration; tests/progress-fixtures.test.ts loads one stored document of every version to enforce it.
// See docs/PROGRESS.md.
import * as v from 'valibot'
import { IdSchema } from '../content/schema.ts'
import { isDay } from './day.ts'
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

// Global progress, shared by all proefwerken: version 1.

export const SettingsSchema = v.strictObject({
  muted: v.boolean(),
  autoSpeak: v.boolean(),
})

export const GlobalProgressSchema = v.strictObject({
  totalXp: XpSchema,
  settings: SettingsSchema,
})

export type Settings = v.InferOutput<typeof SettingsSchema>
export type GlobalProgress = v.InferOutput<typeof GlobalProgressSchema>

export const GLOBAL_DOC: VersionedDoc<GlobalProgress> = {
  key: GLOBAL_KEY,
  version: 1,
  schema: GlobalProgressSchema,
  migrations: {},
  empty: () => ({ totalXp: 0, settings: { muted: false, autoSpeak: true } }),
}

// Progress of one proefwerk: version 1.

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

export const ExerciseProgressSchema = v.strictObject({
  plays: CountSchema,
  last: DaySchema,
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

export const PROEFWERK_DOC_VERSION = 1

export function proefwerkDoc(pwKey: string): VersionedDoc<ProefwerkProgress> {
  return {
    key: progressKey(pwKey),
    version: PROEFWERK_DOC_VERSION,
    schema: ProefwerkProgressSchema,
    migrations: {},
    empty: () => ({ xp: 0, items: {}, rules: {}, exercises: {} }),
  }
}
