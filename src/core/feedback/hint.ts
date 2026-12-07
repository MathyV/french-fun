// What the first tip shows: the rule cards of the rules an item practises, worded neutrally so they explain the
// rule without solving the question. Node-runnable. See docs/FEEDBACK-AND-EXPLANATIONS.md, section "Tips".
import { normalise, stripAccents } from '../checker/index.ts'
import { frenchParts, markupIssue } from '../content/mixed-text.ts'
import type { Rule } from '../content/schema.ts'
import type { Item } from '../generators/index.ts'
import { answerRest } from '../session/index.ts'

/** A rule card as the first tip shows it: the summary's sentences and the examples that give nothing away. */
export interface HintCard {
  ruleId: string
  /** The card's title and summary sentences, French words marked as in the content. */
  title: string
  summary: string
  examples: { fr: string; nl: string }[]
}

/** The first tip: neutral rule cards, or general facts about the answer when no card is left. */
export interface HintExplanation {
  cards: HintCard[]
  /** Dutch sentences, set only when `cards` is empty. */
  general: string[]
}

/** Examples a card of the first tip shows at most, so the tip stays short. */
export const MAX_HINT_EXAMPLES = 2

/** French words too common to give an answer away: articles, pronouns, prepositions and the negation. */
const FUNCTION_WORDS = new Set(
  [
    'le', 'la', 'les', "l'", 'un', 'une', 'des', 'de', 'du', "d'", 'a', 'au', 'aux', 'en', 'y',
    'je', "j'", 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles',
    'me', "m'", 'te', "t'", 'se', "s'", 'ne', "n'", 'pas', 'plus', 'jamais',
  ],
)

/** The two fixed options of a true/false question: they say nothing about the answer. */
const TRUE_FALSE = new Set(['waar', 'niet waar'])

/** French answers that are also common Dutch words: a Dutch text names them only in its French parts. */
const DUTCH_WORDS = new Set(['en', 'de'])

/** The first tip of a true/false question without a card: counting the words of waar or niet waar would solve it. */
export const TRUE_FALSE_HINT = 'Lees de zin nog eens rustig, woord voor woord: klopt alles?'

/** Words of a text in lower case without accents; an elided word (d', l') is a word of its own. */
function words(text: string): string[] {
  return stripAccents(normalise(text)).toLowerCase().match(/\p{L}+'?/gu) ?? []
}

function containsSequence(haystack: readonly string[], needle: readonly string[]): boolean {
  if (needle.length === 0) return false
  for (let start = 0; start + needle.length <= haystack.length; start++) {
    if (needle.every((word, offset) => haystack[start + offset] === word)) return true
  }
  return false
}

/** The infinitive of a verb label such as `se lever` or `s'habiller`, without its pronoun. */
function infinitive(verbLabel: string): string {
  const last = words(verbLabel).at(-1) ?? ''
  return last.replace(/^\p{L}'/u, '')
}

/** What gives the answer away: its words, those of the other options, and the word the question is about. */
interface Giveaway {
  /** Words that must not appear (folded). */
  words: Set<string>
  /** Stems: a word starting with one gives a form of the verb away. */
  stems: string[]
  /** The words of each accepted answer, without the answer prefix. */
  answers: string[][]
}

function giveaway(item: Item): Giveaway {
  const prefix = item.answerPrefix
  const rest = (text: string): string => (prefix !== undefined && text.startsWith(prefix) ? text.slice(prefix.length) : text)
  const answers = [answerRest(item), ...(item.check.alternatives ?? []).map(rest)].map(words)
  const options = [
    ...(item.fixedOptions ?? []).filter((option) => !TRUE_FALSE.has(normalise(option).toLowerCase())),
    ...item.distractors.map((distractor) => distractor.text),
  ].map(words)
  const found = new Set<string>()
  for (const word of [...answers, ...options].flat()) if (!FUNCTION_WORDS.has(word)) found.add(word)
  const stems: string[] = []
  const prompt = item.prompt
  switch (prompt.kind) {
    case 'conjugate': {
      const verb = infinitive(prompt.verbLabel)
      if (verb !== '') found.add(verb)
      // The stem without the ending (-er, -ir, -re) finds the verb's forms; shorter stems would hide every text.
      if (verb.length >= 5) stems.push(verb.slice(0, -2))
      break
    }
    case 'gap':
      for (const word of words(`${prompt.before} ${prompt.after}`)) if (!FUNCTION_WORDS.has(word)) found.add(word)
      break
    case 'translate':
      if (prompt.from === 'fr') for (const word of words(prompt.text)) if (!FUNCTION_WORDS.has(word)) found.add(word)
      break
    case 'question':
      break
  }
  return { words: found, stems, answers }
}

function reveals(text: string, away: Giveaway): boolean {
  return words(text).some((word) => away.words.has(word) || away.stems.some((stem) => word.startsWith(stem)))
}

/**
 * Whether the words of `text` contain `sequence`. In a Dutch text (`dutch`, French words marked) a one-word sequence
 * that is also a Dutch word (en, de) counts only in a French part.
 */
function namesSequence(text: string, sequence: readonly string[], dutch: boolean): boolean {
  if (dutch && sequence.length === 1 && DUTCH_WORDS.has(sequence[0])) {
    return frenchParts(text).some((part) => containsSequence(words(part), sequence))
  }
  return containsSequence(words(text), sequence)
}

/** Whether `text` contains a whole accepted answer (namesSequence). */
function namesAnswer(text: string, away: Giveaway, dutch = false): boolean {
  return away.answers.some((answer) => namesSequence(text, answer, dutch))
}

/**
 * Rules whose derivation step yields the whole answer, and the rules of the other steps on the same part of it
 * (such as the preposition): their cards state the answer, as `en voor een vrouwelijk land` does for `en`.
 */
function answeringRules(item: Item): Set<string> {
  const answer = words(answerRest(item)).join(' ')
  const parts = new Set(item.derivation.filter((step) => words(step.output).join(' ') === answer).map((step) => step.part))
  return new Set(item.derivation.filter((step) => parts.has(step.part)).map((step) => step.rule))
}

/**
 * Sentences of a Dutch text: split after a full stop, question or exclamation mark, but not inside a French part
 * (`*Je viens. Tu viens.*`), so each sentence keeps its French markup whole.
 */
function sentences(text: string): string[] {
  const result: string[] = []
  for (const piece of text.split(/(?<=[.!?]\*?)\s+/u)) {
    const last = result.at(-1)
    if (last !== undefined && markupIssue(last) !== null) result[result.length - 1] = `${last} ${piece}`
    else result.push(piece)
  }
  return result.filter((sentence) => sentence.trim() !== '')
}

/**
 * The first tip for `item`: its own `tip` when it has one (a reading or theory question). Otherwise the card of every
 * rule it practises, in the order of `item.rules`, as long as it does
 * not give the answer away. A card is left out when a derivation step of its rule yields the answer (or works on
 * the same part as such a step), or when its title names the answer, another option or the word asked about. Of the
 * other cards, the summary keeps only the sentences and the examples only those that do not (at most
 * MAX_HINT_EXAMPLES); a card with no
 * sentence left is left out too. Without any card, `general` says how many words and letters the answer has, or
 * for a true/false question asks to read the sentence again.
 */
export function hintExplanation(item: Item, rules: ReadonlyMap<string, Rule>): HintExplanation {
  if (item.tip !== undefined) return { cards: [], general: [item.tip] }
  const away = giveaway(item)
  const answering = answeringRules(item)
  const cards: HintCard[] = []
  for (const ruleId of item.rules) {
    const card = rules.get(ruleId)
    if (card === undefined || answering.has(ruleId)) continue
    if (reveals(card.title, away) || namesAnswer(card.title, away, true)) continue
    const summary = sentences(card.summary).filter((sentence) => !reveals(sentence, away) && !namesAnswer(sentence, away, true))
    if (summary.length === 0) continue
    const examples = card.examples
      .filter((example) => !reveals(example.fr, away) && !namesAnswer(example.fr, away))
      .slice(0, MAX_HINT_EXAMPLES)
      .map((example) => ({ fr: example.fr, nl: example.nl }))
    cards.push({ ruleId, title: card.title, summary: summary.join(' '), examples })
  }
  return { cards, general: cards.length > 0 ? [] : generalHint(item) }
}

/**
 * The item's own `tip` when it has one; otherwise, for a true/false question
 * TRUE_FALSE_HINT, for a number that it is a number of so many digits, and else how many words the answer (without
 * its prefix) has and how many letters each word has, in Dutch.
 */
export function generalHint(item: Item): string[] {
  if (item.tip !== undefined) return [item.tip]
  if (TRUE_FALSE.has(normalise(item.check.expected).toLowerCase())) return [TRUE_FALSE_HINT]
  const rest = answerRest(item).trim()
  if (/^\d+$/u.test(rest)) return [`Het antwoord is een getal van ${rest.length === 1 ? '1 cijfer' : `${rest.length} cijfers`}.`]
  const counts = answerRest(item)
    .split(/\s+/u)
    .filter((word) => word !== '')
    .map((word) => (word.match(/\p{L}/gu) ?? []).length)
  if (counts.length === 1) return [`Het antwoord is één woord van ${letters(counts[0])}.`]
  const list = counts.map(String)
  const last = list.pop()
  return [`Het antwoord bestaat uit ${counts.length} woorden, van ${list.join(', ')} en ${last} letters.`]
}

/**
 * Whether a Dutch tip gives the answer of a question away: it names an accepted answer (as a whole word sequence,
 * without accents and case) and does not also name every other option, as `mannelijk of vrouwelijk?` does. A
 * one-word answer that is also a Dutch word (en, de) counts only in a French part of the tip. Without other options
 * (a typed answer), naming the answer always gives it away.
 */
export function tipGivesAway(tip: string, answers: readonly string[], others: readonly string[]): boolean {
  const named = (text: string): boolean => namesSequence(tip, words(text), true)
  return answers.some(named) && (others.length === 0 || !others.every(named))
}

function letters(count: number): string {
  return count === 1 ? '1 letter' : `${count} letters`
}
