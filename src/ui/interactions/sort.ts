// Sorting the cards of a sort step into groups: by dragging a card onto a group, by tapping a card and then a group,
// or with the keyboard. Nothing is judged here; the round reducer judges all cards at once when the student checks
// them. Dragging uses the pointer helpers of match.ts.

/** A card the student put into a group, for the round reducer to judge. */
export interface SortPlacement {
  /** Index of the card in the step's cards. */
  card: number
  /** Id of the group. */
  group: string
}

/**
 * Where the cards are. `placed[c]` is the index of the group card `c` is in, null while it lies in the pool.
 * `selected` is the card picked up by a tap or the keyboard.
 */
export interface SortBoard {
  placed: readonly (number | null)[]
  selected: number | null
}

/** Where a dragged card can be dropped: a group, or back into the pool. */
export type SortTarget = { kind: 'group'; index: number } | { kind: 'pool' }

export function emptySortBoard(cardCount: number): SortBoard {
  return { placed: Array.from({ length: cardCount }, () => null), selected: null }
}

/** Puts `card` into `group` (from the pool or another group) and clears the selection. */
export function placeCard(board: SortBoard, card: number, group: number): SortBoard {
  if (card < 0 || card >= board.placed.length) throw new Error(`card ${card} does not exist`)
  if (group < 0) throw new Error(`group ${group} does not exist`)
  return { placed: board.placed.map((at, c) => (c === card ? group : at)), selected: null }
}

/** Takes `card` out of its group back into the pool and clears the selection. */
export function takeBackCard(board: SortBoard, card: number): SortBoard {
  return { placed: board.placed.map((at, c) => (c === card ? null : at)), selected: null }
}

/** Taps a card, in the pool or in a group: selects it, or drops the selection when it was selected already. */
export function tapSortCard(board: SortBoard, card: number): SortBoard {
  return { ...board, selected: board.selected === card ? null : card }
}

/** Taps a group: puts the selected card there; without a selection nothing happens. */
export function tapGroup(board: SortBoard, group: number): SortBoard {
  return board.selected === null ? board : placeCard(board, board.selected, group)
}

/** Drops a dragged card: into a group, back into the pool, or nowhere (null), where it stays where it was. */
export function dropCard(board: SortBoard, card: number, target: SortTarget | null): SortBoard {
  if (target === null) return { ...board, selected: null }
  return target.kind === 'group' ? placeCard(board, card, target.index) : takeBackCard(board, card)
}

/** The cards in `group`, in card order. */
export function cardsIn(board: SortBoard, group: number): number[] {
  return board.placed.flatMap((at, card) => (at === group ? [card] : []))
}

/** The cards still in the pool, in card order. */
export function poolCards(board: SortBoard): number[] {
  return board.placed.flatMap((at, card) => (at === null ? [card] : []))
}

/** Every card is in a group, so the cards can be checked. */
export function sortComplete(board: SortBoard): boolean {
  return board.placed.every((at) => at !== null)
}

/** The placements on the board with the groups' ids. Throws when a card is in no group or in a group that is not. */
export function placementsOf(board: SortBoard, groupIds: readonly string[]): SortPlacement[] {
  return board.placed.map((at, card) => {
    const group = at === null ? undefined : groupIds[at]
    if (group === undefined) throw new Error(`card ${card} is in no group`)
    return { card, group }
  })
}
