// Word tiles: a French sentence split into the tiles a student puts in order, the plausible wrong tiles shown next
// to them, and the sentence a row of tiles reads as. Node-runnable. See docs/EXERCISE-SYSTEM.md, "Tiles".

/** The tiles of an item: the answer's words in order and the wrong tiles shown with them, most plausible first. */
export interface TileSet {
  answer: readonly string[]
  distractors: readonly string[]
}

/** Sentences with fewer words than this are too easy to build: they get no tiles. */
export const MIN_TILES = 4

/** Wrong tiles shown next to the answer's words at most. */
export const MAX_DISTRACTOR_TILES = 3

/** An elided word in front of the rest of a written word: j'ai, qu'il, jusqu'à. */
const ELIDED = /^(jusqu'|lorsqu'|puisqu'|qu'|[cdjlmnst]')(.+)$/iu

/** Punctuation around a written word; it is no tile. */
const EDGE_PUNCTUATION = /^[.,;:!?…«»"()]+|[.,;:!?…«»"()]+$/gu

/** Typographic apostrophes, written as ' in tiles. */
const APOSTROPHES = /[’‘ʼ]/g

/**
 * The tiles of a French sentence: its words without punctuation, with an elided word (j', n', l', qu') a tile of
 * its own, so the elision itself is part of the puzzle. The first word of every sentence loses its capital, which
 * would give the start away, unless the next word, within the sentence, starts with a capital too (a name such as
 * Pierre Niney); joinTiles puts the capital of the first one back.
 */
export function tokenise(text: string): string[] {
  const tiles: string[] = []
  const starts = new Set<number>()
  let sentenceStart = true
  for (const written of text.replace(APOSTROPHES, "'").split(/\s+/u)) {
    const word = written.replace(EDGE_PUNCTUATION, '')
    if (word !== '') {
      if (sentenceStart) starts.add(tiles.length)
      sentenceStart = false
      const match = ELIDED.exec(word)
      tiles.push(...(match === null ? [word] : [match[1], match[2]]))
    }
    if (/[.!?…]$/u.test(written)) sentenceStart = true
  }
  const name = (at: number): boolean => !starts.has(at + 1) && /^\p{Lu}/u.test(tiles[at + 1] ?? '')
  const lowered = [...starts].filter((start) => !name(start))
  for (const start of lowered) tiles[start] = lowerFirst(tiles[start])
  return tiles
}

function lowerFirst(word: string): string {
  return word.charAt(0).toLowerCase() + word.slice(1)
}

/** How tiles are compared: in lower case. */
function key(tile: string): string {
  return tile.toLowerCase()
}

/**
 * The sentence a row of tiles reads as: the tiles joined by spaces, none after an elided word, with a capital at
 * the start. The checker ignores the missing punctuation.
 */
export function joinTiles(tiles: readonly string[]): string {
  let text = ''
  for (const tile of tiles) {
    if (text !== '' && !text.endsWith("'")) text += ' '
    text += tile
  }
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The other auxiliary of the passé composé, person by person. */
const AUXILIARY_SWAP: Readonly<Record<string, string>> = {
  ai: 'suis',
  suis: 'ai',
  as: 'es',
  es: 'as',
  a: 'est',
  est: 'a',
  avons: 'sommes',
  sommes: 'avons',
  avez: 'êtes',
  êtes: 'avez',
  ont: 'sont',
  sont: 'ont',
}

/** The full form of an elided word, as a student writes it who forgets the elision. */
const UNELIDED: Readonly<Record<string, string>> = {
  "j'": 'je',
  "n'": 'ne',
  "l'": 'le',
  "m'": 'me',
  "t'": 'te',
  "s'": 'se',
  "d'": 'de',
  "c'": 'ce',
  "qu'": 'que',
}

/**
 * A determiner of the wrong gender or number, or the other preposition before a place: de or du, à or au, au or en.
 */
const DETERMINER_SWAP: Readonly<Record<string, string>> = {
  le: 'la',
  la: 'le',
  un: 'une',
  une: 'un',
  mon: 'ma',
  ma: 'mon',
  ton: 'ta',
  ta: 'ton',
  son: 'sa',
  sa: 'son',
  ce: 'cette',
  cette: 'ce',
  cet: 'ce',
  du: 'des',
  des: 'du',
  de: 'du',
  à: 'au',
  au: 'en',
  en: 'au',
  aux: 'au',
}

/** Negation words that pas can wrongly be added to. */
const OTHER_NEGATION = new Set(['jamais', 'plus', 'rien'])

/**
 * Plausible wrong tiles for a sentence, from French rules, in this order: the other auxiliary, pas as a second
 * negation next to jamais or plus, the full form of an elided word, and a determiner of the wrong gender or number
 * or the other preposition before a place. Within each kind in the order of the words; none equals a word of the answer.
 */
export function frenchDistractorTiles(answer: readonly string[]): string[] {
  const words = answer.map(key)
  const has = new Set(words)
  const negated = has.has('ne') || has.has("n'")
  const found = [
    ...words.flatMap((word) => AUXILIARY_SWAP[word] ?? []),
    ...(negated && words.some((word) => OTHER_NEGATION.has(word)) ? ['pas'] : []),
    ...words.flatMap((word) => UNELIDED[word] ?? []),
    ...words.flatMap((word) => DETERMINER_SWAP[word] ?? []),
  ]
  return distinctOutside(found, has)
}

function distinctOutside(tiles: readonly string[], answer: ReadonlySet<string>): string[] {
  const seen = new Set(answer)
  const result: string[] = []
  for (const tile of tiles) {
    if (seen.has(key(tile))) continue
    seen.add(key(tile))
    result.push(tile)
  }
  return result
}

/**
 * The tiles of `text`, or null when it has fewer than MIN_TILES words. The wrong tiles are, up to
 * MAX_DISTRACTOR_TILES and never a word of the answer: the words of `preferred` (such as those of a wrong form with
 * a known rule), then frenchDistractorTiles, then the words of `fallback`. Throws when none is left.
 */
export function tileSet(text: string, preferred: readonly string[] = [], fallback: readonly string[] = []): TileSet | null {
  const answer = tokenise(text)
  if (answer.length < MIN_TILES) return null
  const has = new Set(answer.map(key))
  const distractors = distinctOutside([...preferred, ...frenchDistractorTiles(answer), ...fallback], has).slice(
    0,
    MAX_DISTRACTOR_TILES,
  )
  if (distractors.length === 0) throw new Error(`no wrong tile for "${text}"`)
  return { answer, distractors }
}

/** The words of other texts, as tiles: the source of wrong tiles that come from wrong forms or other sentences. */
export function tilesOf(texts: readonly string[]): string[] {
  return texts.flatMap(tokenise)
}
