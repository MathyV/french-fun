// Dutch texts of the feedback screen and the round summary: encouraging, never mocking. Pure, so the components
// stay presentational and the choice of words is unit tested.
import type { Rule } from '../../core/content/schema.ts'
import type { Verdict } from '../../core/feedback/index.ts'
import { BACKGROUNDS, COLOURS, DANCES } from '../../core/progress/index.ts'
import type { RoundDaily, WardrobeItem } from '../../core/progress/index.ts'

/** Opening phrases per verdict; the caller passes an index so the choice stays deterministic. */
export const VERDICT_PHRASES: Readonly<Record<Verdict, readonly string[]>> = {
  goed: ['Goed zo!', 'Helemaal goed!', 'Top, dat klopt!', 'Knap gedaan!', 'Precies goed!'],
  bijna: ['Bijna goed!', 'Bijna goed! Nog één detail.', 'Bijna goed! Je zit er heel dichtbij.'],
  fout: [
    'Nog niet, maar kijk even naar de uitleg.',
    'Geen probleem, hiervan leer je!',
    'Net niet. Zo zit het:',
    'Even kijken hoe het wel moet.',
  ],
}

/** An icon next to the verdict, so colour is never the only signal. Decorative: the phrase carries the meaning. */
export const VERDICT_ICONS: Readonly<Record<Verdict, string>> = {
  goed: '✔',
  bijna: '≈',
  fout: '→',
}

/** The phrase for `verdict` at `index`, wrapping around the list; any integer index is valid. */
export function verdictPhrase(verdict: Verdict, index: number): string {
  if (!Number.isInteger(index)) throw new RangeError(`phrase index must be an integer, got ${index}`)
  const phrases = VERDICT_PHRASES[verdict]
  return phrases[((index % phrases.length) + phrases.length) % phrases.length]
}

/** The verdict of a checked match step. */
export function matchVerdict(correct: number, pairs: number): string {
  return correct === pairs ? 'Alle paren goed!' : `${correct} van de ${pairs} paren goed.`
}

/** The verdict of a checked sort step. */
export function sortVerdict(correct: number, cards: number): string {
  return correct === cards ? 'Alles in de juiste groep!' : `${correct} van de ${cards} kaarten in de juiste groep.`
}

export interface ScoreMessage {
  title: string
  text: string
}

/** The end-of-round message, scaled to the share of first answers that were right. */
export function scoreMessage(correct: number, total: number): ScoreMessage {
  if (!Number.isInteger(total) || total <= 0) throw new RangeError(`a round has at least one item, got total ${total}`)
  if (!Number.isInteger(correct) || correct < 0 || correct > total) {
    throw new RangeError(`correct must be between 0 and ${total}, got ${correct}`)
  }
  const share = correct / total
  if (share === 1) return { title: 'Super!', text: 'Alles in één keer goed. Wat een topronde!' }
  if (share >= 0.8) return { title: 'Heel goed!', text: 'Bijna alles in één keer goed. Ga zo door!' }
  if (share >= 0.5) return { title: 'Goed bezig!', text: 'Je bent goed op weg. Nog een ronde maakt het sterker.' }
  return { title: 'Lekker geoefend!', text: 'Van elke fout leer je iets. Met nog een ronde gaat het al beter.' }
}

/** The line of the round summary when the round reached today's goal; null when it did not. */
export function dailyGoalMessage(daily: RoundDaily): string | null {
  if (!daily.goalReachedThisRound) return null
  if (daily.streak <= 1) return 'Dagdoel gehaald! Je reeks is begonnen: 1 dag.'
  if (daily.newBest) return `Dagdoel gehaald! ${daily.streak} dagen op rij: je langste reeks ooit!`
  return `Dagdoel gehaald! Al ${daily.streak} dagen op rij.`
}

/** Titles of the rule cards of `weakRules`, in order. Throws on an id without a card (D7 guarantees one). */
export function weakRuleTitles(weakRules: readonly string[], rules: ReadonlyMap<string, Rule>): string[] {
  return weakRules.map((id) => {
    const rule = rules.get(id)
    if (rule === undefined) throw new Error(`weak rule "${id}" has no rule card`)
    return rule.title
  })
}

/** The line of the round summary when the round completed today's quest, with the XP it earned. */
export function questMessage(reward: number): string {
  return `Dagopdracht voltooid! +${reward} XP extra.`
}

/** How an unlocked item is named in a sentence: an accessory by its name, a colour or a dance with what it is. */
function unlockName(item: WardrobeItem): string {
  if (COLOURS.some((colour) => colour.id === item.id)) return `de kleur ${item.name}`
  if (DANCES.some((dance) => dance.id === item.id)) return `het dansje ${item.name}`
  if (BACKGROUNDS.some((background) => background.id === item.id)) return `de achtergrond ${item.name}`
  const name = item.name.toLowerCase()
  // Diminutives (strikje, feesthoedje) are neuter; every other accessory name is a "de" word.
  return `${name.endsWith('je') ? 'het' : 'de'} ${name}`
}

/** Dutch enumeration: "a", "a en b", "a, b en c". */
function enumerate(parts: readonly string[]): string {
  return parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} en ${parts[parts.length - 1]}`
}

/** The line of the round summary for what the round unlocked for Coco; `items` is not empty. */
export function unlockMessage(items: readonly WardrobeItem[]): string {
  if (items.length === 0) throw new Error('nothing was unlocked')
  return `Nieuw voor Coco: ${enumerate(items.map(unlockName))}! Kleed Coco aan op het overzicht.`
}
