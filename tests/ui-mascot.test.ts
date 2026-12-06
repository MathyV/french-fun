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
  onNext,
  onRoundEnd,
  PHRASES,
  phrasePicker,
  ROUND_START,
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

const NONE = { newBadge: false, goalReached: false }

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

  it('is happy on a right answer and encouraging on a mistake, which resets the combo', () => {
    const happy = onAnswer(ROUND_START, answered('je me lève'), named)
    expect(happy).toEqual({ mood: 'happy', phrase: 'correct', combo: 1 })
    expect(onAnswer({ ...ROUND_START, combo: 3 }, answered('je me leve'), named)).toEqual({ mood: 'encouraging', phrase: 'mistake', combo: 0 })
  })

  it('celebrates every COMBO_STEP right steps in a row', () => {
    const right = answered('je me lève')
    let state = ROUND_START
    const moods: string[] = []
    for (let i = 0; i < COMBO_STEP * 2; i++) {
      state = onNext(onAnswer(state, right, named))
      moods.push(onAnswer({ ...state, combo: state.combo - 1 }, right, named).mood)
    }
    expect(moods.filter((mood) => mood === 'celebrating')).toHaveLength(2)
    expect(moods[COMBO_STEP - 1]).toBe('celebrating')
    expect(state).toEqual({ mood: 'idle', phrase: null, combo: COMBO_STEP * 2 })
  })

  it('celebrates a good round and encourages after any other', () => {
    expect(onRoundEnd(ROUND_START, { correct: 8, total: 10 }, named, NONE)).toMatchObject({ mood: 'celebrating', phrase: 'roundGood' })
    expect(onRoundEnd(ROUND_START, { correct: 7, total: 10 }, named, NONE)).toMatchObject({ mood: 'encouraging', phrase: 'roundDone' })
    expect(onRoundEnd(ROUND_START, { correct: 5, total: 10 }, named, { newBadge: false, goalReached: true })).toMatchObject({ mood: 'proud', phrase: 'goal' })
    expect(onRoundEnd(ROUND_START, { correct: 5, total: 10 }, named, { newBadge: true, goalReached: true })).toMatchObject({
      mood: 'celebrating',
      phrase: 'badge',
    })
  })
})
