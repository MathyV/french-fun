// The progress store of the session (docs/PROGRESS.md), mirrored into Svelte state. Every store change bumps a
// revision that the getters read, so components re-render on answers, round ends and changes from other tabs.
// Other tabs are followed through the browser `storage` event, without polling.
import {
  createProgressStore,
  leitnerUpdate,
  type GlobalProgress,
  type KeyValueStorage,
  type ProefwerkProgress,
  type ProgressStore,
} from '../../core/progress/index.ts'
import type { NoticeEntry } from '../notices.ts'

/** window.localStorage, or null when the browser refuses access (storage disabled, some private modes). */
export function safeLocalStorage(): KeyValueStorage | null {
  try {
    return window.localStorage ?? null
  } catch {
    return null
  }
}

class ProgressState {
  readonly store: ProgressStore
  #revision = $state(0)
  #notices: NoticeEntry[] = $state.raw([])
  #nextId = 0

  constructor() {
    const storage = safeLocalStorage()
    this.store = createProgressStore(storage, () => new Date(), leitnerUpdate)
    // Notices raised while the store loaded the global document, before this subscription existed.
    this.#notices = this.store.notices().map((notice) => ({ id: this.#nextId++, notice }))
    this.store.subscribe((event) => {
      if (event.type === 'changed') this.#revision++
      else this.#notices = [...this.#notices, { id: this.#nextId++, notice: event.notice }]
    })
    window.addEventListener('storage', (event) => {
      // Only our own storage area; sessionStorage events carry another area.
      if (event.storageArea !== null && event.storageArea !== storage) return
      this.store.reload(event.key)
    })
  }

  /**
   * Loads a proefwerk's progress. Call it before the proefwerk is shown: loading can raise notices, which must not
   * change state while a component renders.
   */
  open(pwKey: string): void {
    this.store.proefwerk(pwKey)
  }

  get global(): GlobalProgress {
    void this.#revision
    return this.store.global()
  }

  /** Progress of a proefwerk that `open` has loaded. */
  proefwerk(pwKey: string): ProefwerkProgress {
    void this.#revision
    return this.store.proefwerk(pwKey)
  }

  /** The storage notices of the session that the student has not closed yet, oldest first. */
  get notices(): readonly NoticeEntry[] {
    return this.#notices
  }

  dismiss(ids: readonly number[]): void {
    const closed = new Set(ids)
    this.#notices = this.#notices.filter((entry) => !closed.has(entry.id))
  }
}

export const progress = new ProgressState()
