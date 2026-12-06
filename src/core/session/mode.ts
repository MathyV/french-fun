// The answer mode of an item that can be typed as well as recognised: a typing share per Leitner box, lowered while
// the student's recent first typed answers in the exercise go badly. Pure. See docs/SESSION.md, "Typing or choosing".
import type { Interaction } from '../content/schema.ts'
import type { Item } from '../generators/index.ts'
import type { SingleInteraction } from './types.ts'

/**
 * Chance that an item which can be typed or recognised is typed, by its Leitner box. New items are mostly
 * recognised and mastered ones always recalled, so typing grows gradually as an item moves up.
 */
export const TYPE_SHARE_BY_BOX: Readonly<Record<1 | 2 | 3 | 4 | 5, number>> = { 1: 0.2, 2: 0.4, 3: 0.7, 4: 0.85, 5: 1 }

/** Fewer first typed answers than this say too little about the student: the typing share is not lowered. */
export const TYPED_HISTORY_MIN = 4

/** From this share of correct first typed answers on, the typing share is not lowered. */
export const TYPED_ACCURACY_GOOD = 0.6

/** Below this share of correct first typed answers, only items from STRUGGLE_MIN_BOX on are still typed. */
export const TYPED_ACCURACY_POOR = 0.4

/** Lowest box that is still typed while the student struggles badly: items the student knows well. */
export const STRUGGLE_MIN_BOX = 4

/** Factor on the typing share while the student struggles. */
const STRUGGLE_FACTOR = 0.5

/**
 * Factor on TYPE_SHARE_BY_BOX from the exercise's recent first typed answers (true = exact or alternative):
 * 1 with fewer than TYPED_HISTORY_MIN answers or an accuracy of at least TYPED_ACCURACY_GOOD; 0.5 from
 * TYPED_ACCURACY_POOR; below that 0.5 for items in box STRUGGLE_MIN_BOX or higher and 0 for the others.
 */
export function typingFactor(history: readonly boolean[], box: number): number {
  if (history.length < TYPED_HISTORY_MIN) return 1
  const accuracy = history.filter(Boolean).length / history.length
  if (accuracy >= TYPED_ACCURACY_GOOD) return 1
  if (accuracy >= TYPED_ACCURACY_POOR) return STRUGGLE_FACTOR
  return box >= STRUGGLE_MIN_BOX ? STRUGGLE_FACTOR : 0
}

/** Chance that an item in `box` is typed, given the exercise's typing history. Throws for a box outside 1 to 5. */
export function typeShare(box: number, history: readonly boolean[]): number {
  const share = (TYPE_SHARE_BY_BOX as Readonly<Record<number, number>>)[box]
  if (share === undefined) throw new Error(`no typing share for box ${box}`)
  return share * typingFactor(history, box)
}

/** True when the item is typed: its uniform draw in [0, 1) falls below its typing share. */
export function typedByDraw(draw: number, box: number, history: readonly boolean[]): boolean {
  return draw < typeShare(box, history)
}

const SINGLE_ORDER: readonly SingleInteraction[] = ['choice', 'truefalse', 'type']

/**
 * The single-step interactions that both the item and the exercise list, in the order choice, truefalse, type.
 * Theory items list only their question's kind. Throws when there is none.
 */
export function fittingInteractions(item: Item, allowed: readonly Interaction[]): SingleInteraction[] {
  const fits = SINGLE_ORDER.filter((interaction) => item.interactions.includes(interaction) && allowed.includes(interaction))
  if (fits.length === 0) {
    throw new Error(
      `item "${item.key}" fits none of the interactions a round supports: item ${item.interactions.join(', ')}, ` +
        `exercise ${allowed.join(', ')}`,
    )
  }
  return fits
}

/**
 * The recognising interaction asked instead of typing, for an item that fits `type` and also choice or truefalse
 * (choice first). Undefined when the item has one mode only.
 */
export function recognitionOf(fits: readonly SingleInteraction[]): 'choice' | 'truefalse' | undefined {
  if (!fits.includes('type')) return undefined
  if (fits.includes('choice')) return 'choice'
  if (fits.includes('truefalse')) return 'truefalse'
  return undefined
}
