import { describe, expect, it } from 'vitest'
import type { OutcomeKind } from '../src/core/checker/policy.ts'
import { mulberry32 } from '../src/core/generators/index.ts'
import type { AnswerOutcome } from '../src/core/session/index.ts'
import {
  answerCue,
  applausePlan,
  comboApplausePlan,
  comboMilestone,
  HIGHLIGHT_SECONDS,
  MAX_CHEERS,
  BIG_CHEER_SCORE,
  CHEER_SCORE,
  COMBO_START,
  roundScore,
  stepResult,
} from '../src/ui/audio/sounds.ts'

function outcome(kind: OutcomeKind): AnswerOutcome {
  return { itemKey: 'vocab:x', interaction: 'type', given: 'x', kind, xp: 0, diagnosedRules: [], firstAttempt: true, hints: 0, bonus: 0, combo: 1 }
}

describe('stepResult', () => {
  it('is the verdict of a single answer', () => {
    expect(stepResult([outcome('exact')])).toBe('goed')
    expect(stepResult([outcome('alternative')])).toBe('goed')
    expect(stepResult([outcome('accent')])).toBe('bijna')
    expect(stepResult([outcome('typo')])).toBe('bijna')
    expect(stepResult([outcome('article')])).toBe('bijna')
    expect(stepResult([outcome('diagnosis')])).toBe('fout')
    expect(stepResult([outcome('wrong')])).toBe('fout')
  })

  it('judges a match step by its pairs', () => {
    expect(stepResult(Array.from({ length: 4 }, () => outcome('exact')))).toBe('goed')
    expect(stepResult([outcome('exact'), outcome('wrong'), outcome('exact'), outcome('wrong')])).toBe('bijna')
    expect(stepResult([outcome('wrong'), outcome('wrong')])).toBe('fout')
  })

  it('throws for a step without answers', () => {
    expect(() => stepResult([])).toThrow()
  })
})

describe('answerCue', () => {
  it('plays a ding, then a combo from COMBO_START correct steps in a row', () => {
    const cues = Array.from({ length: COMBO_START }, (_, i) => answerCue('goed', i + 1).kind)
    expect(cues).toEqual([...Array<string>(COMBO_START - 1).fill('correct'), 'combo'])
  })

  it('raises the combo pitch with the streak, capped at one octave', () => {
    const pitches = [COMBO_START, COMBO_START + 1, COMBO_START + 2].map((streak) => {
      const cue = answerCue('goed', streak)
      if (cue.kind !== 'combo') throw new Error('expected a combo')
      return cue.pitch
    })
    expect(pitches[0]).toBe(1)
    expect(pitches[1]).toBeGreaterThan(pitches[0] ?? Infinity)
    expect(pitches[2]).toBeGreaterThan(pitches[1] ?? Infinity)
    expect(answerCue('goed', 100)).toEqual({ kind: 'combo', pitch: 2 })
  })

  it('has a soft sound for bijna and a neutral one for a mistake', () => {
    expect(answerCue('bijna', 0)).toEqual({ kind: 'almost' })
    expect(answerCue('fout', 0)).toEqual({ kind: 'mistake' })
  })
})

describe('applausePlan', () => {
  const plan = (correct: number, total: number, highlights = 0) => applausePlan({ correct, total }, highlights, mulberry32(7))

  it('scores the share of right first answers, 0 without answers', () => {
    expect(roundScore({ correct: 3, total: 4 })).toBe(0.75)
    expect(roundScore({ correct: 0, total: 0 })).toBe(0)
  })

  it('always applauds, longer, denser and louder for a better round', () => {
    const weak = plan(1, 10)
    const middle = plan(5, 10)
    const great = plan(10, 10)
    expect(weak.claps.length).toBeGreaterThan(0)
    expect(weak.duration).toBeLessThan(middle.duration)
    expect(middle.duration).toBeLessThan(great.duration)
    expect(weak.claps.length).toBeLessThan(middle.claps.length)
    expect(middle.claps.length).toBeLessThan(great.claps.length)
    expect(weak.gain).toBeLessThan(great.gain)
    expect(great.gain).toBeLessThanOrEqual(1)
  })

  it('applauds longer with a cheer more for every highlight of the round, up to MAX_CHEERS', () => {
    expect(plan(5, 10, 2).duration).toBeCloseTo(plan(5, 10).duration + 2 * HIGHLIGHT_SECONDS)
    expect(plan(5, 10, 1).cheers).toBe(1)
    expect(plan(10, 10, 4).cheers).toBe(MAX_CHEERS)
  })

  it('cheers only for a good round, twice for a perfect one', () => {
    expect(plan(6, 10).cheers).toBe(0)
    expect(plan(Math.ceil(CHEER_SCORE * 10), 10).cheers).toBe(1)
    expect(plan(BIG_CHEER_SCORE * 10, 10).cheers).toBe(2)
  })

  it('places its claps in order within the applause, at levels from 0 to 1', () => {
    const { claps, duration } = plan(8, 10)
    for (const [i, clap] of claps.entries()) {
      expect(clap.at).toBeGreaterThanOrEqual(0)
      expect(clap.at).toBeLessThan(duration)
      expect(clap.level).toBeGreaterThan(0)
      expect(clap.level).toBeLessThanOrEqual(1)
      if (i > 0) expect(clap.at).toBeGreaterThanOrEqual(claps[i - 1]?.at ?? Infinity)
    }
  })

  it('is the same for the same rng', () => {
    expect(plan(7, 10)).toEqual(plan(7, 10))
  })
})

describe('combo applause', () => {
  it('comes at every fifth correct step in a row, the moment Coco dances', () => {
    expect(comboMilestone('goed', 5)).toBe(true)
    expect(comboMilestone('goed', 10)).toBe(true)
    expect(comboMilestone('goed', 4)).toBe(false)
    expect(comboMilestone('goed', 0)).toBe(false)
    expect(comboMilestone('bijna', 0)).toBe(false)
  })

  it('is a short burst without cheers', () => {
    const burst = comboApplausePlan(mulberry32(7))
    expect(burst.duration).toBeLessThan(applausePlan({ correct: 0, total: 10 }, 0, mulberry32(7)).duration)
    expect(burst.claps.length).toBeGreaterThan(0)
    expect(burst.cheers).toBe(0)
  })
})
