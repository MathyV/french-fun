// Versioned documents in a key-value storage (localStorage in the browser). A document is stored as
// `{ "version": n, "data": ... }`. Loading migrates old versions step by step and validates the result; anything
// that cannot be loaded is copied to the key's single backup slot before the app starts fresh, and every failure
// becomes a StorageNotice for the UI. See docs/PROGRESS.md.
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

export type ResetReason = 'unparsable' | 'invalid' | 'newer-version' | 'migration-failed' | 'too-large'

export type StorageNotice =
  /**
   * The stored value could not be loaded and the document starts fresh. The value was copied to `backupKey`, or
   * dropped (`backupKey` null) when the reason is `too-large`.
   */
  | { kind: 'reset'; key: string; backupKey: string | null; reason: ResetReason }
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

/**
 * Longest unreadable value that is backed up, in characters. A proefwerk document holds about 100 characters per
 * practised item (`"vocab:echarpe:nl-fr":{"box":3,"due":"2026-10-12","last":"2026-10-12","seen":12,"wrong":3}`),
 * so real documents stay far below 100 KB; the cap leaves room for about 2600 items per key. A longer value is
 * not ours or not sane, and storing it would eat the origin's quota (about 5 MB, shared with every page of the
 * same github.io origin).
 */
export const MAX_BACKUP_CHARS = 256 * 1024

/**
 * The one backup slot of `key`. A slot holds `{ "savedAt": <ISO time of the backup>, "raw": <the value as it was> }`.
 * Backups of earlier formats (one key per time under `<BACKUP_PREFIX><key>/`) are not pruned: the storage interface
 * cannot list keys, and no such backups exist in a released version.
 */
export function backupKey(key: string): string {
  return `${BACKUP_PREFIX}${key}`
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
  const reason: ResetReason = raw.length > MAX_BACKUP_CHARS ? 'too-large' : outcome.reason

  if (reason === 'too-large') {
    return {
      value: doc.empty(),
      notices: [{ kind: 'reset', key: doc.key, backupKey: null, reason: 'too-large' }],
      writable: true,
    }
  }

  const backup = backupKey(doc.key)
  try {
    if (!holdsBackupOf(storage, backup, raw)) storage.setItem(backup, JSON.stringify({ savedAt: now.toISOString(), raw }))
  } catch {
    return { value: doc.empty(), notices: [{ kind: 'backup-failed', key: doc.key }], writable: false }
  }
  return {
    value: doc.empty(),
    notices: [{ kind: 'reset', key: doc.key, backupKey: backup, reason }],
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

/** True when the slot already holds `raw`, so a repeated load of the same bad value writes nothing. */
function holdsBackupOf(storage: KeyValueStorage, slot: string, raw: string): boolean {
  const stored = storage.getItem(slot)
  if (stored === null) return false
  try {
    const parsed = v.safeParse(BackupSchema, JSON.parse(stored))
    return parsed.success && parsed.output.raw === raw
  } catch {
    return false
  }
}

const BackupSchema = v.object({ savedAt: v.string(), raw: v.string() })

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
