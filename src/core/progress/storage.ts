// Versioned documents in a key-value storage (localStorage in the browser). A document is stored as
// `{ "version": n, "data": ... }`. Loading migrates old versions step by step and validates the result; anything
// that cannot be loaded is copied to a backup key before the app starts fresh, and every failure becomes a
// StorageNotice for the UI. See docs/PROGRESS.md.
import * as v from 'valibot'

/** The part of the Web Storage API this module uses. Our own interface, so src/core needs no DOM types. */
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** A document type stored under one key. */
export interface VersionedDoc<T> {
  key: string
  /** Current version, from 1. */
  version: number
  /** Validates the data of the current version. */
  schema: v.GenericSchema<unknown, T>
  /** `migrations[n]` turns the data of version n into the data of version n + 1. One per version below current. */
  migrations: Readonly<Record<number, (old: unknown) => unknown>>
  empty(): T
}

export type ResetReason = 'unparsable' | 'invalid' | 'newer-version' | 'migration-failed'

export type StorageNotice =
  /** The stored value could not be loaded: it was copied to `backupKey` and the document starts fresh. */
  | { kind: 'reset'; key: string; backupKey: string; reason: ResetReason }
  /** The stored value could not be loaded nor backed up: the document starts fresh and `key` is not written. */
  | { kind: 'backup-failed'; key: string }
  /** Writing `key` failed (quota exceeded, storage blocked) or was skipped because the key is read-only. */
  | { kind: 'save-failed'; key: string }
  /** No storage at all (private mode, disabled): progress lives in memory for this session only. */
  | { kind: 'unavailable' }

export interface LoadResult<T> {
  value: T
  notices: StorageNotice[]
  /** False when saving must not touch the key: the original could not be backed up, or storage is unavailable. */
  writable: boolean
}

export const BACKUP_PREFIX = 'french-fun/backup/'

export function backupKey(key: string, now: Date): string {
  return `${BACKUP_PREFIX}${key}/${now.toISOString()}`
}

/** Loads `doc` from `storage`. Throws only on a programming error in `doc` (a missing migration). */
export function loadDoc<T>(storage: KeyValueStorage, doc: VersionedDoc<T>, now: Date): LoadResult<T> {
  assertMigrations(doc)
  let raw: string | null
  try {
    raw = storage.getItem(doc.key)
  } catch {
    return { value: doc.empty(), notices: [{ kind: 'unavailable' }], writable: false }
  }
  if (raw === null) return { value: doc.empty(), notices: [], writable: true }

  const outcome = decode(raw, doc)
  if (outcome.ok) return { value: outcome.value, notices: [], writable: true }

  const backup = backupKey(doc.key, now)
  try {
    storage.setItem(backup, raw)
  } catch {
    return { value: doc.empty(), notices: [{ kind: 'backup-failed', key: doc.key }], writable: false }
  }
  return {
    value: doc.empty(),
    notices: [{ kind: 'reset', key: doc.key, backupKey: backup, reason: outcome.reason }],
    writable: true,
  }
}

/**
 * Writes `value` as the current version of `doc`. Returns a `save-failed` notice when the storage refuses the
 * write. Throws when `value` does not match the schema: that is a bug in the caller, not a storage failure.
 */
export function saveDoc<T>(storage: KeyValueStorage, doc: VersionedDoc<T>, value: T): StorageNotice | null {
  const data = v.parse(doc.schema, value)
  const text = JSON.stringify({ version: doc.version, data })
  try {
    storage.setItem(doc.key, text)
  } catch {
    return { kind: 'save-failed', key: doc.key }
  }
  return null
}

type Decoded<T> = { ok: true; value: T } | { ok: false; reason: ResetReason }

function decode<T>(raw: string, doc: VersionedDoc<T>): Decoded<T> {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, reason: 'unparsable' }
  }
  const envelope = v.safeParse(EnvelopeSchema, parsed)
  if (!envelope.success) return { ok: false, reason: 'invalid' }
  const { version } = envelope.output
  if (version > doc.version) return { ok: false, reason: 'newer-version' }

  let data: unknown = envelope.output.data
  for (let from = version; from < doc.version; from++) {
    try {
      data = doc.migrations[from](data)
    } catch {
      return { ok: false, reason: 'migration-failed' }
    }
  }
  const result = v.safeParse(doc.schema, data)
  return result.success ? { ok: true, value: result.output } : { ok: false, reason: 'invalid' }
}

const EnvelopeSchema = v.strictObject({
  version: v.pipe(v.number(), v.integer(), v.minValue(1)),
  data: v.unknown(),
})

function assertMigrations(doc: VersionedDoc<unknown>): void {
  if (!Number.isInteger(doc.version) || doc.version < 1) {
    throw new Error(`${doc.key}: version must be an integer from 1, got ${doc.version}`)
  }
  for (let from = 1; from < doc.version; from++) {
    if (typeof doc.migrations[from] !== 'function') {
      throw new Error(`${doc.key}: missing migration from version ${from} to ${from + 1}`)
    }
  }
}
