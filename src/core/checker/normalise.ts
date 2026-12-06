// Normalisation of typed answers and the accent comparison built on it. Both the student's answer and every
// accepted or candidate text go through `normalise` before they are compared. See docs/CHECKER.md.

/** Apostrophe look-alikes that keyboards, phones and dead-key layouts produce instead of '. */
const APOSTROPHES = /[’‘ʼ′´`]/g

/** Punctuation that may end a typed sentence; it never changes whether an answer is right. */
const FINAL_PUNCTUATION = /[\s.!?…;:,]+$/u

/**
 * Normalises a typed text for comparison: Unicode NFC, lower case, ligatures œ and æ written out as oe and ae,
 * typographic apostrophes as ', any run of whitespace as one space, no space after an apostrophe, no leading or
 * trailing whitespace and no final punctuation.
 */
export function normalise(text: string): string {
  if (typeof text !== 'string') throw new Error(`cannot normalise a ${typeof text}; expected a string`)
  return text
    .normalize('NFC')
    .toLowerCase()
    .normalize('NFC')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(APOSTROPHES, "'")
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(FINAL_PUNCTUATION, '')
    .replace(/' /g, "'")
}

/** One character whose accents differ between the student's answer and the text it is compared with. */
export interface AccentDiff {
  /** Index of the character in both normalised texts, counting a letter with its accents as one character. */
  position: number
  /** The character in the accepted or candidate text, e.g. `è`. */
  expected: string
  /** The character the student typed, e.g. `e`. */
  actual: string
}

/** Splits a normalised text into characters, each a base letter with its combining marks. */
function characters(text: string): string[] {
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
 * Compares two normalised texts letter by letter. Returns the characters whose accents differ (empty when the
 * texts are equal), or `null` when the texts differ in more than accents.
 */
export function accentDiff(actual: string, expected: string): AccentDiff[] | null {
  const a = characters(actual)
  const e = characters(expected)
  if (a.length !== e.length) return null
  const diffs: AccentDiff[] = []
  for (let i = 0; i < e.length; i++) {
    if (a[i] === e[i]) continue
    if (base(a[i]) !== base(e[i])) return null
    diffs.push({ position: i, expected: e[i], actual: a[i] })
  }
  return diffs
}
