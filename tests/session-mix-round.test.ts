// Mix rounds ("Mix" on the proefwerk home) on the real proefwerk-1 content: the exercises and seeds they draw from,
// due items first, and playing one to the end through the glue the round screen uses.
import { describe, expect, it } from 'vitest'
import { validateContentTree } from '../src/core/content/validate.ts'
import type { ProefwerkContent } from '../src/core/content/schema.ts'
import { mulberry32, prepareExercise } from '../src/core/generators/index.ts'
import type { Seed } from '../src/core/generators/index.ts'
import { createProgressStore, leitnerUpdate } from '../src/core/progress/index.ts'
import type { AnswerRecord, ItemProgress, ProefwerkProgress } from '../src/core/progress/index.ts'
import { answerXp, buildMixRound, currentStep, MIX_ROUND_SIZE, mixPools } from '../src/core/session/index.ts'
import type { Round, SingleStep } from '../src/core/session/index.ts'
import { tiles } from '../src/ui/home.ts'
import {
  playAnswer,
  playedExerciseId,
  playNext,
  playRetype,
  roundEnd,
  rulesById,
  startPlay,
  startSourceRound,
  stepBaseXp,
  type Play,
  type RoundSource,
} from '../src/ui/round-view.ts'
import { FakeStorage } from './progress-fake-storage.ts'

const PREFIX = '../content/'
const content: ProefwerkContent | undefined = validateContentTree(
  new Map(
    Object.entries(import.meta.glob<string>('../content/**/*.json', { query: '?raw', import: 'default', eager: true })).map(
      ([path, text]) => [path.slice(PREFIX.length), text],
    ),
  ),
).proefwerken.find((candidate) => candidate.entry.schoolyear === '2026-2027' && candidate.entry.id === 'proefwerk-1')
if (content === undefined) throw new Error('content/2026-2027/proefwerk-1 is missing')

const PW_KEY = '2026-2027/proefwerk-1'
const TODAY = '2026-12-06'
const exercises = content.exercises.map((exercise) => prepareExercise(content, exercise))
const EMPTY: ProefwerkProgress = { xp: 0, items: {}, rules: {}, exercises: {} }
const DUE: ItemProgress = { box: 2, due: '2026-12-01', last: '2026-11-30', seen: 3, wrong: 1 }
const NOT_DUE: ItemProgress = { box: 3, due: '2026-12-20', last: '2026-12-05', seen: 3, wrong: 0 }

function singles(round: Round): SingleStep[] {
  return round.steps.map((step) => {
    if (step.kind !== 'single') throw new Error('a mix round has no match step')
    return step
  })
}

function build(topicId: string | null, seed: number, progress = EMPTY, onlyTyping = false): Round {
  return buildMixRound({ exercises, topicId, progress, today: TODAY, rng: mulberry32(seed), settings: { onlyTyping } })
}

function seedsOf(exerciseId: string): readonly Seed[] {
  const prepared = exercises.find((p) => p.exercise.id === exerciseId)
  if (prepared === undefined) throw new Error(`exercise ${exerciseId} is missing`)
  return prepared.seeds
}

function withItems(keys: readonly string[], item: ItemProgress): ProefwerkProgress {
  return { ...EMPTY, items: Object.fromEntries(keys.map((key) => [key, item])) }
}

describe('mixPools', () => {
  it('offers the exercises the home shows as tiles, with their seeds of the selected topic', () => {
    for (const topicId of [null, ...content.meta.topics.map((topic) => topic.id)]) {
      const pools = mixPools(exercises, topicId)
      expect(pools.map((pool) => pool.prepared.exercise.id), String(topicId)).toEqual(
        tiles(exercises, topicId, EMPTY).map((tile) => tile.exercise.id),
      )
      for (const pool of pools) {
        if (topicId === null) expect(pool.seeds).toBe(pool.prepared.seeds)
        else for (const seed of pool.seeds) expect(seed.topic).toBe(topicId)
      }
    }
  })
})

describe('buildMixRound on the real content', () => {
  it('asks MIX_ROUND_SIZE distinct items, one per exercise while there are more exercises than items', () => {
    for (const seed of [1, 2, 3]) {
      const steps = singles(build(null, seed))
      expect(steps.length).toBe(MIX_ROUND_SIZE)
      expect(new Set(steps.map((step) => step.item.key)).size).toBe(MIX_ROUND_SIZE)
      expect(new Set(steps.map((step) => step.item.exerciseId)).size).toBe(MIX_ROUND_SIZE)
    }
  })

  it('keeps to the selected topic and spreads over its exercises', () => {
    for (const topic of content.meta.topics) {
      const pools = mixPools(exercises, topic.id)
      if (pools.length === 0) continue
      const steps = singles(build(topic.id, 4))
      for (const step of steps) expect(seedsOf(step.item.exerciseId).find((s) => s.key === step.item.key)?.topic).toBe(topic.id)
      expect(new Set(steps.map((step) => step.item.exerciseId)).size, topic.id).toBe(Math.min(pools.length, steps.length))
    }
  })

  it('asks every due item before any other, across exercises', () => {
    const due = [...seedsOf('voorzetsels').slice(0, 3), ...seedsOf('passe-compose').slice(0, 2)].map((seed) => seed.key)
    const progress = withItems(due, DUE)
    for (const seed of [1, 2, 3]) {
      const keys = singles(build(null, seed, progress)).map((step) => step.item.key)
      for (const key of due) expect(keys).toContain(key)
    }
  })

  it('fills the round with due items of one exercise when there are enough, before new items of others', () => {
    const due = seedsOf('werkwoorden-vervoegen').slice(0, MIX_ROUND_SIZE + 2).map((seed) => seed.key)
    const progress = withItems(due, DUE)
    for (const seed of [1, 2]) {
      for (const step of singles(build(null, seed, progress))) expect(due).toContain(step.item.key)
    }
  })

  it('prefers new items over items that are not due yet', () => {
    const notDue = seedsOf('voorzetsels').map((seed) => seed.key)
    const keys = singles(build('d1-er1-voorzetsels', 5, withItems(notDue, NOT_DUE))).map((step) => step.item.key)
    expect(keys.some((key) => !notDue.includes(key))).toBe(true)
  })

  it('plans every item with its own exercise interactions and types with "Alleen typen"', () => {
    for (const step of singles(build(null, 6, EMPTY, true))) {
      const exercise = exercises.find((p) => p.exercise.id === step.item.exerciseId)?.exercise
      expect(exercise?.interactions).toContain(step.interaction)
      if (step.item.interactions.includes('type') && exercise?.interactions.includes('type')) expect(step.interaction).toBe('type')
    }
  })

  it('is the same for the same rng', () => {
    const keys = (round: Round) => singles(round).map((step) => `${step.item.key}:${step.interaction}`)
    expect(keys(build(null, 9))).toEqual(keys(build(null, 9)))
  })
})

describe('a whole mix round as the screen plays it', () => {
  it('earns XP from each item own exercise, stores every answer and counts no play', () => {
    const store = createProgressStore(new FakeStorage(), () => new Date(`${TODAY}T12:00:00`), leitnerUpdate)
    const source: RoundSource = { kind: 'mix', topic: null }
    const rules = rulesById(content.rules)
    let play: Play = startPlay(
      startSourceRound(source, exercises, { progress: store.proefwerk(PW_KEY), today: TODAY, rng: mulberry32(7), onlyTyping: false }),
    )
    expect(play.round.discovery).toBe(1)
    const records: AnswerRecord[] = []
    while (play.round.phase !== 'done') {
      const step = currentStep(play.round)
      if (step.kind !== 'single') throw new Error('a mix round has no match step')
      const baseXp = stepBaseXp(play, exercises)
      expect(baseXp).toBe(exercises.find((p) => p.exercise.id === step.item.exerciseId)?.exercise.baseXp)
      const correct = step.options?.findIndex((option) => option.correct) ?? -1
      const response = step.interaction === 'type' ? { kind: 'text' as const, text: step.item.check.expected } : { kind: 'option' as const, index: correct }
      const result = playAnswer(play, response, baseXp, rules)
      const combo = result.play.round.outcomes.at(-1)?.combo ?? 1
      for (const record of result.records) {
        expect(record.xp).toBe(answerXp({ baseXp, kind: record.outcome, interaction: step.interaction, hints: 0, combo, discovery: 1 }).xp)
        records.push(record)
        store.recordAnswer(PW_KEY, record)
      }
      play = result.play
      if (play.round.phase === 'retype') play = playRetype(play, step.item.check.expected)
      play = playNext(play)
    }
    expect(records.length).toBe(MIX_ROUND_SIZE)

    expect(playedExerciseId(source)).toBeNull()
    store.recordRoundEnd(PW_KEY, playedExerciseId(source), roundEnd(play.round, exercises))
    for (const exercise of Object.values(store.proefwerk(PW_KEY).exercises)) expect(exercise.plays).toBe(0)
    expect(store.global().badges.earned['eerste-ronde']).toBe(TODAY)
  })
})
