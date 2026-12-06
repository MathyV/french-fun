// Normalisation of typed answers and the accent and letter-case comparison built on it. Both the student's answer
// and every accepted or candidate text go through `normalise` before they are compared. See docs/CHECKER.md.

/** Apostrophe look-alikes that keyboards, phones and dead-key layouts produce instead of '. */
const APOSTROPHES = /[’‘ʼ′´`]/g

/** Punctuation that may end a typed sentence; it never changes whether an answer is right. */
const FINAL_PUNCTUATION = /[\s.!?…;:,]+$/u

/** A capital that starts a sentence inside the text, after . ! ? or …. */
const SENTENCE_START = /([.!?…]\s*)(\p{Lu})/gu

/** Punctuation inside a text with the spaces around it, French style (toi ?) or not (toi?). */
const INNER_PUNCTUATION = /\s*[!?…;:,]+\s*/gu

/** A full stop that ends a sentence inside a text; a full stop between letters or digits is not one. */
const INNER_FULL_STOP = /\s*\.+\s+/gu

/**
 * Normalises a typed text for comparison: Unicode NFC, ligatures œ and æ written out as oe and ae (Œ and Æ, which
 * start a capitalised word, as Oe and Ae), typographic apostrophes as ', any run of whitespace as one space, no
 * space after an apostrophe, no leading or trailing whitespace, no punctuation (. , ; : ! ? …) at the end or between
 * words, and the first letter of every sentence in lower case. Letter case is kept everywhere else: a capital is part
 * of the answer (un Belge, le français), but a sentence start may be capitalised or not, also by a phone's
 * auto-capitalisation. Apostrophes and hyphens are part of words and stay.
 */
export function normalise(text: string): string {
  if (typeof text !== 'string') throw new Error(`cannot normalise a ${typeof text}; expected a string`)
  const cleaned = text
    .normalize('NFC')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'Oe')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'Ae')
    .replace(APOSTROPHES, "'")
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(FINAL_PUNCTUATION, '')
    .replace(/' /g, "'")
    .replace(SENTENCE_START, (_, mark: string, letter: string) => `${mark}${letter.toLowerCase()}`)
    .replace(INNER_PUNCTUATION, ' ')
    .replace(INNER_FULL_STOP, ' ')
    .trim()
  const [first = '', ...rest] = characters(cleaned)
  return (first.toLowerCase() + rest.join('')).normalize('NFC')
}

/**
 * What differs in one character: its accents (è typed as e), its letter case (B typed as b), or both (É typed
 * as e).
 */
export type DiffKind = 'accent' | 'case' | 'both'

/** One character whose accents or letter case differ between the student's answer and the compared text. */
export interface AccentDiff {
  /** Index of the character in both normalised texts, counting a letter with its accents as one character. */
  position: number
  /** The character in the accepted or candidate text, e.g. `è`. */
  expected: string
  /** The character the student typed, e.g. `e`. */
  actual: string
  /** What differs, so the feedback can name it: the accents, the capital, or both. */
  kind: DiffKind
}

/** Text up to U+024F has no combining marks, so each of its code points is a whole character (é, ç, Œ). */
const PLAIN_LATIN = /^[\u0000-\u024f]*$/

/** Splits a normalised text into characters, each a base letter with its combining marks. */
function characters(text: string): string[] {
  if (PLAIN_LATIN.test(text)) return Array.from(text)
  return text.normalize('NFD').match(/\p{M}+|\P{M}\p{M}*/gu)?.map((c) => c.normalize('NFC')) ?? []
}

function base(character: string): string {
  return character.normalize('NFD').replace(/\p{M}+/gu, '')
}

/** The text without accents (é, è, ê, ë, à, â, ç, ...), for comparisons that ignore them. */
export function stripAccents(text: string): string {
  return text.normalize('NFD').replace(/\p{M}+/gu, '').normalize('NFC')
}

/**
 * Compares two normalised texts letter by letter. Returns the characters whose accents or letter case differ
 * (empty when the texts are equal), or `null` when the texts differ in more than accents and case.
 */
export function accentDiff(actual: string, expected: string): AccentDiff[] | null {
  const a = characters(actual)
  const e = characters(expected)
  if (a.length !== e.length) return null
  const diffs: AccentDiff[] = []
  for (let i = 0; i < e.length; i++) {
    if (a[i] === e[i]) continue
    let kind: DiffKind
    if (base(a[i]) === base(e[i])) kind = 'accent'
    else if (a[i].toLowerCase() === e[i].toLowerCase()) kind = 'case'
    else if (base(a[i]).toLowerCase() === base(e[i]).toLowerCase()) kind = 'both'
    else return null
    diffs.push({ position: i, expected: e[i], actual: a[i], kind })
  }
  return diffs
}

/**
 * Words whose circumflex on i or u the 1990 spelling rectifications keep because it tells them apart from another
 * word: dû, mûr and sûr (masculine singular only), jeûne and jeûnes, and the forms of croître that would otherwise
 * be forms of croire. Lower case, NFC. See docs/CHECKER.md.
 */
const DISTINCTIVE_CIRCUMFLEX: ReadonlySet<string> = new Set([
  'dû',
  'mûr',
  'sûr',
  'jeûne',
  'jeûnes',
  'croîs',
  'croît',
  'crû',
  'crûs',
  'crût',
  'crûmes',
  'crûtes',
  'crûrent',
  'crûsse',
  'crûsses',
  'crûssions',
  'crûssiez',
  'crûssent',
])

const OPTIONAL_CIRCUMFLEX_PAIRS: readonly (readonly [string, string])[] = [
  ['i', 'î'],
  ['u', 'û'],
  ['I', 'Î'],
  ['U', 'Û'],
]

/** The circumflexed letter of a pair that differs only in a circumflex on i or u, or null for any other pair. */
function optionalCircumflex(a: string, b: string): string | null {
  for (const [plain, circumflexed] of OPTIONAL_CIRCUMFLEX_PAIRS) {
    if ((a === plain && b === circumflexed) || (a === circumflexed && b === plain)) return circumflexed
  }
  return null
}

function isLetter(character: string): boolean {
  return /^\p{L}/u.test(character)
}

/** The word (a run of letters) around the character at `position`, in lower case, and that character's index in it. */
function wordAt(chars: readonly string[], position: number): { word: string; index: number } {
  let start = position
  while (start > 0 && isLetter(chars[start - 1])) start--
  let end = position + 1
  while (end < chars.length && isLetter(chars[end])) end++
  return { word: chars.slice(start, end).join('').toLowerCase(), index: position - start }
}

/** Tenses whose verb endings keep the circumflex on i or u when a proefwerk asks for them. */
export const CIRCUMFLEX_TENSES = ['passe-simple', 'imparfait-subjonctif'] as const
export type CircumflexTense = (typeof CIRCUMFLEX_TENSES)[number]

/**
 * The letters that follow the circumflexed i or u at the end of a verb form of each tense: nous finîmes, vous fûtes,
 * nous vînmes, vous tîntes (passé simple); qu'il fût, qu'il vînt (imparfait du subjonctif).
 */
const DISTINCTIVE_ENDINGS: Readonly<Record<CircumflexTense, readonly string[]>> = {
  'passe-simple': ['mes', 'tes', 'nmes', 'ntes'],
  'imparfait-subjonctif': ['t', 'nt'],
}

/**
 * Whether the circumflex at `index` of `word` is in a verb ending of one of `tenses`. No form of these tenses has a
 * or o before the circumflexed letter, so il plaît, il connaît, le goût and les boîtes keep the general rule.
 */
function inDistinctiveEnding(word: string, index: number, tenses: readonly CircumflexTense[]): boolean {
  if (index === 0 || 'ao'.includes(word[index - 1])) return false
  const rest = word.slice(index + 1)
  return tenses.some((tense) => DISTINCTIVE_ENDINGS[tense].includes(rest))
}

/**
 * Like `accentDiff`, without the differences the 1990 spelling rectifications make optional: a circumflex on i or u
 * (naît and nait, goût and gout) is right with or without, except in the words where it is distinctive (dû and du,
 * sûr and sur stay different words) and in the verb endings of the `tenses` the proefwerk asks for (nous finîmes in
 * the passé simple). Other accents and letter case still count. Returns an empty list when the texts are equal up to
 * optional circumflexes, or `null` when they differ in more than accents and case.
 */
export function significantAccentDiff(
  actual: string,
  expected: string,
  tenses: readonly CircumflexTense[] = [],
): AccentDiff[] | null {
  const diffs = accentDiff(actual, expected)
  if (diffs === null || diffs.length === 0) return diffs
  const a = characters(actual)
  const e = characters(expected)
  return diffs.filter((diff) => {
    const circumflexed = optionalCircumflex(diff.actual, diff.expected)
    if (circumflexed === null) return true
    const { word, index } = wordAt(diff.actual === circumflexed ? a : e, diff.position)
    return DISTINCTIVE_CIRCUMFLEX.has(word) || inDistinctiveEnding(word, index, tenses)
  })
}
