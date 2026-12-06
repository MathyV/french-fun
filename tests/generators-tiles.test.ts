// Word tiles: how French is split into tiles, the sentence a row of tiles reads as, and the wrong tiles. On the
// real content: every tile item can be built, and no wrong tile turns the answer into another accepted sentence.
import { describe, expect, it } from 'vitest'
import { normalise } from '../src/core/checker/index.ts'
import { validateContentTree } from '../src/core/content/validate.ts'
import type { ProefwerkContent } from '../src/core/content/schema.ts'
import { checkItemAnswer, joinTiles, mulberry32, prepareExercise, tileSet, tokenise } from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import { frenchDistractorTiles } from '../src/core/generators/tiles.ts'

describe('tokenise', () => {
  it('splits at spaces, an elided word a tile of its own, without punctuation or the capital of a sentence', () => {
    expect(tokenise("Je recommande ce film parce qu'il est drôle.")).toEqual(['je', 'recommande', 'ce', 'film', 'parce', "qu'", 'il', 'est', 'drôle'])
    expect(tokenise("Moi, j'aime aller en vacances aux Pays-Bas.")).toEqual(['moi', "j'", 'aime', 'aller', 'en', 'vacances', 'aux', 'Pays-Bas'])
    expect(tokenise("L'histoire ne me plait pas")).toEqual(["l'", 'histoire', 'ne', 'me', 'plait', 'pas'])
    expect(tokenise("elle s'est levée")).toEqual(['elle', "s'", 'est', 'levée'])
  })

  it('keeps words with an inner apostrophe or hyphen whole, and reads typographic apostrophes', () => {
    expect(tokenise("Aujourd'hui, qu'est-ce que tu fais ?")).toEqual(["aujourd'hui", "qu'", 'est-ce', 'que', 'tu', 'fais'])
    expect(tokenise('J’habite à Paris.')).toEqual(["j'", 'habite', 'à', 'Paris'])
  })

  it('lowers the first word of every sentence, unless a capital follows (a name)', () => {
    expect(tokenise('Et toi ? Tu aimes lire ?')).toEqual(['et', 'toi', 'tu', 'aimes', 'lire'])
    expect(tokenise('Pierre Niney est mon acteur préféré.')).toEqual(['Pierre', 'Niney', 'est', 'mon', 'acteur', 'préféré'])
    expect(tokenise('Chouette ! Moi, j\'adore lire.')).toEqual(['chouette', 'moi', "j'", 'adore', 'lire'])
  })
})

describe('joinTiles', () => {
  it('joins with spaces, none after an elided word, with a capital at the start', () => {
    expect(joinTiles(["j'", 'ai', 'choisi', 'ce', 'camp'])).toBe("J'ai choisi ce camp")
    expect(joinTiles(['elle', "s'", 'est', 'levée'])).toBe("Elle s'est levée")
  })

  it('reads as the sentence for the checker', () => {
    const text = 'Et toi ? Tu aimes lire ?'
    expect(normalise(joinTiles(tokenise(text)))).toBe(normalise(text))
  })
})

describe('wrong tiles', () => {
  it('offers the other auxiliary, pas next to jamais, the unelided word and the other determiner, in that order', () => {
    expect(frenchDistractorTiles(['nous', 'sommes', 'partis'])).toEqual(['avons'])
    expect(frenchDistractorTiles(['je', 'ne', 'mange', 'jamais'])).toEqual(['pas'])
    expect(frenchDistractorTiles(["j'", 'ai', 'vu', 'la', 'suite'])).toEqual(['suis', 'je', 'le'])
    expect(frenchDistractorTiles(['je', 'vais', 'au', 'Canada'])).toEqual(['en'])
  })

  it('never offers a word of the answer', () => {
    expect(frenchDistractorTiles(['la', 'durée', 'et', 'le', 'lieu'])).toEqual([])
    expect(frenchDistractorTiles(['je', 'ne', 'mange', 'plus', 'pas'])).toEqual([])
  })

  it('takes preferred words first, then the French rules, then the fallback, at most three', () => {
    expect(tileSet("j'ai vu la suite", ['vus'], ['film'])).toEqual({ answer: ["j'", 'ai', 'vu', 'la', 'suite'], distractors: ['vus', 'suis', 'je'] })
    expect(tileSet('nous partons très vite', [], ['film', 'nous'])).toEqual({
      answer: ['nous', 'partons', 'très', 'vite'],
      distractors: ['film'],
    })
  })

  it('gives no tiles below four words, and throws when no wrong tile is found', () => {
    expect(tileSet('il se lève')).toBeNull()
    expect(() => tileSet('nous partons très vite')).toThrow(/no wrong tile/)
  })
})

const PREFIX = '../content/'
const content: ProefwerkContent | undefined = validateContentTree(
  new Map(
    Object.entries(import.meta.glob<string>('../content/**/*.json', { query: '?raw', import: 'default', eager: true })).map(
      ([path, text]) => [path.slice(PREFIX.length), text],
    ),
  ),
).proefwerken.find((candidate) => candidate.entry.schoolyear === '2026-2027' && candidate.entry.id === 'proefwerk-1')
if (content === undefined) throw new Error('content/2026-2027/proefwerk-1 is missing')

/** Every tile item of the exercises that list tiles, built with a few seeds (negation and subjects are drawn). */
function tileItems(): Item[] {
  const items = new Map<string, Item>()
  for (const exercise of content!.exercises.filter((candidate) => candidate.interactions.includes('tiles'))) {
    const prepared = prepareExercise(content!, exercise)
    for (const [i, seed] of prepared.seeds.entries()) {
      for (let n = 1; n <= 3; n++) {
        const item = prepared.build(seed.key, mulberry32(n * 1000 + i))
        if (item.tiles !== undefined) items.set(`${item.key} ${item.check.expected} ${item.tiles.distractors.join(' ')}`, item)
      }
    }
  }
  return [...items.values()]
}

const accepted = (item: Item, words: readonly string[]): boolean => {
  const kind = checkItemAnswer(item, joinTiles(words)).kind
  return kind === 'exact' || kind === 'alternative'
}

describe('tiles on the real content', () => {
  const items = tileItems()

  it('builds tile items for every exercise that lists tiles, phrases and conjugation alike', () => {
    const exercises = new Set(items.map((item) => item.exerciseId))
    expect([...exercises].sort()).toEqual(
      content!.exercises.filter((exercise) => exercise.interactions.includes('tiles')).map((exercise) => exercise.id).sort(),
    )
  })

  it('reads the answer tiles as the expected answer, with one to three wrong tiles that are no word of it', () => {
    for (const item of items) {
      const tiles = item.tiles!
      expect(checkItemAnswer(item, joinTiles(tiles.answer)).kind, item.key).toBe('exact')
      expect(tiles.distractors.length, item.key).toBeGreaterThanOrEqual(1)
      expect(tiles.distractors.length, item.key).toBeLessThanOrEqual(3)
      const words = new Set(tiles.answer.map((word) => word.toLowerCase()))
      for (const tile of tiles.distractors) expect(words.has(tile.toLowerCase()), `${item.key}: ${tile}`).toBe(false)
    }
  })

  it('accepts no sentence that a wrong tile makes in place of a word or next to the words', () => {
    for (const item of items) {
      const { answer, distractors } = item.tiles!
      for (const tile of distractors) {
        for (let at = 0; at <= answer.length; at++) {
          const inserted = [...answer.slice(0, at), tile, ...answer.slice(at)]
          expect(accepted(item, inserted), `${item.key}: ${inserted.join(' ')}`).toBe(false)
          if (at === answer.length) continue
          const replaced = answer.map((word, i) => (i === at ? tile : word))
          expect(accepted(item, replaced), `${item.key}: ${replaced.join(' ')}`).toBe(false)
        }
      }
    }
  }, 60_000)
})
