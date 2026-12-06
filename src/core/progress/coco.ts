// Coco's wardrobe: the accessories, colours and dances a student unlocks with XP and badges, and the outfit Coco
// wears. Unlocks are derived from the global progress, never stored, so nothing can be lost or bought. Pure. See
// docs/PROGRESS.md, "Coco's wardrobe".
import { BADGES } from './badges.ts'
import type { BadgeProgress, CocoOutfit, GlobalProgress } from './schema.ts'

/** The spots of the drawing an accessory is worn on: one accessory per anchor. */
export const ANCHORS = ['head', 'eyes', 'neck'] as const
export type Anchor = (typeof ANCHORS)[number]

/** What unlocks an item: the highest total XP ever reached, or a badge earned (in any proefwerk). */
export type Unlock = { kind: 'xp'; xp: number } | { kind: 'badge'; badge: string } | { kind: 'free' }

export interface WardrobeItem<Id extends string = string> {
  id: Id
  /** Dutch, one or two words. */
  name: string
  unlock: Unlock
}

export interface Accessory<Id extends string = string> extends WardrobeItem<Id> {
  anchor: Anchor
}

const xp = (amount: number): Unlock => ({ kind: 'xp', xp: amount })
const badge = (id: string): Unlock => ({ kind: 'badge', badge: id })
const FREE: Unlock = { kind: 'free' }

export const HEAD_IDS = ['baret', 'koptelefoon', 'bloem', 'koksmuts', 'feesthoedje', 'kroon'] as const
export const EYES_IDS = ['zonnebril', 'bril'] as const
export const NECK_IDS = ['sjaal', 'strikje', 'medaille'] as const
export const COLOUR_IDS = ['klassiek', 'zonnig', 'munt', 'lavendel', 'goud'] as const
export const DANCE_IDS = ['dansje', 'pirouette', 'salto', 'kraaien'] as const

export type HeadId = (typeof HEAD_IDS)[number]
export type EyesId = (typeof EYES_IDS)[number]
export type NeckId = (typeof NECK_IDS)[number]
export type AccessoryId = HeadId | EyesId | NeckId
export type ColourId = (typeof COLOUR_IDS)[number]
export type DanceId = (typeof DANCE_IDS)[number]

/** Every accessory, by anchor and in the order the wardrobe shows them. */
export const ACCESSORIES: readonly Accessory<AccessoryId>[] = [
  { id: 'baret', anchor: 'head', name: 'Baret', unlock: badge('eerste-ronde') },
  { id: 'koptelefoon', anchor: 'head', name: 'Koptelefoon', unlock: badge('tien-op-rij') },
  { id: 'bloem', anchor: 'head', name: 'Bloem', unlock: badge('alles-geprobeerd') },
  { id: 'koksmuts', anchor: 'head', name: 'Koksmuts', unlock: xp(800) },
  { id: 'feesthoedje', anchor: 'head', name: 'Feesthoedje', unlock: badge('vijf-per-uur') },
  { id: 'kroon', anchor: 'head', name: 'Kroon', unlock: badge('zeven-dagen') },
  { id: 'zonnebril', anchor: 'eyes', name: 'Zonnebril', unlock: xp(200) },
  { id: 'bril', anchor: 'eyes', name: 'Bril', unlock: badge('foutenjager') },
  { id: 'sjaal', anchor: 'neck', name: 'Sjaal', unlock: xp(50) },
  { id: 'strikje', anchor: 'neck', name: 'Strikje', unlock: badge('foutloze-ronde') },
  { id: 'medaille', anchor: 'neck', name: 'Medaille', unlock: xp(2500) },
]

/** Coco's colours; the first is the one Coco starts with. */
export const COLOURS: readonly WardrobeItem<ColourId>[] = [
  { id: 'klassiek', name: 'Klassiek', unlock: FREE },
  { id: 'zonnig', name: 'Zonnig', unlock: xp(300) },
  { id: 'munt', name: 'Munt', unlock: xp(600) },
  { id: 'lavendel', name: 'Lavendel', unlock: xp(1200) },
  { id: 'goud', name: 'Goud', unlock: badge('proefwerk-pro') },
]

/** Coco's celebration moves; the first is the one Coco starts with. */
export const DANCES: readonly WardrobeItem<DanceId>[] = [
  { id: 'dansje', name: 'Dansje', unlock: FREE },
  { id: 'pirouette', name: 'Pirouette', unlock: xp(400) },
  { id: 'salto', name: 'Salto', unlock: badge('vijfentwintig-op-rij') },
  { id: 'kraaien', name: 'Kraaien', unlock: xp(1500) },
]

/** Every item of the wardrobe, accessories first, then colours and dances. */
export const WARDROBE: readonly WardrobeItem[] = [...ACCESSORIES, ...COLOURS, ...DANCES]

/** What the unlock conditions look at. */
export type UnlockState = Pick<GlobalProgress, 'bestXp'> & { badges: Pick<BadgeProgress, 'earned'> }

/** True when a badge with this id is earned: a global badge by its key, a proefwerk badge in any proefwerk. */
function badgeEarned(earned: Readonly<Record<string, unknown>>, id: string): boolean {
  return Object.keys(earned).some((key) => key === id || key.startsWith(`${id}:`))
}

export function isUnlocked(unlock: Unlock, state: UnlockState): boolean {
  switch (unlock.kind) {
    case 'free':
      return true
    case 'xp':
      return state.bestXp >= unlock.xp
    case 'badge':
      return badgeEarned(state.badges.earned, unlock.badge)
  }
}

/** The condition of an unlock in short Dutch, as the wardrobe shows it under a locked item. */
export function unlockText(unlock: Unlock): string {
  switch (unlock.kind) {
    case 'free':
      return 'Altijd beschikbaar'
    case 'xp':
      return `Bij ${unlock.xp} XP`
    case 'badge':
      return `Achievement: ${badgeDefinition(unlock.badge).name}`
  }
}

function badgeDefinition(id: string): (typeof BADGES)[number] {
  const found = BADGES.find((definition) => definition.id === id)
  if (found === undefined) throw new Error(`unknown badge "${id}"`)
  return found
}

/** The items unlocked between two states, in the order of WARDROBE: what the round summary announces. */
export function newUnlocks(before: UnlockState, after: UnlockState): WardrobeItem[] {
  return WARDROBE.filter((item) => isUnlocked(item.unlock, after) && !isUnlocked(item.unlock, before))
}

/** The highest total XP a badge shows was reached: the floor of `bestXp` for documents that did not keep it. */
export function bestXpFloor(earned: Readonly<Record<string, unknown>>): number {
  const floors = [
    ['xp-1000', 1000],
    ['xp-500', 500],
    ['xp-100', 100],
  ] as const
  return floors.find(([id]) => earned[id] !== undefined)?.[1] ?? 0
}

/** A change of the outfit: one anchor, the colour or the dance. */
export type OutfitChange =
  | { kind: 'accessory'; anchor: Anchor; id: AccessoryId | null }
  | { kind: 'colour'; id: ColourId }
  | { kind: 'dance'; id: DanceId }

/**
 * The outfit after a change; throws for an item that is locked in `state` or an accessory on another anchor, as
 * the wardrobe only offers unlocked items.
 */
export function changeOutfit(outfit: CocoOutfit, change: OutfitChange, state: UnlockState): CocoOutfit {
  if (change.id !== null) {
    const item = itemOf(change)
    if (!isUnlocked(item.unlock, state)) throw new Error(`"${change.id}" is not unlocked`)
  }
  switch (change.kind) {
    case 'accessory':
      return { ...outfit, [change.anchor]: change.id }
    case 'colour':
      return { ...outfit, colour: change.id }
    case 'dance':
      return { ...outfit, dance: change.id }
  }
}

function itemOf(change: OutfitChange): WardrobeItem {
  const list: readonly WardrobeItem[] =
    change.kind === 'accessory' ? ACCESSORIES.filter((item) => item.anchor === change.anchor) : change.kind === 'colour' ? COLOURS : DANCES
  const item = list.find((candidate) => candidate.id === change.id)
  if (item === undefined) throw new Error(`"${change.id}" is no ${change.kind === 'accessory' ? change.anchor : change.kind} item`)
  return item
}

/** What a wardrobe item is, with its typed id. */
export type WardrobeThing =
  | { kind: 'accessory'; anchor: Anchor; id: AccessoryId }
  | { kind: 'colour'; id: ColourId }
  | { kind: 'dance'; id: DanceId }

/** An item as the wardrobe shows it. */
export interface WardrobeView {
  thing: WardrobeThing
  name: string
  unlocked: boolean
  /** Coco wears it, or it is the chosen colour or dance. */
  chosen: boolean
  /** The condition in short Dutch, for a locked item. */
  condition: string
  /** What tapping it does: an accessory goes on, or off when Coco wears it; a colour or dance is chosen. */
  change: OutfitChange
}

export interface WardrobeSection {
  /** The anchor of the accessories, or the colour or the dance. */
  kind: Anchor | 'colour' | 'dance'
  /** Dutch heading. */
  title: string
  items: WardrobeView[]
}

const SECTION_TITLES: Readonly<Record<WardrobeSection['kind'], string>> = {
  head: 'Op het hoofd',
  eyes: 'Voor de ogen',
  neck: 'Rond de nek',
  colour: 'Kleur',
  dance: 'Feestdansje',
}

/** The wardrobe in sections: the accessories per anchor, the colours and the dances. */
export function wardrobeSections(global: UnlockState & Pick<GlobalProgress, 'coco'>): WardrobeSection[] {
  const view = (item: WardrobeItem, thing: WardrobeThing, chosen: boolean, change: OutfitChange): WardrobeView => ({
    thing,
    name: item.name,
    unlocked: isUnlocked(item.unlock, global),
    chosen,
    condition: unlockText(item.unlock),
    change,
  })
  const outfit = global.coco
  return [
    ...ANCHORS.map((anchor) => ({
      kind: anchor,
      title: SECTION_TITLES[anchor],
      items: ACCESSORIES.filter((item) => item.anchor === anchor).map((item) => {
        const worn = outfit[anchor] === item.id
        return view(item, { kind: 'accessory', anchor, id: item.id }, worn, { kind: 'accessory', anchor, id: worn ? null : item.id })
      }),
    })),
    {
      kind: 'colour',
      title: SECTION_TITLES.colour,
      items: COLOURS.map((item) => view(item, { kind: 'colour', id: item.id }, outfit.colour === item.id, { kind: 'colour', id: item.id })),
    },
    {
      kind: 'dance',
      title: SECTION_TITLES.dance,
      items: DANCES.map((item) => view(item, { kind: 'dance', id: item.id }, outfit.dance === item.id, { kind: 'dance', id: item.id })),
    },
  ]
}
