// Coco's wardrobe: the accessories, colours, dances and backgrounds a student unlocks with XP and badges or buys with XP,
// the titles Coco can carry, and the outfit Coco wears. Unlocks by XP and badges are derived from the global progress,
// never stored, so nothing can be lost; what was bought is stored. Pure. See docs/PROGRESS.md, "Coco's wardrobe".
import { badgeDefinition, badgeOfKey, levelTitle } from './badges.ts'
import type { BadgeProgress, CocoOutfit, GlobalProgress } from './schema.ts'

/** The spots of the drawing an accessory is worn on: one accessory per anchor. */
export const ANCHORS = ['head', 'eyes', 'neck'] as const
export type Anchor = (typeof ANCHORS)[number]

/**
 * What unlocks an item: the highest total XP ever reached, a level of a badge reached (in any proefwerk), or buying
 * it in the shop for `price` XP of the total.
 */
export type Unlock =
  | { kind: 'xp'; xp: number }
  | { kind: 'badge'; badge: string; level: number }
  | { kind: 'free' }
  | { kind: 'shop'; price: number }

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
const shop = (price: number): Unlock => ({ kind: 'shop', price })

export const HEAD_IDS = ['baret', 'koptelefoon', 'bloem', 'koksmuts', 'feesthoedje', 'kroon', 'bonnet', 'kepie', 'piratenhoed'] as const
export const EYES_IDS = ['zonnebril', 'bril', 'hartjesbril', 'monocle'] as const
export const NECK_IDS = ['sjaal', 'strikje', 'medaille', 'ketting'] as const
export const COLOUR_IDS = ['klassiek', 'zonnig', 'munt', 'lavendel', 'goud', 'flamingo', 'nacht'] as const
export const DANCE_IDS = ['dansje', 'pirouette', 'salto', 'kraaien', 'cancan', 'breakdance'] as const
export const BACKGROUND_IDS = [
  'weide',
  'strand',
  'parijs',
  'bergen',
  'lavendelveld',
  'sterrenhemel',
  'regenboog',
  'vuurwerk',
  'bakkerij',
  'mont-saint-michel',
] as const
export const TITLE_IDS = [
  'petit-croissant',
  'monsieur-baguette',
  'chef-fromage',
  'capitaine-accent',
  'petit-genie',
  'maitre-des-articles',
  'champion-du-vocabulaire',
  'roi-des-verbes',
  'prince-de-paris',
  'professeur',
  'star-de-la-classe',
  'empereur-du-francais',
] as const

export type HeadId = (typeof HEAD_IDS)[number]
export type EyesId = (typeof EYES_IDS)[number]
export type NeckId = (typeof NECK_IDS)[number]
export type AccessoryId = HeadId | EyesId | NeckId
export type ColourId = (typeof COLOUR_IDS)[number]
export type DanceId = (typeof DANCE_IDS)[number]
export type BackgroundId = (typeof BACKGROUND_IDS)[number]
export type TitleId = (typeof TITLE_IDS)[number]

/** A title Coco carries after its name: `name` is the French title, `dutch` what it means. */
export interface Title extends WardrobeItem<TitleId> {
  dutch: string
}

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
  { id: 'bonnet', anchor: 'head', name: 'Bonnet', unlock: shop(1600) },
  { id: 'kepie', anchor: 'head', name: 'Kepie', unlock: shop(3000) },
  { id: 'piratenhoed', anchor: 'head', name: 'Piratenhoed', unlock: shop(5000) },
  { id: 'hartjesbril', anchor: 'eyes', name: 'Hartjesbril', unlock: shop(1600) },
  { id: 'monocle', anchor: 'eyes', name: 'Monocle', unlock: shop(3000) },
  { id: 'ketting', anchor: 'neck', name: 'Gouden ketting', unlock: shop(8000) },
]

/** Coco's colours; the first is the one Coco starts with. */
export const COLOURS: readonly WardrobeItem<ColourId>[] = [
  { id: 'klassiek', name: 'Klassiek', unlock: FREE },
  { id: 'zonnig', name: 'Zonnig', unlock: xp(300) },
  { id: 'munt', name: 'Munt', unlock: xp(600) },
  { id: 'lavendel', name: 'Lavendel', unlock: xp(1200) },
  { id: 'goud', name: 'Goud', unlock: badge('proefwerk-pro') },
  { id: 'flamingo', name: 'Flamingo', unlock: shop(2000) },
  { id: 'nacht', name: 'Nacht', unlock: shop(6000) },
]

/** Coco's celebration moves; the first is the one Coco starts with. */
export const DANCES: readonly WardrobeItem<DanceId>[] = [
  { id: 'dansje', name: 'Dansje', unlock: FREE },
  { id: 'pirouette', name: 'Pirouette', unlock: xp(400) },
  { id: 'salto', name: 'Salto', unlock: badge('juist-op-rij', 2) },
  { id: 'kraaien', name: 'Kraaien', unlock: xp(1500) },
  { id: 'cancan', name: 'Cancan', unlock: shop(4000) },
  { id: 'breakdance', name: 'Breakdance', unlock: shop(7000) },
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
  { id: 'bakkerij', name: 'Bakkerij', unlock: shop(4000) },
  { id: 'mont-saint-michel', name: 'Mont-Saint-Michel', unlock: shop(10000) },
]

/** The titles Coco can carry, all bought in the shop, cheapest first. */
export const TITLES: readonly Title[] = [
  { id: 'petit-croissant', name: 'le Petit Croissant', dutch: 'de kleine croissant', unlock: shop(600) },
  { id: 'monsieur-baguette', name: 'Monsieur Baguette', dutch: 'meneer Stokbrood', unlock: shop(800) },
  { id: 'chef-fromage', name: 'le Chef Fromage', dutch: 'de kaaschef', unlock: shop(1000) },
  { id: 'capitaine-accent', name: 'le Capitaine Accent', dutch: 'kapitein Accent', unlock: shop(1500) },
  { id: 'petit-genie', name: 'le Petit Génie', dutch: 'het kleine genie', unlock: shop(2000) },
  { id: 'maitre-des-articles', name: 'le Maître des Articles', dutch: 'de meester van de lidwoorden', unlock: shop(2500) },
  { id: 'champion-du-vocabulaire', name: 'le Champion du Vocabulaire', dutch: 'de kampioen woordenschat', unlock: shop(3000) },
  { id: 'roi-des-verbes', name: 'le Roi des Verbes', dutch: 'de koning van de werkwoorden', unlock: shop(4000) },
  { id: 'prince-de-paris', name: 'le Prince de Paris', dutch: 'de prins van Parijs', unlock: shop(5000) },
  { id: 'professeur', name: 'le Professeur', dutch: 'de leraar', unlock: shop(6000) },
  { id: 'star-de-la-classe', name: 'la Star de la Classe', dutch: 'de ster van de klas', unlock: shop(8000) },
  { id: 'empereur-du-francais', name: "l'Empereur du Français", dutch: 'de keizer van het Frans', unlock: shop(12000) },
]

/** Every item of the wardrobe, accessories first, then colours, dances, backgrounds and titles. */
export const WARDROBE: readonly WardrobeItem[] = [...ACCESSORIES, ...COLOURS, ...DANCES, ...BACKGROUNDS, ...TITLES]

/** The ids of every item the shop sells, in the order of WARDROBE: what `bought` may hold. */
export const SHOP_IDS: readonly string[] = WARDROBE.filter((item) => item.unlock.kind === 'shop').map((item) => item.id)

/** The ids of every item of the wardrobe, in its order: what `seenUnlocks` may hold. */
export const WARDROBE_IDS: readonly string[] = WARDROBE.map((item) => item.id)

/** What the unlock conditions look at. */
export type UnlockState = Pick<GlobalProgress, 'bestXp' | 'bought'> & { badges: Pick<BadgeProgress, 'earned'> }

/** True when the badge with this id reached `level`: a global badge by its key, a proefwerk badge in any proefwerk. */
function badgeReached(earned: UnlockState['badges']['earned'], id: string, level: number): boolean {
  return Object.entries(earned).some(([key, stored]) => badgeOfKey(key)?.id === id && stored.level >= level)
}

/** True when Coco can wear or carry `item`: its condition is met, or it was bought. */
export function isUnlocked(item: WardrobeItem, state: UnlockState): boolean {
  const { unlock } = item
  switch (unlock.kind) {
    case 'free':
      return true
    case 'xp':
      return state.bestXp >= unlock.xp
    case 'badge':
      return badgeReached(state.badges.earned, unlock.badge, unlock.level)
    case 'shop':
      return state.bought.includes(item.id)
  }
}

/** True for an item the student earns with XP or a badge: the ones the wardrobe marks as new until tapped. */
function isEarned(item: WardrobeItem): boolean {
  return item.unlock.kind === 'xp' || item.unlock.kind === 'badge'
}

/** The ids of every item earned with XP or a badge that is unlocked in `state`, in the order of WARDROBE. */
export function earnedUnlocks(state: UnlockState): string[] {
  return WARDROBE.filter((item) => isEarned(item) && isUnlocked(item, state)).map((item) => item.id)
}

/**
 * `seen` with the item `id` added, as the student tapped it in the wardrobe; unchanged when it is there already.
 * Throws for an item that is not earned with XP or a badge or not unlocked in `state`, as only those show as new.
 */
export function markSeen(seen: readonly string[], id: string, state: UnlockState): string[] {
  const item = WARDROBE.find((candidate) => candidate.id === id)
  if (item === undefined || !isEarned(item)) throw new Error(`"${id}" is not earned with XP or a badge`)
  if (!isUnlocked(item, state)) throw new Error(`"${id}" is not unlocked`)
  return seen.includes(id) ? [...seen] : [...seen, id]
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
    case 'shop':
      return `Te koop: ${unlock.price} XP`
  }
}

/**
 * The items a round unlocked between two states, in the order of WARDROBE: what the round summary announces. Bought
 * items are not among them.
 */
export function newUnlocks(before: UnlockState, after: UnlockState): WardrobeItem[] {
  return WARDROBE.filter((item) => item.unlock.kind !== 'shop' && isUnlocked(item, after) && !isUnlocked(item, before))
}

/** What buying needs to know: the total XP to pay from and what was bought before. */
export type Purse = Pick<GlobalProgress, 'totalXp' | 'bought'>

/**
 * The total XP and the bought items after buying the shop item `id`; throws for an item the shop does not sell, one
 * already bought, or one the total XP cannot pay, as the wardrobe only offers what can be bought.
 */
export function buy(purse: Purse, id: string): Purse {
  const item = WARDROBE.find((candidate) => candidate.id === id)
  if (item === undefined || item.unlock.kind !== 'shop') throw new Error(`"${id}" is not for sale`)
  if (purse.bought.includes(id)) throw new Error(`"${id}" was already bought`)
  if (purse.totalXp < item.unlock.price) throw new Error(`"${id}" costs ${item.unlock.price} XP, the total is ${purse.totalXp}`)
  return { totalXp: purse.totalXp - item.unlock.price, bought: [...purse.bought, id] }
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

/** A change of the outfit: one anchor, the colour, the dance, the background or the title (null: none). */
export type OutfitChange =
  | { kind: 'accessory'; anchor: Anchor; id: AccessoryId | null }
  | { kind: 'colour'; id: ColourId }
  | { kind: 'dance'; id: DanceId }
  | { kind: 'background'; id: BackgroundId | null }
  | { kind: 'title'; id: TitleId | null }

/**
 * The outfit after a change; throws for an item that is locked in `state` or an accessory on another anchor, as
 * the wardrobe only offers unlocked items.
 */
export function changeOutfit(outfit: CocoOutfit, change: OutfitChange, state: UnlockState): CocoOutfit {
  if (change.id !== null && !isUnlocked(itemOf(change), state)) throw new Error(`"${change.id}" is not unlocked`)
  return tryOn(outfit, change)
}

/**
 * The outfit after a change, locked or not: what Coco shows while the student tries on a shop item before buying it.
 * Throws for an accessory on another anchor.
 */
export function tryOn(outfit: CocoOutfit, change: OutfitChange): CocoOutfit {
  if (change.id !== null) itemOf(change)
  switch (change.kind) {
    case 'accessory':
      return { ...outfit, [change.anchor]: change.id }
    case 'colour':
      return { ...outfit, colour: change.id }
    case 'dance':
      return { ...outfit, dance: change.id }
    case 'background':
      return { ...outfit, background: change.id }
    case 'title':
      return { ...outfit, title: change.id }
  }
}

function itemOf(change: OutfitChange): WardrobeItem {
  const lists: Readonly<Record<Exclude<OutfitChange['kind'], 'accessory'>, readonly WardrobeItem[]>> = {
    colour: COLOURS,
    dance: DANCES,
    background: BACKGROUNDS,
    title: TITLES,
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
  | { kind: 'title'; id: TitleId }

/** A shop item not bought yet: its price and the XP the total still lacks for it (0 when it can be bought). */
export interface ForSale {
  price: number
  missing: number
}

/** An item as the wardrobe shows it. */
export interface WardrobeView {
  thing: WardrobeThing
  name: string
  unlocked: boolean
  /** Coco wears it, or it is the chosen colour, dance or background. */
  chosen: boolean
  /** The condition in short Dutch, for a locked item. */
  condition: string
  /** Set for a shop item not bought yet. */
  forSale: ForSale | null
  /** Earned with XP or a badge and unlocked, and not tapped in the wardrobe since: it shows as new. */
  isNew: boolean
  /**
   * What tapping it does: an accessory or background goes on, or off when it is chosen; a colour or dance is chosen.
   */
  change: OutfitChange
}

export interface WardrobeSection {
  /** The anchor of the accessories, or the colour, the dance, the background or the title. */
  kind: Anchor | 'colour' | 'dance' | 'background' | 'title'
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
  title: 'Titel',
}

/** The wardrobe in sections: the accessories per anchor, the colours, the dances and the backgrounds. */
export function wardrobeSections(global: UnlockState & Pick<GlobalProgress, 'coco' | 'totalXp' | 'seenUnlocks'>): WardrobeSection[] {
  const view = (item: WardrobeItem, thing: WardrobeThing, chosen: boolean, change: OutfitChange): WardrobeView => {
    const unlocked = isUnlocked(item, global)
    const price = item.unlock.kind === 'shop' && !unlocked ? item.unlock.price : null
    return {
      thing,
      name: item.name,
      unlocked,
      chosen,
      condition: unlockText(item.unlock),
      forSale: price === null ? null : { price, missing: Math.max(0, price - global.totalXp) },
      isNew: unlocked && isEarned(item) && !global.seenUnlocks.includes(item.id),
      change,
    }
  }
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
    {
      kind: 'title',
      title: SECTION_TITLES.title,
      items: TITLES.map((item) => {
        const carried = outfit.title === item.id
        return view(item, { kind: 'title', id: item.id }, carried, { kind: 'title', id: carried ? null : item.id })
      }),
    },
  ]
}

/** The title Coco carries, or null. */
export function titleOf(outfit: Pick<CocoOutfit, 'title'>): Title | null {
  return TITLES.find((item) => item.id === outfit.title) ?? null
}
