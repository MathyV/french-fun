// Dutch text with French words in it: the French words stand between asterisks (`Bij *je* hoort *amuse*.`), so the
// app can show them in italics. Content uses this markup in its Dutch explanation fields and code builds generated
// sentences with `fr`. Node-runnable. See docs/CONTENT-PIPELINE.md and docs/FEEDBACK-AND-EXPLANATIONS.md.

/** The character that opens and closes a French part. */
export const FRENCH_MARK = '*'

/** A run of a mixed text: Dutch, or French (`fr`). */
export interface TextPart {
  text: string
  fr: boolean
}

/**
 * What is wrong with the markup of `text`, or null when it is fine: every French part is closed, not empty, and does
 * not start or end with whitespace.
 */
export function markupIssue(text: string): string | null {
  const pieces = text.split(FRENCH_MARK)
  if (pieces.length % 2 === 0) return `an odd number of ${FRENCH_MARK}: a French part is not closed`
  for (let i = 1; i < pieces.length; i += 2) {
    const part = pieces[i]
    if (part === '') return `an empty French part (${FRENCH_MARK}${FRENCH_MARK})`
    if (part.trim() !== part) return `the French part "${part}" starts or ends with whitespace`
  }
  return null
}

/** The Dutch and French parts of a mixed text, in order, without empty parts. Throws on broken markup. */
export function textParts(text: string): TextPart[] {
  const issue = markupIssue(text)
  if (issue !== null) throw new Error(`broken French markup in "${text}": ${issue}`)
  return text
    .split(FRENCH_MARK)
    .map((piece, i) => ({ text: piece, fr: i % 2 === 1 }))
    .filter((part) => part.text !== '')
}

/** The text without its markup, as a reader sees it. */
export function plainText(text: string): string {
  return text.split(FRENCH_MARK).join('')
}

/** The French words or phrase `text`, marked for a mixed text. Throws when it cannot be marked. */
export function fr(text: string): string {
  if (text === '' || text.trim() !== text || text.includes(FRENCH_MARK)) throw new Error(`cannot mark "${text}" as French`)
  return `${FRENCH_MARK}${text}${FRENCH_MARK}`
}

/** The French parts of a mixed text, in order. */
export function frenchParts(text: string): string[] {
  return textParts(text)
    .filter((part) => part.fr)
    .map((part) => part.text)
}
