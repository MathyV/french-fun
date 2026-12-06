// What the feedback screen shows after an answer: the verdict, the answer next to the correct one with the
// differences marked, the Dutch explanation of the broken rules, the derivation steps and the rule cards.
// Node-runnable. See docs/SESSION.md and docs/FEEDBACK-AND-EXPLANATIONS.md.
import { normalise } from '../checker/index.ts'
import type { OutcomeKind } from '../checker/index.ts'
import { fr } from '../content/mixed-text.ts'
import type { Rule } from '../content/schema.ts'
import { missingArticleMatch } from '../generators/index.ts'
import type { Item } from '../generators/index.ts'
import type { AnswerOutcome } from '../session/index.ts'
import { appliedExplanation } from './applied.ts'

export type Verdict = 'goed' | 'bijna' | 'fout'

/** A piece of a displayed text; the pieces of a text joined give the text. `mark` is set where it differs. */
export interface Span {
  text: string
  mark: boolean
}

/** One derivation step for "Zo kom je eraan". */
export interface FeedbackStep {
  ruleId: string
  /** Title of the rule card. */
  title: string
  from: string
  to: string
}

export interface Feedback {
  verdict: Verdict
  /**
   * The student's answer: the typed text or the sentence built from tiles as the checker normalised it, the option's
   * text or the right side.
   */
  given: string
  /** The accepted answer the student's answer is compared with. */
  correct: string
  highlight: { given: Span[]; correct: Span[] }
  /**
   * Dutch sentences with their French words marked (src/core/content/mixed-text.ts): per broken rule the rule applied to this item (or the card's summary when the rule has no step in
   * the derivation), facts about the mistake, the gloss of the chosen option, the item's own explanation.
   */
  explanation: string[]
  /** How the correct answer is derived, the steps whose rule has a card. */
  steps: FeedbackStep[]
  /** Rule cards for "Meer uitleg": only the broken rules; empty when the answer has no diagnosed rule. */
  cards: Rule[]
  note?: string
}

export const VERDICTS: Readonly<Record<OutcomeKind, Verdict>> = {
  exact: 'goed',
  alternative: 'goed',
  accent: 'bijna',
  article: 'bijna',
  typo: 'bijna',
  diagnosis: 'fout',
  wrong: 'fout',
}

export const ACCENT_NOTE = 'Op het proefwerk telt dit als fout. Let goed op de accenten!'
export const CASE_NOTE = 'Op het proefwerk telt dit als fout. Let op de hoofdletter!'
export const ACCENT_AND_CASE_NOTE = 'Op het proefwerk telt dit als fout. Let goed op de accenten en de hoofdletters!'
/** Notes of an `article` outcome: the bare word is right, up to accents and letter case when the note names them. */
export const ARTICLE_NOTE = 'Op het proefwerk telt dit als fout. Vergeet het lidwoord niet!'
export const ARTICLE_AND_ACCENT_NOTE = 'Op het proefwerk telt dit als fout. Vergeet het lidwoord niet en let goed op de accenten!'
export const ARTICLE_AND_CASE_NOTE = 'Op het proefwerk telt dit als fout. Vergeet het lidwoord niet en let op de hoofdletter!'
export const ARTICLE_AND_ACCENT_AND_CASE_NOTE =
  'Op het proefwerk telt dit als fout. Vergeet het lidwoord niet en let goed op de accenten en de hoofdletters!'
export const TYPO_NOTE = 'Op het proefwerk telt dit als fout. Let goed op de spelling!'

/** The Dutch word for the engine's codes of a place or noun step: what it is, its gender, its number. */
const STEP_WORDS: Readonly<Record<string, string>> = {
  country: 'land',
  city: 'stad',
  m: 'mannelijk',
  f: 'vrouwelijk',
  sg: 'enkelvoud',
  pl: 'meervoud',
}

/**
 * Builds the feedback for one answer to `item`. `rules` are the proefwerk's rule cards by id. Throws when a
 * broken rule has no card: content validation guarantees one for every rule an exercise can diagnose (D7).
 */
export function buildFeedback(item: Item, outcome: AnswerOutcome, rules: ReadonlyMap<string, Rule>): Feedback {
  if (outcome.itemKey !== item.key) throw new Error(`outcome of "${outcome.itemKey}" given for item "${item.key}"`)
  const verdict = VERDICTS[outcome.kind]
  const given = outcome.check?.answer ?? outcome.given
  const correct = correctText(item, outcome)

  const broken = [...new Set(outcome.diagnosedRules)].map((id) => {
    const card = rules.get(id)
    if (card === undefined) throw new Error(`rule "${id}" was diagnosed for item "${item.key}" but has no rule card`)
    return card
  })

  const explanation: string[] = []
  const facts = outcome.check !== undefined && 'candidate' in outcome.check ? outcome.check.candidate?.facts : outcome.chosen?.facts
  for (const card of broken) {
    // The rule applied to this item says it all for the student; the card's general summary stays behind Meer uitleg.
    const applied = appliedExplanation(card.id, item.derivation, item.nlBare === undefined ? {} : { nlBare: item.nlBare })
    if (card.id === 'person-form' && facts?.person !== undefined) explanation.push(`Jij schreef de vorm van ${fr(facts.person)}.`)
    explanation.push(applied ?? card.summary)
  }
  const gloss = outcome.chosen?.gloss
  // A gloss that is a sentence ends with its own punctuation (Je viens de France. = Ik kom uit Frankrijk.).
  if (gloss !== undefined) explanation.push(`${fr(gloss.fr)} = ${gloss.nl}${/[.!?…]$/.test(gloss.nl) ? '' : '.'}`)
  if (item.why !== undefined) explanation.push(item.why)

  const steps = item.derivation.flatMap((step) => {
    const card = rules.get(step.rule)
    if (card === undefined) return []
    const word = (text: string): string => (step.part === 'place' || step.part === 'noun' ? (STEP_WORDS[text] ?? text) : text)
    return [{ ruleId: step.rule, title: card.title, from: word(step.input), to: word(step.output) }]
  })

  const cards = broken

  const feedback: Feedback = { verdict, given, correct, highlight: highlight(given, correct, outcome), explanation, steps, cards }
  if (outcome.kind === 'accent') feedback.note = accentNote(outcome)
  if (outcome.kind === 'typo') feedback.note = TYPO_NOTE
  if (outcome.kind === 'article') feedback.note = articleNote(item, given)
  return feedback
}

/** The note of an `article` outcome, naming accent and case errors in the bare word too. */
function articleNote(item: Item, given: string): string {
  const kinds = new Set((missingArticleMatch(item, given)?.diffs ?? []).map((diff) => diff.kind))
  const accents = kinds.has('accent') || kinds.has('both')
  const capitals = kinds.has('case') || kinds.has('both')
  if (accents && capitals) return ARTICLE_AND_ACCENT_AND_CASE_NOTE
  if (accents) return ARTICLE_AND_ACCENT_NOTE
  return capitals ? ARTICLE_AND_CASE_NOTE : ARTICLE_NOTE
}

/** The note of an `accent` outcome, naming what differs: the accents, the capitals or both. */
function accentNote(outcome: AnswerOutcome): string {
  const kinds = new Set(outcome.check?.kind === 'accent' ? outcome.check.accents.map((diff) => diff.kind) : ['accent'])
  const accents = kinds.has('accent') || kinds.has('both')
  const capitals = kinds.has('case') || kinds.has('both')
  if (accents && capitals) return ACCENT_AND_CASE_NOTE
  return capitals ? CASE_NOTE : ACCENT_NOTE
}

/** The accepted text the answer was compared with, as written in the content. */
function correctText(item: Item, outcome: AnswerOutcome): string {
  if (outcome.interaction === 'match') {
    if (item.pair === undefined) throw new Error(`item "${item.key}" was matched but has no pair`)
    return item.pair.right
  }
  const check = outcome.check
  if (check !== undefined && 'matched' in check) {
    const accepted = [item.check.expected, ...(item.check.alternatives ?? [])]
    return accepted.find((text) => normalise(text) === check.matched) ?? item.check.expected
  }
  return item.check.expected
}

function highlight(given: string, correct: string, outcome: AnswerOutcome): Feedback['highlight'] {
  if (VERDICTS[outcome.kind] === 'goed') return { given: plain(given), correct: plain(correct) }
  const check = outcome.check
  if (check?.kind === 'accent') {
    const positions = new Set(check.accents.map((accent) => accent.position))
    const correctCharacters = graphemes(correct)
    return {
      given: markCharacters(graphemes(given), positions),
      // The positions hold for the correct text when normalising it keeps one character per character.
      correct:
        graphemes(normalise(correct)).length === correctCharacters.length
          ? markCharacters(correctCharacters, positions)
          : wordDiff(correct, given),
    }
  }
  return { given: wordDiff(given, correct), correct: wordDiff(correct, given) }
}

function plain(text: string): Span[] {
  return text === '' ? [] : [{ text, mark: false }]
}

const segmenter = new Intl.Segmenter('fr', { granularity: 'grapheme' })

/** Characters as the checker counts them: a letter with its accents is one. */
function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (segment) => segment.segment)
}

function markCharacters(characters: readonly string[], positions: ReadonlySet<number>): Span[] {
  return merge(characters.map((text, i) => ({ text, mark: positions.has(i) })))
}

/** Words, with an elided word (j', m', l') a word of its own, and the whitespace between them. */
function tokens(text: string): string[] {
  return text.match(/\s+|[^\s']+'?|'/gu) ?? []
}

/**
 * Spans of `text` with the words marked that are not in a longest common subsequence with `other`. Words are
 * compared normalised, so case and ligatures do not count as differences.
 */
export function wordDiff(text: string, other: string): Span[] {
  const own = tokens(text)
  const words = own.flatMap((token, i) => (/^\s+$/u.test(token) ? [] : [{ i, key: normalise(token) }]))
  const otherWords = tokens(other)
    .filter((token) => !/^\s+$/u.test(token))
    .map(normalise)
  // lcs[a][b]: length of the longest common subsequence of words[a..] and otherWords[b..].
  const lcs = Array.from({ length: words.length + 1 }, () => new Array<number>(otherWords.length + 1).fill(0))
  for (let a = words.length - 1; a >= 0; a--) {
    for (let b = otherWords.length - 1; b >= 0; b--) {
      lcs[a][b] = words[a].key === otherWords[b] ? lcs[a + 1][b + 1] + 1 : Math.max(lcs[a + 1][b], lcs[a][b + 1])
    }
  }
  const common = new Set<number>()
  let a = 0
  let b = 0
  while (a < words.length && b < otherWords.length) {
    if (words[a].key === otherWords[b]) {
      common.add(words[a].i)
      a++
      b++
    } else if (lcs[a + 1][b] >= lcs[a][b + 1]) {
      a++
    } else {
      b++
    }
  }
  return merge(own.map((token, i) => ({ text: token, mark: !/^\s+$/u.test(token) && !common.has(i) })))
}

/** Joins neighbouring spans with the same mark; whitespace between two marked words stays marked. */
function merge(spans: readonly Span[]): Span[] {
  const result: Span[] = []
  spans.forEach((span, i) => {
    const between = /^\s+$/u.test(span.text) && spans[i - 1]?.mark === true && spans[i + 1]?.mark === true
    const mark = span.mark || between
    const last = result[result.length - 1]
    if (last !== undefined && last.mark === mark) last.text += span.text
    else result.push({ text: span.text, mark })
  })
  return result
}
