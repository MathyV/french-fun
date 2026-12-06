// Pure helpers for typed answers: the accent bar's characters and inserting a character at the caret.

/** The accented letters French needs and a Dutch keyboard lacks, in the order the accent bar shows them. */
export const ACCENT_LETTERS = ['é', 'è', 'ê', 'à', 'â', 'ç', 'ù', 'û', 'î', 'ï', 'ô', 'ë', 'œ'] as const

/** The accent bar's letters, as capitals when shift is on. */
export function accentLetters(shift: boolean): string[] {
  return ACCENT_LETTERS.map((letter) => (shift ? letter.toUpperCase() : letter))
}

/**
 * Replaces the selection [start, end) of `text` with `char` and returns the new text with the caret right after
 * the inserted character. Out-of-range or reversed selections are clamped, so a stale selection never throws.
 */
export function insertAt(text: string, start: number, end: number, char: string): { text: string; caret: number } {
  const from = Math.max(0, Math.min(start, end, text.length))
  const to = Math.min(text.length, Math.max(start, end, from))
  return { text: text.slice(0, from) + char + text.slice(to), caret: from + char.length }
}

/** Whether a typed answer is worth checking: an empty or blank answer is not submitted. */
export function canSubmit(text: string): boolean {
  return text.trim() !== ''
}
