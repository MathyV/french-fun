import { describe, expect, it } from 'vitest'
import type { Exercise, Topic } from '../src/core/content/schema.ts'
import type { Seed } from '../src/core/generators/types.ts'
import type { ItemProgress } from '../src/core/progress/index.ts'
import { masteryText, overallMastery, tiles, topicRows, type HomeExercise } from '../src/ui/home.ts'

function exercise(id: string, seeds: Array<[key: string, topic: string]>): HomeExercise {
  const ex: Exercise = {
    id,
    title: `Oefening ${id}`,
    icon: '*',
    generator: 'vocab',
    interactions: ['choice'],
    config: {},
    baseXp: 10,
  }
  return { exercise: ex, seeds: seeds.map(([key, topic]): Seed => ({ key, topic, rules: [] })) }
}

function inBox(box: number): ItemProgress {
  return { box, due: '2026-12-06', last: '2026-12-06', seen: 1, wrong: 0 }
}

const topics: Topic[] = [
  { id: 'landen', label: 'Landen' },
  { id: 'werkwoorden', label: 'Werkwoorden' },
  { id: 'leeg', label: 'Nog niets' },
]

// `woorden` has 4 seeds of landen and 2 of werkwoorden; `vervoegen` has 5 of werkwoorden, one shared with woorden.
const woorden = exercise('woorden', [
  ['l1', 'landen'],
  ['l2', 'landen'],
  ['l3', 'landen'],
  ['l4', 'landen'],
  ['w1', 'werkwoorden'],
  ['w2', 'werkwoorden'],
])
const vervoegen = exercise('vervoegen', [
  ['w1', 'werkwoorden'],
  ['w3', 'werkwoorden'],
  ['w4', 'werkwoorden'],
  ['w5', 'werkwoorden'],
  ['w6', 'werkwoorden'],
])
const exercises = [woorden, vervoegen]

// Mastered: l1 (box 4), w1 (box 5). Not mastered: l2 (box 3). Unseen: the rest.
const progress = { items: { l1: inBox(4), l2: inBox(3), w1: inBox(5) } }

describe('topicRows', () => {
  it('aggregates mastery per topic over all exercises, counting a shared seed once', () => {
    const rows = topicRows(topics, exercises, progress)
    expect(rows.map((row) => row.topic.id)).toEqual(['landen', 'werkwoorden', 'leeg'])
    expect(rows[0].mastery).toEqual({ mastered: 1, total: 4, share: 0.25 })
    expect(rows[1].mastery).toEqual({ mastered: 1, total: 6, share: 1 / 6 })
    expect(rows[2].mastery).toEqual({ mastered: 0, total: 0, share: 0 })
  })
})

describe('overallMastery', () => {
  it('counts every distinct seed of the proefwerk', () => {
    expect(overallMastery(exercises, progress)).toEqual({ mastered: 2, total: 10, share: 0.2 })
  })

  it('is empty without exercises', () => {
    expect(overallMastery([], progress)).toEqual({ mastered: 0, total: 0, share: 0 })
  })
})

describe('tiles', () => {
  it('shows every exercise with its whole mastery when no topic is selected', () => {
    const shown = tiles(exercises, null, progress)
    expect(shown.map((tile) => tile.exercise.id)).toEqual(['woorden', 'vervoegen'])
    expect(shown[0].mastery).toEqual({ mastered: 2, total: 6, share: 2 / 6 })
    expect(shown[1].mastery).toEqual({ mastered: 1, total: 5, share: 0.2 })
  })

  it('hides exercises with fewer than 4 seeds of the selected topic', () => {
    expect(tiles(exercises, 'landen', progress).map((tile) => tile.exercise.id)).toEqual(['woorden'])
    expect(tiles(exercises, 'werkwoorden', progress).map((tile) => tile.exercise.id)).toEqual(['vervoegen'])
    expect(tiles(exercises, 'leeg', progress)).toEqual([])
  })

  it('measures a tile over the seeds of the selected topic', () => {
    expect(tiles(exercises, 'landen', progress)[0].mastery).toEqual({ mastered: 1, total: 4, share: 0.25 })
  })

  it('reads an empty progress as nothing mastered', () => {
    expect(tiles([vervoegen], null, { items: {} })[0].mastery).toEqual({ mastered: 0, total: 5, share: 0 })
  })
})

describe('masteryText', () => {
  it('states the counts in Dutch', () => {
    expect(masteryText({ mastered: 3, total: 12, share: 0.25 })).toBe('3 van 12 onder de knie')
  })

  it('says when there is nothing to practise', () => {
    expect(masteryText({ mastered: 0, total: 0, share: 0 })).toBe('Nog geen oefeningen')
  })
})
