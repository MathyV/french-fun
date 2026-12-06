import { describe, expect, it } from 'vitest'
import type { Rule } from '../src/core/content/schema.ts'
import { mulberry32 } from '../src/core/generators/index.ts'
import type { ProefwerkProgress } from '../src/core/progress/index.ts'
import {
  COMBO_STEP,
  CUE_MOOD,
  homeCue,
  lastPractised,
  MOODS,
  onAnswer,
  onRoundEnd,
  PHRASES,
  phrasePicker,
  stepCorrect,
  type Cue,
  type PhrasePicker,
} from '../src/ui/mascot/mascot.ts'
import { playAnswer, rulesById, startPlay, startRound, type Play } from '../src/ui/round-view.ts'
import { EMPTY_PROGRESS, leverItem, prepared } from './support/session-items.ts'

const CUES = Object.keys(PHRASES) as Cue[]
const RULES = rulesById(
  ['stem-acheter', 'person-form'].map((id): Rule => ({ id, title: id, summary: id, examples: [{ fr: 'exemple', nl: 'voorbeeld' }] })),
)

/** A picker that names the cue, so tests see which cue was picked. */
const named: PhrasePicker = (cue) => cue

function answered(text: string): Play {
  const round = startRound({
    prepared: prepared([leverItem()], ['type']),
    progress: EMPTY_PROGRESS,
    today: '2026-12-06',
    rng: mulberry32(1),
    topic: null,
    onlyTyping: false,
  })
  return playAnswer(startPlay(round), { kind: 'text', text }, 10, RULES).play
}

const NONE = { newUnlock: false, newBadge: false, goalReached: false, questDone: false }

describe('phrases', () => {
  it('has at least six phrases for each cue of the happy, encouraging and celebrating moods', () => {
    for (const cue of CUES) {
      if (['happy', 'encouraging', 'celebrating'].includes(CUE_MOOD[cue])) expect(PHRASES[cue].length, cue).toBeGreaterThanOrEqual(6)
      else expect(PHRASES[cue].length, cue).toBeGreaterThanOrEqual(2)
    }
  })

  it('gives every mood at least one cue', () => {
    expect(new Set(Object.values(CUE_MOOD))).toEqual(new Set(MOODS))
  })

  it('has no duplicate phrases and no em-dashes', () => {
    const all = CUES.flatMap((cue) => PHRASES[cue])
    expect(new Set(all).size).toBe(all.length)
    for (const phrase of all) expect(phrase).not.toContain('—')
  })
})

describe('phrasePicker', () => {
  it('never picks the same phrase twice in a row for a cue', () => {
    const pick = phrasePicker(mulberry32(7))
    for (const cue of CUES) {
      let previous = pick(cue)
      for (let i = 0; i < 200; i++) {
        const phrase = pick(cue)
        expect(phrase).not.toBe(previous)
        expect(PHRASES[cue]).toContain(phrase)
        previous = phrase
      }
    }
  })

  it('reaches every phrase of a cue', () => {
    const pick = phrasePicker(mulberry32(3))
    const seen = new Set<string>()
    for (let i = 0; i < 300; i++) seen.add(pick('correct'))
    expect(seen).toEqual(new Set(PHRASES.correct))
  })

  it('stays in range for an rng that returns its upper edge', () => {
    const pick = phrasePicker(() => 0.9999999999)
    const first = pick('mistake')
    const second = pick('mistake')
    expect(PHRASES.mistake).toContain(first)
    expect(PHRASES.mistake).toContain(second)
    expect(second).not.toBe(first)
  })
})

describe('homeCue', () => {
  function practised(...days: string[]): ProefwerkProgress {
    return {
      ...EMPTY_PROGRESS,
      items: Object.fromEntries(days.map((last, i) => [`item-${i}`, { box: 1, due: last, last, seen: 1, wrong: 0 }])),
    }
  }

  it('welcomes a student who never practised the proefwerk', () => {
    expect(lastPractised(EMPTY_PROGRESS)).toBeNull()
    expect(homeCue(EMPTY_PROGRESS, '2026-12-06')).toBe('welcome')
  })

  it('takes the latest day of items and exercises', () => {
    const progress: ProefwerkProgress = {
      ...practised('2026-11-20', '2026-12-01'),
      exercises: { woorden: { plays: 1, last: '2026-12-02', typed: [] } },
    }
    expect(lastPractised(progress)).toBe('2026-12-02')
  })

  it('greets after a short break and is sleepy after three days or more', () => {
    expect(homeCue(practised('2026-12-06'), '2026-12-06')).toBe('greeting')
    expect(homeCue(practised('2026-12-04'), '2026-12-06')).toBe('greeting')
    expect(homeCue(practised('2026-12-03'), '2026-12-06')).toBe('missed')
    expect(CUE_MOOD.missed).toBe('sleepy')
  })
})

describe('round reactions', () => {
  it('tells a right answer from a mistake', () => {
    expect(stepCorrect(answered('je me lève'))).toBe(true)
    expect(stepCorrect(answered('je me leve'))).toBe(false)
  })

  it('is happy on a right answer and encouraging on a mistake', () => {
    expect(onAnswer(answered('je me lève'), named)).toEqual({ mood: 'happy', phrase: 'correct' })
    expect(onAnswer(answered('je me leve'), named)).toEqual({ mood: 'encouraging', phrase: 'mistake' })
  })

  it("celebrates every COMBO_STEP right steps in a row of the round's streak", () => {
    const right = answered('je me lève')
    const moods = Array.from({ length: COMBO_STEP * 2 }, (_, i) => onAnswer({ ...right, round: { ...right.round, streak: i + 1 } }, named).mood)
    expect(moods.filter((mood) => mood === 'celebrating')).toHaveLength(2)
    expect(moods[COMBO_STEP - 1]).toBe('celebrating')
  })

  it('celebrates a good round and encourages after any other', () => {
    expect(onRoundEnd({ correct: 8, total: 10 }, named, NONE)).toMatchObject({ mood: 'celebrating', phrase: 'roundGood' })
    expect(onRoundEnd({ correct: 7, total: 10 }, named, NONE)).toMatchObject({ mood: 'encouraging', phrase: 'roundDone' })
    expect(onRoundEnd({ correct: 5, total: 10 }, named, { ...NONE, goalReached: true })).toMatchObject({ mood: 'proud', phrase: 'goal' })
    expect(onRoundEnd({ correct: 10, total: 10 }, named, { ...NONE, questDone: true })).toMatchObject({ mood: 'proud', phrase: 'quest' })
    expect(onRoundEnd({ correct: 5, total: 10 }, named, { ...NONE, goalReached: true, questDone: true })).toMatchObject({
      mood: 'proud',
      phrase: 'quest',
    })
    expect(onRoundEnd({ correct: 5, total: 10 }, named, { newUnlock: false, newBadge: true, goalReached: true, questDone: true })).toMatchObject({
      mood: 'celebrating',
      phrase: 'badge',
    })
    expect(onRoundEnd({ correct: 5, total: 10 }, named, { newUnlock: true, newBadge: true, goalReached: true, questDone: true })).toMatchObject({
      mood: 'celebrating',
      phrase: 'unlock',
    })
  })
})
