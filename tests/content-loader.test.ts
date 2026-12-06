import { describe, expect, it } from 'vitest'
import { loadIndex, loadProefwerk } from '../src/core/content/loader.ts'

describe('content loader', () => {
  it('loads and validates the real index and every registered proefwerk', async () => {
    const index = await loadIndex()
    expect(index.proefwerken.length).toBeGreaterThan(0)
    for (const entry of index.proefwerken) {
      const content = await loadProefwerk(entry)
      expect(entry.preview).toBe(!entry.visible)
      expect(content.entry).toBe(entry)
      expect(content.meta.topics.length).toBeGreaterThan(0)
    }
  })
})
