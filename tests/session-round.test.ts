import { describe, expect, it } from 'vitest'
import { INTERACTION_XP } from '../src/core/checker/index.ts'
import { mulberry32 } from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import { answer, buildMultiRound, buildRound, buyHint, currentStep, hintLevels, next, retype, setListening, summary } from '../src/core/session/index.ts'
import type { Round, Step } from '../src/core/session/index.ts'
import {
  EMPTY_PROGRESS,
  GENDER_GROUPS,
  genderItem,
  leverItem,
  negatedLeverItem,
  prepared,
  progressWith,
  seedsOf,
  STRUGGLING,
  vocabItem,
} from './support/session-items.ts'

const BASE_XP = 10

function single(step: Step): Extract<Step, { kind: 'single' }> {
  if (step.kind !== 'single') throw new Error('expected a single step')
  return step
}

function correctIndex(round: Round): number {
  return single(currentStep(round)).options?.findIndex((option) => option.correct) ?? -1
}

function optionIndex(round: Round, text: string): number {
  return single(currentStep(round)).options?.findIndex((option) => option.text === text) ?? -1
}

const echarpe: Item = {
  ...vocabItem('echarpe', 'une écharpe', 'sjaal', ['type']),
  check: { expected: 'une écharpe', alternatives: ['un foulard'], candidates: [{ text: 'un écharpe', rules: ['noun-gender'] }] },
}

/** A round with only the given item, typed. */
function typedRound(item: Item = echarpe): Round {
  const p = prepared([item], ['type'])
  return buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(1))
}

describe('INTERACTION_XP', () => {
  it('weights the interactions as decided (D5)', () => {
    expect(INTERACTION_XP).toEqual({ choice: 1, truefalse: 0.5, match: 0.5, sort: 0.5, tiles: 1.25, type: 1.5, listen: 1.5 })
  })
})

describe('buildRound: interaction per item', () => {
  const item = vocabItem('bonnet', 'un bonnet', 'muts')
  /** Draws 0.5 every time: typed from box 3 (share 0.7), recognised below. */
  const half = () => 0.5

  it('types an item that can be typed or chosen when its draw is below the typing share of its box', () => {
    const p = prepared([item, vocabItem('gant', 'un gant', 'handschoen'), vocabItem('pull', 'un pull', 'trui')], ['choice', 'type'])
    const round = buildRound(p, seedsOf(p), progressWith({ 'vocab:gant': 3, 'vocab:pull': 2 }), half)
    expect(round.steps.map((step) => single(step).interaction)).toEqual(['choice', 'type', 'choice'])
    expect(round.phase).toBe('ask')
    const [chosen, typed] = round.steps.map(single)
    expect(chosen.mix).toMatchObject({ draw: 0.5, box: 1, recognise: { interaction: 'choice' } })
    expect(chosen.options).toBe(chosen.mix?.recognise?.options)
    expect(typed.options).toBeUndefined()
    expect(typed.mix?.recognise?.options.filter((option) => option.correct)).toEqual([{ text: 'un gant', correct: true }])
  })

  it('uses the only interaction that fits both item and exercise, without a mix', () => {
    const p = prepared([item, leverItem()], ['choice', 'type'])
    const round = buildRound(p, seedsOf(p), EMPTY_PROGRESS, half)
    const onlyChoice = buildRound(prepared([item], ['choice']), [seedsOf(p)[0]], progressWith({ 'vocab:bonnet': 5 }), half)
    expect(single(onlyChoice.steps[0]).interaction).toBe('choice')
    expect(single(onlyChoice.steps[0]).mix).toBeUndefined()
    expect(single(round.steps[1]).interaction).toBe('type')
    expect(single(round.steps[1]).mix).toBeUndefined()
  })

  it('throws when nothing fits', () => {
    const p = prepared([leverItem()], ['choice'])
    expect(() => buildRound(p, seedsOf(p), EMPTY_PROGRESS, half)).toThrow(/fits none/)
  })

  it("lowers the typing share by the exercise's typing history", () => {
    const p = prepared([item, vocabItem('gant', 'un gant', 'handschoen')], ['choice', 'type'])
    const boxes = { 'vocab:bonnet': 3, 'vocab:gant': 5 }
    const interactions = (typed: boolean[], draw = 0.5) =>
      buildRound(p, seedsOf(p), progressWith(boxes, typed), () => draw).steps.map((s) => single(s).interaction)
    // Shares by box 3 and 5: 0.7 and 1; at 50% accuracy 0.35 and 0.5; at 0% 0 and 0.5.
    expect(interactions([])).toEqual(['type', 'type'])
    expect(interactions([true, false, true, false], 0.3)).toEqual(['type', 'type'])
    expect(interactions([true, false, true, false], 0.4)).toEqual(['choice', 'type'])
    expect(interactions([false, false, false, false], 0.4)).toEqual(['choice', 'type'])
    expect(interactions([false, false, false, false], 0.6)).toEqual(['choice', 'choice'])
  })

  it('types every item that fits type with "Alleen typen", and keeps the others', () => {
    const frNl = vocabItem('gant', 'un gant', 'handschoen', ['choice', 'match'])
    const p = prepared([item, frNl], ['choice', 'match', 'type'])
    const round = buildRound(p, seedsOf(p), STRUGGLING, () => 0.99, { onlyTyping: true })
    expect(round.steps.map((step) => single(step).interaction)).toEqual(['type', 'choice'])
    expect(round.steps.map((step) => single(step).mix)).toEqual([undefined, undefined])
  })

  it('builds a choice of the correct answer and three distractors, most plausible first, shuffled', () => {
    const p = prepared([item], ['choice'])
    const step = single(buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(7)).steps[0])
    const texts = step.options?.map((option) => option.text) ?? []
    expect([...texts].sort()).toEqual(['un bonnet', 'x-un bonnet', 'y-un bonnet', 'z-un bonnet'])
    expect(step.options?.filter((option) => option.correct).map((option) => option.text)).toEqual(['un bonnet'])
    const same = single(buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(7)).steps[0])
    expect(same.options).toEqual(step.options)
  })

  it('keeps fixed options for true/false in their order', () => {
    const question: Item = {
      ...vocabItem('q1', 'niet waar', 'Le Mexique is vrouwelijk.', ['truefalse']),
      key: 'theory:q1',
      fixedOptions: ['waar', 'niet waar'],
      distractors: [],
    }
    const p = prepared([question], ['choice', 'truefalse', 'type'])
    const step = single(buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(1)).steps[0])
    expect(step.interaction).toBe('truefalse')
    expect(step.options).toEqual([
      { text: 'waar', correct: false, distractor: { text: 'waar', rules: [] } },
      { text: 'niet waar', correct: true },
    ])
  })
})

describe('answer: XP per outcome kind', () => {
  const typed = (text: string) => answer(typedRound(), { kind: 'text', text }, BASE_XP).outcomes[0]

  it('scores typed answers with factor 1.5', () => {
    expect(typed('une écharpe')).toMatchObject({ kind: 'exact', xp: 15 })
    expect(typed('un foulard')).toMatchObject({ kind: 'alternative', xp: 15 })
    expect(typed('une echarpe')).toMatchObject({ kind: 'accent', xp: 8 })
    expect(typed('une écharpr')).toMatchObject({ kind: 'typo', xp: 8 })
    expect(typed('un écharpe')).toMatchObject({ kind: 'diagnosis', xp: 0, diagnosedRules: ['noun-gender'] })
    expect(typed('un chapeau')).toMatchObject({ kind: 'wrong', xp: 0, diagnosedRules: [] })
  })

  it('scores choice answers: exact, diagnosis by the distractor rules, wrong', () => {
    const p = prepared([vocabItem('bonnet', 'un bonnet', 'muts')], ['choice'])
    const round = buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(3))
    const pickText = (text: string) => answer(round, { kind: 'option', index: optionIndex(round, text) }, BASE_XP).outcomes[0]
    expect(answer(round, { kind: 'option', index: correctIndex(round) }, BASE_XP).outcomes[0]).toMatchObject({ kind: 'exact', xp: 10 })
    expect(pickText('x-un bonnet')).toMatchObject({ kind: 'diagnosis', xp: 0, diagnosedRules: ['noun-gender'] })
    expect(pickText('x-un bonnet').chosen?.rules).toEqual(['noun-gender'])
    expect(pickText('z-un bonnet')).toMatchObject({ kind: 'wrong', xp: 0, diagnosedRules: [] })
  })

  it('scores a true/false answer with factor 0.5', () => {
    const question: Item = { ...vocabItem('q', 'waar', 'vraag', ['truefalse']), fixedOptions: ['waar', 'niet waar'] }
    const p = prepared([question], ['truefalse'])
    const round = buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(1))
    expect(answer(round, { kind: 'option', index: 0 }, BASE_XP).outcomes[0]).toMatchObject({ kind: 'exact', xp: 5, interaction: 'truefalse' })
  })

  it('judges a bare noun as article: half XP, retype, a mistake that breaks article-required, not a typo', () => {
    const bare: Item = { ...echarpe, withoutArticle: ['echarpe'] }
    const result = answer(typedRound(bare), { kind: 'text', text: 'Écharpe' }, BASE_XP)
    expect(result.outcomes[0]).toMatchObject({ kind: 'article', xp: 8, diagnosedRules: ['article-required'] })
    expect(result.round.phase).toBe('retype')
    expect(result.records[0]).toMatchObject({ outcome: 'article', brokenRules: ['article-required'] })
    expect(answer(typedRound(bare), { kind: 'text', text: 'une echarpe' }, BASE_XP).outcomes[0]).toMatchObject({ kind: 'accent' })
  })

  it('records the first answer with the item rules and the broken rules', () => {
    const { records } = answer(typedRound(), { kind: 'text', text: 'un écharpe' }, BASE_XP)
    expect(records).toEqual([
      {
        itemKey: 'vocab:echarpe',
        outcome: 'diagnosis',
        xp: 0,
        rules: ['noun-gender'],
        brokenRules: ['noun-gender'],
        typed: { exerciseId: 'woorden', correct: false },
      },
    ])
  })

  it('rejects a response that does not fit the step or the phase', () => {
    const round = typedRound()
    expect(() => answer(round, { kind: 'option', index: 0 }, BASE_XP)).toThrow(/text response/)
    const answered = answer(round, { kind: 'text', text: 'une écharpe' }, BASE_XP).round
    expect(() => answer(answered, { kind: 'text', text: 'une écharpe' }, BASE_XP)).toThrow(/phase "feedback"/)
  })
})

describe('answer prefix', () => {
  /** A typed item whose input shows `prefix` in front of it, with the whole answer `expected`. */
  function prefixed(prefix: string, expected: string): Item {
    return { ...vocabItem('vorm', expected, 'vorm', ['type']), check: { expected }, answerPrefix: prefix }
  }

  function given(item: Item, text: string): { given: string; kind: string } {
    const { given, kind } = answer(typedRound(item), { kind: 'text', text }, BASE_XP).outcomes[0]
    return { given, kind }
  }

  it('checks the prefix and the typed text joined by a space', () => {
    expect(given(prefixed('je', "je m'ennuie"), "m'ennuie")).toEqual({ given: "je m'ennuie", kind: 'exact' })
    expect(given(prefixed('je', "je m'ennuie"), "  m'ennuie")).toEqual({ given: "je m'ennuie", kind: 'exact' })
    expect(given(prefixed('je', "je m'ennuie"), "m'ennuies")).toEqual({ given: "je m'ennuies", kind: 'typo' })
  })

  it('joins the typed text directly after a prefix that ends in an apostrophe', () => {
    expect(given(prefixed("j'", "j'habite"), 'habite')).toEqual({ given: "j'habite", kind: 'exact' })
  })

  it('does not add a prefix the student typed too', () => {
    expect(given(prefixed('je', "je m'ennuie"), "je m'ennuie")).toEqual({ given: "je m'ennuie", kind: 'exact' })
    expect(given(prefixed('je', "je m'ennuie"), "Je  m'ennuie.")).toEqual({ given: "Je  m'ennuie.", kind: 'exact' })
    expect(given(prefixed("j'", "j'habite"), 'J’habite')).toEqual({ given: 'J’habite', kind: 'exact' })
    expect(given(prefixed('je', "je m'ennuie"), "je m'ennuies")).toEqual({ given: "je m'ennuies", kind: 'typo' })
  })

  it('reads text that starts like the prefix as the rest when that is right', () => {
    const item = prefixed('nous', 'nous nous reposons')
    expect(given(item, 'nous reposons')).toEqual({ given: 'nous nous reposons', kind: 'exact' })
    expect(given(item, 'nous nous reposons')).toEqual({ given: 'nous nous reposons', kind: 'exact' })
    // Wrong either way: the joined reading, which the screen shows, is the answer.
    expect(given(item, 'nous lavons')).toEqual({ given: 'nous nous lavons', kind: 'wrong' })
  })

  it('reads the retyped text after the prefix too', () => {
    const round = answer(typedRound(prefixed('je', 'je me lève')), { kind: 'text', text: 'me leve' }, BASE_XP).round
    expect(round.phase).toBe('retype')
    expect(retype(round, 'me leve').accepted).toBe(false)
    expect(retype(round, 'me lève').accepted).toBe(true)
    expect(retype(round, 'je me lève').accepted).toBe(true)
  })
})

describe('retype', () => {
  it('asks to retype an almost-right answer and accepts only an exact answer or an alternative', () => {
    let round = answer(typedRound(), { kind: 'text', text: 'une echarpe' }, BASE_XP).round
    expect(round.phase).toBe('retype')
    expect(() => next(round)).toThrow(/phase "retype"/)
    const typo = retype(round, 'une écharpr')
    expect(typo.accepted).toBe(false)
    expect(typo.round.phase).toBe('retype')
    expect(retype(round, 'une echarpe').accepted).toBe(false)
    const ok = retype(round, 'un foulard')
    expect(ok.accepted).toBe(true)
    round = ok.round
    expect(round.phase).toBe('feedback')
    expect(round.outcomes).toHaveLength(1)
  })

  it('goes straight to feedback for a diagnosis or wrong answer', () => {
    expect(answer(typedRound(), { kind: 'text', text: 'un écharpe' }, BASE_XP).round.phase).toBe('feedback')
    expect(answer(typedRound(), { kind: 'text', text: 'xyz' }, BASE_XP).round.phase).toBe('feedback')
  })
})

describe('requeue', () => {
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ ...echarpe, key: `vocab:${id}` }))
  const p = prepared(items, ['type'])

  it('inserts a first-answer mistake three steps later, once, and records the repeat without a box change', () => {
    let round = buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(1))
    const first = answer(round, { kind: 'text', text: 'xyz' }, BASE_XP)
    round = first.round
    expect(first.records).toHaveLength(1)
    expect(round.steps.map((step) => single(step).item.key)).toEqual([
      'vocab:a',
      'vocab:b',
      'vocab:c',
      'vocab:a',
      'vocab:d',
      'vocab:e',
    ])
    expect(round.requeued.has('vocab:a')).toBe(true)

    for (const _ of [1, 2]) {
      round = next(round)
      round = answer(round, { kind: 'text', text: 'une écharpe' }, BASE_XP).round
    }
    round = next(round)
    expect(single(currentStep(round)).item.key).toBe('vocab:a')
    const repeat = answer(round, { kind: 'text', text: 'xyz' }, BASE_XP)
    expect(repeat.outcomes[0].firstAttempt).toBe(false)
    expect(repeat.records).toHaveLength(1)
    expect(repeat.records[0]).toMatchObject({ itemKey: 'vocab:a', xp: repeat.outcomes[0].xp, repeat: true })
    expect(first.records[0]?.repeat).toBeUndefined()
    expect(repeat.round.steps).toHaveLength(6)
  })

  it('gives XP to a correct repeat in a record that changes no box', () => {
    let round = answer(buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(1)), { kind: 'text', text: 'xyz' }, BASE_XP).round
    for (const _ of [1, 2]) round = answer(next(round), { kind: 'text', text: 'une écharpe' }, BASE_XP).round
    const repeat = answer(next(round), { kind: 'text', text: 'une écharpe' }, BASE_XP)
    // The third correct step in a row: 15 XP with the x1.5 combo.
    expect(repeat.outcomes[0]).toMatchObject({ kind: 'exact', xp: 23, bonus: 8, combo: 1.5, firstAttempt: false })
    expect(repeat.records).toMatchObject([{ xp: 23, repeat: true }])
  })

  it('appends the repeat when fewer than three steps follow', () => {
    const p2 = prepared(items.slice(0, 2), ['type'])
    const round = answer(buildRound(p2, seedsOf(p2), EMPTY_PROGRESS, mulberry32(1)), { kind: 'text', text: 'xyz' }, BASE_XP).round
    expect(round.steps.map((step) => single(step).item.key)).toEqual(['vocab:a', 'vocab:b', 'vocab:a'])
  })
})

describe('match step', () => {
  const words = [
    vocabItem('bonnet', 'un bonnet', 'muts'),
    vocabItem('gant', 'un gant', 'handschoen'),
    vocabItem('typed', 'un pull', 'trui', ['type']),
    vocabItem('echarpe', 'une écharpe', 'sjaal'),
    vocabItem('jupe', 'une jupe', 'rok'),
    vocabItem('robe', 'une robe', 'jurk'),
  ]
  const p = prepared(words, ['choice', 'match', 'type'])

  it('joins the first four choice items with a pair into one step at the place of the first', () => {
    const round = buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5))
    expect(round.steps.map((step) => step.kind)).toEqual(['match', 'single', 'single'])
    const step = round.steps[0]
    if (step.kind !== 'match') throw new Error('expected match')
    expect(step.items.map((item) => item.key)).toEqual(['vocab:bonnet', 'vocab:gant', 'vocab:echarpe', 'vocab:jupe'])
    expect([...step.right].sort()).toEqual(['un bonnet', 'un gant', 'une jupe', 'une écharpe'].sort())
    expect(round.steps.slice(1).map((s) => single(s).item.key)).toEqual(['vocab:typed', 'vocab:robe'])
  })

  it('builds no match step without match in the exercise, or with fewer than four fitting items', () => {
    const noMatch = prepared(words, ['choice', 'type'])
    expect(buildRound(noMatch, seedsOf(noMatch), STRUGGLING, mulberry32(5)).steps.every((s) => s.kind === 'single')).toBe(true)
    const recalled = buildRound(p, seedsOf(p), progressWith({ 'vocab:jupe': 5, 'vocab:robe': 5 }), mulberry32(5))
    expect(recalled.steps.every((s) => s.kind === 'single')).toBe(true)
  })

  it('skips an item whose side repeats an earlier pair', () => {
    const twin = { ...vocabItem('muts2', 'un bonnet', 'wintermuts'), key: 'vocab:muts2' }
    const p2 = prepared([words[0], twin, words[1], words[3], words[4]], ['choice', 'match'])
    const step = buildRound(p2, seedsOf(p2), STRUGGLING, mulberry32(5)).steps[0]
    if (step.kind !== 'match') throw new Error('expected match')
    expect(step.items.map((item) => item.key)).not.toContain('vocab:muts2')
  })

  const rightPairs = [
    { itemKey: 'vocab:bonnet', right: 'un bonnet' },
    { itemKey: 'vocab:gant', right: 'un gant' },
    { itemKey: 'vocab:echarpe', right: 'une écharpe' },
    { itemKey: 'vocab:jupe', right: 'une jupe' },
  ]

  it('counts a match step as one step of the streak, correct only when every pair is right', () => {
    const round = { ...buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5)), streak: 2 }
    const right = answer(round, { kind: 'pairs', pairs: rightPairs }, BASE_XP)
    expect(right.round.streak).toBe(3)
    for (const outcome of right.outcomes) expect(outcome).toMatchObject({ xp: 8, bonus: 3, combo: 1.5 })
    const swapped = [{ ...rightPairs[0], right: 'un gant' }, { ...rightPairs[1], right: 'un bonnet' }, rightPairs[2], rightPairs[3]]
    const partly = answer(round, { kind: 'pairs', pairs: swapped }, BASE_XP)
    expect(partly.round.streak).toBe(0)
    expect(partly.outcomes.map((outcome) => [outcome.xp, outcome.combo])).toEqual([
      [0, 1],
      [0, 1],
      [5, 1],
      [5, 1],
    ])
  })

  it('judges all pairs at once, one first answer per item', () => {
    const round = buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5))
    const result = answer(round, { kind: 'pairs', pairs: [...rightPairs].reverse() }, BASE_XP)
    expect(result.outcomes.map((outcome) => outcome.itemKey)).toEqual(rightPairs.map((pair) => pair.itemKey))
    for (const outcome of result.outcomes) expect(outcome).toMatchObject({ kind: 'exact', xp: 5, interaction: 'match', firstAttempt: true })
    expect(result.records).toHaveLength(4)
    for (const record of result.records) expect(record.repeat).toBeUndefined()
    expect(result.round.phase).toBe('feedback')
    expect(result.round.steps).toHaveLength(3)
    expect(single(currentStep(next(result.round))).item.key).toBe('vocab:typed')
  })

  it("asks each wrong pair again later as the item's choice step, and marks that answer a repeat", () => {
    let round = buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5))
    const swapped = [{ itemKey: 'vocab:bonnet', right: 'un gant' }, { itemKey: 'vocab:gant', right: 'un bonnet' }, ...rightPairs.slice(2)]
    const result = answer(round, { kind: 'pairs', pairs: swapped }, BASE_XP)
    expect(result.outcomes.map((outcome) => [outcome.kind, outcome.xp, outcome.given])).toEqual([
      ['wrong', 0, 'un gant'],
      ['wrong', 0, 'un bonnet'],
      ['exact', 5, 'une écharpe'],
      ['exact', 5, 'une jupe'],
    ])
    expect(result.records.map((record) => record.outcome)).toEqual(['wrong', 'wrong', 'exact', 'exact'])
    round = result.round
    expect(round.phase).toBe('feedback')
    expect(round.steps.map((step) => (step.kind === 'single' ? `${step.interaction}:${step.item.key}` : step.kind))).toEqual([
      'match',
      'type:vocab:typed',
      'choice:vocab:robe',
      'choice:vocab:bonnet',
      'choice:vocab:gant',
    ])
    expect(single(round.steps[3]).options?.some((option) => option.correct && option.text === 'un bonnet')).toBe(true)

    round = answer(next(round), { kind: 'text', text: 'un pull' }, BASE_XP).round
    round = answer(next(round), { kind: 'option', index: correctIndex(next(round)) }, BASE_XP).round
    round = next(round)
    expect(single(currentStep(round)).item.key).toBe('vocab:bonnet')
    const retry = answer(round, { kind: 'option', index: correctIndex(round) }, BASE_XP)
    // The third correct step in a row after the match step with wrong pairs: 10 XP with the x1.5 combo.
    expect(retry.outcomes[0]).toMatchObject({ kind: 'exact', xp: 15, combo: 1.5, firstAttempt: false })
    expect(retry.records).toMatchObject([{ xp: 15, repeat: true }])
  })

  it('builds no match step with "Alleen typen"', () => {
    const round = buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5), { onlyTyping: true })
    expect(round.steps.map((step) => (step.kind === 'single' ? step.interaction : step.kind))).toEqual(Array(6).fill('type'))
  })

  it('gives a retry no mix, so a wrong pair comes back as choice', () => {
    const step = buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5)).steps[0]
    if (step.kind !== 'match') throw new Error('expected match')
    expect(step.retries.map((retry) => [retry.interaction, retry.mix])).toEqual(Array(4).fill(['choice', undefined]))
  })

  it('throws for pairs that do not cover every item exactly once', () => {
    const round = buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5))
    const pairs = (list: { itemKey: string; right: string }[]) => () => answer(round, { kind: 'pairs', pairs: list }, BASE_XP)
    expect(pairs(rightPairs.slice(1))).toThrow(/has no pair/)
    expect(pairs([...rightPairs, rightPairs[0]])).toThrow(/more than one pair/)
    expect(pairs([...rightPairs.slice(1), { itemKey: 'vocab:bonnet', right: 'un gant' }])).toThrow(/more than one pair/)
    expect(pairs([...rightPairs.slice(1), { itemKey: 'vocab:robe', right: 'une robe' }])).toThrow(/not in this match step/)
    expect(pairs([...rightPairs.slice(1), { itemKey: 'vocab:bonnet', right: 'une robe' }])).toThrow(/not a right side/)
    expect(() => answer(round, { kind: 'option', index: 0 }, BASE_XP)).toThrow(/needs a pairs response/)
  })
})

describe('sort step', () => {
  const words = [
    genderItem('bonnet', 'un bonnet', 'muts'),
    vocabItem('typed', 'un pull', 'trui', ['type']),
    genderItem('gant', 'un gant', 'handschoen'),
    genderItem('echarpe', 'une écharpe', 'sjaal'),
    vocabItem('plain', 'des lunettes', 'bril', ['choice', 'type']),
    genderItem('jupe', 'une jupe', 'rok'),
    genderItem('robe', 'une robe', 'jurk'),
  ]
  const p = prepared(words, ['choice', 'sort', 'type'])
  const kinds = (round: Round) => round.steps.map((step) => (step.kind === 'single' ? `${step.interaction}:${step.item.key}` : step.kind))

  it('joins the choice items with a sort into one step at the place of the first, with their groups', () => {
    const round = buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5))
    expect(kinds(round)).toEqual(['sort', 'type:vocab:typed', 'choice:vocab:plain'])
    const step = round.steps[0]
    if (step.kind !== 'sort') throw new Error('expected sort')
    expect(step.items.map((item) => item.key)).toEqual(['vocab:bonnet', 'vocab:gant', 'vocab:echarpe', 'vocab:jupe', 'vocab:robe'])
    expect(step.groups).toEqual(GENDER_GROUPS)
    expect(step.retries.map((retry) => [retry.interaction, retry.mix])).toEqual(Array(5).fill(['choice', undefined]))
  })

  it('takes at most six cards, each card once, and only items whose groups are equal', () => {
    const more = ['chapeau', 'manteau', 'pantalon', 'short'].map((id) => genderItem(id, `un ${id}`, id))
    const twin = { ...genderItem('bonnet2', 'un bonnet', 'wintermuts'), key: 'vocab:bonnet2' }
    const other = { ...genderItem('x', 'un x', 'x'), sort: { card: 'x', group: 'a', groups: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], wrong: { b: ['r'] } } }
    const p2 = prepared([words[0], twin, other, ...more, words[2], words[3]], ['choice', 'sort'])
    const step = buildRound(p2, seedsOf(p2), STRUGGLING, mulberry32(5)).steps[0]
    if (step.kind !== 'sort') throw new Error('expected sort')
    expect(step.items.map((item) => item.key)).toEqual(['vocab:bonnet', 'vocab:chapeau', 'vocab:manteau', 'vocab:pantalon', 'vocab:short', 'vocab:gant'])
  })

  it('builds no sort step without sort in the exercise, with "Alleen typen", or with fewer than four fitting items', () => {
    const noSort = prepared(words, ['choice', 'type'])
    expect(buildRound(noSort, seedsOf(noSort), STRUGGLING, mulberry32(5)).steps.every((s) => s.kind === 'single')).toBe(true)
    expect(buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5), { onlyTyping: true }).steps.every((s) => s.kind === 'single')).toBe(true)
    const recalled = buildRound(p, seedsOf(p), progressWith({ 'vocab:jupe': 5, 'vocab:robe': 5 }), mulberry32(5))
    expect(recalled.steps.every((s) => s.kind === 'single')).toBe(true)
  })

  it('builds the sort step and no match step when both fit, and the match step when only it fits', () => {
    const grouped = (items: readonly Item[]) => {
      const both = prepared(items, ['choice', 'match', 'sort', 'type'])
      return buildRound(both, seedsOf(both), STRUGGLING, mulberry32(5)).steps.filter((step) => step.kind !== 'single').map((step) => step.kind)
    }
    expect(grouped(words)).toEqual(['sort'])
    // Without jupe and robe three cards are left: too few for a sort step, enough pairs with hoed for a match step.
    const three = words.filter((item) => item.key !== 'vocab:jupe' && item.key !== 'vocab:robe')
    expect(grouped([...three, vocabItem('chapeau', 'un chapeau', 'hoed')])).toEqual(['match'])
  })

  const right = [
    { itemKey: 'vocab:bonnet', group: 'm' },
    { itemKey: 'vocab:gant', group: 'm' },
    { itemKey: 'vocab:echarpe', group: 'f' },
    { itemKey: 'vocab:jupe', group: 'f' },
    { itemKey: 'vocab:robe', group: 'f' },
  ]

  it('judges all cards at once, one first answer per item worth half the base XP', () => {
    const round = buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5))
    const result = answer(round, { kind: 'groups', placements: [...right].reverse() }, BASE_XP)
    expect(result.outcomes.map((outcome) => outcome.itemKey)).toEqual(right.map((placement) => placement.itemKey))
    for (const outcome of result.outcomes) expect(outcome).toMatchObject({ kind: 'exact', xp: 5, interaction: 'sort', firstAttempt: true })
    expect(result.outcomes[2].given).toBe('une (vrouwelijk)')
    expect(result.records).toHaveLength(5)
    expect(result.records[0]).toMatchObject({ outcome: 'exact', xp: 5, rules: ['noun-gender'], brokenRules: [] })
    expect(result.round.phase).toBe('feedback')
    expect(summary(result.round)).toMatchObject({ correct: 5, total: 5, xp: 25 })
  })

  it('counts a sort step as one step of the streak, correct only when every card is right', () => {
    const round = { ...buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5)), streak: 5, discovery: 1.5 as const }
    const all = answer(round, { kind: 'groups', placements: right }, BASE_XP)
    expect(all.round.streak).toBe(6)
    // 5 XP per card x combo 2 x discovery 1.5.
    for (const outcome of all.outcomes) expect(outcome).toMatchObject({ xp: 15, bonus: 10, combo: 2 })
    const oneWrong = answer(round, { kind: 'groups', placements: [{ itemKey: 'vocab:bonnet', group: 'f' }, ...right.slice(1)] }, BASE_XP)
    expect(oneWrong.round.streak).toBe(0)
    expect(oneWrong.outcomes.map((outcome) => [outcome.xp, outcome.combo])).toEqual([
      [0, 1],
      [8, 1],
      [8, 1],
      [8, 1],
      [8, 1],
    ])
  })

  it("diagnoses a card in a wrong group with the sort's rules and asks it again later as the item's choice step", () => {
    let round = buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5))
    const placements = [{ itemKey: 'vocab:bonnet', group: 'f' }, ...right.slice(1)]
    const result = answer(round, { kind: 'groups', placements }, BASE_XP)
    expect(result.outcomes[0]).toMatchObject({ kind: 'diagnosis', xp: 0, given: 'une (vrouwelijk)', diagnosedRules: ['noun-gender'] })
    expect(result.records[0]).toMatchObject({ outcome: 'diagnosis', brokenRules: ['noun-gender'] })
    round = result.round
    expect(kinds(round)).toEqual(['sort', 'type:vocab:typed', 'choice:vocab:plain', 'choice:vocab:bonnet'])
    expect(summary(round)).toMatchObject({ correct: 4, total: 5, weakRules: ['noun-gender'] })
    round = answer(next(round), { kind: 'text', text: 'un pull' }, BASE_XP).round
    round = answer(next(round), { kind: 'option', index: correctIndex(next(round)) }, BASE_XP).round
    round = next(round)
    const retry = answer(round, { kind: 'option', index: correctIndex(round) }, BASE_XP)
    expect(retry.outcomes[0]).toMatchObject({ itemKey: 'vocab:bonnet', kind: 'exact', firstAttempt: false })
    expect(retry.records).toMatchObject([{ repeat: true }])
  })

  it('throws for placements that do not cover every item exactly once in a group of the step', () => {
    const round = buildRound(p, seedsOf(p), STRUGGLING, mulberry32(5))
    const place = (list: { itemKey: string; group: string }[]) => () => answer(round, { kind: 'groups', placements: list }, BASE_XP)
    expect(place(right.slice(1))).toThrow(/is in no group/)
    expect(place([...right, right[0]])).toThrow(/placed more than once/)
    expect(place([...right.slice(1), { itemKey: 'vocab:typed', group: 'm' }])).toThrow(/not in this sort step/)
    expect(place([...right.slice(1), { itemKey: 'vocab:bonnet', group: 'x' }])).toThrow(/not a group of this sort step/)
    expect(() => answer(round, { kind: 'pairs', pairs: [] }, BASE_XP)).toThrow(/needs a groups response/)
  })
})

describe('re-planning within the round', () => {
  const items = ['a', 'b', 'c', 'd'].map((id) => vocabItem(id, `un ${id}`, id, ['choice', 'type']))
  const p = prepared(items, ['choice', 'type'])
  const inBox3 = (typed: boolean[]) => progressWith(Object.fromEntries(items.map((item) => [item.key, 3])), typed)
  const plan = (round: Round) => round.steps.map((step) => (step.kind === 'single' ? `${step.interaction}:${step.item.key}` : step.kind))

  it('switches the steps not shown yet to choice once the typing history turns bad; a repeat keeps its mode', () => {
    let round = buildRound(p, seedsOf(p), inBox3([false, false, false]), () => 0.5)
    expect(plan(round)).toEqual(['type:vocab:a', 'type:vocab:b', 'type:vocab:c', 'type:vocab:d'])
    const result = answer(round, { kind: 'text', text: 'iets' }, BASE_XP)
    expect(result.records[0].typed).toEqual({ exerciseId: 'woorden', correct: false })
    round = result.round
    expect(round.typedHistory).toEqual([false, false, false, false])
    expect(plan(round)).toEqual(['type:vocab:a', 'choice:vocab:b', 'choice:vocab:c', 'type:vocab:a', 'choice:vocab:d'])
    const b = single(round.steps[1])
    expect(b.options).toBe(b.mix?.recognise?.options)

    round = answer(next(round), { kind: 'option', index: correctIndex(next(round)) }, BASE_XP).round
    expect(round.typedHistory).toHaveLength(4)
  })

  it('keeps the plan after a good typed answer and records it in the history', () => {
    const round = buildRound(p, seedsOf(p), inBox3([true, true, false]), () => 0.5)
    const result = answer(round, { kind: 'text', text: 'un a' }, BASE_XP)
    expect(result.records[0].typed).toEqual({ exerciseId: 'woorden', correct: true })
    expect(result.round.typedHistory).toEqual([true, true, false, true])
    expect(result.round.steps).toEqual(round.steps)
  })

  it('records no typed result for a repeat or a choice', () => {
    let round = buildRound(p, seedsOf(p), inBox3([]), () => 0.5)
    round = answer(round, { kind: 'text', text: 'iets' }, BASE_XP).round
    for (const _ of [1, 2]) round = answer(next(round), { kind: 'text', text: 'iets' }, BASE_XP).round
    const repeat = answer(next(round), { kind: 'text', text: 'un a' }, BASE_XP)
    expect(repeat.records[0]).toMatchObject({ repeat: true })
    expect(repeat.records[0].typed).toBeUndefined()
    expect(repeat.round.typedHistory).toEqual([false, false, false])
  })
})

describe('tiles', () => {
  const item = negatedLeverItem()
  const p = prepared([item], ['choice', 'tiles', 'type'])
  /** Box 1 and a draw of 0.3: above the typing share 0.2, below 0.2 + 0.8 x 0.4 = 0.52, so built from tiles. */
  const tilesRound = (): Round => buildRound(p, seedsOf(p), EMPTY_PROGRESS, () => 0.3)
  /** The indices of `words` among the step's tiles, each tile used once. */
  const order = (round: Round, words: readonly string[]): number[] => {
    const tiles = [...(single(currentStep(round)).tiles ?? [])]
    return words.map((word) => {
      const index = tiles.indexOf(word)
      if (index === -1) throw new Error(`no tile "${word}"`)
      tiles[index] = ''
      return index
    })
  }

  it('builds a tiles step from the answer and the wrong tiles, with every mode of the mix ready', () => {
    const step = single(tilesRound().steps[0])
    expect(step.interaction).toBe('tiles')
    expect([...(step.tiles ?? [])].sort()).toEqual(['je', 'lève', 'me', 'ne', 'pas', 'te'])
    expect(step.mix).toMatchObject({ draw: 0.3, box: 1, type: true, recognise: { interaction: 'choice' }, tiles: step.tiles })
    expect(single(buildRound(p, seedsOf(p), EMPTY_PROGRESS, () => 0.1).steps[0]).interaction).toBe('type')
    expect(single(buildRound(p, seedsOf(p), EMPTY_PROGRESS, () => 0.6).steps[0]).interaction).toBe('choice')
  })

  it('shuffles the tiles so that the answer does not read in order', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const tiles = single(buildRound(prepared([item], ['tiles']), [p.seeds[0]], EMPTY_PROGRESS, mulberry32(seed)).steps[0]).tiles ?? []
      expect(tiles.filter((tile) => tile !== 'te')).not.toEqual(item.tiles?.answer)
    }
  })

  it('builds no tiles with "Alleen typen", and keeps tiles when nothing else fits', () => {
    const typing = buildRound(p, seedsOf(p), EMPTY_PROGRESS, () => 0.3, { onlyTyping: true })
    expect(single(typing.steps[0]).interaction).toBe('type')
    const noType = prepared([item], ['choice', 'tiles'])
    for (const draw of [0.1, 0.3, 0.6, 0.9]) {
      const step = single(buildRound(noType, seedsOf(noType), EMPTY_PROGRESS, () => draw, { onlyTyping: true }).steps[0])
      expect(step.interaction).toBe('choice')
    }
    const onlyTiles = prepared([item], ['tiles'])
    expect(single(buildRound(onlyTiles, seedsOf(onlyTiles), EMPTY_PROGRESS, () => 0.3, { onlyTyping: true }).steps[0]).interaction).toBe(
      'tiles',
    )
  })

  it('checks the sentence the tiles read as: right with weight 1.25, no typed record', () => {
    const round = tilesRound()
    const result = answer(round, { kind: 'tiles', order: order(round, ['je', 'ne', 'me', 'lève', 'pas']) }, BASE_XP)
    expect(result.outcomes[0]).toMatchObject({ interaction: 'tiles', given: 'Je ne me lève pas', kind: 'exact', xp: 13 })
    expect(result.records[0].typed).toBeUndefined()
    expect(result.round.phase).toBe('feedback')
  })

  it('diagnoses a misplaced negation and a wrong tile with the rule of the wrong form', () => {
    const misplaced = tilesRound()
    const wrongOrder = answer(misplaced, { kind: 'tiles', order: order(misplaced, ['je', 'me', 'ne', 'lève', 'pas']) }, BASE_XP)
    expect(wrongOrder.outcomes[0]).toMatchObject({ kind: 'diagnosis', diagnosedRules: ['negation-reflexive'], xp: 0 })
    const wrongTile = tilesRound()
    const te = answer(wrongTile, { kind: 'tiles', order: order(wrongTile, ['je', 'ne', 'te', 'lève', 'pas']) }, BASE_XP)
    expect(te.outcomes[0]).toMatchObject({ kind: 'diagnosis', diagnosedRules: ['reflexive-pronoun'] })
    // Requeued three steps later, at the end of this one-step round.
    expect(te.round.steps).toHaveLength(2)
  })

  it('calls any other sentence wrong, without a retype, also when the checker sees a typo', () => {
    const round = tilesRound()
    // je ne me lève: one word short, which the checker would call a typo of the answer.
    const result = answer(round, { kind: 'tiles', order: order(round, ['je', 'ne', 'me', 'lève']) }, BASE_XP)
    expect(result.outcomes[0]).toMatchObject({ kind: 'wrong', given: 'Je ne me lève', diagnosedRules: [] })
    expect(result.outcomes[0].check).toBeUndefined()
    expect(result.round.phase).toBe('feedback')
  })

  it('rejects an empty order, a repeated tile, an unknown tile and another kind of response', () => {
    const round = tilesRound()
    expect(() => answer(round, { kind: 'tiles', order: [] }, BASE_XP)).toThrow(/at least one tile/)
    expect(() => answer(round, { kind: 'tiles', order: [0, 0] }, BASE_XP)).toThrow(/more than once/)
    expect(() => answer(round, { kind: 'tiles', order: [9] }, BASE_XP)).toThrow(/tile 9 does not exist/)
    expect(() => answer(round, { kind: 'text', text: 'je ne me lève pas' }, BASE_XP)).toThrow(/tiles response/)
  })

  it('moves a step not shown yet from typing to tiles once the typing history turns bad', () => {
    const items = [vocabItem('a', 'un a', 'a', ['choice', 'type']), { ...negatedLeverItem() }]
    const mixed = prepared(items, ['choice', 'tiles', 'type'])
    const boxes = progressWith({ [items[1].key]: 3, 'vocab:a': 3 }, [false, false, false])
    let round = buildRound(mixed, seedsOf(mixed), boxes, () => 0.5)
    expect(round.steps.map((step) => single(step).interaction)).toEqual(['type', 'type'])
    round = answer(round, { kind: 'text', text: 'iets' }, BASE_XP).round
    // Box 3 below 40% correct: no typing, tiles below 0.8.
    expect(single(round.steps[1]).interaction).toBe('tiles')
  })
})

describe('listen', () => {
  const LISTEN = ['choice', 'type', 'listen'] as const
  const items = ['a', 'b', 'c'].map((id) => vocabItem(id, `une écharpe ${id}`, id, LISTEN))
  const p = prepared(items, LISTEN)
  const inBox = (box: number) => progressWith(Object.fromEntries(items.map((item) => [item.key, box])))
  const plan = (round: Round) => round.steps.map((step) => (step.kind === 'single' ? step.interaction : step.kind))
  /** Box 3 and a draw of 0.05: below 0.15 x 0.7, so a listen step when the round can listen. */
  const listenRound = (canListen = true): Round => buildRound(p, seedsOf(p), inBox(3), () => 0.05, { onlyTyping: false, canListen })

  it('asks a share of the typed steps of items from box 3 as listen steps, only when the round can listen', () => {
    expect(plan(listenRound())).toEqual(['listen', 'listen', 'listen'])
    expect(listenRound().canListen).toBe(true)
    expect(plan(listenRound(false))).toEqual(['type', 'type', 'type'])
    expect(plan(buildRound(p, seedsOf(p), inBox(3), () => 0.05))).toEqual(['type', 'type', 'type'])
    expect(plan(buildRound(p, seedsOf(p), inBox(3), () => 0.2, { onlyTyping: false, canListen: true }))).toEqual(['type', 'type', 'type'])
  })

  it('never asks a new item or one in box 2 as a listen step', () => {
    for (const progress of [EMPTY_PROGRESS, inBox(2)]) {
      expect(plan(buildRound(p, seedsOf(p), progress, () => 0, { onlyTyping: false, canListen: true }))).toEqual(['type', 'type', 'type'])
    }
  })

  it('asks no listen step when the exercise does not list listen', () => {
    const typing = prepared(items, ['choice', 'type'])
    expect(plan(buildRound(typing, seedsOf(typing), inBox(3), () => 0.05, { onlyTyping: false, canListen: true }))).toEqual(['type', 'type', 'type'])
  })

  it('also asks listen steps with "Alleen typen", from the whole typed range', () => {
    const only = (draw: number) => buildRound(p, seedsOf(p), inBox(5), () => draw, { onlyTyping: true, canListen: true })
    expect(plan(only(0.1))).toEqual(['listen', 'listen', 'listen'])
    expect(plan(only(0.2))).toEqual(['type', 'type', 'type'])
    expect(single(only(0.1).steps[0]).mix).toEqual({ draw: 0.1, box: 5, type: true, listen: true })
  })

  it('throws for an item that fits listen but not type', () => {
    const listenOnly = prepared(items, ['choice', 'listen'])
    expect(() => buildRound(listenOnly, seedsOf(listenOnly), inBox(3), () => 0.05, { onlyTyping: false, canListen: true })).toThrow(
      /fits listen but not type/,
    )
  })

  it('checks a listen step as a typed answer: weight 1.5, retype, a typed record, the tips of a typed step', () => {
    let round = listenRound()
    expect(hintLevels(currentStep(round))).toBe(2)
    const right = answer(round, { kind: 'text', text: 'une écharpe a' }, BASE_XP)
    expect(right.outcomes[0]).toMatchObject({ interaction: 'listen', kind: 'exact', xp: 15 })
    expect(right.records[0].typed).toEqual({ exerciseId: 'woorden', correct: true })
    expect(right.round.typedHistory).toEqual([true])

    round = answer(next(right.round), { kind: 'text', text: 'une echarpe b' }, BASE_XP).round
    expect(round.phase).toBe('retype')
    expect(retype(round, 'une écharpe b').round.phase).toBe('feedback')
    expect(() => answer(listenRound(), { kind: 'option', index: 0 }, BASE_XP)).toThrow(/a listen step needs a text response/)
    expect(buyHint(listenRound(), BASE_XP).cost).toBe(8)
  })

  it('types the steps not answered yet once the round can no longer listen, and listens again later on', () => {
    let round = listenRound()
    round = answer(round, { kind: 'text', text: 'iets' }, BASE_XP).round
    expect(plan(round)).toEqual(['listen', 'listen', 'listen', 'listen'])

    // The answered step keeps its mode; the step not answered yet and the repeat are typed.
    const muted = setListening(round, false)
    expect(muted.canListen).toBe(false)
    expect(plan(muted)).toEqual(['listen', 'type', 'type', 'type'])
    expect(setListening(muted, false)).toBe(muted)

    // On the next step, still unanswered: listening again plans the steps after it, the one on screen stays typed.
    const onScreen = next(muted)
    expect(plan(setListening(onScreen, true))).toEqual(['listen', 'type', 'listen', 'type'])
  })

  it('types the listen step on screen when the round can no longer listen before it is answered', () => {
    const muted = setListening(listenRound(), false)
    expect(plan(muted)).toEqual(['type', 'type', 'type'])
    expect(muted.phase).toBe('ask')
  })

  it('carries canListen into a round over several exercises', () => {
    const round = buildMultiRound({
      pools: [{ prepared: p, seeds: seedsOf(p) }],
      progress: inBox(3),
      today: '2026-12-06',
      rng: () => 0.05,
      n: 3,
      settings: { onlyTyping: false, canListen: true },
    })
    expect(round.canListen).toBe(true)
    expect(plan(round)).toEqual(['listen', 'listen', 'listen'])
  })
})

describe('next and summary', () => {
  it('ends the round after the last step and sums it up', () => {
    const items = ['a', 'b', 'c'].map((id) => ({ ...echarpe, key: `vocab:${id}` }))
    const p = prepared(items, ['type'])
    let round = buildRound(p, seedsOf(p), EMPTY_PROGRESS, mulberry32(1))
    round = answer(round, { kind: 'text', text: 'une écharpe' }, BASE_XP).round // 15
    round = answer(next(round), { kind: 'text', text: 'un écharpe' }, BASE_XP).round // 0, requeued
    round = answer(next(round), { kind: 'text', text: 'une echarpe' }, BASE_XP).round // 8, retype, requeued
    round = retype(round, 'une écharpe').round
    round = answer(next(round), { kind: 'text', text: 'une écharpe' }, BASE_XP).round // repeat of b, 15
    round = answer(next(round), { kind: 'text', text: 'une écharpe' }, BASE_XP).round // repeat of c, 15
    expect(round.steps).toHaveLength(5)
    expect(summary(round)).toEqual({ correct: 1, total: 3, xp: 53, bonus: 0, spent: 0, weakRules: ['noun-gender'] })
    round = next(round)
    expect(round.phase).toBe('done')
    expect(() => currentStep(round)).toThrow(/done/)
    expect(() => next(round)).toThrow(/phase "done"/)
  })

  it('starts done without seeds', () => {
    const p = prepared([], ['type'])
    expect(buildRound(p, [], EMPTY_PROGRESS, mulberry32(1)).phase).toBe('done')
  })
})
