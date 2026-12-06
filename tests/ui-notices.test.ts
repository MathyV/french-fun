import { describe, expect, it } from 'vitest'
import type { StorageNotice } from '../src/core/progress/index.ts'
import { banners, noticeText, type NoticeEntry } from '../src/ui/notices.ts'

const ALL: StorageNotice[] = [
  { kind: 'reset', key: 'french-fun/global', backupKey: 'french-fun/backup/french-fun/global', reason: 'invalid' },
  { kind: 'backup-failed', key: 'french-fun/global' },
  { kind: 'save-failed', key: 'french-fun/global' },
  { kind: 'unavailable' },
]

function entries(notices: StorageNotice[]): NoticeEntry[] {
  return notices.map((notice, id) => ({ id, notice }))
}

describe('noticeText', () => {
  it('has a distinct Dutch text for every kind', () => {
    const texts = ALL.map(noticeText)
    expect(new Set(texts).size).toBe(ALL.length)
    for (const text of texts) expect(text).toMatch(/voortgang/)
  })
})

describe('noticeText of a reset without backup', () => {
  it('says the progress was cleared', () => {
    const text = noticeText({ kind: 'reset', key: 'french-fun/global', backupKey: null, reason: 'too-large' })
    expect(text).toMatch(/gewist/)
    expect(text).not.toBe(noticeText(ALL[0]))
  })
})

describe('banners', () => {
  it('shows one banner per kind, in order of first occurrence, closing all its notices', () => {
    const result = banners(
      entries([
        { kind: 'save-failed', key: 'french-fun/global' },
        { kind: 'unavailable' },
        { kind: 'save-failed', key: 'french-fun/progress/2026-2027/proefwerk-1' },
      ]),
    )
    expect(result.map((banner) => [banner.kind, banner.ids])).toEqual([
      ['save-failed', [0, 2]],
      ['unavailable', [1]],
    ])
  })

  it('leaves out a save failure of a key whose original could not be backed up', () => {
    const result = banners(
      entries([
        { kind: 'backup-failed', key: 'french-fun/global' },
        { kind: 'save-failed', key: 'french-fun/global' },
        { kind: 'save-failed', key: 'french-fun/progress/2026-2027/proefwerk-1' },
      ]),
    )
    expect(result.map((banner) => [banner.kind, banner.ids])).toEqual([
      ['backup-failed', [0]],
      ['save-failed', [2]],
    ])
  })

  it('shows nothing without notices', () => {
    expect(banners([])).toEqual([])
  })
})
