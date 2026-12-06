// Slots of phrases.json: filling a frame with words from vocab.json, checking that every word fits its place in the
// French frame (elision, the article or preposition before it), and linking the slots of an answer to those of its
// question. Shared by content validation and the phrases generator. Node-runnable (see schema.ts).
// See docs/CONTENT-SCHEMA.md "phrases.json".
import { nounArticle, placePreposition } from '../engine/index.ts'
import type { PlaceDirection } from '../engine/index.ts'
import { allowsElision, initialSound } from '../engine/sound.ts'
import type { Phrase, VocabItem } from './schema.ts'

const PLACEHOLDER = /\{([a-z][a-zA-Z0-9]*)\}/g

/** The words chosen for the slots of one phrase, by slot name. */
export type SlotWords = ReadonlyMap<string, VocabItem>

/** Slot names in the order they first appear in `text`. */
export function slotOrder(text: string): string[] {
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((match) => match[1]))]
}

/**
 * `text` with every slot replaced by its word: the word's `fr` in French, its `nl` in Dutch. A slot at the start of
 * the text starts the sentence, so its first letter is capitalised. Throws for a slot without a word.
 */
export function fillText(text: string, words: SlotWords, lang: 'fr' | 'nl'): string {
  const filled = text.replace(PLACEHOLDER, (_, name: string) => {
    const word = words.get(name)
    if (word === undefined) throw new Error(`no word for slot {${name}} in "${text}"`)
    return word[lang]
  })
  return text.startsWith('{') ? filled.charAt(0).toUpperCase() + filled.slice(1) : filled
}

/** The slot name without a trailing number: `pays1` and `pays2` are both `pays`. */
export function slotBase(name: string): string {
  return name.replace(/[0-9]+$/, '')
}

/** Words that elide before a vowel or mute h (je to j', de to d'). */
const ELIDING = new Set(['je', 'me', 'te', 'se', 'le', 'la', 'de', 'ne', 'que', 'ce'])
const TO = new Set(['en', 'au', 'aux', 'à'])
const FROM = new Set(['de', "d'", 'du', 'des'])
const DEFINITE = new Set(['le', 'la', "l'", 'les'])
const INDEFINITE = new Set(['un', 'une'])

/**
 * Why `word` cannot fill slot `name` of the French frame `text`, or null when it fits everywhere the slot occurs.
 * Before a country or city the preposition must be the one the preposition engine derives (en France, au Brésil,
 * d'Espagne); before a noun or country the article must be the one the article engine derives (le chinois,
 * l'anglais, un Belge, les Pays-Bas); any other eliding word (je, de, ne, que, ...) must be elided before a vowel or
 * mute h and an elided one (j', qu') must not stand before a consonant; à and de must not stand before le or les.
 * The agreement of an adjective is not checked: a slot is filled with the masculine singular `fr`.
 */
export function slotFitProblem(text: string, name: string, word: VocabItem): string | null {
  for (const match of text.matchAll(PLACEHOLDER)) {
    if (match[1] !== name || match.index === undefined) continue
    const problem = fitProblem(text.slice(0, match.index), word)
    if (problem !== null) return problem
  }
  return null
}

function fitProblem(before: string, word: VocabItem): string | null {
  const previous = /(?:^|\s)([^\s{}]+)(\s?)$/u.exec(before)
  if (previous === null) return null
  const elided = previous[2] === '' && /['’]$/.test(previous[1])
  if (previous[2] === '' && !elided) return null
  const token = previous[1].replace(/^[^\p{L}]+/u, '').replace(/’$/, "'").toLowerCase()
  const written = elided ? `${token}${word.fr}` : `${token} ${word.fr}`

  if (word.pos === 'country' || word.pos === 'city') {
    const direction: PlaceDirection | null = TO.has(token) ? 'to' : FROM.has(token) ? 'from' : null
    if (direction !== null) {
      return engineProblem(written, () => placePreposition({ place: word, direction }).phrase)
    }
  }
  if (word.pos === 'country' || word.pos === 'noun') {
    if (DEFINITE.has(token)) return engineProblem(written, () => nounArticle({ item: word, kind: 'definite' }).phrase)
    if (INDEFINITE.has(token) && word.pos === 'noun') {
      return engineProblem(written, () => nounArticle({ item: word, kind: 'indefinite' }).phrase)
    }
  }

  let sound
  try {
    const aspiratedH = (word.pos === 'noun' || word.pos === 'country' || word.pos === 'city') && word.aspiratedH === true
    sound = initialSound(word.fr, aspiratedH)
  } catch (error) {
    if (!(error instanceof Error)) throw error
    return error.message
  }
  if (elided && !allowsElision(sound)) return `"${written}": "${token}" stands only before a vowel or mute h`
  if (!elided && ELIDING.has(token) && allowsElision(sound)) {
    return `"${written}": "${token}" is elided before a vowel or mute h`
  }
  if (!elided && (token === 'à' || token === 'de') && /^les? /i.test(word.fr)) {
    return `"${written}": ${token} contracts with ${word.fr.split(' ')[0].toLowerCase()}`
  }
  return null
}

/** Compares the frame's text with the engine's, ignoring letter case; an engine error is the problem. */
function engineProblem(written: string, derive: () => string): string | null {
  let derived: string
  try {
    derived = derive()
  } catch (error) {
    if (!(error instanceof Error)) throw error
    return error.message
  }
  return derived.toLowerCase() === written.toLowerCase() ? null : `"${written}" should be "${derived}"`
}

/**
 * The words an answer must repeat from its question, by answer slot: for every slot base the answer shares with
 * the question, the first answer slot of that base (in the order of the French text) takes one of the question's
 * words of that base, the first in `questionWords` order that the slot lists. Null when such a slot lists none of
 * them, so the answer does not fit this question's words. Tu préfères aller en {pays1} ou en {pays2} ? is answered by
 * Je préfère aller en {pays} with one of the two countries.
 */
export function linkedWords(question: SlotWords, answer: Phrase): Map<string, VocabItem> | null {
  const linked = new Map<string, VocabItem>()
  const slots = answer.slots ?? {}
  const done = new Set<string>()
  for (const name of slotOrder(answer.fr)) {
    const base = slotBase(name)
    if (done.has(base)) continue
    done.add(base)
    const offered = [...question].filter(([questionSlot]) => slotBase(questionSlot) === base).map(([, word]) => word)
    if (offered.length === 0) continue
    const word = offered.find((candidate) => slots[name].vocab.includes(candidate.id))
    if (word === undefined) return null
    linked.set(name, word)
  }
  return linked
}
