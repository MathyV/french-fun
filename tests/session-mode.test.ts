// The answer mode of items that can be typed or recognised: typing share per box, the factor from the typing
// history, and which interactions an item fits.
import { describe, expect, it } from 'vitest'
import { appendTyped } from '../src/core/progress/index.ts'
import { mulberry32 } from '../src/core/generators/index.ts'
import { startingRound } from '../src/core/session/build.ts'
import type { Item } from '../src/core/generators/index.ts'
import {
  answer,
  fittingInteractions,
  isChat,
  planStep,
  LISTEN_MIN_BOX,
  LISTEN_SHARE,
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
  const all = { type: true, tiles: true, recognise: true, listen: false }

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
    expect(mixedMode(0.9, 1, [], { type: true, tiles: false, recognise: true, listen: false })).toBe('recognise')
    expect(mixedMode(0.9, 1, [], { type: true, tiles: true, recognise: false, listen: false })).toBe('tiles')
    expect(mixedMode(0.1, 1, [], { type: false, tiles: true, recognise: true, listen: false })).toBe('tiles')
    expect(mixedMode(0.5, 1, [], { type: false, tiles: true, recognise: true, listen: false })).toBe('recognise')
  })
})

describe('mixedMode: listening', () => {
  const listening = { type: true, tiles: true, recognise: true, listen: true }

  it('makes LISTEN_SHARE of the typed steps listen steps from box LISTEN_MIN_BOX', () => {
    expect(LISTEN_SHARE).toBe(0.15)
    expect(LISTEN_MIN_BOX).toBe(3)
    // Box 3: typed below 0.7, listened to below 0.15 x 0.7 = 0.105.
    expect(mixedMode(0.1, 3, [], listening)).toBe('listen')
    expect(mixedMode(0.11, 3, [], listening)).toBe('type')
    expect(mixedMode(0.9, 3, [], listening)).toBe('tiles')
    // Box 5: always typed, listened to below 0.15.
    expect(mixedMode(0.149, 5, [], listening)).toBe('listen')
    expect(mixedMode(0.15, 5, [], listening)).toBe('type')
  })

  it('never listens to a new item or one in box 2', () => {
    expect(mixedMode(0, 1, [], listening)).toBe('type')
    expect(mixedMode(0, 2, [], listening)).toBe('type')
  })

  it('types instead without listen (no French voice or sound off)', () => {
    expect(mixedMode(0.1, 3, [], { ...listening, listen: false })).toBe('type')
    expect(mixedMode(0.01, 5, [], { ...listening, listen: false })).toBe('type')
  })

  it('takes the share of the whole range for an item that can only be typed', () => {
    const typeOnly = { type: true, tiles: false, recognise: false, listen: true }
    expect(mixedMode(0.14, 3, [], typeOnly)).toBe('listen')
    expect(mixedMode(0.16, 3, [], typeOnly)).toBe('type')
    expect(mixedMode(0.9, 3, [], typeOnly)).toBe('type')
  })

  it('listens less while the student struggles, as it types less', () => {
    const bad = history(1, 4)
    // Box 4 while struggling: typed below 0.425, listened to below 0.06375.
    expect(mixedMode(0.06, 4, bad, listening)).toBe('listen')
    expect(mixedMode(0.07, 4, bad, listening)).toBe('type')
    // Box 3 while struggling badly: nothing typed, so nothing listened to.
    expect(mixedMode(0, 3, bad, listening)).toBe('tiles')
  })
})

/** A reply item asked in a chat: Tu préfères voyager à vélo ou en avion ?, with two fitting answers. */
function chatItem(interactions: Item['interactions'] = ['choice', 'tiles', 'chat']): Item {
  return {
    key: 'phrase-reply:vervoer',
    topic: 'vakantie',
    exerciseId: 'spreken',
    prompt: { kind: 'reply', text: 'Tu préfères voyager à vélo ou en avion ?', nl: 'Reis je liever met de fiets of met het vliegtuig?', situation: 'Over vakantie praten' },
    check: { expected: 'Je préfère voyager à vélo.', alternatives: ['Je préfère voyager en avion.'] },
    derivation: [],
    rules: [],
    distractors: [{ text: 'Je parle le français.', rules: [] }],
    french: 'Je préfère voyager à vélo.',
    tiles: { answer: ['je', 'préfère', 'voyager', 'à', 'vélo'], distractors: ['au', 'en', 'avion'] },
    interactions,
  }
}

describe('chat steps', () => {
  const allowed = ['choice', 'match', 'tiles', 'type', 'chat'] as const
  const settings = { onlyTyping: false }

  it('are chosen in a low box and built from tiles from box 4, as any choice-or-tiles item', () => {
    const low = planStep(chatItem(), allowed, 1, [], settings, () => 0.99)
    expect(low.interaction).toBe('choice')
    expect(isChat(low)).toBe(true)
    const high = planStep(chatItem(), allowed, 4, [], settings, () => 0.99)
    expect(high.interaction).toBe('tiles')
    expect(isChat(high)).toBe(true)
    // A draw below the tiles share of box 1 builds the answer too: chat follows mixedMode.
    expect(planStep(chatItem(), allowed, 1, [], settings, () => 0.1).interaction).toBe('tiles')
  })

  it('are no chat without chat on the item, and a typed step is never one', () => {
    expect(isChat(planStep(chatItem(['choice', 'tiles']), allowed, 1, [], settings, () => 0.99))).toBe(false)
    const typed = { ...planStep(chatItem(), allowed, 1, [], settings, () => 0.99), interaction: 'type' as const }
    expect(isChat(typed)).toBe(false)
  })

  it('accept any fitting answer built from tiles, with the XP of tiles; a chosen answer earns that of a choice', () => {
    const tiles = planStep(chatItem(), allowed, 4, [], settings, mulberry32(3))
    const order = ['je', 'préfère', 'voyager', 'en', 'avion'].map((word) => tiles.tiles!.indexOf(word))
    const built = answer(startingRound([tiles], []), { kind: 'tiles', order }, 8)
    expect(built.outcomes[0]).toMatchObject({ kind: 'alternative', interaction: 'tiles', xp: 10 })

    const choice = planStep(chatItem(), allowed, 1, [], settings, () => 0.99)
    const index = choice.options!.findIndex((option) => option.correct)
    expect(answer(startingRound([choice], []), { kind: 'option', index }, 8).outcomes[0]).toMatchObject({ interaction: 'choice', xp: 8 })
  })
})
