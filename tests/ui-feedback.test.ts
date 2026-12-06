import { describe, expect, it } from 'vitest'
import type { Rule } from '../src/core/content/schema.ts'
import { hintButtonLabel, hintEffect } from '../src/ui/feedback/hints.ts'
import { dailyGoalMessage, matchVerdict, questMessage, scoreMessage, sortVerdict, unlockMessage, VERDICT_PHRASES, verdictPhrase, weakRuleTitles } from '../src/ui/feedback/messages.ts'
import { WARDROBE } from '../src/core/progress/index.ts'

describe('verdictPhrase', () => {
  it('picks the phrase at the index and wraps around the list', () => {
    const goed = VERDICT_PHRASES.goed
    expect(verdictPhrase('goed', 0)).toBe(goed[0])
    expect(verdictPhrase('goed', 1)).toBe(goed[1])
    expect(verdictPhrase('goed', goed.length)).toBe(goed[0])
    expect(verdictPhrase('goed', -1)).toBe(goed[goed.length - 1])
  })

  it('opens every almost-right phrase with "Bijna goed!"', () => {
    for (let i = 0; i < VERDICT_PHRASES.bijna.length; i++) expect(verdictPhrase('bijna', i)).toMatch(/^Bijna goed!/)
  })

  it('rejects an index that is not an integer', () => {
    expect(() => verdictPhrase('fout', 1.5)).toThrow(RangeError)
    expect(() => verdictPhrase('fout', Number.NaN)).toThrow(RangeError)
  })
})

describe('matchVerdict and sortVerdict', () => {
  it('praise a full score and count a partial one', () => {
    expect(matchVerdict(4, 4)).toBe('Alle paren goed!')
    expect(matchVerdict(1, 4)).toBe('1 van de 4 paren goed.')
    expect(sortVerdict(6, 6)).toBe('Alles in de juiste groep!')
    expect(sortVerdict(0, 6)).toBe('0 van de 6 kaarten in de juiste groep.')
  })
})

describe('scoreMessage', () => {
  it('scales the title to the share of right first answers', () => {
    expect(scoreMessage(10, 10).title).toBe('Super!')
    expect(scoreMessage(8, 10).title).toBe('Heel goed!')
    expect(scoreMessage(5, 10).title).toBe('Goed bezig!')
    expect(scoreMessage(4, 10).title).toBe('Lekker geoefend!')
    expect(scoreMessage(0, 10).title).toBe('Lekker geoefend!')
  })

  it('rejects impossible scores', () => {
    expect(() => scoreMessage(0, 0)).toThrow(RangeError)
    expect(() => scoreMessage(11, 10)).toThrow(RangeError)
    expect(() => scoreMessage(-1, 10)).toThrow(RangeError)
  })
})

describe('dailyGoalMessage', () => {
  it('celebrates only the round that reached the goal', () => {
    expect(dailyGoalMessage({ goalReachedThisRound: false, streak: 4, newBest: false })).toBeNull()
  })

  it('names the start of a streak, its length and a new best', () => {
    expect(dailyGoalMessage({ goalReachedThisRound: true, streak: 1, newBest: true })).toBe('Dagdoel gehaald! Je reeks is begonnen: 1 dag.')
    expect(dailyGoalMessage({ goalReachedThisRound: true, streak: 3, newBest: false })).toBe('Dagdoel gehaald! Al 3 dagen op rij.')
    expect(dailyGoalMessage({ goalReachedThisRound: true, streak: 7, newBest: true })).toBe('Dagdoel gehaald! 7 dagen op rij: je langste reeks ooit!')
  })
})

describe('weakRuleTitles', () => {
  const rule = (id: string, title: string): Rule => ({ id, title, summary: 's', examples: [{ fr: 'f', nl: 'n' }] })
  const rules = new Map([
    ['a', rule('a', 'Regel A')],
    ['b', rule('b', 'Regel B')],
  ])

  it('gives the card titles in the order of the weak rules', () => {
    expect(weakRuleTitles(['b', 'a'], rules)).toEqual(['Regel B', 'Regel A'])
  })

  it('throws on a rule without a card', () => {
    expect(() => weakRuleTitles(['c'], rules)).toThrow(/"c"/)
  })
})

describe('tip texts', () => {
  it('names the tip and its cost', () => {
    expect(hintButtonLabel({ level: 1, cost: 8 })).toBe('Tip kopen (−8 XP)')
    expect(hintButtonLabel({ level: 2, cost: 7 })).toBe('Nog een tip kopen (−7 XP)')
  })

  it('says what the second tip shows for the interaction', () => {
    expect(hintEffect(2, 'type')).toMatch(/^Je ziet hoe het antwoord begint\./)
    expect(hintEffect(2, 'listen')).toMatch(/^Je ziet hoe het antwoord begint\./)
    expect(hintEffect(2, 'choice')).toMatch(/^De helft van de foute antwoorden wordt weggestreept\./)
  })
})

describe('questMessage', () => {
  it('announces the completed quest with its reward', () => {
    expect(questMessage(20)).toBe('Dagopdracht voltooid! +20 XP extra.')
  })
})

describe('unlockMessage', () => {
  const item = (id: string) => {
    const found = WARDROBE.find((candidate) => candidate.id === id)
    if (found === undefined) throw new Error(id)
    return found
  }

  it('names what is new for Coco, an accessory, a colour, a dance and a background each in their own way', () => {
    expect(unlockMessage([item('baret')])).toBe('Nieuw voor Coco: de baret! Kleed Coco aan op het overzicht.')
    expect(unlockMessage([item('sjaal'), item('zonnig'), item('pirouette')])).toBe(
      'Nieuw voor Coco: de sjaal, de kleur Zonnig en het dansje Pirouette! Kleed Coco aan op het overzicht.',
    )
    expect(unlockMessage([item('weide')])).toBe('Nieuw voor Coco: de achtergrond Weide! Kleed Coco aan op het overzicht.')
    expect(unlockMessage([item('strikje'), item('kroon')])).toBe('Nieuw voor Coco: het strikje en de kroon! Kleed Coco aan op het overzicht.')
    expect(() => unlockMessage([])).toThrow()
  })
})
