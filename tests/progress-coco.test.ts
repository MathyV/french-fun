// Coco's wardrobe: the catalogue, the unlock evaluation, the outfit changes, the views of the wardrobe, and the
// store keeping the highest total XP and the outfit, with the migrations of the global document to versions 6 and 8.
import { describe, expect, it } from 'vitest'
import {
  ACCESSORIES,
  BACKGROUNDS,
  BADGES,
  badgeKey,
  bestXpFloor,
  changeOutfit,
  COLOURS,
  createProgressStore,
  DANCES,
  GLOBAL_DOC,
  GLOBAL_KEY,
  isUnlocked,
  loadDoc,
  newUnlocks,
  unlockText,
  WARDROBE,
  wardrobeSections,
} from '../src/core/progress/index.ts'
import type { AnswerRecord, CocoOutfit, QuestContext, UnlockState } from '../src/core/progress/index.ts'
import { FakeStorage } from './progress-fake-storage.ts'

const PW = '2026-2027/proefwerk-1'
const NOW = new Date(2026, 9, 12, 14, 0)
const QUEST: QuestContext = { exerciseId: 'woordenschat', exercises: [{ id: 'woordenschat', family: null, typed: false }], ruleIds: [] }
const OUTFIT: CocoOutfit = { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje', background: null }

/** `earned` gives the level reached by badge key. */
function state(bestXp: number, earned: Record<string, number> = {}): UnlockState {
  const levels = Object.entries(earned).map(([key, level]) => [key, { level, day: '2026-10-12' }])
  return { bestXp, badges: { earned: Object.fromEntries(levels) } }
}

function answer(xp: number): AnswerRecord {
  return { itemKey: 'vocab:echarpe:nl-fr', outcome: 'exact', xp, rules: [], brokenRules: [] }
}

describe('the catalogue', () => {
  it('has unique ids and names, and only conditions on existing badges', () => {
    expect(new Set(WARDROBE.map((item) => item.id)).size).toBe(WARDROBE.length)
    expect(new Set(WARDROBE.map((item) => item.name)).size).toBe(WARDROBE.length)
    for (const item of WARDROBE) {
      if (item.unlock.kind !== 'badge') continue
      const badge = BADGES.find((definition) => item.unlock.kind === 'badge' && definition.id === item.unlock.badge)
      expect(badge, item.id).toBeDefined()
      expect(item.unlock.level).toBeGreaterThanOrEqual(1)
      expect(item.unlock.level).toBeLessThanOrEqual(badge?.levels.length ?? 0)
    }
  })

  it('has at least 8 accessories, 4 colours and 2 dances to earn, besides the free colour and dance', () => {
    expect(ACCESSORIES.length).toBeGreaterThanOrEqual(8)
    expect(COLOURS.filter((item) => item.unlock.kind !== 'free')).toHaveLength(4)
    expect(DANCES.filter((item) => item.unlock.kind !== 'free').length).toBeGreaterThanOrEqual(2)
    expect(COLOURS[0].unlock.kind).toBe('free')
    expect(DANCES[0].unlock.kind).toBe('free')
  })

  it('unlocks something in a first session: one finished round of about 100 XP', () => {
    expect(newUnlocks(state(0), state(100, { rondes: 1 })).map((item) => item.id)).toEqual(['baret', 'sjaal'])
  })

  it('keeps the backgrounds for the higher badge levels, apart from a first one after 10 rounds', () => {
    expect(BACKGROUNDS.length).toBeGreaterThanOrEqual(6)
    expect(BACKGROUNDS.map((item) => item.unlock)).toContainEqual({ kind: 'badge', badge: 'rondes', level: 2 })
    const later = BACKGROUNDS.slice(1)
    expect(later.every((item) => item.unlock.kind === 'badge' && item.unlock.level >= 3)).toBe(true)
    const early = state(1000, { rondes: 1, 'foutloze-rondes': 2, 'juist-op-rij': 2, 'dagen-op-rij': 2, foutenjager: 2 })
    expect(BACKGROUNDS.filter((item) => isUnlocked(item.unlock, early))).toEqual([])
  })

  it('keeps items for later: about half of them lie beyond 500 XP or need a badge of days or many rounds', () => {
    const early = state(500, { rondes: 1, 'foutloze-rondes': 1, 'juist-op-rij': 1 })
    const locked = WARDROBE.filter((item) => !isUnlocked(item.unlock, early))
    expect(locked.length).toBeGreaterThanOrEqual(WARDROBE.length / 2)
  })
})

describe('unlocks', () => {
  it('opens an XP item at its total, by the highest total ever', () => {
    expect(isUnlocked({ kind: 'xp', xp: 200 }, state(199))).toBe(false)
    expect(isUnlocked({ kind: 'xp', xp: 200 }, state(200))).toBe(true)
  })

  it('opens a badge item once the badge reached its level, a proefwerk badge in any proefwerk', () => {
    const kroon = { kind: 'badge', badge: 'dagen-op-rij', level: 2 } as const
    expect(isUnlocked(kroon, state(0))).toBe(false)
    expect(isUnlocked(kroon, state(0, { 'dagen-op-rij': 1 }))).toBe(false)
    expect(isUnlocked(kroon, state(0, { 'dagen-op-rij': 2 }))).toBe(true)
    expect(isUnlocked(kroon, state(0, { 'dagen-op-rij': 4 }))).toBe(true)
    expect(isUnlocked({ kind: 'badge', badge: 'proefwerk-pro', level: 1 }, state(0, { [`proefwerk-pro:${PW}`]: 1 }))).toBe(true)
    expect(isUnlocked({ kind: 'badge', badge: 'proefwerk', level: 1 }, state(0, { [`proefwerk-pro:${PW}`]: 1 }))).toBe(false)
  })

  it('says the condition in short Dutch', () => {
    expect(unlockText({ kind: 'xp', xp: 500 })).toBe('Bij 500 XP')
    expect(unlockText({ kind: 'badge', badge: 'dagen-op-rij', level: 2 })).toBe('Achievement: Dagen op rij (zilver)')
    expect(unlockText({ kind: 'badge', badge: 'vijf-per-uur', level: 1 })).toBe('Achievement: 5 rondes per uur')
    expect(() => unlockText({ kind: 'badge', badge: 'vliegen', level: 1 })).toThrow(/unknown badge/)
  })

  it('lists what opened between two states, in the order of the wardrobe', () => {
    const opened = newUnlocks(state(150, { rondes: 1 }), state(450, { rondes: 1, 'dagen-op-rij': 2 }))
    expect(opened.map((item) => item.id)).toEqual(['kroon', 'zonnebril', 'zonnig', 'pirouette'])
    expect(newUnlocks(state(450), state(450))).toEqual([])
  })

  it('takes the XP badges as the floor of the highest total for documents that did not keep it', () => {
    expect(bestXpFloor({})).toBe(0)
    expect(bestXpFloor({ 'xp-100': '2026-10-01' })).toBe(100)
    expect(bestXpFloor({ 'xp-100': '2026-10-01', 'xp-500': '2026-10-02' })).toBe(500)
    expect(bestXpFloor({ 'xp-1000': '2026-10-03' })).toBe(1000)
  })
})

describe('changeOutfit', () => {
  const all = state(10_000, Object.fromEntries(BADGES.map((badge) => [badgeKey(badge, PW), badge.levels.length])))

  it('puts one accessory per anchor, replaces it, and takes it off', () => {
    let outfit = changeOutfit(OUTFIT, { kind: 'accessory', anchor: 'head', id: 'baret' }, all)
    outfit = changeOutfit(outfit, { kind: 'accessory', anchor: 'neck', id: 'sjaal' }, all)
    outfit = changeOutfit(outfit, { kind: 'accessory', anchor: 'head', id: 'kroon' }, all)
    expect(outfit).toEqual({ ...OUTFIT, head: 'kroon', neck: 'sjaal' })
    expect(changeOutfit(outfit, { kind: 'accessory', anchor: 'head', id: null }, all)).toEqual({ ...OUTFIT, neck: 'sjaal' })
  })

  it('chooses a colour and a dance', () => {
    const outfit = changeOutfit(changeOutfit(OUTFIT, { kind: 'colour', id: 'munt' }, all), { kind: 'dance', id: 'salto' }, all)
    expect(outfit).toEqual({ ...OUTFIT, colour: 'munt', dance: 'salto' })
  })

  it('puts a background behind Coco, replaces it, and takes it away', () => {
    const outfit = changeOutfit(changeOutfit(OUTFIT, { kind: 'background', id: 'weide' }, all), { kind: 'background', id: 'parijs' }, all)
    expect(outfit).toEqual({ ...OUTFIT, background: 'parijs' })
    expect(changeOutfit(outfit, { kind: 'background', id: null }, all)).toEqual(OUTFIT)
  })

  it('refuses a locked item and an accessory on another anchor', () => {
    expect(() => changeOutfit(OUTFIT, { kind: 'background', id: 'vuurwerk' }, state(0, { rondes: 4 }))).toThrow(/not unlocked/)
    expect(() => changeOutfit(OUTFIT, { kind: 'accessory', anchor: 'head', id: 'kroon' }, state(0))).toThrow(/not unlocked/)
    expect(() => changeOutfit(OUTFIT, { kind: 'colour', id: 'goud' }, state(0))).toThrow(/not unlocked/)
    expect(() => changeOutfit(OUTFIT, { kind: 'accessory', anchor: 'eyes', id: 'baret' }, all)).toThrow(/no eyes item/)
  })
})

describe('wardrobeSections', () => {
  it('shows every item by section, unlocked or with its condition, and what is chosen', () => {
    const sections = wardrobeSections({ ...state(60, { rondes: 1 }), coco: { ...OUTFIT, head: 'baret' } })
    expect(sections.map((section) => section.title)).toEqual(['Op het hoofd', 'Voor de ogen', 'Rond de nek', 'Kleur', 'Feestdansje', 'Achtergrond'])
    expect(sections.flatMap((section) => section.items)).toHaveLength(WARDROBE.length)
    const head = sections[0].items
    expect(head[0]).toEqual({
      thing: { kind: 'accessory', anchor: 'head', id: 'baret' },
      name: 'Baret',
      unlocked: true,
      chosen: true,
      condition: 'Achievement: Rondes (brons)',
      change: { kind: 'accessory', anchor: 'head', id: null },
    })
    expect(head.find((item) => item.thing.id === 'koksmuts')).toMatchObject({ unlocked: false, chosen: false, condition: 'Bij 800 XP' })
    expect(sections[2].items.find((item) => item.thing.id === 'sjaal')).toMatchObject({
      unlocked: true,
      chosen: false,
      change: { kind: 'accessory', anchor: 'neck', id: 'sjaal' },
    })
    expect(sections[3].items[0]).toMatchObject({ thing: { kind: 'colour', id: 'klassiek' }, unlocked: true, chosen: true })
    expect(sections[4].items[1]).toMatchObject({ thing: { kind: 'dance', id: 'pirouette' }, unlocked: false, condition: 'Bij 400 XP' })
    expect(sections[5].items[1]).toMatchObject({
      thing: { kind: 'background', id: 'strand' },
      unlocked: false,
      condition: 'Achievement: Foutloze rondes (goud)',
    })
  })

  it('takes the chosen background away with a second tap', () => {
    const sections = wardrobeSections({ ...state(0, { rondes: 2 }), coco: { ...OUTFIT, background: 'weide' } })
    expect(sections[5].items[0]).toMatchObject({ unlocked: true, chosen: true, change: { kind: 'background', id: null } })
    const plain = wardrobeSections({ ...state(0, { rondes: 2 }), coco: OUTFIT })
    expect(plain[5].items[0]).toMatchObject({ chosen: false, change: { kind: 'background', id: 'weide' } })
  })
})

describe('the store', () => {
  it('keeps the highest total XP when tips lower the total', () => {
    const store = createProgressStore(new FakeStorage(), () => NOW, (learning) => learning)
    store.recordAnswer(PW, answer(30), QUEST)
    store.spendXp(PW, 20)
    expect(store.global()).toMatchObject({ totalXp: 10, bestXp: 30 })
    store.recordAnswer(PW, answer(15), QUEST)
    expect(store.global()).toMatchObject({ totalXp: 25, bestXp: 30 })
    store.recordAnswer(PW, answer(15), QUEST)
    expect(store.global()).toMatchObject({ totalXp: 40, bestXp: 40 })
  })

  it('saves the outfit, and refuses a locked item without changing anything', () => {
    const storage = new FakeStorage()
    const store = createProgressStore(storage, () => NOW, (learning) => learning)
    store.recordAnswer(PW, answer(60), QUEST)
    store.changeOutfit({ kind: 'accessory', anchor: 'neck', id: 'sjaal' })
    expect(store.global().coco).toEqual({ ...OUTFIT, neck: 'sjaal' })
    expect(JSON.parse(storage.getItem(GLOBAL_KEY) ?? 'null').data.coco).toEqual({ ...OUTFIT, neck: 'sjaal' })
    expect(() => store.changeOutfit({ kind: 'accessory', anchor: 'head', id: 'kroon' })).toThrow(/not unlocked/)
    expect(store.global().coco).toEqual({ ...OUTFIT, neck: 'sjaal' })
  })
})

describe('migration of the global document to version 6', () => {
  const v5 = {
    totalXp: 420,
    settings: { muted: false, autoSpeak: true, onlyTyping: false },
    daily: null,
    streak: { current: 0, best: 0, last: null },
    badges: { earned: { 'xp-500': '2026-10-01' }, run: { current: 0, best: 0 }, corrected: 0, roundEnds: [] },
    quest: null,
  }

  it('starts the highest total at the total or the XP badge earned, and Coco in its plain outfit', () => {
    const result = loadDoc(new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 5, data: v5 }) }), GLOBAL_DOC, NOW)
    expect(result.notices).toEqual([])
    const badges = { earned: { xp: { level: 2, day: '2026-10-01' } }, run: v5.badges.run, corrected: 0, rounds: 0, perfectRounds: 0, roundEnds: [] }
    expect(result.value).toEqual({ ...v5, bestXp: 500, badges, coco: OUTFIT })
    const plain = { ...v5, badges: { ...v5.badges, earned: {} } }
    const fresh = loadDoc(new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 5, data: plain }) }), GLOBAL_DOC, NOW)
    expect(fresh.value.bestXp).toBe(420)
  })

  it('resets a version 5 document that does not match the version 5 shape', () => {
    const result = loadDoc(new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 5, data: { ...v5, coco: OUTFIT } }) }), GLOBAL_DOC, NOW)
    expect(result.notices).toMatchObject([{ kind: 'reset', reason: 'migration-failed' }])
  })

  it('rejects a highest total below the total and an unknown item', () => {
    const doc = (data: unknown) => new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: GLOBAL_DOC.version, data }) })
    const empty = GLOBAL_DOC.empty()
    for (const data of [
      { ...empty, totalXp: 10, bestXp: 5 },
      { ...empty, coco: { ...OUTFIT, head: 'zonnebril' } },
      { ...empty, coco: { ...OUTFIT, colour: 'paars' } },
      { ...empty, coco: { ...OUTFIT, background: 'maan' } },
    ]) {
      expect(loadDoc(doc(data), GLOBAL_DOC, NOW).notices).toMatchObject([{ kind: 'reset', reason: 'invalid' }])
    }
  })
})

describe('migration of the global document to version 8', () => {
  it('puts no background behind Coco and keeps the rest of the outfit', () => {
    const v7 = { ...GLOBAL_DOC.empty(), coco: { head: 'baret', eyes: null, neck: null, colour: 'munt', dance: 'salto' } }
    const result = loadDoc(new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 7, data: v7 }) }), GLOBAL_DOC, NOW)
    expect(result.notices).toEqual([])
    expect(result.value).toEqual({ ...v7, coco: { ...v7.coco, background: null } })
  })

  it('resets a version 7 document that already has a background', () => {
    const data = { ...GLOBAL_DOC.empty(), coco: { ...OUTFIT, background: 'weide' } }
    const result = loadDoc(new FakeStorage({ [GLOBAL_KEY]: JSON.stringify({ version: 7, data }) }), GLOBAL_DOC, NOW)
    expect(result.notices).toMatchObject([{ kind: 'reset', reason: 'migration-failed' }])
  })
})
