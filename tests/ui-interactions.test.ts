import { describe, expect, it } from 'vitest'
import { choiceKeyIndex, choiceLayout, isTypingTarget, optionState } from '../src/ui/interactions/choice.ts'
import { tapLeft, tapRight } from '../src/ui/interactions/match.ts'
import { ACCENT_LETTERS, accentLetters, canSubmit, insertAt } from '../src/ui/interactions/text-input.ts'

describe('insertAt', () => {
  it('inserts at the caret and puts the caret after the character', () => {
    expect(insertAt('cafe', 3, 3, 'é')).toEqual({ text: 'cafée', caret: 4 })
    expect(insertAt('', 0, 0, 'à')).toEqual({ text: 'à', caret: 1 })
  })

  it('replaces the selection', () => {
    expect(insertAt('cafe', 3, 4, 'é')).toEqual({ text: 'café', caret: 4 })
  })

  it('clamps a stale or reversed selection', () => {
    expect(insertAt('ca', 5, 9, 'é')).toEqual({ text: 'caé', caret: 3 })
    expect(insertAt('cafe', 4, 3, 'é')).toEqual({ text: 'café', caret: 4 })
    expect(insertAt('ab', -2, 0, 'ç')).toEqual({ text: 'çab', caret: 1 })
  })
})

describe('accentLetters', () => {
  it('lists the lower-case letters and their capitals with shift', () => {
    expect(accentLetters(false)).toEqual([...ACCENT_LETTERS])
    expect(accentLetters(true)).toEqual(['É', 'È', 'Ê', 'À', 'Â', 'Ç', 'Ù', 'Û', 'Î', 'Ï', 'Ô', 'Ë', 'Œ'])
  })
})

describe('canSubmit', () => {
  it('refuses a blank answer', () => {
    expect(canSubmit('')).toBe(false)
    expect(canSubmit('  ')).toBe(false)
    expect(canSubmit(' je suis')).toBe(true)
  })
})

describe('choiceKeyIndex', () => {
  it('maps keys 1 to 4 to the options that exist', () => {
    expect(choiceKeyIndex({ key: '1' }, 4)).toBe(0)
    expect(choiceKeyIndex({ key: '4' }, 4)).toBe(3)
    expect(choiceKeyIndex({ key: '3' }, 2)).toBeNull()
  })

  it('ignores other keys and presses with modifiers', () => {
    for (const key of ['0', '5', 'a', 'Enter', '12']) expect(choiceKeyIndex({ key }, 4)).toBeNull()
    expect(choiceKeyIndex({ key: '1', ctrlKey: true }, 4)).toBeNull()
    expect(choiceKeyIndex({ key: '1', metaKey: true }, 4)).toBeNull()
    expect(choiceKeyIndex({ key: '1', altKey: true }, 4)).toBeNull()
  })
})

describe('isTypingTarget', () => {
  it('recognises text fields', () => {
    expect(isTypingTarget('INPUT', false)).toBe(true)
    expect(isTypingTarget('TEXTAREA', false)).toBe(true)
    expect(isTypingTarget('DIV', true)).toBe(true)
    expect(isTypingTarget('BUTTON', false)).toBe(false)
    expect(isTypingTarget(undefined, false)).toBe(false)
  })
})

describe('choiceLayout', () => {
  it('puts two short options side by side', () => {
    expect(choiceLayout([{ text: 'waar' }, { text: 'niet waar' }])).toBe('row')
    expect(choiceLayout([{ text: 'je me suis levée' }, { text: 'je me suis levé' }])).toBe('column')
    expect(choiceLayout([{ text: 'en' }, { text: 'au' }, { text: 'aux' }])).toBe('column')
  })
})

describe('optionState', () => {
  it('is idle before answering', () => {
    expect(optionState(0, undefined, undefined)).toBe('idle')
  })

  it('marks the correct option, the chosen wrong one and the rest', () => {
    expect(optionState(1, 2, 1)).toBe('correct')
    expect(optionState(2, 2, 1)).toBe('wrong')
    expect(optionState(0, 2, 1)).toBe('other')
    expect(optionState(1, 1, 1)).toBe('correct')
  })
})

describe('match tapping', () => {
  it('pairs a left side with a right side in either order', () => {
    const left = tapLeft(null, 2)
    expect(left).toEqual({ selection: { side: 'left', leftIndex: 2 } })
    expect(tapRight(left.selection, 'la Belgique')).toEqual({ selection: null, pair: { leftIndex: 2, right: 'la Belgique' } })

    const right = tapRight(null, 'la France')
    expect(right).toEqual({ selection: { side: 'right', right: 'la France' } })
    expect(tapLeft(right.selection, 0)).toEqual({ selection: null, pair: { leftIndex: 0, right: 'la France' } })
  })

  it('deselects a side tapped twice and moves the selection within a column', () => {
    expect(tapLeft({ side: 'left', leftIndex: 1 }, 1)).toEqual({ selection: null })
    expect(tapLeft({ side: 'left', leftIndex: 1 }, 3)).toEqual({ selection: { side: 'left', leftIndex: 3 } })
    expect(tapRight({ side: 'right', right: 'a' }, 'a')).toEqual({ selection: null })
    expect(tapRight({ side: 'right', right: 'a' }, 'b')).toEqual({ selection: { side: 'right', right: 'b' } })
  })
})
