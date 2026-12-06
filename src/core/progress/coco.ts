// Coco's wardrobe: the accessories, colours, dances and backgrounds a student unlocks with XP and badges, and the outfit Coco
// wears. Unlocks are derived from the global progress, never stored, so nothing can be lost or bought. Pure. See
// docs/PROGRESS.md, "Coco's wardrobe".
import { badgeDefinition, badgeOfKey, levelTitle } from './badges.ts'
import type { BadgeProgress, CocoOutfit, GlobalProgress } from './schema.ts'

/** The spots of the drawing an accessory is worn on: one accessory per anchor. */
export const ANCHORS = ['head', 'eyes', 'neck'] as const
export type Anchor = (typeof ANCHORS)[number]

/** What unlocks an item: the highest total XP ever reached, or a level of a badge reached (in any proefwerk). */
export type Unlock = { kind: 'xp'; xp: number } | { kind: 'badge'; badge: string; level: number } | { kind: 'free' }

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
const badge = (id: string, level = 1): Unlock => ({ kind: 'badge', badge: id, level })
const FREE: Unlock = { kind: 'free' }

export const HEAD_IDS = ['baret', 'koptelefoon', 'bloem', 'koksmuts', 'feesthoedje', 'kroon'] as const
export const EYES_IDS = ['zonnebril', 'bril'] as const
export const NECK_IDS = ['sjaal', 'strikje', 'medaille'] as const
export const COLOUR_IDS = ['klassiek', 'zonnig', 'munt', 'lavendel', 'goud'] as const
export const DANCE_IDS = ['dansje', 'pirouette', 'salto', 'kraaien'] as const
export const BACKGROUND_IDS = ['weide', 'strand', 'parijs', 'bergen', 'lavendelveld', 'sterrenhemel', 'regenboog', 'vuurwerk'] as const

export type HeadId = (typeof HEAD_IDS)[number]
export type EyesId = (typeof EYES_IDS)[number]
export type NeckId = (typeof NECK_IDS)[number]
export type AccessoryId = HeadId | EyesId | NeckId
export type ColourId = (typeof COLOUR_IDS)[number]
export type DanceId = (typeof DANCE_IDS)[number]
export type BackgroundId = (typeof BACKGROUND_IDS)[number]

/** Every accessory, by anchor and in the order the wardrobe shows them. */
export const ACCESSORIES: readonly Accessory<AccessoryId>[] = [
  { id: 'baret', anchor: 'head', name: 'Baret', unlock: badge('rondes') },
  { id: 'koptelefoon', anchor: 'head', name: 'Koptelefoon', unlock: badge('juist-op-rij') },
  { id: 'bloem', anchor: 'head', name: 'Bloem', unlock: badge('alles-geprobeerd') },
  { id: 'koksmuts', anchor: 'head', name: 'Koksmuts', unlock: xp(800) },
  { id: 'feesthoedje', anchor: 'head', name: 'Feesthoedje', unlock: badge('vijf-per-uur') },
  { id: 'kroon', anchor: 'head', name: 'Kroon', unlock: badge('dagen-op-rij', 2) },
  { id: 'zonnebril', anchor: 'eyes', name: 'Zonnebril', unlock: xp(200) },
  { id: 'bril', anchor: 'eyes', name: 'Bril', unlock: badge('foutenjager') },
  { id: 'sjaal', anchor: 'neck', name: 'Sjaal', unlock: xp(50) },
  { id: 'strikje', anchor: 'neck', name: 'Strikje', unlock: badge('foutloze-rondes') },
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
  { id: 'salto', name: 'Salto', unlock: badge('juist-op-rij', 2) },
  { id: 'kraaien', name: 'Kraaien', unlock: xp(1500) },
]

/** The scenes behind Coco, mostly for the higher badge levels; Coco starts without one. */
export const BACKGROUNDS: readonly WardrobeItem<BackgroundId>[] = [
  { id: 'weide', name: 'Weide', unlock: badge('rondes', 2) },
  { id: 'strand', name: 'Strand', unlock: badge('foutloze-rondes', 3) },
  { id: 'parijs', name: 'Parijs', unlock: badge('rondes', 3) },
  { id: 'bergen', name: 'Bergen', unlock: badge('juist-op-rij', 3) },
  { id: 'lavendelveld', name: 'Lavendelveld', unlock: badge('foutenjager', 3) },
  { id: 'sterrenhemel', name: 'Sterrenhemel', unlock: badge('dagen-op-rij', 3) },
  { id: 'regenboog', name: 'Regenboog', unlock: badge('foutloze-rondes', 4) },
  { id: 'vuurwerk', name: 'Vuurwerk', unlock: badge('rondes', 5) },
]

/** Every item of the wardrobe, accessories first, then colours, dances and backgrounds. */
export const WARDROBE: readonly WardrobeItem[] = [...ACCESSORIES, ...COLOURS, ...DANCES, ...BACKGROUNDS]

/** What the unlock conditions look at. */
export type UnlockState = Pick<GlobalProgress, 'bestXp'> & { badges: Pick<BadgeProgress, 'earned'> }

/** True when the badge with this id reached `level`: a global badge by its key, a proefwerk badge in any proefwerk. */
function badgeReached(earned: UnlockState['badges']['earned'], id: string, level: number): boolean {
  return Object.entries(earned).some(([key, stored]) => badgeOfKey(key)?.id === id && stored.level >= level)
}

export function isUnlocked(unlock: Unlock, state: UnlockState): boolean {
  switch (unlock.kind) {
    case 'free':
      return true
    case 'xp':
      return state.bestXp >= unlock.xp
    case 'badge':
      return badgeReached(state.badges.earned, unlock.badge, unlock.level)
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
      return `Achievement: ${levelTitle(badgeDefinition(unlock.badge), unlock.level)}`
  }
}

/** The items unlocked between two states, in the order of WARDROBE: what the round summary announces. */
export function newUnlocks(before: UnlockState, after: UnlockState): WardrobeItem[] {
  return WARDROBE.filter((item) => isUnlocked(item.unlock, after) && !isUnlocked(item.unlock, before))
}

/** The highest total XP the XP badges of version 5 show was reached: the floor of `bestXp` for documents that did not keep it. */
export function bestXpFloor(earned: Readonly<Record<string, unknown>>): number {
  const floors = [
    ['xp-1000', 1000],
    ['xp-500', 500],
    ['xp-100', 100],
  ] as const
  return floors.find(([id]) => earned[id] !== undefined)?.[1] ?? 0
}

/** A change of the outfit: one anchor, the colour, the dance or the background (null: none). */
export type OutfitChange =
  | { kind: 'accessory'; anchor: Anchor; id: AccessoryId | null }
  | { kind: 'colour'; id: ColourId }
  | { kind: 'dance'; id: DanceId }
  | { kind: 'background'; id: BackgroundId | null }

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
    case 'background':
      return { ...outfit, background: change.id }
  }
}

function itemOf(change: OutfitChange): WardrobeItem {
  const lists: Readonly<Record<Exclude<OutfitChange['kind'], 'accessory'>, readonly WardrobeItem[]>> = {
    colour: COLOURS,
    dance: DANCES,
    background: BACKGROUNDS,
  }
  const list = change.kind === 'accessory' ? ACCESSORIES.filter((item) => item.anchor === change.anchor) : lists[change.kind]
  const item = list.find((candidate) => candidate.id === change.id)
  if (item === undefined) throw new Error(`"${change.id}" is no ${change.kind === 'accessory' ? change.anchor : change.kind} item`)
  return item
}

/** What a wardrobe item is, with its typed id. */
export type WardrobeThing =
  | { kind: 'accessory'; anchor: Anchor; id: AccessoryId }
  | { kind: 'colour'; id: ColourId }
  | { kind: 'dance'; id: DanceId }
  | { kind: 'background'; id: BackgroundId }

/** An item as the wardrobe shows it. */
export interface WardrobeView {
  thing: WardrobeThing
  name: string
  unlocked: boolean
  /** Coco wears it, or it is the chosen colour, dance or background. */
  chosen: boolean
  /** The condition in short Dutch, for a locked item. */
  condition: string
  /**
   * What tapping it does: an accessory or background goes on, or off when it is chosen; a colour or dance is chosen.
   */
  change: OutfitChange
}

export interface WardrobeSection {
  /** The anchor of the accessories, or the colour, the dance or the background. */
  kind: Anchor | 'colour' | 'dance' | 'background'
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
  background: 'Achtergrond',
}

/** The wardrobe in sections: the accessories per anchor, the colours, the dances and the backgrounds. */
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
    {
      kind: 'background',
      title: SECTION_TITLES.background,
      items: BACKGROUNDS.map((item) => {
        const shown = outfit.background === item.id
        return view(item, { kind: 'background', id: item.id }, shown, { kind: 'background', id: shown ? null : item.id })
      }),
    },
  ]
}
