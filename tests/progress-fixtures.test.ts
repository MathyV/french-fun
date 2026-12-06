// Stored documents of every version ever released must keep loading without a reset. A schema change that an old
// document no longer matches fails here until the version is bumped and a migration added. When a version is
// bumped, add a fixture of the new version next to the old ones: a missing fixture fails here too.
import { describe, expect, it } from 'vitest'
import { GLOBAL_DOC, loadDoc, proefwerkDoc } from '../src/core/progress/index.ts'
import type { VersionedDoc } from '../src/core/progress/index.ts'
import { FakeStorage } from './progress-fake-storage.ts'

const NOW = new Date(Date.UTC(2026, 9, 12, 8, 30))
const FIXTURES: Record<string, string> = import.meta.glob('./fixtures/storage/*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const DOCS: { prefix: string; doc: VersionedDoc<unknown> }[] = [
  { prefix: 'global', doc: GLOBAL_DOC },
  { prefix: 'progress', doc: proefwerkDoc('2026-2027/proefwerk-1') },
]

describe('stored fixtures', () => {
  for (const { prefix, doc } of DOCS) {
    for (let version = 1; version <= doc.version; version++) {
      const name = `${prefix}-v${version}.json`
      it(`loads ${name} without a notice`, () => {
        const raw = FIXTURES[`./fixtures/storage/${name}`]
        expect(raw, `fixture ${name}`).toBeTypeOf('string')
        const result = loadDoc(new FakeStorage({ [doc.key]: raw }), doc, NOW)
        expect(result.notices).toEqual([])
        expect(result.writable).toBe(true)
        if (version === doc.version) expect(result.value).toEqual(JSON.parse(raw).data)
      })
    }
  }
})
