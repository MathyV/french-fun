// Hand-built items and exercises for round and feedback tests, independent of the real generators.
import type { Exercise, Interaction } from '../../src/core/content/schema.ts'
import type { Item, PreparedExercise, Seed, SortGroup } from '../../src/core/generators/index.ts'
import type { ProefwerkProgress } from '../../src/core/progress/index.ts'
import type { Response, SingleStep } from '../../src/core/session/index.ts'

/** A vocab-like item: nl -> fr with three distractors, one of them diagnosing `noun-gender`. */
export function vocabItem(id: string, fr: string, nl: string, interactions: readonly Interaction[] = ['choice', 'match', 'type']): Item {
  return {
    key: `vocab:${id}`,
    topic: 'kleding',
    exerciseId: 'woorden',
    prompt: { kind: 'translate', from: 'nl', text: nl },
    check: { expected: fr },
    derivation: [],
    rules: ['noun-gender'],
    distractors: [
      { text: `x-${fr}`, rules: ['noun-gender'] },
      { text: `y-${fr}`, rules: [], gloss: { fr: `y-${fr}`, nl: `iets anders dan ${nl}` } },
      { text: `z-${fr}`, rules: [] },
      { text: `w-${fr}`, rules: [] },
    ],
    pair: { left: nl, right: fr },
    french: fr,
    interactions,
  }
}

export const GENDER_GROUPS: readonly SortGroup[] = [
  { id: 'm', label: 'un (mannelijk)' },
  { id: 'f', label: 'une (vrouwelijk)' },
]

/** A vocab-like item that is also sorted by gender: its card is the bare word, a wrong group breaks `noun-gender`. */
export function genderItem(id: string, fr: string, nl: string, interactions: readonly Interaction[] = ['choice', 'match', 'sort', 'type']): Item {
  const [article, ...word] = fr.split(' ')
  const group = article === 'une' ? 'f' : 'm'
  return {
    ...vocabItem(id, fr, nl, interactions),
    sort: { card: word.join(' '), group, groups: GENDER_GROUPS, wrong: { [group === 'm' ? 'f' : 'm']: ['noun-gender'] } },
  }
}

/** A conjugation-like typed item: je me lève, with a diagnosed candidate and an accent-rule candidate. */
export function leverItem(): Item {
  return {
    key: 'conj:se-lever:present:je',
    topic: 'werkwoorden',
    exerciseId: 'woorden',
    prompt: { kind: 'question', text: 'se lever, je' },
    check: {
      expected: 'je me lève',
      candidates: [
        { text: 'je me leve', rules: ['stem-acheter'] },
        { text: 'je me lèves', rules: ['person-form'], facts: { person: 'tu' } },
      ],
    },
    derivation: [
      { rule: 'subject-person', part: 'subject', input: 'je', output: 'je', applied: true, because: 'subject', flipped: false, facts: {} },
      {
        rule: 'stem-acheter',
        part: 'verb',
        input: 'lev',
        output: 'lèv',
        applied: true,
        because: 'boot-person',
        flipped: false,
        facts: { person: 'je', verb: 'se lever' },
      },
      { rule: 'present-er', part: 'verb', input: 'lèv', output: 'lève', applied: true, because: 'group', flipped: false, facts: { person: 'je', ending: 'e' } },
      { rule: 'reflexive-pronoun', part: 'reflexive', input: 'je', output: 'me', applied: true, because: 'pronominal', flipped: false, facts: {} },
      { rule: 'elision-reflexive', part: 'reflexive', input: 'me', output: 'me', applied: false, because: 'consonant', flipped: false, facts: { next: 'lève' } },
    ],
    rules: ['stem-acheter', 'person-form'],
    distractors: [{ text: 'je me lèves', rules: ['person-form'], facts: { person: 'tu' } }],
    french: 'je me lève',
    interactions: ['type'],
  }
}

export function exercise(interactions: readonly Interaction[]): Exercise {
  return { id: 'woorden', title: 'Woorden', icon: 'x', generator: 'vocab', interactions: [...interactions], config: {}, baseXp: 10 }
}

export function prepared(items: readonly Item[], interactions: readonly Interaction[]): PreparedExercise {
  const byKey = new Map(items.map((item) => [item.key, item]))
  return {
    exercise: exercise(interactions),
    seeds: items.map((item) => ({ key: item.key, topic: item.topic, rules: item.rules })),
    build(key) {
      const item = byKey.get(key)
      if (item === undefined) throw new Error(`unknown key ${key}`)
      return item
    },
  }
}

export function seedsOf(p: PreparedExercise): Seed[] {
  return [...p.seeds]
}

/** Progress with the given items in the given boxes, and the given typing history of the exercise `woorden`. */
export function progressWith(boxes: Readonly<Record<string, number>>, typed?: readonly boolean[]): ProefwerkProgress {
  return {
    xp: 0,
    items: Object.fromEntries(
      Object.entries(boxes).map(([key, box]) => [key, { box, due: '2026-12-01', last: '2026-12-01', seen: 1, wrong: 0 }]),
    ),
    rules: {},
    exercises: typed === undefined ? {} : { woorden: { plays: 1, last: '2026-12-01', typed: [...typed] } },
  }
}

/** Progress whose typing history makes every item below box 4 recognised: four wrong first typed answers. */
export const STRUGGLING: ProefwerkProgress = progressWith({}, [false, false, false, false])

export const EMPTY_PROGRESS: ProefwerkProgress = { xp: 0, items: {}, rules: {}, exercises: {} }

/**
 * A negated conjugation-like item that can be chosen, built from tiles or typed: je ne me lève pas, with the
 * misplaced negation as a diagnosed candidate and a wrong tile `te`.
 */
export function negatedLeverItem(): Item {
  return {
    key: 'conj:se-lever:present:je-pas',
    topic: 'werkwoorden',
    exerciseId: 'woorden',
    prompt: { kind: 'conjugate', subject: { pronoun: 'je' }, verbLabel: 'se lever', verbNl: 'opstaan', tense: 'present', negation: 'pas' },
    check: {
      expected: 'je ne me lève pas',
      candidates: [
        { text: 'je me ne lève pas', rules: ['negation-reflexive'] },
        { text: 'je ne te lève pas', rules: ['reflexive-pronoun'] },
      ],
    },
    derivation: [],
    rules: ['negation-reflexive', 'reflexive-pronoun'],
    distractors: [
      { text: 'je me ne lève pas', rules: ['negation-reflexive'] },
      { text: 'je ne te lève pas', rules: ['reflexive-pronoun'] },
      { text: 'je ne me lèves pas', rules: ['person-form'] },
    ],
    tiles: { answer: ['je', 'ne', 'me', 'lève', 'pas'], distractors: ['te'] },
    french: 'je ne me lève pas',
    interactions: ['choice', 'tiles', 'type'],
  }
}

/** The right answer to a single step: the expected text, the answer's tiles in order, or the correct option. */
export function rightResponse(step: SingleStep): Response {
  if (step.interaction === 'type') return { kind: 'text', text: step.item.check.expected }
  if (step.interaction === 'tiles') {
    const tiles = [...(step.tiles ?? [])]
    const order = (step.item.tiles?.answer ?? []).map((word) => {
      const index = tiles.indexOf(word)
      if (index === -1) throw new Error(`item "${step.item.key}" has no tile "${word}"`)
      tiles[index] = ''
      return index
    })
    return { kind: 'tiles', order }
  }
  const index = step.options?.findIndex((option) => option.correct) ?? -1
  if (index === -1) throw new Error(`item "${step.item.key}" has no correct option`)
  return { kind: 'option', index }
}
