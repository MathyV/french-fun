# Progress storage

Progress lives in the browser's `localStorage`, one profile per device (see [PLAN.md](PLAN.md), section 7
"Storage"). The code is in `src/core/progress/`: plain TypeScript without DOM types, so it runs in Node and in the
tests.

| File | Does |
|---|---|
| `storage.ts` | `KeyValueStorage`, `VersionedDoc`, `loadDoc`, `saveDoc`, `StorageNotice` |
| `schema.ts` | Keys, current versions, Valibot schemas and migrations of the stored documents |
| `store.ts` | `createProgressStore`: loads on first use, records answers and rounds, saves, reports notices |
| `day.ts` | Local calendar days (`localDay`, `addDays`, `daysBetween`) |

## Keys and documents

Every value is stored as JSON `{ "version": n, "data": ... }`.

| Key | Document | Current version |
|---|---|---|
| `french-fun/global` | Global progress, shared by all proefwerken | 1 |
| `french-fun/progress/<schoolyear>/<id>` | Progress of one proefwerk, e.g. `french-fun/progress/2026-2027/proefwerk-1` | 1 |
| `french-fun/backup/<key>/<ISO time>` | Raw value of `<key>` that could not be loaded, as it was | none |

A day is a local calendar day `YYYY-MM-DD`. XP is a non-negative number (interaction factors make it fractional).

### Global, version 1

```ts
{
  totalXp: number
  settings: { muted: boolean; autoSpeak: boolean }   // empty: muted false, autoSpeak true
}
```

### Proefwerk, version 1

```ts
{
  xp: number
  items: Record<ItemKey, { box: 1..5; due: Day; last: Day; seen: number; wrong: number }>
  rules: Record<RuleId, { box: 1..5; due: Day; last: Day; wrong: number; right: number }>
  exercises: Record<ExerciseId, { plays: number; last: Day }>
}
```

Item keys are the generator keys (`vocab:echarpe:nl-fr`). Rule and exercise ids are content ids (kebab-case).

## Loading and failures

Storage failures are never silent. Each one becomes a `StorageNotice` that the UI shows in Dutch.

```mermaid
flowchart TD
  A[getItem key] -->|throws| U[unavailable: in memory only]
  A -->|null| E[empty document, no notice]
  A -->|text| P{JSON with version and data?}
  P -->|not JSON| B[reason unparsable]
  P -->|no envelope| B2[reason invalid]
  P -->|yes| V{version}
  V -->|newer than the app| B3[reason newer-version]
  V -->|older or current| M[migrate step by step]
  M -->|a migration throws| B4[reason migration-failed]
  M --> S{schema}
  S -->|fails| B5[reason invalid]
  S -->|passes| OK[loaded]
  B & B2 & B3 & B4 & B5 --> W{write raw text to backup key}
  W -->|ok| R[reset notice with backupKey, start empty]
  W -->|throws| F[backup-failed: start empty, key read-only]
```

| Notice | When | Afterwards |
|---|---|---|
| `reset` (with `reason` and `backupKey`) | The stored value could not be loaded | The raw text is under `backupKey`; the document starts empty and the next save replaces the original |
| `backup-failed` | As `reset`, but writing the backup threw | The document starts empty and the key is read-only for the session, so the original is never overwritten |
| `save-failed` | `setItem` threw (quota exceeded, storage blocked), or a save of a read-only key was skipped | The value stays in memory. Reported once per key until a save of that key succeeds again; a read-only key reports its skipped saves once |
| `unavailable` | No storage (`null`) or `getItem` threw (private mode, storage disabled) | Everything stays in memory for the session. Reported once |

`ProgressStore.notices()` returns every notice of the session, including those raised while loading the global
document when the store was created, before any subscriber existed. `subscribe` reports new notices and every
change.

A value that fails its schema when saved, or that `recordAnswer` or `updateSettings` would produce, is a bug: it
throws and the stored and in-memory values stay as they were.

## Several tabs

The store does not poll. The UI passes the key of the browser `storage` event to `reload(key)`; `null` (the other
tab cleared the storage) re-reads every loaded key. A key the store has not loaded is ignored. A reload re-reads
the key as on first use, with the same notices, and emits `changed`.

## Recording answers

`createProgressStore(storage, clock, applyAnswer)` takes the spaced-repetition update as a pure function
`AnswerUpdate = (state: { items, rules }, record: AnswerRecord, today: Day) => { items, rules }`, implemented by
the Leitner rules in `leitner.ts`. The store adds `record.xp` to the proefwerk's `xp` and to the global
`totalXp`, saves both documents and emits `changed`. `recordRoundEnd(pwKey, exerciseId)` counts a play of the
exercise. `clock` gives the current time: `today` is its local day.

## Adding a migration

Change a stored shape only with a version bump. For a document at version `n`:

1. Leave `tests/fixtures/storage/<global|progress>-v<n>.json` as it is: it is what devices hold today.
2. Change the schema and set `version` to `n + 1` (`GLOBAL_DOC.version` or `PROEFWERK_DOC_VERSION`).
3. Add `migrations[n]`: a function from version `n` data to version `n + 1` data. Validate its input with the old
   shape and throw when it does not match; a throwing migration leads to a `reset` with reason `migration-failed`.
   Keep every older migration: a device may still hold version 1.
4. Add `tests/fixtures/storage/<name>-v<n + 1>.json`. `tests/progress-fixtures.test.ts` loads every fixture from
   version 1 to the current one and expects no notice; `loadDoc` throws when a migration in the chain is missing.

A schema change that an existing fixture no longer matches fails that test, so a change without a version bump
cannot go unnoticed.
