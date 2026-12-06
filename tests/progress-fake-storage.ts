// In-memory KeyValueStorage for the progress tests, with switches to make reads or writes throw like a browser
// in private mode or with a full quota.
import type { KeyValueStorage } from '../src/core/progress/index.ts'

export class FakeStorage implements KeyValueStorage {
  readonly data = new Map<string, string>()
  /** Keys whose write throws; `'*'` makes every write throw and `'backup'` every write of a backup key. */
  readonly failWrites = new Set<string>()
  failReads = false

  constructor(initial: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(initial)) this.data.set(key, value)
  }

  getItem(key: string): string | null {
    if (this.failReads) throw new Error('SecurityError: storage is disabled')
    return this.data.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    const backup = key.startsWith('french-fun/backup/')
    if (this.failWrites.has('*') || this.failWrites.has(key) || (backup && this.failWrites.has('backup'))) {
      throw new Error('QuotaExceededError')
    }
    this.data.set(key, value)
  }

  keys(prefix: string): string[] {
    return [...this.data.keys()].filter((key) => key.startsWith(prefix))
  }
}
