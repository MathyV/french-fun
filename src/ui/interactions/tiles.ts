// Building a sentence from word tiles: the student taps tiles into a row in order or drags a tile to any place in
// it, taps a placed tile or drags it out of the row to put it back, and may move a placed tile with the arrow keys or
// by dragging. Nothing is judged here; the round reducer checks the row once the student checks it. Pure, so the row
// logic is unit tested and the component stays thin.

import type { Rect } from './match.ts'

/** The row the student builds: indices into the step's tiles, in order, each at most once. */
export type TileRow = readonly number[]

/** The row with `tile` added at the end; unchanged when it is already placed. */
export function placeTile(row: TileRow, tile: number): number[] {
  return row.includes(tile) ? [...row] : [...row, tile]
}

/**
 * The row with `tile` inserted at `at` (clamped to the row), counted in the row without `tile`: a tile from the bank
 * goes in, a placed tile moves there.
 */
export function insertTile(row: TileRow, tile: number, at: number): number[] {
  const result = row.filter((placed) => placed !== tile)
  result.splice(Math.max(0, Math.min(result.length, at)), 0, tile)
  return result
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

/** Distance in CSS pixels around the row within which a dragged tile still counts as dropped into it. */
export const ROW_MARGIN = 16

/** The point (x, y) lies within `rect` widened by `margin` on every side. */
export function isNear(rect: Rect, x: number, y: number, margin = 0): boolean {
  return x >= rect.left - margin && x <= rect.right + margin && y >= rect.top - margin && y <= rect.bottom + margin
}

/** Where a dragged tile lands in the row: the insertion index, and the caret that shows it, in client coordinates. */
export interface InsertionPoint {
  /** Index in the row without the dragged tile. */
  index: number
  /** The caret between two tiles, or before or after a line's tiles; null for an empty row. */
  caret: { x: number; top: number; bottom: number } | null
}

/** Half the gap between two tiles in CSS pixels, where the caret stands next to a tile without a neighbor. */
const CARET_OFFSET = 4

/**
 * Where a tile dropped at (x, y) lands among the placed tiles, given their rects in row order (without the dragged
 * tile). The row wraps left to right, so a tile left of the one before it starts a new line. The point belongs to
 * the nearest line (above the first line to the first, below the last to the last), and in that line goes before the
 * first tile whose middle lies right of it, or after the line's last tile.
 */
export function insertionPoint(rects: readonly Rect[], x: number, y: number): InsertionPoint {
  if (rects.length === 0) return { index: 0, caret: null }
  const lines: { first: number; last: number; top: number; bottom: number }[] = []
  rects.forEach((rect, index) => {
    const line = lines.at(-1)
    if (line === undefined || rect.left < rects[index - 1].left) lines.push({ first: index, last: index, top: rect.top, bottom: rect.bottom })
    else {
      line.last = index
      line.top = Math.min(line.top, rect.top)
      line.bottom = Math.max(line.bottom, rect.bottom)
    }
  })
  const distance = (line: (typeof lines)[number]): number => (y < line.top ? line.top - y : y > line.bottom ? y - line.bottom : 0)
  const line = lines.reduce((best, candidate) => (distance(candidate) < distance(best) ? candidate : best))
  const { top, bottom } = line
  for (let index = line.first; index <= line.last; index++) {
    const rect = rects[index]
    if (x < (rect.left + rect.right) / 2) {
      const caretX = index > line.first ? (rects[index - 1].right + rect.left) / 2 : rect.left - CARET_OFFSET
      return { index, caret: { x: caretX, top, bottom } }
    }
  }
  return { index: line.last + 1, caret: { x: rects[line.last].right + CARET_OFFSET, top, bottom } }
}
