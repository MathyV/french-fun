// Rule rounds ("Oefen dit" in "Mijn fouten") on the real proefwerk-1 content: building them for every rule, and
// playing one to the end through the glue the round screen uses.
import { describe, expect, it } from 'vitest'
import { validateContentTree } from '../src/core/content/validate.ts'
import type { ProefwerkContent } from '../src/core/content/schema.ts'
import { mulberry32, prepareExercise } from '../src/core/generators/index.ts'
import { createProgressStore, leitnerUpdate } from '../src/core/progress/index.ts'
import type { AnswerRecord, ProefwerkProgress } from '../src/core/progress/index.ts'
import { answerXp, buildRuleRound, currentStep, RULE_ROUND_SIZE, ruleItemCount } from '../src/core/session/index.ts'
import type { Round, SingleStep } from '../src/core/session/index.ts'
import {
  playAnswer,
  playedExerciseId,
  playNext,
  playRetype,
  roundEnd,
  rulesById,
  startPlay,
  startSourceRound,
  stepBaseXp,
  type Play,
  type RoundSource,
} from '../src/ui/round-view.ts'
import { FakeStorage } from './progress-fake-storage.ts'

const PREFIX = '../content/'
const content: ProefwerkContent | undefined = validateContentTree(
  new Map(
    Object.entries(import.meta.glob<string>('../content/**/*.json', { query: '?raw', import: 'default', eager: true })).map(
      ([path, text]) => [path.slice(PREFIX.length), text],
    ),
  ),
).proefwerken.find((candidate) => candidate.entry.schoolyear === '2026-2027' && candidate.entry.id === 'proefwerk-1')
if (content === undefined) throw new Error('content/2026-2027/proefwerk-1 is missing')

const PW_KEY = '2026-2027/proefwerk-1'
const TODAY = '2026-12-06'
const exercises = content.exercises.map((exercise) => prepareExercise(content, exercise))
const EMPTY: ProefwerkProgress = { xp: 0, items: {}, rules: {}, exercises: {} }

function singles(round: Round): SingleStep[] {
  return round.steps.map((step) => {
    if (step.kind !== 'single') throw new Error('a rule round has no match step')
    return step
  })
}

function build(ruleId: string, seed: number, progress = EMPTY, onlyTyping = false): Round {
  return buildRuleRound({ exercises, ruleId, progress, today: TODAY, rng: mulberry32(seed), settings: { onlyTyping } })
}

describe('buildRuleRound on the real content', () => {
  it('builds a round for every rule card: only items of the rule, each once, as many as there are up to the round size', () => {
    for (const rule of content.rules) for (const seed of [1, 2, 3]) {
      const round = build(rule.id, seed)
      const steps = singles(round)
      expect(steps.length, rule.id).toBe(Math.min(RULE_ROUND_SIZE, ruleItemCount(exercises, rule.id)))
      for (const step of steps) expect(step.item.rules, `${rule.id}: ${step.item.key}`).toContain(rule.id)
      expect(new Set(steps.map((step) => step.item.key)).size).toBe(steps.length)
      expect(round.typedHistory).toEqual([])
      expect(round.phase).toBe(steps.length === 0 ? 'done' : 'ask')
    }
  })

  it('plays what exists for a rule with few items', () => {
    const few = content.rules.find((rule) => ruleItemCount(exercises, rule.id) < 4)
    if (few === undefined) throw new Error('the content has no rule with fewer than 4 items')
    expect(singles(build(few.id, 1)).length).toBe(ruleItemCount(exercises, few.id))
  })

  it('mixes the exercises that practise the rule instead of following the largest pool', () => {
    // elision-je: about 200 items in werkwoorden-vervoegen, a handful in theorie.
    const owners = new Set(exercises.filter((p) => p.seeds.some((seed) => seed.rules.includes('elision-je'))).map((p) => p.exercise.id))
    expect(owners.size).toBeGreaterThanOrEqual(4)
    for (const seed of [1, 2, 3]) {
      const used = new Set(singles(build('elision-je', seed)).map((step) => step.item.exerciseId))
      expect(used).toEqual(owners)
    }
  })

  it('plans every item with its own exercise interactions and the item box', () => {
    for (const step of singles(build('noun-gender', 4))) {
      const exercise = exercises.find((p) => p.exercise.id === step.item.exerciseId)?.exercise
      expect(exercise?.interactions).toContain(step.interaction)
      if (step.mix !== undefined) expect(step.mix.box).toBe(1)
    }
  })

  it('types every item that fits type with "Alleen typen"', () => {
    for (const step of singles(build('reflexive-pronoun', 5, EMPTY, true))) {
      const exercise = exercises.find((p) => p.exercise.id === step.item.exerciseId)?.exercise
      if (step.item.interactions.includes('type') && exercise?.interactions.includes('type')) expect(step.interaction).toBe('type')
    }
  })

  it('asks due items of the rule first', () => {
    const prepared = exercises.find((p) => p.exercise.id === 'voorzetsels')
    const due = prepared?.seeds.find((seed) => seed.rules.includes('prep-a-city'))
    if (due === undefined) throw new Error('voorzetsels has no seed of prep-a-city')
    const progress: ProefwerkProgress = {
      ...EMPTY,
      items: { [due.key]: { box: 2, due: '2026-12-01', last: '2026-11-30', seen: 3, wrong: 1 } },
    }
    for (const seed of [1, 2, 3]) {
      expect(singles(build('prep-a-city', seed, progress)).map((step) => step.item.key)).toContain(due.key)
    }
  })

  it('is the same for the same rng', () => {
    const keys = (round: Round) => singles(round).map((step) => `${step.item.key}:${step.interaction}`)
    expect(keys(build('pc-auxiliary-etre', 9))).toEqual(keys(build('pc-auxiliary-etre', 9)))
  })
})

describe('a whole rule round as the screen plays it', () => {
  it('earns XP from each item own exercise, stores every answer and counts no play', () => {
    const store = createProgressStore(new FakeStorage(), () => new Date(`${TODAY}T12:00:00`), leitnerUpdate)
    const rule = content.rules.find((candidate) => candidate.id === 'elision-je')
    if (rule === undefined) throw new Error('rule elision-je is missing')
    const source: RoundSource = { kind: 'rule', rule }
    const rules = rulesById(content.rules)
    let play: Play = startPlay(
      startSourceRound(source, exercises, { progress: store.proefwerk(PW_KEY), today: TODAY, rng: mulberry32(7), onlyTyping: false }),
    )
    expect(play.round.discovery).toBe(1)
    const records: AnswerRecord[] = []
    while (play.round.phase !== 'done') {
      const step = currentStep(play.round)
      if (step.kind !== 'single') throw new Error('a rule round has no match step')
      const baseXp = stepBaseXp(play, exercises)
      expect(baseXp).toBe(exercises.find((p) => p.exercise.id === step.item.exerciseId)?.exercise.baseXp)
      const correct = step.options?.findIndex((option) => option.correct) ?? -1
      const response = step.interaction === 'type' ? { kind: 'text' as const, text: step.item.check.expected } : { kind: 'option' as const, index: correct }
      const result = playAnswer(play, response, baseXp, rules)
      const combo = result.play.round.outcomes.at(-1)?.combo ?? 1
      for (const record of result.records) {
        expect(record.xp).toBe(answerXp({ baseXp, kind: record.outcome, interaction: step.interaction, hints: 0, combo, discovery: 1 }).xp)
        records.push(record)
        store.recordAnswer(PW_KEY, record)
      }
      play = result.play
      if (play.round.phase === 'retype') play = playRetype(play, step.item.check.expected)
      play = playNext(play)
    }
    expect(records.length).toBe(RULE_ROUND_SIZE)
    expect(store.proefwerk(PW_KEY).rules['elision-je']?.right).toBeGreaterThan(0)

    store.recordRoundEnd(PW_KEY, playedExerciseId(source), roundEnd(play.round, exercises))
    expect(Object.values(store.proefwerk(PW_KEY).exercises).map((exercise) => exercise.plays)).toEqual(
      Object.values(store.proefwerk(PW_KEY).exercises).map(() => 0),
    )
    expect(store.global().badges.earned['eerste-ronde']).toBe(TODAY)
    expect(store.global().badges.earned['foutloze-ronde']).toBe(TODAY)
  })
})
