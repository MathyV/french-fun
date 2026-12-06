// The answer mode of an item that fits several: a typing share per Leitner box, lowered while the student's recent
// first typed answers in the exercise go badly, a share of the rest built from tiles, and a share of the typed steps
// of well-known items typed from what a French voice reads. Pure. See docs/SESSION.md,
// "Typing, tiles or choosing".
import type { Interaction } from '../content/schema.ts'
import type { Item } from '../generators/index.ts'
import type { SingleInteraction, SingleStep } from './types.ts'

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

/**
 * Share of the steps not typed that are built from tiles, by Leitner box, for an item that can also be recognised.
 * Tiles are the step between recognising and typing: a new item is mostly recognised, and the higher its box, the
 * more of the steps it is not typed in are built.
 */
export const TILES_SHARE_BY_BOX: Readonly<Record<1 | 2 | 3 | 4 | 5, number>> = { 1: 0.4, 2: 0.6, 3: 0.8, 4: 1, 5: 1 }

/** The answer mode of a step whose item fits several. */
export type MixMode = 'type' | 'listen' | 'tiles' | 'recognise'

/** The modes a step's item fits. */
export interface MixModes {
  type: boolean
  tiles: boolean
  recognise: boolean
  /** The item can be typed from what a French voice reads, and the round can read it now (a voice, sound on). */
  listen: boolean
}

/** Share of the typed steps that are listen steps, for an item in box LISTEN_MIN_BOX or higher. */
export const LISTEN_SHARE = 0.15

/** Lowest box whose typed steps can be listen steps: the student has seen the written word or form a few times. */
export const LISTEN_MIN_BOX = 3

/**
 * The mode of a step whose item fits several, from its uniform draw in [0, 1): typed while the draw is below the
 * typing share t (0 when it cannot be typed); built from tiles while it is below t plus the tiles share of the rest,
 * (1 - t) x TILES_SHARE_BY_BOX[box] (all of the rest when it cannot be recognised); recognised otherwise. A struggling
 * typist's lower typing share thus goes to tiles first. A typed step is a listen step while the draw is below
 * LISTEN_SHARE of the typed range ([0, t), or [0, 1) for an item that can only be typed), for an item that fits
 * listen in box LISTEN_MIN_BOX or higher. Throws for a box outside 1 to 5.
 */
export function mixedMode(draw: number, box: number, history: readonly boolean[], modes: MixModes): MixMode {
  const typed = modes.type ? typeShare(box, history) : 0
  const typedRange = modes.tiles || modes.recognise ? typed : 1
  const listen = modes.type && modes.listen && box >= LISTEN_MIN_BOX && draw < LISTEN_SHARE * typedRange
  if (draw < typed) return listen ? 'listen' : 'type'
  if (!modes.tiles) return modes.recognise ? 'recognise' : listen ? 'listen' : 'type'
  if (!modes.recognise) return 'tiles'
  const share = (TILES_SHARE_BY_BOX as Readonly<Record<number, number>>)[box]
  if (share === undefined) throw new Error(`no tiles share for box ${box}`)
  return draw < typed + (1 - typed) * share ? 'tiles' : 'recognise'
}

const SINGLE_ORDER: readonly SingleInteraction[] = ['choice', 'truefalse', 'tiles', 'type', 'listen']

/**
 * The single-step interactions that both the item and the exercise list, in the order choice, truefalse, tiles,
 * type, listen. Theory items list only their question's kind. Throws when there is none.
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

/** The recognising interaction among `fits`: choice, else truefalse; undefined when there is neither. */
export function recognitionOf(fits: readonly SingleInteraction[]): 'choice' | 'truefalse' | undefined {
  if (fits.includes('choice')) return 'choice'
  if (fits.includes('truefalse')) return 'truefalse'
  return undefined
}

/**
 * Whether a single step is asked in a chat with Coco: a choice or tiles step of an item that lists `chat`. The phrases
 * generator lists it for a reply item when the item's exercise lists `chat`, so the chat is a presentation of the
 * reply's choice or tiles step: its mode, check and XP are those of that step.
 */
export function isChat(step: SingleStep): boolean {
  return (step.interaction === 'choice' || step.interaction === 'tiles') && step.item.interactions.includes('chat')
}
