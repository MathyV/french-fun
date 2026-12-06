// Tap-tap pairing for a match step: the student taps a left side and a right side, in either order.
// Which pair is right is decided by the round reducer; this only tracks the half-made pair.

/** The half-made pair: at most one side is selected at a time. */
export type MatchSelection = { side: 'left'; leftIndex: number } | { side: 'right'; right: string } | null

/** A pair the student made, for the round reducer to judge. */
export interface MatchPair {
  leftIndex: number
  right: string
}

/**
 * Taps a left side. With a right side selected this completes a pair and clears the selection; tapping the
 * selected left side again deselects it; otherwise the tapped left side becomes the selection.
 */
export function tapLeft(selection: MatchSelection, leftIndex: number): { selection: MatchSelection; pair?: MatchPair } {
  if (selection?.side === 'right') return { selection: null, pair: { leftIndex, right: selection.right } }
  if (selection?.side === 'left' && selection.leftIndex === leftIndex) return { selection: null }
  return { selection: { side: 'left', leftIndex } }
}

/** Taps a right side; the mirror of tapLeft. */
export function tapRight(selection: MatchSelection, right: string): { selection: MatchSelection; pair?: MatchPair } {
  if (selection?.side === 'left') return { selection: null, pair: { leftIndex: selection.leftIndex, right } }
  if (selection?.side === 'right' && selection.right === right) return { selection: null }
  return { selection: { side: 'right', right } }
}
