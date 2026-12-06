// Seeded randomness for generators, so a round can be replayed and tests are deterministic.
// Node-runnable (see src/core/content/schema.ts).
import type { Rng } from './types.ts'

/** Mulberry32: a small, fast 32-bit generator. Returns numbers in [0, 1). */
export function mulberry32(seed: number): Rng {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Returns a shuffled copy (Fisher-Yates); the input is left unchanged. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const swap = result[i]
    result[i] = result[j]
    result[j] = swap
  }
  return result
}

/** Picks one item. Throws on an empty list. */
export function pick<T>(items: readonly T[], rng: Rng): T {
  if (items.length === 0) throw new Error('cannot pick from an empty list')
  return items[Math.floor(rng() * items.length)]
}
