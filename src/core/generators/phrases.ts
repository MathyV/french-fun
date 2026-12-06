// The phrases generator: the expressions of the actes de parole in phrases.json. A phrase is translated from Dutch to
// French (choice, match pair, tiles or typed), and a question with answers is also asked as "what do you answer?"
// (choice, or in a chat with Coco: choice or tiles).
// Slots are filled with words from vocab.json each time an item is built.
// Node-runnable (see src/core/content/schema.ts). See docs/CONTENT-SCHEMA.md "phrases".
import * as v from 'valibot'
import { normalise } from '../checker/index.ts'
import { fr } from '../content/mixed-text.ts'
import type { Exercise, Phrase, ProefwerkContent, VocabItem } from '../content/schema.ts'
import { fillText, linkedWords, slotBase, slotOrder } from '../content/slots.ts'
import type { SlotWords } from '../content/slots.ts'
import { withListen } from './answer.ts'
import { ItemsPerRoundSchema } from './common.ts'
import { defineGenerator } from './define.ts'
import { pick, shuffle } from './rng.ts'
import { tileSet, tilesOf, tokenise } from './tiles.ts'
import type { TileSet } from './tiles.ts'
import type { Distractor, Item, ItemKey, Rng, Seed } from './types.ts'

const ConfigSchema = v.strictObject({
  itemsPerRound: ItemsPerRoundSchema,
  /** Whether a phrase with `answers` is also asked as a question to answer, besides its translation. */
  replies: v.optional(v.boolean(), true),
})

type Config = v.InferOutput<typeof ConfigSchema>

const PHRASE = 'phrase:'
const REPLY = 'phrase-reply:'

/** Choice needs this many wrong options. */
const MIN_DISTRACTORS = 3
/** Distractors an item carries at most, most plausible first. */
const MAX_DISTRACTORS = 6

const PHRASE_INTERACTIONS = ['choice', 'match', 'type'] as const
const PHRASE_TILE_INTERACTIONS = ['choice', 'match', 'tiles', 'type'] as const
const REPLY_INTERACTIONS = ['choice'] as const
const REPLY_CHAT_INTERACTIONS = ['choice', 'chat'] as const
const REPLY_CHAT_TILE_INTERACTIONS = ['choice', 'tiles', 'chat'] as const

export const phrasesGenerator = defineGenerator<Config>({
  name: 'phrases',
  configSchema: ConfigSchema,
  interactions: [...PHRASE_TILE_INTERACTIONS, 'chat', 'listen'],
  seeds,
  build,
})

function seeds(content: ProefwerkContent, exercise: Exercise, config: Config): Seed[] {
  const replies = config.replies && exercise.interactions.includes('choice')
  return selected(content, exercise).flatMap((phrase) => [
    { key: `${PHRASE}${phrase.id}`, topic: phrase.topic, rules: [] },
    ...(replies && phrase.answers !== undefined ? [{ key: `${REPLY}${phrase.id}`, topic: phrase.topic, rules: [] }] : []),
  ])
}

/** The phrases of the exercise's topic, or all phrases for an exercise without one. */
function selected(content: ProefwerkContent, exercise: Exercise): Phrase[] {
  return content.phrases.filter((phrase) => exercise.topic === undefined || phrase.topic === exercise.topic)
}

function build(content: ProefwerkContent, exercise: Exercise, config: Config, key: ItemKey, rng: Rng): Item {
  if (!seeds(content, exercise, config).some((seed) => seed.key === key)) throw new Error(`unknown item key "${key}"`)
  const context = contextOf(content)
  if (key.startsWith(REPLY)) return buildReply(context, exercise, key, phraseOf(context, key.slice(REPLY.length)), rng)
  return buildPhrase(context, exercise, key, phraseOf(context, key.slice(PHRASE.length)), rng)
}

interface Context {
  content: ProefwerkContent
  vocab: ReadonlyMap<string, VocabItem>
  phrases: ReadonlyMap<string, Phrase>
  /** The option key (see `option`) per text, filled on first use: a build compares the texts of many filled phrases. */
  options: Map<string, string>
}

const contexts = new WeakMap<ProefwerkContent, Context>()

function contextOf(content: ProefwerkContent): Context {
  let context = contexts.get(content)
  if (context === undefined) {
    context = {
      content,
      vocab: new Map(content.vocab.map((item) => [item.id, item])),
      phrases: new Map(content.phrases.map((phrase) => [phrase.id, phrase])),
      options: new Map(),
    }
    contexts.set(content, context)
  }
  return context
}

function phraseOf(context: Context, id: string): Phrase {
  const phrase = context.phrases.get(id)
  if (phrase === undefined) throw new Error(`unknown phrase "${id}"`)
  return phrase
}

/** A phrase with a word in every slot, in French and in Dutch. */
interface Filled {
  phrase: Phrase
  fr: string
  nl: string
  words: SlotWords
}

/**
 * Fills every slot of `phrase` with a different word: the word in `fixed` for a slot listed there, else the first
 * word of `prefer` that the slot lists and that is still free, else a random free word of the slot.
 */
function fill(context: Context, phrase: Phrase, rng: Rng, fixed: SlotWords = new Map(), prefer: readonly VocabItem[] = []): Filled {
  const slots = phrase.slots ?? {}
  const words = new Map<string, VocabItem>()
  const used = new Set([...fixed.values()].map((word) => word.id))
  for (const name of slotOrder(phrase.fr)) {
    const given = fixed.get(name)
    if (given !== undefined) {
      words.set(name, given)
      continue
    }
    const free = slots[name].vocab.filter((id) => !used.has(id))
    const preferred = prefer.find((word) => free.includes(word.id))
    const id = preferred?.id ?? pick(free, rng)
    const word = context.vocab.get(id)
    if (word === undefined) throw new Error(`phrase "${phrase.id}": unknown vocab id "${id}"`)
    used.add(id)
    words.set(name, word)
  }
  return { phrase, fr: frenchSpacing(fillText(phrase.fr, words, 'fr')), nl: fillText(phrase.nl, words, 'nl'), words }
}

/**
 * The space French puts before ? ! : ; as a no-break space, so a line never starts with the mark (Quel est ton pays
 * d'origine ?). The checker reads it as any space.
 */
function frenchSpacing(text: string): string {
  return text.replace(/ ([?!:;])/g, '\u00a0$1')
}

/** How options are told apart: texts that differ only in punctuation or the case of a sentence start look alike. */
function option(context: Context, text: string): string {
  let key = context.options.get(text)
  if (key === undefined) {
    key = normalise(text).toLowerCase()
    context.options.set(text, key)
  }
  return key
}

/**
 * The distinct words of a text as options compare them, split at spaces and apostrophes, leaving out words of one or
 * two letters (je, l, en, au), which most sentences share.
 */
function wordsOf(context: Context, text: string): string[] {
  return [...new Set(option(context, text).split(/[\s']+/).filter((word) => word.length > 2))]
}

/** The items of both lists, taken from each in turn. */
function interleave<T>(a: readonly T[], b: readonly T[]): T[] {
  const result: T[] = []
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) result.push(a[i])
    if (i < b.length) result.push(b[i])
  }
  return result
}

/**
 * The same sentence without the stressed Moi in front (J'aime aller en vacances en France.): the Dutch prompt does
 * not show it, and the sentence is just as right without it. Null when the phrase does not start with Moi, je or
 * Moi, j'.
 */
function withoutMoi(fr: string): string | null {
  const match = /^Moi, (?=je |j')/.exec(fr)
  if (match === null) return null
  const rest = fr.slice(match[0].length)
  return rest.charAt(0).toUpperCase() + rest.slice(1)
}

/**
 * Dutch to French. Accepted besides the phrase: its alternatives (another word order), every other phrase and its
 * alternatives whose Dutch, filled with the same words, is the same text (Et toi ? for En jij? in two situations),
 * and each of these without a leading Moi,. Wrong options are
 * other phrases, filled with the answer's words where they fit, taken in turn from those that hold one of the
 * answer's words and from the rest; each list runs same situation, same topic, other topics, and within each by the
 * words shared with the answer, so the options read alike and differ in what the Dutch asks.
 */
function buildPhrase(context: Context, exercise: Exercise, key: ItemKey, phrase: Phrase, rng: Rng): Item {
  const own = fill(context, phrase, rng)
  const sameDutch = context.content.phrases.flatMap((other) => {
    if (other === phrase) return []
    const names = slotOrder(other.fr)
    const slots = other.slots ?? {}
    if (!names.every((name) => own.words.has(name) && slots[name].vocab.includes(own.words.get(name)?.id ?? ''))) return []
    const words = new Map(names.map((name) => [name, own.words.get(name) as VocabItem]))
    if (option(context, fillText(other.nl, words, 'nl')) !== option(context, own.nl)) return []
    return [other.fr, ...(other.alternatives ?? [])].map((fr) => frenchSpacing(fillText(fr, words, 'fr')))
  })
  const ownAlternatives = (phrase.alternatives ?? []).map((fr) => frenchSpacing(fillText(fr, own.words, 'fr')))
  const accepted = new Set([option(context, own.fr)])
  const alternatives: string[] = []
  for (const text of [own.fr, ...ownAlternatives, ...sameDutch].flatMap((fr) => [fr, withoutMoi(fr) ?? fr])) {
    if (accepted.has(option(context, text))) continue
    accepted.add(option(context, text))
    alternatives.push(text)
  }

  const prefer = [...own.words.values()]
  const others = context.content.phrases.filter((other) => other !== phrase)
  const tiers = [
    others.filter((other) => other.situation === phrase.situation),
    others.filter((other) => other.situation !== phrase.situation && other.topic === phrase.topic),
    others.filter((other) => other.topic !== phrase.topic),
  ]
  const ownWords = wordsOf(context, own.fr)
  const ranked = tiers.flatMap((tier) => {
    const filled = shuffle(tier, rng).map((other) => fill(context, other, rng, new Map(), prefer))
    const shared = new Map(filled.map((f) => [f, wordsOf(context, f.fr).filter((word) => ownWords.includes(word)).length]))
    return filled.sort((a, b) => (shared.get(b) ?? 0) - (shared.get(a) ?? 0))
  })
  const sameWord = ranked.filter((filled) => prefer.some((word) => [...filled.words.values()].includes(word)))
  const rest = ranked.filter((filled) => !sameWord.includes(filled))
  const candidates = interleave(sameWord, rest).filter((filled) => option(context, filled.nl) !== option(context, own.nl))
  const distractors = distinct(context, candidates, accepted)
  // A sentence of four words or more is also built from tiles; the words of the other options are the last source
  // of wrong tiles.
  const tiles = tileSet(own.fr, [], tilesOf(distractors.map((distractor) => distractor.text)))

  return {
    key,
    topic: phrase.topic,
    exerciseId: exercise.id,
    prompt: { kind: 'translate', from: 'nl', text: own.nl },
    check: { expected: own.fr, ...(alternatives.length === 0 ? {} : { alternatives }) },
    derivation: [],
    rules: [],
    distractors: enough(key, distractors),
    pair: { left: own.nl, right: own.fr },
    french: own.fr,
    // The item reads its own answer, so it can also be typed from what a French voice reads.
    ...(tiles === null
      ? { interactions: withListen(PHRASE_INTERACTIONS, own.fr) }
      : { tiles, interactions: withListen(PHRASE_TILE_INTERACTIONS, own.fr) }),
  }
}

/**
 * A question and the answer to choose. The question's slots are filled at random; the answer is one of its answers
 * that can repeat the question's words (linkedWords), with those words. The wrong options are answers to other
 * questions that are not about the same kind of word: an answer that shares a slot base with any answer of this
 * question (a country, an activity) could answer it too. First those of the same situation that have slots (an
 * answer without slots in the same situation, such as Moi aussi, could fit the conversation), then those of the
 * same topic, then the others.
 *
 * When the exercise lists chat, the item is asked in a chat with Coco: chosen, or built from tiles when the answer has
 * enough words (the words of the wrong options are the last source of wrong tiles). Every answer that fits the
 * question and can be built from the tiles is accepted (fittingReplies), not only the drawn one.
 */
function buildReply(context: Context, exercise: Exercise, key: ItemKey, question: Phrase, rng: Rng): Item {
  const asked = fill(context, question, rng)
  const offered = new Map(shuffle([...asked.words], rng))
  const own = (question.answers ?? []).map((id) => phraseOf(context, id))
  const fitting = own.flatMap((answer) => {
    const linked = linkedWords(offered, answer)
    return linked === null ? [] : [{ answer, linked }]
  })
  if (fitting.length === 0) throw new Error(`no answer of "${question.id}" fits "${asked.fr}"`)
  const chosen = pick(fitting, rng)
  const answer = fill(context, chosen.answer, rng, chosen.linked)

  const ownIds = new Set([question.id, ...own.map((phrase) => phrase.id)])
  const ownBases = new Set(own.flatMap((phrase) => Object.keys(phrase.slots ?? {}).map(slotBase)))
  const pool = new Map<string, Phrase>()
  for (const other of context.content.phrases) {
    if (other === question || other.answers === undefined) continue
    for (const id of other.answers) {
      const candidate = phraseOf(context, id)
      if (ownIds.has(candidate.id)) continue
      if (Object.keys(candidate.slots ?? {}).some((name) => ownBases.has(slotBase(name)))) continue
      pool.set(candidate.id, candidate)
    }
  }
  const candidates = [...pool.values()]
  const tiers = [
    candidates.filter((other) => other.situation === question.situation && other.slots !== undefined),
    candidates.filter((other) => other.situation !== question.situation && other.topic === question.topic),
    candidates.filter((other) => other.topic !== question.topic),
  ]
  const distractors = distinct(
    context,
    tiers.flatMap((tier) => shuffle(tier, rng)).map((other) => fill(context, other, rng)),
    new Set([option(context, answer.fr)]),
  )

  const chat = exercise.interactions.includes('chat')
  const tiles = chat ? tileSet(answer.fr, [], tilesOf(distractors.map((distractor) => distractor.text))) : null
  const accepted = new Set([option(context, answer.fr)])
  const alternatives: string[] = []
  for (const text of tiles === null ? [] : fittingReplies(context, offered, own, tiles)) {
    if (accepted.has(option(context, text))) continue
    accepted.add(option(context, text))
    alternatives.push(text)
  }

  return {
    key,
    topic: question.topic,
    exerciseId: exercise.id,
    prompt: { kind: 'reply', text: asked.fr, nl: asked.nl, situation: question.situation },
    check: { expected: answer.fr, ...(alternatives.length === 0 ? {} : { alternatives }) },
    derivation: [],
    rules: [],
    distractors: enough(key, distractors),
    why: `${fr(answer.fr)} = ${answer.nl}`,
    french: answer.fr,
    ...(!chat
      ? { interactions: REPLY_INTERACTIONS }
      : tiles === null
        ? { interactions: REPLY_CHAT_INTERACTIONS }
        : { tiles, interactions: REPLY_CHAT_TILE_INTERACTIONS }),
  }
}

/** How tiles are counted: in lower case, as tokenise lowers the first word of a sentence. */
function tileCounts(tiles: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const tile of tiles) counts.set(tile.toLowerCase(), (counts.get(tile.toLowerCase()) ?? 0) + 1)
  return counts
}

/** Whether every tile of `text` is among `available`, each as often as it is there. */
function buildable(text: string, available: ReadonlyMap<string, number>): boolean {
  const needed = tileCounts(tokenise(text))
  return [...needed].every(([tile, count]) => (available.get(tile) ?? 0) >= count)
}

/**
 * Every sentence that answers the question asked with `offered` and that can be built from `tiles`: each answer of
 * the question (own) and its alternatives, with and without a leading Moi, filled in every way that fits. The first
 * answer slot of a slot base the question has takes one of the question's words of that base that it lists (as
 * linkedWords links it), any other slot any word it lists; the words of one sentence differ.
 */
function fittingReplies(context: Context, offered: SlotWords, own: readonly Phrase[], tiles: TileSet): string[] {
  const available = tileCounts([...tiles.answer, ...tiles.distractors])
  const texts: string[] = []
  for (const answer of own) {
    const slots = answer.slots ?? {}
    const linkedBases = new Set<string>()
    const choices = slotOrder(answer.fr).map((name) => {
      const base = slotBase(name)
      const asked = [...offered].filter(([slot]) => slotBase(slot) === base).map(([, word]) => word)
      const linked = asked.length > 0 && !linkedBases.has(base)
      if (linked) linkedBases.add(base)
      const words = linked
        ? asked.filter((word) => slots[name].vocab.includes(word.id))
        : slots[name].vocab.map((id) => {
            const word = context.vocab.get(id)
            if (word === undefined) throw new Error(`phrase "${answer.id}": unknown vocab id "${id}"`)
            return word
          })
      return { name, words: words.filter((word) => buildable(word.fr, available)) }
    })
    const fillings = (at: number, chosen: Map<string, VocabItem>): void => {
      if (at === choices.length) {
        for (const frame of [answer.fr, ...(answer.alternatives ?? [])]) {
          const text = frenchSpacing(fillText(frame, chosen, 'fr'))
          for (const variant of [text, withoutMoi(text)]) if (variant !== null && buildable(variant, available)) texts.push(variant)
        }
        return
      }
      const { name, words } = choices[at]
      for (const word of words) {
        if ([...chosen.values()].includes(word)) continue
        fillings(at + 1, new Map(chosen).set(name, word))
      }
    }
    fillings(0, new Map())
  }
  return texts
}

/** One distractor per option text, never an accepted one, each with its Dutch meaning; capped. */
function distinct(context: Context, candidates: readonly Filled[], accepted: ReadonlySet<string>): Distractor[] {
  const seen = new Set(accepted)
  const result: Distractor[] = []
  for (const filled of candidates) {
    const text = option(context, filled.fr)
    if (seen.has(text)) continue
    seen.add(text)
    result.push({ text: filled.fr, rules: [], gloss: { fr: filled.fr, nl: filled.nl } })
    if (result.length === MAX_DISTRACTORS) break
  }
  return result
}

function enough(key: string, distractors: Distractor[]): Distractor[] {
  if (distractors.length < MIN_DISTRACTORS) {
    throw new Error(`item "${key}" has ${distractors.length} wrong options; a choice needs ${MIN_DISTRACTORS}`)
  }
  return distractors
}
