import { describe, expect, it } from 'vitest'
import { choiceArrowIndex, choiceKeyAction, choiceLayout, choiceTabStop, isTypingTarget, optionState } from '../src/ui/interactions/choice.ts'
import {
  drop,
  emptyBoard,
  firstEmptySlot,
  isComplete,
  isDrag,
  pairsOf,
  place,
  slotOf,
  takeBack,
  tapCard,
  tapSlot,
  targetAt,
} from '../src/ui/interactions/match.ts'
import {
  cardsIn,
  dropCard,
  emptySortBoard,
  placeCard,
  placementsOf,
  poolCards,
  sortComplete,
  takeBackCard,
  tapGroup,
  tapSortCard,
} from '../src/ui/interactions/sort.ts'
import { ACCENT_LETTERS, accentLetters, canSubmit, insertAt } from '../src/ui/interactions/text-input.ts'
import { insertionPoint, insertTile, isNear, moveTile, placedKeyAction, placeTile, removeAt } from '../src/ui/interactions/tiles.ts'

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

describe('choiceKeyAction', () => {
  it('selects the option of keys 1 to 4', () => {
    expect(choiceKeyAction({ key: '1' }, 4, undefined)).toEqual({ kind: 'select', index: 0 })
    expect(choiceKeyAction({ key: '4' }, 4, 0)).toEqual({ kind: 'select', index: 3 })
    expect(choiceKeyAction({ key: '3' }, 2, undefined)).toBeNull()
  })

  it('does not select an option a tip struck out', () => {
    expect(choiceKeyAction({ key: '2' }, 4, undefined, [1, 3])).toBeNull()
    expect(choiceKeyAction({ key: '3' }, 4, undefined, [1, 3])).toEqual({ kind: 'select', index: 2 })
  })

  it('submits with Enter only when an option is selected', () => {
    expect(choiceKeyAction({ key: 'Enter' }, 4, undefined)).toBeNull()
    expect(choiceKeyAction({ key: 'Enter' }, 4, 2)).toEqual({ kind: 'submit' })
    expect(choiceKeyAction({ key: 'Enter' }, 4, 0)).toEqual({ kind: 'submit' })
  })

  it('ignores other keys and presses with a modifier', () => {
    for (const key of ['0', '5', 'a', ' ', '12']) expect(choiceKeyAction({ key }, 4, 1)).toBeNull()
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey'] as const) {
      expect(choiceKeyAction({ key: '1', [modifier]: true }, 4, 1)).toBeNull()
      expect(choiceKeyAction({ key: 'Enter', [modifier]: true }, 4, 1)).toBeNull()
    }
  })
})

describe('choiceArrowIndex', () => {
  it('moves the selection and wraps around', () => {
    expect(choiceArrowIndex('ArrowDown', 3, 0)).toBe(1)
    expect(choiceArrowIndex('ArrowRight', 3, 2)).toBe(0)
    expect(choiceArrowIndex('ArrowUp', 3, 0)).toBe(2)
    expect(choiceArrowIndex('ArrowLeft', 3, 2)).toBe(1)
  })

  it('starts at the first or last option without a selection', () => {
    expect(choiceArrowIndex('ArrowDown', 3, undefined)).toBe(0)
    expect(choiceArrowIndex('ArrowUp', 3, undefined)).toBe(2)
  })

  it('skips options a tip struck out', () => {
    expect(choiceArrowIndex('ArrowDown', 4, 0, [1, 2])).toBe(3)
    expect(choiceArrowIndex('ArrowUp', 4, 0, [3])).toBe(2)
    expect(choiceArrowIndex('ArrowDown', 4, undefined, [0])).toBe(1)
    expect(choiceArrowIndex('ArrowDown', 2, undefined, [0, 1])).toBeNull()
  })

  it('ignores other keys', () => {
    expect(choiceArrowIndex('Enter', 3, 0)).toBeNull()
    expect(choiceArrowIndex('1', 3, 0)).toBeNull()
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
    expect(optionState(0, undefined, undefined, 1)).toBe('idle')
  })

  it('marks the option selected but not yet submitted', () => {
    expect(optionState(1, undefined, undefined, 1)).toBe('picked')
  })

  it('marks the correct option, the chosen wrong one and the rest', () => {
    expect(optionState(1, 2, 1)).toBe('correct')
    expect(optionState(2, 2, 1)).toBe('wrong')
    expect(optionState(0, 2, 1)).toBe('other')
    expect(optionState(1, 1, 1)).toBe('correct')
  })
})

describe('match board', () => {
  const right = ['un gant', 'un bonnet', 'une jupe']

  it('puts a card into an empty slot, and a card into a filled slot sends the occupant back to the pool', () => {
    let board = place(emptyBoard(3), 1, 0)
    expect(board).toEqual({ slots: [1, null, null], selected: null })
    board = place(board, 2, 0)
    expect(board.slots).toEqual([2, null, null])
    expect(slotOf(board, 1)).toBeNull()
    expect(slotOf(board, 2)).toBe(0)
  })

  it('moves a placed card to another slot, swapping with the card there', () => {
    let board = place(place(emptyBoard(3), 0, 0), 1, 1)
    board = place(board, 0, 2)
    expect(board.slots).toEqual([null, 1, 0])
    board = place(board, 0, 1)
    expect(board.slots).toEqual([null, 0, 1])
    expect(place(board, 0, 1).slots).toEqual([null, 0, 1])
    expect(() => place(board, 0, 3)).toThrow(/does not exist/)
  })

  it('takes a placed card back into the pool', () => {
    expect(takeBack({ slots: [2, 0, null], selected: 0 }, 0)).toEqual({ slots: [2, null, null], selected: null })
  })

  it('places by tapping a card and then a slot, and deselects a card tapped twice', () => {
    let board = tapCard(emptyBoard(3), 2)
    expect(board.selected).toBe(2)
    expect(tapCard(board, 2).selected).toBeNull()
    expect(tapCard(board, 1).selected).toBe(1)
    board = tapSlot(board, 1)
    expect(board).toEqual({ slots: [null, 2, null], selected: null })
    expect(tapSlot(board, 0)).toBe(board)
  })

  it('moves a placed card by tapping it and then a slot or another placed card', () => {
    let board: ReturnType<typeof emptyBoard> = { slots: [0, 1, null], selected: null }
    board = tapCard(board, 0)
    expect(board.selected).toBe(0)
    expect(tapSlot(board, 2).slots).toEqual([null, 1, 0])
    expect(tapCard(board, 1)).toEqual({ slots: [1, 0, null], selected: null })
    // A card from the pool goes into the slot of the placed card tapped next; that card returns to the pool.
    expect(tapCard(tapCard(board, 2), 1)).toEqual({ slots: [0, 2, null], selected: null })
  })

  it('drops a dragged card into a slot, into the pool, or nowhere', () => {
    const board = { slots: [1, null, null], selected: 2 }
    expect(drop(board, 0, { kind: 'slot', index: 2 })).toEqual({ slots: [1, null, 0], selected: null })
    expect(drop(board, 1, { kind: 'pool' })).toEqual({ slots: [null, null, null], selected: null })
    expect(drop(board, 1, null)).toEqual({ slots: [1, null, null], selected: null })
  })

  it('tells a drag from a tap by the distance moved', () => {
    expect(isDrag(3, 4)).toBe(false)
    expect(isDrag(0, 8)).toBe(true)
    expect(isDrag(-6, -6)).toBe(true)
  })

  it('finds the drop target under the pointer', () => {
    const targets = [
      { target: { kind: 'slot', index: 0 } as const, rect: { left: 0, top: 0, right: 100, bottom: 50 } },
      { target: { kind: 'slot', index: 1 } as const, rect: { left: 0, top: 60, right: 100, bottom: 110 } },
      { target: { kind: 'pool' } as const, rect: { left: 120, top: 0, right: 220, bottom: 200 } },
    ]
    expect(targetAt(targets, 50, 25)).toEqual({ kind: 'slot', index: 0 })
    expect(targetAt(targets, 100, 60)).toEqual({ kind: 'slot', index: 1 })
    expect(targetAt(targets, 150, 150)).toEqual({ kind: 'pool' })
    expect(targetAt(targets, 50, 55)).toBeNull()
  })

  it('is complete when every slot has a card, and lists the pairs by slot', () => {
    const board = { slots: [2, 0, null], selected: null }
    expect(isComplete(board)).toBe(false)
    expect(firstEmptySlot(board)).toBe(2)
    expect(() => pairsOf(board, right)).toThrow(/slot 2 has no card/)
    const full = place(board, 1, 2)
    expect(isComplete(full)).toBe(true)
    expect(firstEmptySlot(full)).toBeNull()
    expect(pairsOf(full, right)).toEqual([
      { leftIndex: 0, right: 'une jupe' },
      { leftIndex: 1, right: 'un gant' },
      { leftIndex: 2, right: 'un bonnet' },
    ])
  })
})

describe('choiceTabStop', () => {
  it('is the pending option, else the first one not struck out', () => {
    expect(choiceTabStop(4, 2)).toBe(2)
    expect(choiceTabStop(4, undefined)).toBe(0)
    expect(choiceTabStop(4, undefined, [0, 1])).toBe(2)
    expect(choiceTabStop(4, 1, [1])).toBe(0)
  })
})

describe('sort board', () => {
  it('starts with every card in the pool and nothing selected', () => {
    const board = emptySortBoard(3)
    expect(board).toEqual({ placed: [null, null, null], selected: null })
    expect(poolCards(board)).toEqual([0, 1, 2])
    expect(sortComplete(board)).toBe(false)
  })

  it('selects a card by a tap, drops the selection by a second tap, and moves another tap to that card', () => {
    let board = tapSortCard(emptySortBoard(3), 1)
    expect(board.selected).toBe(1)
    expect(tapSortCard(board, 1).selected).toBeNull()
    board = tapSortCard(board, 2)
    expect(board.selected).toBe(2)
  })

  it('puts the selected card into a tapped group; a group tapped without a selection does nothing', () => {
    const empty = emptySortBoard(3)
    expect(tapGroup(empty, 0)).toBe(empty)
    const board = tapGroup(tapSortCard(empty, 1), 0)
    expect(board).toEqual({ placed: [null, 0, null], selected: null })
    expect(cardsIn(board, 0)).toEqual([1])
    expect(poolCards(board)).toEqual([0, 2])
  })

  it('moves a placed card to another group and takes it back into the pool', () => {
    let board = placeCard(emptySortBoard(2), 0, 0)
    board = tapGroup(tapSortCard(board, 0), 1)
    expect(board.placed).toEqual([1, null])
    expect(takeBackCard(board, 0).placed).toEqual([null, null])
    expect(() => placeCard(board, 5, 0)).toThrow(/does not exist/)
  })

  it('drops a dragged card into a group, into the pool, or nowhere', () => {
    const board = placeCard(emptySortBoard(2), 0, 1)
    expect(dropCard(board, 1, { kind: 'group', index: 0 }).placed).toEqual([1, 0])
    expect(dropCard(board, 0, { kind: 'pool' }).placed).toEqual([null, null])
    expect(dropCard({ ...board, selected: 0 }, 0, null)).toEqual({ placed: [1, null], selected: null })
  })

  it('is complete when every card is in a group, and lists the placements with the group ids', () => {
    const board = placeCard(placeCard(emptySortBoard(2), 0, 1), 1, 0)
    expect(sortComplete(board)).toBe(true)
    expect(placementsOf(board, ['m', 'f'])).toEqual([
      { card: 0, group: 'f' },
      { card: 1, group: 'm' },
    ])
    expect(() => placementsOf(emptySortBoard(1), ['m', 'f'])).toThrow(/card 0 is in no group/)
  })
})

describe('tile row', () => {
  it('places a tile at the end once, and takes one out by its position', () => {
    expect(placeTile([], 3)).toEqual([3])
    expect(placeTile([3], 0)).toEqual([3, 0])
    expect(placeTile([3, 0], 3)).toEqual([3, 0])
    expect(removeAt([3, 0, 5], 1)).toEqual([3, 5])
  })

  it('moves a placed tile, clamped to the row', () => {
    expect(moveTile([1, 2, 3], 0, 1)).toEqual([2, 1, 3])
    expect(moveTile([1, 2, 3], 2, 0)).toEqual([3, 1, 2])
    expect(moveTile([1, 2, 3], 2, 5)).toEqual([1, 2, 3])
    expect(moveTile([1, 2, 3], 4, 0)).toEqual([1, 2, 3])
  })

  it('inserts a tile at a position, moving it when it is placed already', () => {
    expect(insertTile([], 4, 0)).toEqual([4])
    expect(insertTile([1, 2], 4, 1)).toEqual([1, 4, 2])
    expect(insertTile([1, 2], 4, 9)).toEqual([1, 2, 4])
    expect(insertTile([1, 2], 4, -1)).toEqual([4, 1, 2])
    // Counted in the row without the moved tile.
    expect(insertTile([1, 2, 3], 3, 0)).toEqual([3, 1, 2])
    expect(insertTile([1, 2, 3], 1, 2)).toEqual([2, 3, 1])
  })

  it('tells a point near the row by a margin', () => {
    const rect = { left: 10, top: 10, right: 110, bottom: 60 }
    expect(isNear(rect, 50, 30)).toBe(true)
    expect(isNear(rect, 5, 30)).toBe(false)
    expect(isNear(rect, 5, 30, 8)).toBe(true)
    expect(isNear(rect, 50, 75, 8)).toBe(false)
  })

  describe('insertion point', () => {
    const tile = (left: number, top: number, width = 40): { left: number; top: number; right: number; bottom: number } => ({
      left,
      top,
      right: left + width,
      bottom: top + 44,
    })
    // Two lines: tiles 0 to 2 at the top, tiles 3 and 4 wrapped below, with 8 px gaps.
    const wrapped = [tile(0, 0), tile(48, 0), tile(96, 0), tile(0, 52), tile(48, 52)]

    it('puts a tile into an empty row at the start, without a caret', () => {
      expect(insertionPoint([], 100, 100)).toEqual({ index: 0, caret: null })
    })

    it('puts a tile before the first one or after the last one', () => {
      expect(insertionPoint(wrapped, -10, 20)).toEqual({ index: 0, caret: { x: -4, top: 0, bottom: 44 } })
      expect(insertionPoint(wrapped, 10, 20).index).toBe(0)
      expect(insertionPoint(wrapped, 200, 70)).toEqual({ index: 5, caret: { x: 92, top: 52, bottom: 96 } })
    })

    it('puts a tile between two by the middle of the tile under the pointer', () => {
      expect(insertionPoint(wrapped, 30, 20)).toEqual({ index: 1, caret: { x: 44, top: 0, bottom: 44 } })
      expect(insertionPoint(wrapped, 70, 20).index).toBe(2)
    })

    it('finds the line the pointer is on, also in the gap and outside the lines', () => {
      // After the last tile of the first line, not at the start of the second.
      expect(insertionPoint(wrapped, 200, 20)).toEqual({ index: 3, caret: { x: 140, top: 0, bottom: 44 } })
      // Before the first tile of the second line.
      expect(insertionPoint(wrapped, 5, 70)).toEqual({ index: 3, caret: { x: -4, top: 52, bottom: 96 } })
      expect(insertionPoint(wrapped, 30, 70).index).toBe(4)
      // Above the row to the first line, below it to the last line, in the gap to the nearer line.
      expect(insertionPoint(wrapped, 70, -30).index).toBe(2)
      expect(insertionPoint(wrapped, 70, 200).index).toBe(5)
      expect(insertionPoint(wrapped, 60, 50).index).toBe(4)
      expect(insertionPoint(wrapped, 70, 45).index).toBe(2)
    })
  })

  it('moves a placed tile with the arrows and puts it back with Delete or Backspace', () => {
    expect(placedKeyAction({ key: 'ArrowLeft' })).toEqual({ kind: 'move', by: -1 })
    expect(placedKeyAction({ key: 'ArrowRight' })).toEqual({ kind: 'move', by: 1 })
    expect(placedKeyAction({ key: 'Backspace' })).toEqual({ kind: 'remove' })
    expect(placedKeyAction({ key: 'Delete' })).toEqual({ kind: 'remove' })
    expect(placedKeyAction({ key: 'ArrowLeft', altKey: true })).toBeNull()
    expect(placedKeyAction({ key: 'Enter' })).toBeNull()
  })
})
