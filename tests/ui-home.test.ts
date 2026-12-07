import { describe, expect, it } from 'vitest'
import type { Exercise, Rule, Topic } from '../src/core/content/schema.ts'
import type { Seed } from '../src/core/generators/types.ts'
import type { ItemProgress, RuleProgress } from '../src/core/progress/index.ts'
import {
  badgeLabel,
  badgeProgress,
  badgeText,
  dailyGoalText,
  dayText,
  mistakeRows,
  mistakeText,
  DEFAULT_TOPIC_ICON,
  overallProgress,
  percentText,
  questLabel,
  questCountParts,
  questProgressText,
  selectionText,
  streakText,
  tiles,
  topicBoxes,
  type HomeExercise,
} from '../src/ui/home.ts'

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
  { id: 'landen', label: 'Landen', icon: '🗺️' },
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

// Progress: l1 box 4 (0.75), l2 box 3 (0.5), w1 box 5 (1). Unseen: the rest (0).
const progress = { items: { l1: inBox(4), l2: inBox(3), w1: inBox(5) } }

describe('topicBoxes', () => {
  it('aggregates progress per topic over the exercises shown for it, counting a shared seed once', () => {
    const boxes = topicBoxes(topics, exercises, progress)
    expect(boxes.map((box) => box.topic.id)).toEqual(['landen', 'werkwoorden'])
    expect(boxes[0].progress).toEqual({ practised: 2, total: 4, share: 1.25 / 4 })
    // woorden has too few werkwoorden seeds to be shown for that topic, so w2 does not count there.
    expect(boxes[1].progress).toEqual({ practised: 1, total: 5, share: 1 / 5 })
  })

  it('leaves out a topic whose seeds belong only to exercises not shown for it', () => {
    const wide = exercise('wide', [
      ['a1', 'landen'],
      ['a2', 'landen'],
      ['a3', 'landen'],
      ['a4', 'landen'],
      ['b1', 'leeg'],
    ])
    expect(topicBoxes(topics, [wide], progress).map((box) => box.topic.id)).toEqual(['landen'])
  })

  it('leaves out topics without seeds', () => {
    expect(topicBoxes(topics, exercises, progress).some((box) => box.topic.id === 'leeg')).toBe(false)
  })

  it('uses the topic icon, or the default icon', () => {
    expect(topicBoxes(topics, exercises, progress).map((box) => box.icon)).toEqual(['🗺️', DEFAULT_TOPIC_ICON])
  })
})

describe('overallProgress', () => {
  it('averages over every distinct seed of the proefwerk', () => {
    expect(overallProgress(exercises, progress)).toEqual({ practised: 3, total: 10, share: 0.225 })
  })

  it('is empty without exercises', () => {
    expect(overallProgress([], progress)).toEqual({ practised: 0, total: 0, share: 0 })
  })
})

describe('tiles', () => {
  it('shows every exercise with its whole progress when no topic is selected', () => {
    const shown = tiles(exercises, null, progress)
    expect(shown.map((tile) => tile.exercise.id)).toEqual(['woorden', 'vervoegen'])
    expect(shown[0].progress).toEqual({ practised: 3, total: 6, share: 2.25 / 6 })
    expect(shown[1].progress).toEqual({ practised: 1, total: 5, share: 0.2 })
  })

  it('hides exercises with fewer than 4 seeds of the selected topic', () => {
    expect(tiles(exercises, 'landen', progress).map((tile) => tile.exercise.id)).toEqual(['woorden'])
    expect(tiles(exercises, 'werkwoorden', progress).map((tile) => tile.exercise.id)).toEqual(['vervoegen'])
    expect(tiles(exercises, 'leeg', progress)).toEqual([])
  })

  it('measures a tile over the seeds of the selected topic', () => {
    expect(tiles(exercises, 'landen', progress)[0].progress).toEqual({ practised: 2, total: 4, share: 1.25 / 4 })
  })

  it('reads an empty progress as no progress', () => {
    expect(tiles([vervoegen], null, { items: {} })[0].progress).toEqual({ practised: 0, total: 5, share: 0 })
  })
})

describe('percentText', () => {
  const of = (share: number) => percentText({ practised: 1, total: 1, share })

  it('rounds down to a whole percentage', () => {
    expect(of(0.4)).toBe('40%')
    expect(of(0.3125)).toBe('31%')
    expect(of(0.999)).toBe('99%')
    expect(of(1)).toBe('100%')
  })

  it('shows any progress as at least 1%', () => {
    expect(of(0.001)).toBe('1%')
    expect(of(0)).toBe('0%')
  })
})

describe('selectionText', () => {
  const boxes = topicBoxes(topics, exercises, progress)

  it('names the selected topic', () => {
    expect(selectionText(boxes, 'werkwoorden', 'Proefwerk 1')).toBe('Gekozen: Werkwoorden')
  })

  it('names the proefwerk when no topic is selected', () => {
    expect(selectionText(boxes, null, 'Proefwerk 1')).toBe('Gekozen: Proefwerk 1')
  })
})

describe('daily goal and streak texts', () => {
  it('reads today\'s goal', () => {
    expect(dailyGoalText({ xp: 25, goal: 60, reached: false, streak: 0, best: 0 })).toBe('Dagdoel: 25 van 60 XP')
    expect(dailyGoalText({ xp: 72, goal: 60, reached: true, streak: 1, best: 1 })).toBe('Dagdoel gehaald: 72 van 60 XP')
  })

  it('reads the streak', () => {
    expect(streakText(0)).toBe('Nog geen reeks')
    expect(streakText(1)).toBe('Reeks: 1 dag op rij')
    expect(streakText(5)).toBe('Reeks: 5 dagen op rij')
  })
})

describe('badge texts', () => {
  const once = {
    key: 'vijf-per-uur',
    icon: '⏱️',
    name: '5 rondes per uur',
    description: 'Vijf rondes uitgespeeld binnen één uur.',
    levelCount: 1,
    level: 0,
    levelName: null,
    earnedOn: null,
    next: null,
  }
  const counting = {
    key: 'juist-op-rij',
    icon: '🎯',
    name: 'Juist op rij',
    description: 'Antwoorden na elkaar juist, ook over rondes heen.',
    levelCount: 5,
    level: 2,
    levelName: 'zilver' as const,
    earnedOn: '2026-10-05',
    next: { name: 'goud' as const, goal: '50 juist op rij', value: '37', target: '50' },
  }
  const locked = { ...counting, level: 0, levelName: null, earnedOn: null, next: { ...counting.next, name: 'brons' as const, goal: '10 juist op rij', value: '3', target: '10' } }
  const top = { ...counting, level: 5, levelName: 'diamant' as const, next: null }

  it('names a day in Dutch', () => {
    expect(dayText('2026-10-05')).toBe('5 oktober 2026')
    expect(dayText('2027-01-31')).toBe('31 januari 2027')
  })

  it('says in the name whether a badge is earned and which level, not only with colour', () => {
    expect(badgeLabel(once)).toBe('5 rondes per uur: nog niet behaald')
    expect(badgeLabel({ ...once, level: 1, earnedOn: '2026-10-05' })).toBe('5 rondes per uur: behaald')
    expect(badgeLabel(locked)).toBe('Juist op rij: nog niet behaald, 3 van 10 voor brons')
    expect(badgeLabel(counting)).toBe('Juist op rij: zilver, 37 van 50 voor goud')
    expect(badgeLabel(top)).toBe('Juist op rij: diamant, hoogste niveau')
  })

  it('shows the progress toward the next level on the square', () => {
    expect(badgeProgress(counting)).toBe('37/50')
    expect(badgeProgress(top)).toBeNull()
    expect(badgeProgress(once)).toBeNull()
  })

  it('describes the tapped badge with its level, the day it was reached and the next level', () => {
    expect(badgeText(once)).toBe('5 rondes per uur: Vijf rondes uitgespeeld binnen één uur. Nog niet behaald.')
    expect(badgeText({ ...once, level: 1, earnedOn: '2026-10-05' })).toBe(
      '5 rondes per uur: Vijf rondes uitgespeeld binnen één uur. Behaald op 5 oktober 2026.',
    )
    expect(badgeText(locked)).toBe(
      'Juist op rij: Antwoorden na elkaar juist, ook over rondes heen. Nog niet behaald. Brons: 10 juist op rij (nu 3).',
    )
    expect(badgeText(counting)).toBe(
      'Juist op rij: Antwoorden na elkaar juist, ook over rondes heen. Zilver behaald op 5 oktober 2026. Goud: 50 juist op rij (nu 37).',
    )
    expect(badgeText(top)).toBe(
      'Juist op rij: Antwoorden na elkaar juist, ook over rondes heen. Diamant behaald op 5 oktober 2026, het hoogste niveau.',
    )
  })
})

describe('Mijn fouten', () => {
  function card(id: string): Rule {
    return { id, title: `Regel ${id}`, summary: 'Samenvatting.', examples: [{ fr: 'Je suis.', nl: 'Ik ben.' }] }
  }
  function missed(wrong: number): RuleProgress {
    return { box: 1, due: '2026-12-06', last: '2026-12-06', wrong, right: 0 }
  }
  const withRules = (id: string, seeds: Array<[key: string, rules: string[]]>): HomeExercise => ({
    ...exercise(id, []),
    seeds: seeds.map(([key, rules]): Seed => ({ key, topic: 'landen', rules })),
  })
  const pool = [
    withRules('a', [['k1', ['elision-je']], ['k2', ['elision-je', 'negation']]]),
    withRules('b', [['k2', ['elision-je']], ['k3', ['elision-je']]]),
  ]
  const cards = [card('elision-je'), card('negation'), card('zonder-items')]

  it('lists the struggling rules with a card, ranked, with the distinct items that practise each', () => {
    const rules = { negation: missed(1), 'elision-je': missed(3), 'zonder-items': missed(2), 'geen-kaart': missed(9) }
    expect(mistakeRows(cards, pool, { rules }, '2026-12-06')).toEqual([
      { rule: cards[0], wrong: 3, items: 3 },
      { rule: cards[2], wrong: 2, items: 0 },
      { rule: cards[1], wrong: 1, items: 1 },
    ])
  })

  it('is empty when nothing went wrong', () => {
    expect(mistakeRows(cards, pool, { rules: {} }, '2026-12-06')).toEqual([])
  })

  it('shows the number of mistakes, read out in words', () => {
    expect(mistakeText(3)).toEqual({ shown: '3× fout', label: '3 keer fout' })
  })
})

describe('quest texts', () => {
  const quest = { icon: '🏁', text: 'Speel 3 rondes uit', count: 2, goal: 3, done: false, reward: 20 }

  it('shows the progress, or that the quest is done with its reward', () => {
    expect(questProgressText(quest)).toBe('2/3')
    expect(questProgressText({ ...quest, count: 3, done: true })).toBe('Gehaald! +20 XP')
    expect(questCountParts(quest)).toEqual(['2/3'])
    expect(questCountParts({ ...quest, count: 3, done: true })).toEqual(['✓ Gehaald!', '+20 XP'])
  })

  it('reads the task, the progress and the reward to a screen reader', () => {
    expect(questLabel(quest)).toBe('Dagopdracht: Speel 3 rondes uit. 2 van 3, beloning 20 XP.')
    expect(questLabel({ ...quest, count: 3, done: true })).toBe('Dagopdracht: Speel 3 rondes uit. Gehaald, +20 XP verdiend.')
  })
})
