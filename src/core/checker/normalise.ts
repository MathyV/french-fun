// Normalisation of typed answers and the accent and letter-case comparison built on it. Both the student's answer
// and every accepted or candidate text go through `normalise` before they are compared. See docs/CHECKER.md.

/** Apostrophe look-alikes that keyboards, phones and dead-key layouts produce instead of '. */
const APOSTROPHES = /[’‘ʼ′´`]/g

/** Punctuation that may end a typed sentence; it never changes whether an answer is right. */
const FINAL_PUNCTUATION = /[\s.!?…;:,]+$/u

/**
 * Normalises a typed text for comparison: Unicode NFC, ligatures œ and æ written out as oe and ae (Œ and Æ, which
 * start a capitalised word, as Oe and Ae), typographic apostrophes as ', any run of whitespace as one space, no
 * space after an apostrophe, no leading or trailing whitespace, no final punctuation, and the first character in
 * lower case. Letter case is kept everywhere else: a capital is part of the answer (un Belge, le français), but the
 * first letter may be a sentence start or a phone's auto-capitalisation.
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
