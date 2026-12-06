// Building the pairs of a match step: the student puts the cards (right sides) into the slots (left sides) by
// dragging, by tapping a card and then a slot, or with the keyboard. Nothing is judged here; the round reducer
// judges all pairs at once when the student checks them.

/** A pair the student built, for the round reducer to judge. */
export interface MatchPair {
  leftIndex: number
  right: string
}

/**
 * Where the cards are. `slots[s]` is the index of the card in slot `s` (an index into the step's right sides), null
 * for an empty slot; a card in no slot lies in the pool. `selected` is the card picked up by a tap or the keyboard.
 */
export interface Board {
  slots: readonly (number | null)[]
  selected: number | null
}

/** Where a dragged card can be dropped: a slot, or back into the pool. */
export type DropTarget = { kind: 'slot'; index: number } | { kind: 'pool' }

/** A box on screen in client coordinates, as getBoundingClientRect returns it. */
export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

/** Distance in CSS pixels a pressed card must move before it counts as dragged rather than tapped. */
export const DRAG_THRESHOLD = 8

export function emptyBoard(slotCount: number): Board {
  return { slots: Array.from({ length: slotCount }, () => null), selected: null }
}

/** The slot `card` is in, null when it lies in the pool. */
export function slotOf(board: Board, card: number): number | null {
  const slot = board.slots.indexOf(card)
  return slot === -1 ? null : slot
}

/**
 * Puts `card` into `slot` and clears the selection. A card already in that slot swaps places with it: it goes to
 * the slot `card` came from, or back into the pool.
 */
export function place(board: Board, card: number, slot: number): Board {
  if (slot < 0 || slot >= board.slots.length) throw new Error(`slot ${slot} does not exist`)
  const from = slotOf(board, card)
  const slots = [...board.slots]
  const occupant = slots[slot]
  if (from !== null) slots[from] = occupant === card ? card : occupant
  slots[slot] = card
  return { slots, selected: null }
}

/** Takes `card` out of its slot back into the pool and clears the selection. */
export function takeBack(board: Board, card: number): Board {
  return { slots: board.slots.map((occupant) => (occupant === card ? null : occupant)), selected: null }
}

/**
 * Taps a card, in the pool or in a slot. Tapping the selected card again drops the selection. With another card
 * selected, tapping a card in a slot puts the selected card there (swapping). Otherwise the tapped card is selected.
 */
export function tapCard(board: Board, card: number): Board {
  if (board.selected === card) return { ...board, selected: null }
  const slot = slotOf(board, card)
  if (board.selected !== null && slot !== null) return place(board, board.selected, slot)
  return { ...board, selected: card }
}

/** Taps an empty slot: puts the selected card there; without a selection nothing happens. */
export function tapSlot(board: Board, slot: number): Board {
  return board.selected === null ? board : place(board, board.selected, slot)
}

/** Drops a dragged card: into a slot, back into the pool, or nowhere (null), where it stays where it was. */
export function drop(board: Board, card: number, target: DropTarget | null): Board {
  if (target === null) return { ...board, selected: null }
  return target.kind === 'slot' ? place(board, card, target.index) : takeBack(board, card)
}

/** Whether a press moved far enough to be a drag. */
export function isDrag(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= DRAG_THRESHOLD
}

/** The drop target under the point (x, y), null when the point is over none of them. */
export function targetAt<P extends { target: unknown; rect: Rect }>(targets: readonly P[], x: number, y: number): P['target'] | null {
  const hit = targets.find(({ rect }) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom)
  return hit?.target ?? null
}

/** Every slot has a card, so the pairs can be checked. */
export function isComplete(board: Board): boolean {
  return board.slots.every((card) => card !== null)
}

/** The first empty slot, where the keyboard focus goes after picking up a card; null when all are filled. */
export function firstEmptySlot(board: Board): number | null {
  const slot = board.slots.indexOf(null)
  return slot === -1 ? null : slot
}

/** The pairs on the board, by slot, with the card's text from `right`. Throws when a slot is empty. */
export function pairsOf(board: Board, right: readonly string[]): MatchPair[] {
  return board.slots.map((card, leftIndex) => {
    const text = card === null ? undefined : right[card]
    if (text === undefined) throw new Error(`slot ${leftIndex} has no card`)
    return { leftIndex, right: text }
  })
}
