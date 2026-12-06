// Building a sentence from word tiles: the student taps tiles into a row in order, taps a placed tile to put it
// back, and may move a placed tile with the arrow keys. Nothing is judged here; the round reducer checks the row
// once the student checks it. Pure, so the row logic is unit tested and the component stays thin.

/** The row the student builds: indices into the step's tiles, in order, each at most once. */
export type TileRow = readonly number[]

/** The row with `tile` added at the end; unchanged when it is already placed. */
export function placeTile(row: TileRow, tile: number): number[] {
  return row.includes(tile) ? [...row] : [...row, tile]
}

/** The row without the tile at `position`. */
export function removeAt(row: TileRow, position: number): number[] {
  return row.filter((_, at) => at !== position)
}

/** The row with the tile at `from` moved to `to` (clamped to the row); unchanged for a position outside it. */
export function moveTile(row: TileRow, from: number, to: number): number[] {
  if (from < 0 || from >= row.length) return [...row]
  const target = Math.max(0, Math.min(row.length - 1, to))
  const result = removeAt(row, from)
  result.splice(target, 0, row[from])
  return result
}

/**
 * What a key does on a placed tile: ArrowLeft and ArrowRight move it one place, Delete and Backspace put it back.
 * Null for any other key, or a press with Ctrl, Cmd or Alt, which belongs to the browser.
 */
export function placedKeyAction(
  press: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean },
): { kind: 'move'; by: -1 | 1 } | { kind: 'remove' } | null {
  if (press.ctrlKey === true || press.metaKey === true || press.altKey === true) return null
  if (press.key === 'ArrowLeft') return { kind: 'move', by: -1 }
  if (press.key === 'ArrowRight') return { kind: 'move', by: 1 }
  if (press.key === 'Delete' || press.key === 'Backspace') return { kind: 'remove' }
  return null
}
