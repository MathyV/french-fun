// Dutch texts for storage notices and the banners they become. Storage failures are never silent (docs/PLAN.md,
// section 7): every notice of the session is shown until the student closes it.
import type { StorageNotice } from '../core/progress/index.ts'

export interface NoticeEntry {
  id: number
  notice: StorageNotice
}

export interface Banner {
  kind: StorageNotice['kind']
  text: string
  /** The entries this banner stands for; closing it dismisses them all. */
  ids: number[]
}

const TOO_LARGE_TEXT = 'Je opgeslagen voortgang was beschadigd en is gewist. Geen zorgen: je kunt gewoon opnieuw beginnen!'

const TEXTS: Record<StorageNotice['kind'], string> = {
  reset:
    'Je opgeslagen voortgang kon niet gelezen worden. We hebben een reservekopie bewaard en beginnen opnieuw.',
  'backup-failed':
    'Je opgeslagen voortgang kon niet gelezen worden. We laten hem staan zoals hij was, maar wat je nu oefent, wordt niet opgeslagen.',
  'save-failed':
    'Je voortgang kan niet opgeslagen worden op dit toestel (bijvoorbeeld in privé-modus). Je kunt gewoon verder oefenen, maar als je de pagina sluit, ben je je nieuwe voortgang kwijt.',
  unavailable:
    'Je voortgang kan niet bewaard worden op dit toestel (bijvoorbeeld in privé-modus). Je kunt gewoon oefenen, maar als je de pagina sluit, ben je je voortgang kwijt.',
}

export function noticeText(notice: StorageNotice): string {
  if (notice.kind === 'reset' && notice.backupKey === null) return TOO_LARGE_TEXT
  return TEXTS[notice.kind]
}

/**
 * One banner per notice text (a kind, except that a reset without backup has its own text), in the order they first
 * occurred. A `save-failed` of a key that also has a
 * `backup-failed` is left out: that banner already says nothing is saved.
 */
export function banners(entries: readonly NoticeEntry[]): Banner[] {
  const readOnly = new Set(entries.flatMap(({ notice }) => (notice.kind === 'backup-failed' ? [notice.key] : [])))
  const byText = new Map<string, Banner>()
  for (const { id, notice } of entries) {
    if (notice.kind === 'save-failed' && readOnly.has(notice.key)) continue
    const text = noticeText(notice)
    let banner = byText.get(text)
    if (banner === undefined) {
      banner = { kind: notice.kind, text, ids: [] }
      byText.set(text, banner)
    }
    banner.ids.push(id)
  }
  return [...byText.values()]
}
