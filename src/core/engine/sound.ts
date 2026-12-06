// The first sound of a word, which decides elision (je → j', de → d') and the choice between en and au.

/** How a word starts: a vowel or mute h allows elision, an aspirated h or a consonant blocks it. */
export type InitialSound = 'vowel' | 'mute-h' | 'aspirated-h' | 'consonant'

/**
 * The first sound of `word`. `aspiratedH` marks a word in h- whose h is aspirated (data from the content files).
 * Throws for words in y-, where the y is a vowel in some words and a consonant in others.
 */
export function initialSound(word: string, aspiratedH: boolean): InitialSound {
  const first = word.charAt(0).toLowerCase()
  if (/[aàâäeéèêëiîïoôöuùûüæœ]/.test(first)) return 'vowel'
  if (first === 'h') return aspiratedH ? 'aspirated-h' : 'mute-h'
  if (first === 'y') throw new Error(`cannot decide elision before "${word}": words in y- differ`)
  return 'consonant'
}

/** Elision applies before a vowel or a mute h. */
export function allowsElision(sound: InitialSound): boolean {
  return sound === 'vowel' || sound === 'mute-h'
}

/** Whether a name starts with a French article (Le Havre, La Haye, les vacances, l'Inde). */
export function startsWithArticle(word: string): boolean {
  return /^(le|la|les)\s|^l'/i.test(word)
}
