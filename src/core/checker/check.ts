// Generic checker for typed answers. It knows nothing about grammar: the caller passes the expected answer, the
// other accepted spellings and the plausible wrong answers (candidates), each tagged with the rule ids it reverses.
// Adapters per engine build these inputs (conjugation.ts for the conjugation engine). See docs/CHECKER.md.
import { damerauLevenshtein } from './distance.ts'
import { normalise, significantAccentDiff } from './normalise.ts'
import type { AccentDiff, CircumflexTense } from './normalise.ts'
import { maxTypoDistance } from './policy.ts'

/** A plausible wrong answer and the rules whose reversal produces it. */
export interface Candidate {
  text: string
  /** Ids of the rules the student got wrong when writing this text; at least one. */
  rules: readonly string[]
}

/**
 * What an answer is checked against. `checkAnswer` normalises and validates a request once per object and field
 * value, so its lists are not changed in place: a changed list is a new list.
 */
export interface CheckRequest<C extends Candidate = Candidate> {
  /** The correct answer as shown to the student. */
  expected: string
  /** Other spellings that are fully correct (je paye next to je paie). */
  alternatives?: readonly string[]
  /** Known wrong answers, in order of preference when several match with the same number of rules. */
  candidates?: readonly C[]
  /**
   * Tenses the proefwerk asks for whose verb endings keep the circumflex on i or u (see `significantAccentDiff`);
   * none when left out.
   */
  circumflexTenses?: readonly CircumflexTense[]
}

interface ResultBase {
  /** The student's answer, normalised. */
  answer: string
  /** The expected answer, normalised. */
  expected: string
}

/**
 * - `exact`: the answer equals the expected answer.
 * - `alternative`: the answer equals an alternative, or the expected answer or an alternative up to the circumflexes
 *   on i and u that the 1990 spelling rectifications make optional (`significantAccentDiff`); `matched` is that
 *   accepted text, normalised.
 * - `accent`: the answer equals the expected answer or an alternative (`matched`, normalised) except for accents
 *   and letter case; `accents` lists those characters, each with the `kind` of difference, leaving out optional
 *   circumflexes. When a candidate equals
 *   the answer exactly, it is `candidate` and its rules are in `rules`, so the rule behind the accent
 *   (stem-acheter: e to è) can be explained.
 * - `diagnosis`: the answer matches a candidate; `rules` are the rules the student got wrong. `accents` lists accent
 *   and case errors on top of the candidate (empty when the answer equals it exactly).
 * - `typo`: the answer is within the typo distance, word by word, of the expected answer or an alternative (`matched`).
 * - `wrong`: nothing matched.
 */
export type CheckResult<C extends Candidate = Candidate> =
  | (ResultBase & { kind: 'exact' })
  | (ResultBase & { kind: 'alternative'; matched: string })
  | (ResultBase & {
      kind: 'accent'
      matched: string
      accents: AccentDiff[]
      candidate: C | null
      rules: readonly string[]
    })
  | (ResultBase & { kind: 'diagnosis'; candidate: C; rules: readonly string[]; accents: AccentDiff[] })
  | (ResultBase & { kind: 'typo'; matched: string; distance: number })
  | (ResultBase & { kind: 'wrong' })

/**
 * Classifies a typed answer. Order: normalise, exact, alternative, accent or case only, diagnosis (a candidate
 * exactly, then a candidate up to accents and case), typo (per word, ignoring case), wrong. Throws on invalid input: an
 * empty expected answer or alternative, a candidate without text or rules, or a candidate that is itself an
 * accepted answer (up to optional circumflexes).
 */
export function checkAnswer<C extends Candidate>(request: CheckRequest<C>, answer: string): CheckResult<C> {
  const { expected, alternatives, accepted, tenses, candidates } = prepare(request)
  const normalised = normalise(answer)
  const base: ResultBase = { answer: normalised, expected }

  if (normalised === expected) return { ...base, kind: 'exact' }
  const alternative = alternatives.find((text) => text === normalised)
  if (alternative !== undefined) return { ...base, kind: 'alternative', matched: alternative }
  const rectified = accepted.find((text) => significantAccentDiff(normalised, text, tenses)?.length === 0)
  if (rectified !== undefined) return { ...base, kind: 'alternative', matched: rectified }

  const exactCandidate = fewestRules(candidates.filter(({ text }) => text === normalised))
  for (const text of accepted) {
    const accents = significantAccentDiff(normalised, text, tenses)
    if (accents !== null) {
      const candidate = exactCandidate?.candidate ?? null
      return { ...base, kind: 'accent', matched: text, accents, candidate, rules: candidate?.rules ?? [] }
    }
  }

  if (exactCandidate !== undefined) {
    const { candidate } = exactCandidate
    return { ...base, kind: 'diagnosis', candidate, rules: candidate.rules, accents: [] }
  }
  const accentCandidates = candidates.flatMap((entry) => {
    const accents = significantAccentDiff(normalised, entry.text, tenses)
    return accents === null ? [] : [{ ...entry, accents }]
  })
  const accentCandidate = fewestRules(accentCandidates)
  if (accentCandidate !== undefined) {
    const { candidate, accents } = accentCandidate
    return { ...base, kind: 'diagnosis', candidate, rules: candidate.rules, accents }
  }

  // A wrong capital on top of a typo costs no extra edit: the answer is "bijna goed" either way.
  let typo: { matched: string; distance: number } | undefined
  for (const text of accepted) {
    const distance = typoDistance(normalised, text)
    if (distance === null) continue
    if (typo === undefined || distance < typo.distance) typo = { matched: text, distance }
  }
  if (typo !== undefined) return { ...base, kind: 'typo', ...typo }

  return { ...base, kind: 'wrong' }
}

/** What `checkAnswer` derives from a request alone: its texts normalised and its candidates validated. */
interface PreparedRequest<C extends Candidate> {
  /** The request fields this was derived from; a request whose fields are replaced is prepared again. */
  source: Required<CheckRequest<C>>
  expected: string
  alternatives: string[]
  accepted: string[]
  tenses: readonly CircumflexTense[]
  candidates: { candidate: C; text: string }[]
}

/** The value of a list the request leaves out, shared so that the prepared request still matches its source. */
const NONE: readonly never[] = []

/** Prepared requests by request object: a generated item is checked once per answer and per distractor. */
const prepared = new WeakMap<CheckRequest<Candidate>, PreparedRequest<Candidate>>()

/** Normalises and validates a request once per request object, throwing on invalid input (see `checkAnswer`). */
function prepare<C extends Candidate>(request: CheckRequest<C>): PreparedRequest<C> {
  const source: Required<CheckRequest<C>> = {
    expected: request.expected,
    alternatives: request.alternatives ?? NONE,
    candidates: request.candidates ?? NONE,
    circumflexTenses: request.circumflexTenses ?? NONE,
  }
  const cached = prepared.get(request) as PreparedRequest<C> | undefined
  if (
    cached !== undefined &&
    cached.source.expected === source.expected &&
    cached.source.alternatives === source.alternatives &&
    cached.source.candidates === source.candidates &&
    cached.source.circumflexTenses === source.circumflexTenses
  ) {
    return cached
  }
  const expected = normaliseRequired(source.expected, 'expected answer')
  const alternatives = source.alternatives.map((text, i) => normaliseRequired(text, `alternative ${i}`))
  const accepted = [expected, ...alternatives]
  const tenses = source.circumflexTenses
  const candidates = source.candidates.map((candidate, i) => {
    const text = normaliseRequired(candidate.text, `candidate ${i}`)
    if (candidate.rules.length === 0 || candidate.rules.some((rule) => typeof rule !== 'string' || rule === '')) {
      throw new Error(`candidate ${i} ("${candidate.text}") needs at least one non-empty rule id`)
    }
    if (accepted.some((correct) => significantAccentDiff(text, correct, tenses)?.length === 0)) {
      throw new Error(`candidate ${i} ("${candidate.text}") is an accepted answer, so it cannot be a mistake`)
    }
    return { candidate, text }
  })
  const result: PreparedRequest<C> = { source, expected, alternatives, accepted, tenses, candidates }
  prepared.set(request, result)
  return result
}

/**
 * The edit distance of `answer` to the accepted `text` when it is a typo of it, otherwise null. Both are normalised
 * and compared ignoring letter case. The tolerance is per word, so a short word that carries grammar (au, aux, il,
 * ils) is never a typo of another word. With the same number of words, every differing word must be within
 * `maxTypoDistance` of its own expected length, and the distance is the sum over the words. With a different number
 * of words, only one space too many or too few counts (jemange for je mange): the letters are the same.
 */
function typoDistance(answer: string, text: string): number | null {
  const given = answer.toLowerCase().split(' ')
  const wanted = text.toLowerCase().split(' ')
  if (given.length !== wanted.length) {
    return Math.abs(given.length - wanted.length) === 1 && given.join('') === wanted.join('') ? 1 : null
  }
  let total = 0
  for (const [i, word] of wanted.entries()) {
    if (given[i] === word) continue
    const distance = damerauLevenshtein(given[i], word)
    if (distance > maxTypoDistance(Array.from(word).length)) return null
    total += distance
  }
  return total
}

function normaliseRequired(text: string, what: string): string {
  const normalised = normalise(text)
  if (normalised === '') throw new Error(`${what} is empty after normalisation: "${text}"`)
  return normalised
}

/** The entry with the fewest rules; the first one on a tie, so the caller's order decides. */
function fewestRules<E extends { candidate: Candidate }>(entries: readonly E[]): E | undefined {
  let best: E | undefined
  for (const entry of entries) {
    if (best === undefined || entry.candidate.rules.length < best.candidate.rules.length) best = entry
  }
  return best
}
