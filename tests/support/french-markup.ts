// Checks that a Dutch text marks its French: endings and letters, and the French words a Dutch reader would take
// for Dutch or not notice (src/core/content/mixed-text.ts, docs/CONTENT-PIPELINE.md).
import { textParts } from '../../src/core/content/mixed-text.ts'

/** French function words that are no Dutch words, so in a Dutch part they can only be unmarked French. */
const FRENCH_ONLY_WORDS = new Set([
  'à', 'le', 'la', "l'", 'un', 'une', 'du', 'des', "d'", 'au', 'aux',
  "j'", 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles',
  "m'", "t'", 'se', "s'", 'ne', "n'", 'et', 'est',
])

/**
 * `text` with every French part replaced by a placeholder word, so a Dutch part joined to one (`*-e*-regel`) stays a
 * word, and without the gender mark of a French word (`(m.)`, `(f.)`).
 */
function dutchOnly(text: string): string {
  return textParts(text)
    .map((part) => (part.fr ? 'FR' : part.text))
    .join('')
    .replace(/\((m|f)\.\)/g, '')
}

/**
 * The French spelling and function words in the Dutch parts of `text`: an ending or added letters (`-e`, `+es`), a
 * letter on its own (`de e wordt een è`) and a French function word that is no Dutch word (`le`, `au`, `j'`).
 */
export function unmarkedFrenchSpelling(text: string): string[] {
  const dutch = dutchOnly(text)
  return [
    ...(dutch.match(/(?<![\p{L}'’])[-+]\p{L}+/gu) ?? []),
    ...(dutch.match(/(?<![\p{L}'’+-])\p{L}(?![\p{L}'’])/gu) ?? []),
    ...(dutch.toLowerCase().match(/(?<![\p{L}'’])\p{L}+'?/gu) ?? []).filter((word) => FRENCH_ONLY_WORDS.has(word)),
  ]
}
