// loadDoc and saveDoc: every failure path with its notice, and the migration framework on a synthetic document
// that went through three versions.
import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import { MAX_BACKUP_CHARS, backupKey, loadDoc, saveDoc } from '../src/core/progress/index.ts'
import type { VersionedDoc } from '../src/core/progress/index.ts'
import { FakeStorage } from './progress-fake-storage.ts'

const NOW = new Date(Date.UTC(2026, 9, 12, 8, 30))
const KEY = 'french-fun/test'
const BACKUP = `french-fun/backup/${KEY}`

// Version 1: { name }. Version 2 renamed name to nickname. Version 3 added stars.
const V3Schema = v.strictObject({ nickname: v.string(), stars: v.number() })
type V3 = v.InferOutput<typeof V3Schema>

function syntheticDoc(calls: string[] = []): VersionedDoc<V3> {
  return {
    key: KEY,
    version: 3,
    schema: V3Schema,
    migrations: {
      1: (old) => {
        calls.push('1->2')
        const { name } = v.parse(v.strictObject({ name: v.string() }), old)
        return { nickname: name }
      },
      2: (old) => {
        calls.push('2->3')
        return { ...v.parse(v.strictObject({ nickname: v.string() }), old), stars: 0 }
      },
    },
    empty: () => ({ nickname: '', stars: 0 }),
  }
}

function stored(version: number, data: unknown): FakeStorage {
  return new FakeStorage({ [KEY]: JSON.stringify({ version, data }) })
}

describe('loadDoc', () => {
  it('starts empty without a notice when the key is missing', () => {
    expect(loadDoc(new FakeStorage(), syntheticDoc(), NOW)).toEqual({
      value: { nickname: '', stars: 0 },
      notices: [],
      writable: true,
    })
  })

  it('loads the current version as is', () => {
    const calls: string[] = []
    const result = loadDoc(stored(3, { nickname: 'Lou', stars: 4 }), syntheticDoc(calls), NOW)
    expect(result).toEqual({ value: { nickname: 'Lou', stars: 4 }, notices: [], writable: true })
    expect(calls).toEqual([])
  })

  it('migrates version 1 through version 2 to version 3, in order', () => {
    const calls: string[] = []
    const result = loadDoc(stored(1, { name: 'Lou' }), syntheticDoc(calls), NOW)
    expect(result).toEqual({ value: { nickname: 'Lou', stars: 0 }, notices: [], writable: true })
    expect(calls).toEqual(['1->2', '2->3'])
  })

  it('migrates version 2 with the last step only', () => {
    const calls: string[] = []
    expect(loadDoc(stored(2, { nickname: 'Lou' }), syntheticDoc(calls), NOW).value).toEqual({
      nickname: 'Lou',
      stars: 0,
    })
    expect(calls).toEqual(['2->3'])
  })

  const resets: { name: string; raw: string; reason: string }[] = [
    { name: 'unparsable JSON', raw: '{"version":1,', reason: 'unparsable' },
    { name: 'no envelope', raw: '{"nickname":"Lou","stars":1}', reason: 'invalid' },
    { name: 'a version below 1', raw: '{"version":0,"data":{}}', reason: 'invalid' },
    { name: 'a fractional version', raw: '{"version":1.5,"data":{}}', reason: 'invalid' },
    { name: 'data that fails the schema', raw: '{"version":3,"data":{"nickname":"Lou"}}', reason: 'invalid' },
    { name: 'old data a migration rejects', raw: '{"version":2,"data":{"nickname":7}}', reason: 'migration-failed' },
    { name: 'a newer version', raw: '{"version":4,"data":{"nickname":"Lou","x":1}}', reason: 'newer-version' },
    { name: 'a migration that throws', raw: '{"version":1,"data":{"nom":"Lou"}}', reason: 'migration-failed' },
  ]

  for (const { name, raw, reason } of resets) {
    it(`backs up and resets on ${name}`, () => {
      const storage = new FakeStorage({ [KEY]: raw })
      const result = loadDoc(storage, syntheticDoc(), NOW)
      expect(result).toEqual({
        value: { nickname: '', stars: 0 },
        notices: [{ kind: 'reset', key: KEY, backupKey: BACKUP, reason }],
        writable: true,
      })
      expect(JSON.parse(storage.data.get(BACKUP) ?? '')).toEqual({ savedAt: '2026-10-12T08:30:00.000Z', raw })
      expect(storage.data.get(KEY)).toBe(raw)
    })
  }

  it('reports invalid when the migrated data fails the schema', () => {
    const doc: VersionedDoc<V3> = { ...syntheticDoc(), migrations: { 1: (old) => old, 2: (old) => old } }
    const result = loadDoc(stored(1, { name: 'Lou' }), doc, NOW)
    expect(result.notices).toEqual([{ kind: 'reset', key: KEY, backupKey: BACKUP, reason: 'invalid' }])
  })

  it('makes the key read-only when the backup cannot be written, and keeps the original', () => {
    const storage = new FakeStorage({ [KEY]: 'garbage' })
    storage.failWrites.add('backup')
    const result = loadDoc(storage, syntheticDoc(), NOW)
    expect(result).toEqual({
      value: { nickname: '', stars: 0 },
      notices: [{ kind: 'backup-failed', key: KEY }],
      writable: false,
    })
    expect(storage.data.get(KEY)).toBe('garbage')
    expect(storage.keys('french-fun/backup/')).toEqual([])
  })

  it('writes the backup once when the same bad value is loaded again', () => {
    const storage = new FakeStorage({ [KEY]: 'garbage' })
    const first = loadDoc(storage, syntheticDoc(), NOW)
    const slot = storage.data.get(BACKUP)
    const again = loadDoc(storage, syntheticDoc(), new Date(NOW.getTime() + 60_000))
    expect(again).toEqual(first)
    expect(storage.data.get(BACKUP)).toBe(slot)
    expect(storage.keys('french-fun/backup/')).toEqual([BACKUP])
  })

  it('replaces the backup when a different bad value is loaded', () => {
    const storage = new FakeStorage({ [KEY]: 'garbage' })
    loadDoc(storage, syntheticDoc(), NOW)
    const later = new Date(NOW.getTime() + 60_000)
    storage.data.set(KEY, 'other garbage')
    loadDoc(storage, syntheticDoc(), later)
    expect(storage.keys('french-fun/backup/')).toEqual([BACKUP])
    expect(JSON.parse(storage.data.get(BACKUP) ?? '')).toEqual({ savedAt: later.toISOString(), raw: 'other garbage' })
  })

  it('does not back up an unreadable value above the size cap and starts fresh', () => {
    const raw = 'x'.repeat(MAX_BACKUP_CHARS + 1)
    const storage = new FakeStorage({ [KEY]: raw })
    expect(loadDoc(storage, syntheticDoc(), NOW)).toEqual({
      value: { nickname: '', stars: 0 },
      notices: [{ kind: 'reset', key: KEY, backupKey: null, reason: 'too-large' }],
      writable: true,
    })
    expect(storage.keys('french-fun/backup/')).toEqual([])
  })

  it('backs up an unreadable value of exactly the size cap', () => {
    const storage = new FakeStorage({ [KEY]: 'x'.repeat(MAX_BACKUP_CHARS) })
    expect(loadDoc(storage, syntheticDoc(), NOW).notices).toMatchObject([{ reason: 'unparsable', backupKey: BACKUP }])
  })

  it('reports unavailable storage when reading throws', () => {
    const storage = new FakeStorage({ [KEY]: JSON.stringify({ version: 3, data: { nickname: 'Lou', stars: 1 } }) })
    storage.failReads = true
    expect(loadDoc(storage, syntheticDoc(), NOW)).toEqual({
      value: { nickname: '', stars: 0 },
      notices: [{ kind: 'unavailable' }],
      writable: false,
    })
  })

  it('throws on a document definition with a missing migration', () => {
    const doc: VersionedDoc<V3> = { ...syntheticDoc(), migrations: { 1: (old) => old } }
    expect(() => loadDoc(new FakeStorage(), doc, NOW)).toThrow(/missing migration from version 2 to 3/)
  })
})

describe('saveDoc', () => {
  it('writes the current version in an envelope', () => {
    const storage = new FakeStorage()
    expect(saveDoc(storage, syntheticDoc(), { nickname: 'Lou', stars: 2 })).toBeNull()
    expect(JSON.parse(storage.data.get(KEY) ?? '')).toEqual({ version: 3, data: { nickname: 'Lou', stars: 2 } })
  })

  it('reports save-failed when the write throws', () => {
    const storage = new FakeStorage()
    storage.failWrites.add(KEY)
    expect(saveDoc(storage, syntheticDoc(), { nickname: 'Lou', stars: 2 })).toEqual({ kind: 'save-failed', key: KEY })
  })

  it('throws on a value that fails the schema instead of storing it', () => {
    const storage = new FakeStorage()
    expect(() => saveDoc(storage, syntheticDoc(), { nickname: 'Lou' } as V3)).toThrow()
    expect(storage.data.size).toBe(0)
  })

  it('round-trips through loadDoc', () => {
    const storage = new FakeStorage()
    saveDoc(storage, syntheticDoc(), { nickname: 'Lou', stars: 2 })
    expect(loadDoc(storage, syntheticDoc(), NOW).value).toEqual({ nickname: 'Lou', stars: 2 })
  })
})

describe('backupKey', () => {
  it('puts the key under the backup prefix', () => {
    expect(backupKey('french-fun/global')).toBe('french-fun/backup/french-fun/global')
  })
})
