// Plays whole rounds of every exercise on the real proefwerk-1 content through the same glue functions the round
// screen uses (src/ui/round-view.ts), with three kinds of student, and stores every answer in a real progress store.
// Besides the exercises of exercises.json, one exercise per generator with the configs of the generator tests is
// played, so every generator is covered on the real content even before exercises.json lists it.
import { describe, expect, it } from 'vitest'
import { OUTCOME_POLICY, stripAccents } from '../src/core/checker/index.ts'
import type { Exercise, ProefwerkContent } from '../src/core/content/schema.ts'
import { mulberry32, prepareExercise } from '../src/core/generators/index.ts'
import type { Item, PreparedExercise } from '../src/core/generators/index.ts'
import { createProgressStore, leitnerUpdate, PROEFWERK_DOC_VERSION, progressKey } from '../src/core/progress/index.ts'
import type { AnswerRecord, ProefwerkProgress } from '../src/core/progress/index.ts'
import { currentStep, summary } from '../src/core/session/index.ts'
import type { Response, Round } from '../src/core/session/index.ts'
import { matchResponse, playAnswer, playNext, playRetype, questContext, roundEnd, roundSize, rulesById, sortResponse, startPlay, startRound, stepView, type Play } from '../src/ui/round-view.ts'
import { FakeStorage } from './progress-fake-storage.ts'
import { ALL_PROEFWERKEN, proefwerkKey } from './support/real-content.ts'

const TODAY = '2026-12-06'

function synthetic(id: string, generator: Exercise['generator'], interactions: Exercise['interactions'], config: Record<string, unknown>): Exercise {
  return { id: `rooktest-${id}`, title: id, icon: '*', generator, interactions, config, baseXp: 10 }
}

const SYNTHETIC: Exercise[] = [
  synthetic('vocab', 'vocab', ['choice', 'match', 'type'], {}),
  synthetic('vocab-vormen', 'vocab', ['choice', 'match', 'type'], { forms: ['m', 'f'] }),
  synthetic('vervoegen', 'conjugation', ['choice', 'tiles', 'type'], {
    tenses: ['present', 'futur-proche', 'passe-recent', 'passe-compose'],
    verbs: { topics: ['d1-er2-wederkerende-werkwoorden', 'd1-er3-passe-compose', 'd1-er3-activiteiten', 'd2-er1-film-woordenschat'] },
    negation: { share: 0.5, words: ['pas', 'jamais', 'plus'] },
  }),
  synthetic('voorzetsels', 'preposition', ['choice', 'type'], {
    frames: {
      to: [
        { fr: "J'habite {place}.", nl: 'Ik woon in {place}.' },
        { fr: 'Je vais {place}.', nl: 'Ik ga naar {place}.' },
      ],
      from: [{ fr: 'Je viens {place}.', nl: 'Ik kom uit {place}.' }],
    },
  }),
  synthetic('theorie', 'theory', ['choice', 'truefalse', 'type'], {}),
  synthetic('zinnen', 'phrases', ['choice', 'match', 'tiles', 'type'], {}),
]



/** How a simulated student answers a single step and builds the pairs of a match step. */
interface Student {
  name: string
  /** Puts every item in box 3 first, so typing is asked wherever an item allows it. */
  recall: boolean
  single(step: SingleStep): Response
  /** Puts every right side next to the next item's left side and every card into another group, so all are wrong. */
  wrongPairs: boolean
  /** Plays with the "Alleen typen" setting. */
  onlyTyping: boolean
}

type SingleStep = Extract<ReturnType<typeof currentStep>, { kind: 'single' }>

/** The tiles response that puts `words` in a row, each tile used once. */
function tilesResponse(step: SingleStep, words: readonly string[]): Response {
  const tiles = [...(step.tiles ?? [])]
  return {
    kind: 'tiles',
    order: words.map((word) => {
      const index = tiles.indexOf(word)
      if (index === -1) throw new Error(`item "${step.item.key}" has no tile "${word}"`)
      tiles[index] = ''
      return index
    }),
  }
}

/** The answer's words in order: the right sentence. */
function rightTiles(step: SingleStep): Response {
  return tilesResponse(step, step.item.tiles?.answer ?? [])
}

/** The answer's words with the first wrong tile in place of the first word. */
function wrongTiles(step: SingleStep): Response {
  const tiles = step.item.tiles
  if (tiles === undefined) throw new Error(`item "${step.item.key}" has no tiles`)
  return tilesResponse(step, [tiles.distractors[0], ...tiles.answer.slice(1)])
}

function correctOption(options: readonly { correct: boolean }[] | undefined): number {
  const index = options?.findIndex((option) => option.correct) ?? -1
  if (index === -1) throw new Error('no correct option')
  return index
}

const STUDENTS: Student[] = [
  {
    name: 'always correct',
    recall: false,
    wrongPairs: false,
    onlyTyping: false,
    single: (step) => {
      if (step.interaction === 'tiles') return rightTiles(step)
      return step.interaction === 'type' ? { kind: 'text', text: step.item.check.expected } : { kind: 'option', index: correctOption(step.options) }
    },
  },
  {
    name: 'always the first distractor',
    recall: false,
    wrongPairs: true,
    onlyTyping: false,
    single: (step) => {
      if (step.interaction === 'type') return { kind: 'text', text: step.item.distractors[0]?.text ?? 'je ne sais pas' }
      if (step.interaction === 'tiles') return wrongTiles(step)
      const index = step.options?.findIndex((option) => !option.correct) ?? -1
      if (index === -1) throw new Error(`item "${step.item.key}" has no wrong option`)
      return { kind: 'option', index }
    },
  },
  {
    name: 'typing with an accent error',
    recall: true,
    wrongPairs: false,
    onlyTyping: false,
    single: (step) => {
      if (step.interaction === 'tiles') return rightTiles(step)
      return step.interaction === 'type'
        ? { kind: 'text', text: stripAccents(step.item.check.expected) }
        : { kind: 'option', index: correctOption(step.options) }
    },
  },
  {
    name: 'always correct, only typing',
    recall: false,
    wrongPairs: false,
    onlyTyping: true,
    single: (step) =>
      step.interaction === 'type' ? { kind: 'text', text: step.item.check.expected } : { kind: 'option', index: correctOption(step.options) },
  },
]

function inBox3(prepared: PreparedExercise): ProefwerkProgress {
  const item = { box: 3, due: '2026-12-01', last: '2026-11-28', seen: 2, wrong: 0 }
  return { xp: 0, items: Object.fromEntries(prepared.seeds.map((seed) => [seed.key, item])), rules: {}, exercises: {} }
}

/** Plays one round to the end as the screen does; returns the final round and every record stored. */
function playRound(
  content: ProefwerkContent,
  exercise: Exercise,
  student: Student,
  seed: number,
): { round: Round; records: AnswerRecord[]; items: Map<string, Item>; grouped: Set<string> } {
  const PW_KEY = proefwerkKey(content)
  const rules = rulesById(content.rules)
  const prepared = prepareExercise(content, exercise)
  const start = student.recall ? inBox3(prepared) : { xp: 0, items: {}, rules: {}, exercises: {} }
  const storage = new FakeStorage(
    student.recall ? { [progressKey(PW_KEY)]: JSON.stringify({ version: PROEFWERK_DOC_VERSION, data: start }) } : {},
  )
  const store = createProgressStore(storage, () => new Date(`${TODAY}T12:00:00`), leitnerUpdate)
  const records: AnswerRecord[] = []
  const items = new Map<string, Item>()
  /** The kinds of steps of several items the round had. */
  const grouped = new Set<string>()
  const save = (answered: readonly AnswerRecord[]) => {
    for (const record of answered) {
      records.push(record)
      store.recordAnswer(PW_KEY, record, questContext(play, [prepared], content.rules))
    }
  }

  let play: Play = startPlay(
    startRound({ prepared, progress: store.proefwerk(PW_KEY), today: TODAY, rng: mulberry32(seed), topic: null, onlyTyping: student.onlyTyping }),
  )
  expect(play.round.steps.length).toBeGreaterThan(0)
  for (let turn = 0; play.round.phase !== 'done'; turn++) {
    if (turn > 200) throw new Error('the round does not end')
    const step = currentStep(play.round)
    stepView(play)
    if (step.kind !== 'single') grouped.add(step.kind)
    if (student.onlyTyping) {
      expect(step.kind).toBe('single')
      if (step.kind === 'single' && step.item.interactions.includes('type') && exercise.interactions.includes('type')) {
        expect(step.interaction).toBe('type')
      }
      if (step.kind === 'single') expect(step.interaction).not.toBe('tiles')
    }
    if (step.kind === 'match') {
      for (const item of step.items) items.set(item.key, item)
      const rights = step.items.map((item) => item.pair?.right ?? '')
      const pairs = step.items.map((_, leftIndex) => ({
        leftIndex,
        right: student.wrongPairs ? rights[(leftIndex + 1) % rights.length] : rights[leftIndex],
      }))
      const result = playAnswer(play, matchResponse(play, pairs), exercise.baseXp, rules)
      play = result.play
      save(result.records)
      expect(result.records).toHaveLength(step.items.length)
      expect(play.round.phase).toBe('feedback')
    } else if (step.kind === 'sort') {
      for (const item of step.items) items.set(item.key, item)
      const placements = step.items.map((item, card) => {
        const own = item.sort?.group ?? ''
        const group = student.wrongPairs ? (step.groups.find((g) => g.id !== own)?.id ?? own) : own
        return { card, group }
      })
      const result = playAnswer(play, sortResponse(play, placements), exercise.baseXp, rules)
      play = result.play
      save(result.records)
      expect(result.records).toHaveLength(step.items.length)
      expect(play.round.phase).toBe('feedback')
      stepView(play)
    } else {
      items.set(step.item.key, step.item)
      const result = playAnswer(play, student.single(step), exercise.baseXp, rules)
      play = result.play
      save(result.records)
      expect(play.feedback).not.toBeNull()
      if (play.round.phase === 'retype') play = playRetype(play, step.item.check.expected)
      expect(play.round.phase).toBe('feedback')
    }
    play = playNext(play)
  }
  const end = roundEnd(play.round, 'exercise', [prepared], content.rules)
  expect(end.perfect).toBe(summary(play.round).correct === summary(play.round).total)
  expect(end.exercises.map(({ id }) => id)).toEqual([exercise.id])
  store.recordRoundEnd(PW_KEY, exercise.id, end)
  expect(store.proefwerk(PW_KEY).exercises[exercise.id]?.plays).toBe(1)
  expect(store.global().badges.earned.rondes).toEqual({ level: 1, day: TODAY })
  // The stored typing history is the round's: every first typed answer, the last ten of them.
  const typed = records.flatMap((record) => (record.typed === undefined ? [] : [record.typed.correct]))
  expect(store.proefwerk(PW_KEY).exercises[exercise.id]?.typed).toEqual(typed.slice(-10))
  expect(play.round.typedHistory).toEqual(typed.slice(-10))
  expect(store.notices()).toEqual([])
  for (const record of records) expect(store.proefwerk(PW_KEY).items[record.itemKey]).toBeDefined()
  return { round: play.round, records, items, grouped }
}

const PROEFWERKEN = ALL_PROEFWERKEN.map((content) => [proefwerkKey(content), content] as const)

describe.each(PROEFWERKEN)('sort steps on the real content of %s', (_key, content) => {
  for (const exercise of content.exercises.filter((e) => e.interactions.includes('sort'))) {
    it(`${exercise.id}: a new student meets a sort step within a few rounds`, () => {
      const grouped = Array.from({ length: 30 }, (_, seed) => [...playRound(content, exercise, STUDENTS[0], seed + 1).grouped]).flat()
      expect(grouped).toContain('sort')
    })
  }
})

// The synthetic exercises name topics of proefwerk 1, so they run on it only.
const PROEFWERK_1 = ALL_PROEFWERKEN.find((content) => proefwerkKey(content) === '2026-2027/proefwerk-1')
if (PROEFWERK_1 === undefined) throw new Error('content/2026-2027/proefwerk-1 is missing')

describe.each(PROEFWERKEN)('a full round on the real content of %s', (key, content) => {
  const rules = rulesById(content.rules)
  const exercises = key === proefwerkKey(PROEFWERK_1) ? [...content.exercises, ...SYNTHETIC] : content.exercises
  for (const exercise of exercises) {
    for (const student of STUDENTS) {
      it(`${exercise.id}: ${student.name}`, () => {
        for (const seed of [1, 2]) {
          const { round, records, items } = playRound(content, exercise, student, seed)
          expect(round.phase).toBe('done')

          // One record per item asked, each valid for the store.
          expect(records.filter((record) => record.repeat !== true).map((record) => record.itemKey).sort()).toEqual([...items.keys()].sort())
          // The summary's XP is what the store was given, repeats included.
          expect(records.reduce((sum, record) => sum + record.xp, 0)).toBe(summary(round).xp)
          expect(items.size).toBeLessThanOrEqual(roundSize(exercise))
          for (const record of records) {
            const item = items.get(record.itemKey)
            expect(item).toBeDefined()
            expect(Object.keys(OUTCOME_POLICY)).toContain(record.outcome)
            expect(Number.isInteger(record.xp) && record.xp >= 0).toBe(true)
            expect(record.rules).toEqual(item?.rules)
            for (const rule of record.brokenRules) expect(rules.has(rule)).toBe(true)
          }

          const kinds = new Set(records.filter((record) => record.repeat !== true).map((record) => record.outcome))
          if (student.name.startsWith('always correct')) {
            expect([...kinds].every((kind) => kind === 'exact')).toBe(true)
            expect(summary(round).correct).toBe(summary(round).total)
          }
          if (student.name === 'always the first distractor') {
            expect([...kinds].every((kind) => OUTCOME_POLICY[kind].countsAsMistake)).toBe(true)
          }
          if (student.name === 'typing with an accent error') {
            // A missing accent is an accent error, or a diagnosis when it matches a known mistake (je me leve).
            expect([...kinds].every((kind) => ['exact', 'accent', 'diagnosis'].includes(kind))).toBe(true)
          }
        }
      })
    }
  }
})
