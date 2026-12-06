// The exercises of every registered proefwerk (hidden ones too), run through the shipped generators and the session as a round would be.
import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import { ItemsPerRoundSchema, MIN_SEEDS, mulberry32, NO_TOPIC, prepareExercise } from '../src/core/generators/index.ts'
import { buildRound, selectSeeds } from '../src/core/session/index.ts'
import type { ProefwerkProgress } from '../src/core/progress/index.ts'
import { ALL_PROEFWERKEN, proefwerkKey } from './support/real-content.ts'

const EMPTY_PROGRESS: ProefwerkProgress = { xp: 0, items: {}, rules: {}, exercises: {} }
const TODAY = '2026-09-15'
const RNG_SEEDS = [1, 2, 3, 4, 5]

describe.each(ALL_PROEFWERKEN.map((content) => [proefwerkKey(content), content] as const))('%s exercises', (_key, content) => {
  it.runIf(content.entry.visible)('has exercises', () => {
    expect(content.exercises.length).toBeGreaterThan(0)
  })

  for (const exercise of content.exercises) {
    describe(exercise.id, () => {
      const prepared = prepareExercise(content, exercise)
      const n = v.parse(ItemsPerRoundSchema, (exercise.config as { itemsPerRound?: unknown }).itemsPerRound)
      // The topics the home offers the exercise for: those with MIN_SEEDS of its items.
      const count = (topic: string) => prepared.seeds.filter((seed) => seed.topic === topic).length
      const topics = [
        undefined,
        ...new Set(prepared.seeds.map((seed) => seed.topic).filter((topic) => topic !== NO_TOPIC && count(topic) >= MIN_SEEDS)),
      ]

      it.each(topics)('builds full rounds for topic %s', (topic) => {
        for (const rngSeed of RNG_SEEDS) {
          const rng = mulberry32(rngSeed)
          const seeds = selectSeeds({
            seeds: prepared.seeds,
            progress: EMPTY_PROGRESS,
            today: TODAY,
            rng,
            n,
            filter: topic === undefined ? undefined : { topic },
          })
          expect(seeds.length).toBeGreaterThanOrEqual(Math.min(n, 4))
          const round = buildRound(prepared, seeds, EMPTY_PROGRESS, rng)
          expect(round.steps.length).toBeGreaterThan(0)
          expect(round.phase).toBe('ask')
        }
      })

      it(`builds every item of ${exercise.generator} with each rule it lists so that it practises the rule`, () => {
        for (const seed of prepared.seeds) {
          for (const rule of seed.rules) {
            for (const rngSeed of RNG_SEEDS) {
              expect(prepared.build(seed.key, mulberry32(rngSeed), { rule }).rules, `${seed.key}: ${rule}`).toContain(rule)
            }
          }
        }
      })
    })
  }
})
