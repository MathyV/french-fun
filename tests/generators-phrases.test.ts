// The phrases generator on small changes of the fixture and on the real proefwerk-1 content.
import { describe, expect, it } from 'vitest'
import { checkAnswer, normalise } from '../src/core/checker/index.ts'
import { validateContentTree } from '../src/core/content/validate.ts'
import type { Exercise, Phrase, ProefwerkContent, VocabItem } from '../src/core/content/schema.ts'
import { checkExercise, checkItemAnswer, GENERATOR_MODULES, joinTiles, mulberry32, prepareExercise, tokenise } from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import { TEST_GENERATORS } from './support/test-generator.ts'

function load(glob: Record<string, string>, prefix: string): ProefwerkContent {
  const files = new Map(Object.entries(glob).map(([key, text]) => [key.slice(prefix.length), text]))
  return validateContentTree(files, { generators: TEST_GENERATORS }).proefwerken[0]
}

const fixture = load(
  import.meta.glob<string>('./fixtures/content/**/*.json', { query: '?raw', import: 'default', eager: true }),
  './fixtures/content/',
)
const real = load(
  import.meta.glob<string>('../content/**/*.json', { query: '?raw', import: 'default', eager: true }),
  '../content/',
)

function exercise(config: Record<string, unknown> = {}, fields: Partial<Exercise> = {}): Exercise {
  return {
    id: 'zinnen',
    title: 'Zinnen',
    icon: '💬',
    generator: 'phrases',
    interactions: ['choice', 'match', 'type'],
    config,
    baseXp: 8,
    ...fields,
  }
}

function build(content: ProefwerkContent, ex: Exercise, key: string, seed = 1): Item {
  return prepareExercise(content, ex).build(key, mulberry32(seed))
}

const vocab = new Map(real.vocab.map((item) => [item.id, item]))
const phrase = (id: string): Phrase => {
  const found = real.phrases.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`no phrase ${id}`)
  return found
}
/** The words of a slot list that occur in a text, in the given language. */
const wordsIn = (text: string, ids: readonly string[], lang: 'fr' | 'nl'): VocabItem[] =>
  ids.map((id) => vocab.get(id) as VocabItem).filter((word) => text.includes(word[lang]))

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1)

/** The fixture with a few phrases of one situation more, so items have enough wrong options. */
const film: ProefwerkContent = {
  ...fixture,
  phrases: [
    ...fixture.phrases,
    { id: 'film-goed', fr: 'Ce film est bon.', nl: 'Deze film is goed.', situation: 'Een film aanraden of afraden', topic: 'film', page: 106 },
    { id: 'film-top', fr: 'Moi, je trouve ce film top.', nl: 'Ik vind deze film top.', situation: 'Een film aanraden of afraden', topic: 'film', page: 106 },
    { id: 'film-super', fr: 'Ce film est super.', nl: 'Ik vind deze film top.', situation: 'Een film aanraden of afraden', topic: 'film', page: 106 },
  ],
}

describe('phrases generator on the fixture', () => {
  it('is registered and needs no rule card', () => {
    expect(GENERATOR_MODULES.phrases?.name).toBe('phrases')
    // The fixture has one question, so its answer has no wrong options from other questions.
    expect(checkExercise(film, exercise({ replies: false }, { topic: 'film' }))).toEqual([])
    expect(checkExercise(film, exercise({}, { topic: 'film' }))).toEqual([
      {
        path: [],
        message: 'item "phrase-reply:film-aanraden-vraag" cannot be built: item "phrase-reply:film-aanraden-vraag" has 0 wrong options; a choice needs 3',
      },
    ])
  })

  it('keys a phrase by its id and a question to answer by its id too', () => {
    expect(prepareExercise(film, exercise()).seeds.map((seed) => seed.key)).toEqual([
      'phrase:film-aanraden-vraag',
      'phrase-reply:film-aanraden-vraag',
      'phrase:film-aanraden',
      'phrase:film-afraden',
      'phrase:film-goed',
      'phrase:film-top',
      'phrase:film-super',
    ])
    expect(prepareExercise(film, exercise()).seeds[0]).toEqual({ key: 'phrase:film-aanraden-vraag', topic: 'film', rules: [] })
  })

  it('asks no question to answer without choice or with replies switched off', () => {
    const keys = (ex: Exercise) => prepareExercise(film, ex).seeds.map((seed) => seed.key)
    expect(keys(exercise({ replies: false }))).not.toContain('phrase-reply:film-aanraden-vraag')
    expect(keys(exercise({}, { interactions: ['match', 'type'] }))).not.toContain('phrase-reply:film-aanraden-vraag')
  })

  it('rejects an unknown config field and an unknown key', () => {
    expect(checkExercise(film, exercise({ antwoorden: true }))).toContainEqual({ path: ['config', 'antwoorden'], message: expect.any(String) })
    expect(() => build(film, exercise(), 'phrase:bestaat-niet')).toThrow(/unknown item key/)
  })

  it('translates from Dutch to French with the slot filled in both, as choice, match pair or typed', () => {
    const item = build(film, exercise(), 'phrase:film-aanraden')
    expect(item).toMatchObject({
      prompt: { kind: 'translate', from: 'nl', text: 'Ik raad deze film aan omdat hij grappig is.' },
      check: { expected: "Je recommande ce film parce qu'il est drôle." },
      pair: { left: 'Ik raad deze film aan omdat hij grappig is.', right: "Je recommande ce film parce qu'il est drôle." },
      french: "Je recommande ce film parce qu'il est drôle.",
      rules: [],
      derivation: [],
      interactions: ['choice', 'match', 'tiles', 'type', 'listen'],
      tiles: {
        answer: ['je', 'recommande', 'ce', 'film', 'parce', "qu'", 'il', 'est', 'drôle'],
        distractors: ['a', 'que', 'cette'],
      },
    })
  })

  it('accepts the alternatives of a phrase, filled with the same words', () => {
    const content = {
      ...film,
      phrases: film.phrases.map((phrase) =>
        phrase.id === 'film-aanraden' ? { ...phrase, alternatives: ["Parce qu'il est {reason}, je recommande ce film."] } : phrase,
      ),
    }
    const item = build(content, exercise(), 'phrase:film-aanraden')
    expect(item.check.alternatives).toContain("Parce qu'il est drôle, je recommande ce film.")
  })

  it('accepts another phrase with the same Dutch, and a phrase without its leading Moi,', () => {
    const top = build(film, exercise(), 'phrase:film-top')
    expect(top.check).toEqual({
      expected: 'Moi, je trouve ce film top.',
      alternatives: ['Je trouve ce film top.', 'Ce film est super.'],
    })
    expect(top.distractors.map((d) => d.text)).not.toContain('Ce film est super.')
  })

  it('offers phrases of the same situation first, each with its meaning', () => {
    const item = build(film, exercise(), 'phrase:film-goed')
    expect(item.distractors.length).toBeGreaterThanOrEqual(3)
    expect(item.distractors.every((d) => d.rules.length === 0 && d.gloss?.fr === d.text)).toBe(true)
  })

  it('throws when there are fewer than three wrong options', () => {
    expect(() => build(fixture, exercise(), 'phrase:film-aanraden')).toThrow(/has 2 wrong options; a choice needs 3/)
  })
})

describe('typed sentences', () => {
  const item = build(real, exercise(), 'phrase:activiteit-vraag')
  const expected = item.check.expected

  it('accept the sentence without final punctuation, without the French space, with curly apostrophes or no commas', () => {
    expect(expected).toMatch(/^Et toi\u00a0\? Tu aimes .+\u00a0\?$/)
    const spaced = expected.replaceAll('\u00a0', ' ')
    for (const answer of [spaced.replace(/ \?$/, ''), spaced.replaceAll(' ?', '?'), spaced.replace('Et toi ? Tu', 'et toi? tu')]) {
      expect(checkAnswer(item.check, answer).kind).toBe('exact')
    }
    const camp = build(real, exercise(), 'phrase:kamp-interessant')
    expect(camp.check.expected).toContain('intéressant\u00a0: on')
    expect(checkAnswer(camp.check, camp.check.expected.replace('\u00a0:', ':').replace(/\.$/, '')).kind).toBe('exact')
    expect(checkAnswer(camp.check, camp.check.expected.replace('\u00a0:', ' :')).kind).toBe('exact')
    const reasons = build(real, exercise(), 'phrase:droomland-cultuur')
    expect(checkAnswer(reasons.check, 'je l’aime pour sa culture').kind).toBe('exact')
    const moi = build(real, exercise(), 'phrase:vakantie-met-familie')
    expect(checkAnswer(moi.check, 'Moi j’aime aller en vacances avec ma famille').kind).toBe('exact')
    expect(checkAnswer(moi.check, "J'aime aller en vacances avec ma famille.").kind).toBe('alternative')
  })

  it('still marks a missing accent', () => {
    const plain = build(real, exercise(), 'phrase:kamp-interesse-sport')
    expect(checkAnswer(plain.check, 'Je suis interesse par le sport.').kind).toBe('accent')
  })
})

describe('slots on the real content', () => {
  it('fill French and Dutch with the same word, and the key does not depend on the word', () => {
    const words = new Set<string>()
    for (const seed of SEEDS) {
      const item = build(real, exercise({}, { topic: 'd1-er1-voorstellen' }), 'phrase:kom-uit-du', seed)
      expect(item.key).toBe('phrase:kom-uit-du')
      const ids = phrase('kom-uit-du').slots?.pays.vocab ?? []
      const [fr] = wordsIn(item.check.expected, ids, 'fr')
      expect(item.check.expected).toBe(`Je viens du ${fr.fr}.`)
      expect(item.prompt).toEqual({ kind: 'translate', from: 'nl', text: `Ik kom uit ${fr.nl}.` })
      words.add(fr.id)
    }
    expect(words.size).toBeGreaterThan(1)
  })

  it('give the slots of one phrase different words', () => {
    for (const seed of SEEDS) {
      const talen = build(real, exercise(), 'phrase:spreek-twee-talen', seed).check.expected
      const [, first, second] = /^Je parle le (.+) et le (.+)\.$/.exec(talen) ?? []
      expect(first).not.toBe(second)
      const kamp = build(real, exercise(), 'phrase:kamp-activiteiten', seed).check.expected
      const [, one, two] = /sont (.+) et (.+)\.$/.exec(kamp) ?? []
      expect(one).not.toBe(two)
    }
  })
})

describe('questions to answer on the real content', () => {
  const ex = exercise()

  it('shows the French question with its Dutch meaning and situation, and offers one of its answers', () => {
    const question = phrase('vakantie-wie-vraag')
    const answers = (question.answers ?? []).map((id) => phrase(id).fr)
    for (const seed of SEEDS) {
      const item = build(real, ex, 'phrase-reply:vakantie-wie-vraag', seed)
      expect(item.prompt).toEqual({ kind: 'reply', text: question.fr.replace(' ?', '\u00a0?'), nl: question.nl, situation: question.situation })
      expect(answers).toContain(item.check.expected)
      expect(item.interactions).toEqual(['choice'])
      expect(item.pair).toBeUndefined()
      expect(item.why).toBe(`*${item.check.expected}* = ${phrase(real.phrases.find((p) => p.fr === item.check.expected)?.id ?? '').nl}`)
    }
  })

  it('answers with a word of the question', () => {
    for (const seed of SEEDS) {
      const item = build(real, ex, 'phrase-reply:voorkeur-land-vraag', seed)
      if (item.prompt.kind !== 'reply') throw new Error('expected a reply prompt')
      const ids = phrase('voorkeur-land').slots?.pays.vocab ?? []
      const [chosen] = wordsIn(item.check.expected, ids, 'fr')
      expect(item.prompt.text).toContain(` en ${chosen.fr}`)

      const activity = build(real, ex, 'phrase-reply:activiteit-vraag', seed)
      if (activity.prompt.kind !== 'reply') throw new Error('expected a reply prompt')
      const asked = /Tu aimes (.+)\s\?$/.exec(activity.prompt.text)?.[1] ?? ''
      // The asked activity comes first in the answer: J'aime bien X, je n'aime pas X, Je n'aime pas X, je préfère Y.
      expect(activity.check.expected).toMatch(new RegExp(`^(J'aime bien|Pas du tout, je n'aime pas|Je n'aime pas) ${asked}[.,]`))
    }
  })

  it('never offers an answer of the same question, nor an answer about the same kind of word', () => {
    const frame = (p: Phrase) => new RegExp(`^${p.fr.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[a-zA-Z0-9]+\}/g, '.+').replace(/ /g, '\\s')}$`)
    const bases = (p: Phrase) => Object.keys(p.slots ?? {}).map((name) => name.replace(/[0-9]+$/, ''))
    for (const question of real.phrases.filter((p) => p.answers !== undefined)) {
      const own = (question.answers ?? []).map(phrase)
      const ownBases = new Set(own.flatMap(bases))
      const forbidden = real.phrases.filter((p) => own.includes(p) || bases(p).some((base) => ownBases.has(base))).map(frame)
      for (const seed of SEEDS.slice(0, 10)) {
        for (const distractor of build(real, ex, `phrase-reply:${question.id}`, seed).distractors) {
          expect(forbidden.filter((pattern) => pattern.test(distractor.text))).toEqual([])
        }
      }
    }
  })
})

describe('phrases generator on the real proefwerk-1 content', () => {
  const exercises = real.exercises.filter((candidate) => candidate.generator === 'phrases')

  it('has one valid exercise per phrase topic', () => {
    expect(exercises.map((candidate) => candidate.topic).sort()).toEqual([...new Set(real.phrases.map((p) => p.topic))].sort())
    for (const candidate of exercises) expect(checkExercise(real, candidate)).toEqual([])
  })

  it('yields these seeds per topic', () => {
    const counts = Object.fromEntries(exercises.map((candidate) => [candidate.topic, prepareExercise(real, candidate).seeds.length]))
    expect(counts).toEqual({
      'd1-er1-droombestemming': 38,
      'd1-er1-voorstellen': 27,
      'd1-er3-voorkeur-kamp': 14,
      'd1-er3-ideale-activiteiten': 10,
      'd1-er3-vakantie-verleden': 9,
      'd2-er1-film-kiezen': 33,
      'd2-er1-film-aanbevelen': 13,
    })
  })

  it('builds every seed with an exact answer and at least three distinct wrong options that are not accepted', () => {
    const all = prepareExercise(real, exercise())
    for (const seed of all.seeds) {
      for (const rng of SEEDS.slice(0, 5)) {
        const item = all.build(seed.key, mulberry32(rng))
        expect(checkAnswer(item.check, item.check.expected).kind).toBe('exact')
        const texts = item.distractors.map((d) => normalise(d.text).toLowerCase())
        expect(texts.length).toBeGreaterThanOrEqual(3)
        expect(new Set(texts).size).toBe(texts.length)
        for (const distractor of item.distractors) {
          expect(['exact', 'alternative', 'accent']).not.toContain(checkAnswer(item.check, distractor.text).kind)
        }
        expect(item.french).toBe(item.check.expected)
        expect(item.check.expected).not.toMatch(/[{}]/)
        expect(item.prompt.kind === 'translate' || item.prompt.kind === 'reply').toBe(true)
      }
    }
  })
})

describe('questions in a chat with Coco on the real content', () => {
  const chat = exercise({}, { interactions: ['choice', 'match', 'tiles', 'type', 'chat'] })
  const bySeed = (key: string) => SEEDS.slice(0, 10).map((seed) => build(real, chat, key, seed))
  const frame = (fr: string) =>
    new RegExp(`^(Moi, )?${fr.replace(/^Moi, /, '').replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[a-zA-Z0-9]+\}/g, '.+').replace(/ /g, '\\s')}$`, 'i')

  it('lists chat and tiles only when the exercise lists chat', () => {
    const item = build(real, chat, 'phrase-reply:vakantie-waar-vraag')
    expect(item.interactions).toEqual(['choice', 'tiles', 'chat'])
    expect(joinTiles(item.tiles!.answer)).toBe(item.check.expected.replace(/[.?!]$/, '').replace(/,/g, ''))
    expect(build(real, exercise(), 'phrase-reply:vakantie-waar-vraag').tiles).toBeUndefined()
  })

  it('accepts every fitting answer that the tiles can build: without Moi, and in another word order', () => {
    for (const item of bySeed('phrase-reply:vakantie-waar-vraag')) {
      const withoutMoi = item.tiles!.answer.filter((tile) => tile !== 'moi')
      expect(checkItemAnswer(item, joinTiles(withoutMoi)).kind, item.check.expected).toBe('alternative')
    }
    for (const item of bySeed('phrase-reply:kamp-keuze-vraag')) {
      const two = /sont (.+) et (.+)\.$/.exec(item.check.expected)
      if (two === null) continue
      const swapped = item.check.expected.replace(`${two[1]} et ${two[2]}`, `${two[2]} et ${two[1]}`)
      expect(checkItemAnswer(item, swapped).kind).toBe('alternative')
    }
  })

  it('accepts only answers of the question, each one built from the tiles', () => {
    for (const question of real.phrases.filter((p) => p.answers !== undefined)) {
      const frames = (question.answers ?? []).map(phrase).flatMap((answer) => [answer.fr, ...(answer.alternatives ?? [])]).map(frame)
      for (const item of bySeed(`phrase-reply:${question.id}`)) {
        if (item.tiles === undefined) continue
        const tiles = [...item.tiles.answer, ...item.tiles.distractors].map((tile) => tile.toLowerCase())
        for (const text of item.check.alternatives ?? []) {
          expect(frames.some((pattern) => pattern.test(text.replace(/\u00a0/g, ' '))), text).toBe(true)
          const left = [...tiles]
          for (const tile of tokenise(text).map((word) => word.toLowerCase())) {
            expect(left, `${text}: ${tile}`).toContain(tile)
            left.splice(left.indexOf(tile), 1)
          }
        }
      }
    }
  })
})
