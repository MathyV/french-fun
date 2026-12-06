// The answer mode of items that can be typed or recognised: typing share per box, the factor from the typing
// history, and which interactions an item fits.
import { describe, expect, it } from 'vitest'
import { appendTyped } from '../src/core/progress/index.ts'
import {
  fittingInteractions,
  mixedMode,
  recognitionOf,
  TILES_SHARE_BY_BOX,
  TYPE_SHARE_BY_BOX,
  typedByDraw,
  typeShare,
  typingFactor,
} from '../src/core/session/index.ts'
import { leverItem, vocabItem } from './support/session-items.ts'

/** A history of `right` correct and `wrong` wrong first typed answers. */
function history(right: number, wrong: number): boolean[] {
  return [...Array<boolean>(right).fill(true), ...Array<boolean>(wrong).fill(false)]
}

describe('typing share', () => {
  it('grows with the box as decided', () => {
    expect(TYPE_SHARE_BY_BOX).toEqual({ 1: 0.2, 2: 0.4, 3: 0.7, 4: 0.85, 5: 1 })
    expect([1, 2, 3, 4, 5].map((box) => typeShare(box, []))).toEqual([0.2, 0.4, 0.7, 0.85, 1])
  })

  it('throws for a box outside 1 to 5', () => {
    expect(() => typeShare(0, [])).toThrow(/box 0/)
    expect(() => typeShare(6, [])).toThrow(/box 6/)
  })

  it('types when the draw is below the share', () => {
    expect(typedByDraw(0.19, 1, [])).toBe(true)
    expect(typedByDraw(0.2, 1, [])).toBe(false)
    expect(typedByDraw(0.999, 5, [])).toBe(true)
  })
})

describe('typingFactor', () => {
  it('is 1 with fewer than four answers, however they went', () => {
    expect(typingFactor([], 1)).toBe(1)
    expect(typingFactor(history(0, 3), 1)).toBe(1)
  })

  it('is 1 from 60% correct', () => {
    expect(typingFactor(history(3, 2), 1)).toBe(1)
    expect(typingFactor(history(10, 0), 3)).toBe(1)
  })

  it('is 0.5 from 40% up to 60%', () => {
    expect(typingFactor(history(2, 3), 1)).toBe(0.5)
    expect(typingFactor(history(5, 5), 5)).toBe(0.5)
  })

  it('below 40% keeps typing only from box 4, at half the share', () => {
    const poor = history(1, 3)
    expect([1, 2, 3, 4, 5].map((box) => typingFactor(poor, box))).toEqual([0, 0, 0, 0.5, 0.5])
    expect([1, 2, 3, 4, 5].map((box) => typeShare(box, poor))).toEqual([0, 0, 0, 0.425, 0.5])
  })
})

describe('appendTyped', () => {
  it('keeps the last ten results, oldest first', () => {
    expect(appendTyped([true], false)).toEqual([true, false])
    const full = history(10, 0)
    expect(appendTyped(full, false)).toEqual([...history(9, 0), false])
  })
})

describe('fittingInteractions and recognitionOf', () => {
  it('lists what item and exercise share, in the order choice, truefalse, tiles, type', () => {
    expect(fittingInteractions(vocabItem('a', 'un a', 'a'), ['type', 'match', 'choice'])).toEqual(['choice', 'type'])
    expect(fittingInteractions(vocabItem('a', 'un a', 'a', ['type', 'tiles', 'choice']), ['type', 'tiles', 'choice'])).toEqual([
      'choice',
      'tiles',
      'type',
    ])
    expect(() => fittingInteractions(leverItem(), ['choice'])).toThrow(/fits none/)
  })

  it('recognises by choice, else by true/false', () => {
    expect(recognitionOf(['choice', 'truefalse', 'type'])).toBe('choice')
    expect(recognitionOf(['truefalse', 'type'])).toBe('truefalse')
    expect(recognitionOf(['choice', 'truefalse'])).toBe('choice')
    expect(recognitionOf(['tiles', 'type'])).toBeUndefined()
  })
})

describe('mixedMode: typing, tiles or choosing', () => {
  const all = { type: true, tiles: true, recognise: true }

  it('builds tiles from a share of the steps not typed that grows with the box', () => {
    expect(TILES_SHARE_BY_BOX).toEqual({ 1: 0.4, 2: 0.6, 3: 0.8, 4: 1, 5: 1 })
    // Box 1: typed below 0.2, tiles below 0.2 + 0.8 x 0.4 = 0.52, chosen above.
    expect(mixedMode(0.19, 1, [], all)).toBe('type')
    expect(mixedMode(0.2, 1, [], all)).toBe('tiles')
    expect(mixedMode(0.51, 1, [], all)).toBe('tiles')
    expect(mixedMode(0.53, 1, [], all)).toBe('recognise')
    // Box 4: whatever is not typed is built.
    expect(mixedMode(0.9, 4, [], all)).toBe('tiles')
    expect(mixedMode(0.999, 5, [], all)).toBe('type')
  })

  it('gives the typing share a struggling student loses to tiles first', () => {
    const bad = history(1, 4)
    // Box 4 while struggling: typed below 0.425, built from tiles above.
    expect(mixedMode(0.4, 4, bad, all)).toBe('type')
    expect(mixedMode(0.5, 4, bad, all)).toBe('tiles')
    // Box 2 while struggling: no typing; tiles below 0.6.
    expect(mixedMode(0.1, 2, bad, all)).toBe('tiles')
    expect(mixedMode(0.7, 2, bad, all)).toBe('recognise')
  })

  it('splits between the modes an item has', () => {
    expect(mixedMode(0.9, 1, [], { type: true, tiles: false, recognise: true })).toBe('recognise')
    expect(mixedMode(0.9, 1, [], { type: true, tiles: true, recognise: false })).toBe('tiles')
    expect(mixedMode(0.1, 1, [], { type: false, tiles: true, recognise: true })).toBe('tiles')
    expect(mixedMode(0.5, 1, [], { type: false, tiles: true, recognise: true })).toBe('recognise')
  })
})
