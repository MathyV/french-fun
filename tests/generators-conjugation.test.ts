import { describe, expect, it } from 'vitest'
import { checkAnswer } from '../src/core/checker/index.ts'
import { validateContentTree } from '../src/core/content/validate.ts'
import type { Exercise, ProefwerkContent } from '../src/core/content/schema.ts'
import { checkExercise, GENERATOR_MODULES, mulberry32, prepareExercise } from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import { conjugationGenerator } from '../src/core/generators/conjugation.ts'
import { TEST_GENERATORS } from './support/test-generator.ts'

function loadTree(glob: Record<string, string>, prefix: string): ProefwerkContent[] {
  const files = new Map(Object.entries(glob).map(([key, text]) => [key.slice(prefix.length), text]))
  return validateContentTree(files, { generators: TEST_GENERATORS }).proefwerken
}

const fixture = loadTree(
  import.meta.glob<string>('./fixtures/content/**/*.json', { query: '?raw', import: 'default', eager: true }),
  './fixtures/content/',
)[0]
const real = loadTree(
  import.meta.glob<string>('../content/**/*.json', { query: '?raw', import: 'default', eager: true }),
  '../content/',
).find((content) => content.entry.id === 'proefwerk-1')

function exercise(config: Record<string, unknown>, topic?: string): Exercise {
  return {
    id: 'vervoegen',
    title: 'Vervoegen',
    icon: '✍️',
    ...(topic === undefined ? {} : { topic }),
    generator: 'conjugation',
    interactions: ['choice', 'type'],
    config,
    baseXp: 10,
  }
}

const ALL_TENSES = ['present', 'futur-proche', 'passe-recent', 'passe-compose']

function keys(content: ProefwerkContent, ex: Exercise): string[] {
  return prepareExercise(content, ex).seeds.map((seed) => seed.key)
}

function build(content: ProefwerkContent, ex: Exercise, key: string, seed = 1): Item {
  return prepareExercise(content, ex).build(key, mulberry32(seed))
}

describe('conjugation generator', () => {
  it('is registered under its name', () => {
    expect(GENERATOR_MODULES.conjugation).toBe(conjugationGenerator)
  })

  describe('seeds', () => {
    it('pairs each verb with the configured tenses verbs.json lists for it', () => {
      expect(keys(fixture, exercise({ tenses: ALL_TENSES }))).toEqual([
        'conj:avoir:present',
        'conj:etre:present',
        'conj:aller:present',
        'conj:aller:passe-compose',
        'conj:venir:present',
        'conj:se-lever:present',
        'conj:se-lever:futur-proche',
        'conj:se-lever:passe-recent',
        'conj:se-lever:passe-compose',
        'conj:s-habiller:present',
        'conj:s-habiller:passe-compose',
        'conj:s-appeler:present',
        'conj:payer:present',
        'conj:payer:passe-compose',
        'conj:repeter:present',
        'conj:finir:present',
        'conj:finir:passe-compose',
        // No passé composé: the participle of a verb with a direct object does not agree.
        'conj:se-brosser-les-dents:present',
      ])
    })

    it('filters by tense, pronominal, verb topic and verb id', () => {
      expect(keys(fixture, exercise({ tenses: ['futur-proche', 'passe-recent'] }))).toEqual([
        'conj:se-lever:futur-proche',
        'conj:se-lever:passe-recent',
      ])
      const pronominal = keys(fixture, exercise({ tenses: ['present'], verbs: { pronominal: true } }))
      expect(pronominal).toEqual([
        'conj:se-lever:present',
        'conj:s-habiller:present',
        'conj:s-appeler:present',
        'conj:se-brosser-les-dents:present',
      ])
      const ids = { tenses: ['present'], verbs: { ids: ['payer', 'finir'], topics: ['routine'] } }
      expect(keys(fixture, exercise(ids))).toEqual(['conj:payer:present', 'conj:finir:present'])
      expect(keys(fixture, exercise({ tenses: ['present'], verbs: { topics: ['film'] } }))).toEqual([])
    })

    it('sets the topic of every seed and item to the exercise topic without filtering verbs', () => {
      const config = { tenses: ['present'] }
      const plain = prepareExercise(fixture, exercise(config))
      const topical = prepareExercise(fixture, exercise(config, 'film'))
      expect(topical.seeds.map((seed) => seed.key)).toEqual(plain.seeds.map((seed) => seed.key))
      expect(topical.seeds.length).toBeGreaterThan(0)
      expect(new Set(topical.seeds.map((seed) => seed.topic))).toEqual(new Set(['film']))
      const ex = exercise({ tenses: ['passe-compose'] }, 'film')
      expect(build(fixture, ex, 'conj:se-lever:passe-compose').topic).toBe('film')
    })

    it('lists the flippable rules over every configured pronoun, and the negation rules only with negation', () => {
      const plain = prepareExercise(fixture, exercise({ tenses: ['passe-compose'], verbs: { ids: ['s-habiller'] } }))
      const rules = plain.seeds[0].rules
      expect(rules).toEqual(
        expect.arrayContaining(['pc-auxiliary-pronominal', 'pc-agreement-etre', 'reflexive-pronoun', 'elision-reflexive', 'elision-je']),
      )
      expect(rules).not.toContain('negation-compound')
      expect(rules).not.toContain('passe-compose')

      const negated = prepareExercise(
        fixture,
        exercise({ tenses: ['passe-compose'], verbs: { ids: ['s-habiller'] }, negation: { share: 0.5, words: ['pas'] } }),
      )
      expect(negated.seeds[0].rules).toEqual(
        expect.arrayContaining(['negation-compound', 'negation-before-auxiliary', 'negation-reflexive', 'elision-ne']),
      )

      // Only je elides, so without je there is no elision-je.
      const noJe = prepareExercise(fixture, exercise({ tenses: ['present'], verbs: { ids: ['aller'] }, pronouns: ['tu', 'nous'] }))
      expect(noJe.seeds[0].rules).not.toContain('elision-je')
    })
  })

  describe('build', () => {
    const pc = exercise({ tenses: ['passe-compose'] })

    it('is deterministic for a given rng and throws for an unknown key', () => {
      expect(build(fixture, pc, 'conj:aller:passe-compose', 7)).toEqual(build(fixture, pc, 'conj:aller:passe-compose', 7))
      expect(() => build(fixture, pc, 'conj:aller:present')).toThrow(/unknown item key "conj:aller:present"/)
      expect(() => build(fixture, pc, 'conj:onbekend:passe-compose')).toThrow(/unknown item key/)
    })

    it('gives je, tu, nous and vous a gender in the passé composé and vous a number', () => {
      for (const pronoun of ['je', 'tu', 'nous', 'vous', 'il', 'on']) {
        const ex = exercise({ tenses: ['passe-compose', 'present'], pronouns: [pronoun] })
        for (let seed = 1; seed <= 20; seed++) {
          const pcItem = build(fixture, ex, 'conj:s-habiller:passe-compose', seed)
          if (pcItem.prompt.kind !== 'conjugate') throw new Error('expected a conjugate prompt')
          const { subject } = pcItem.prompt
          expect(subject.pronoun).toBe(pronoun)
          expect(subject.gender !== undefined).toBe(['je', 'tu', 'nous', 'vous'].includes(pronoun))
          expect(subject.number !== undefined).toBe(pronoun === 'vous')
          const present = build(fixture, ex, 'conj:s-habiller:present', seed)
          expect(present.prompt).toMatchObject({ subject: { pronoun } })
          if (present.prompt.kind === 'conjugate') expect(present.prompt.subject.gender).toBeUndefined()
        }
      }
    })

    it('draws both genders and numbers', () => {
      const ex = exercise({ tenses: ['passe-compose'], pronouns: ['vous'] })
      const texts = new Set(Array.from({ length: 60 }, (_, i) => build(fixture, ex, 'conj:s-habiller:passe-compose', i).french))
      expect(texts).toEqual(new Set(['vous vous êtes habillé', 'vous vous êtes habillée', 'vous vous êtes habillés', 'vous vous êtes habillées']))
    })

    it('negates the passé récent only with pas', () => {
      const key = 'conj:se-lever:passe-recent'
      const mixed = exercise({ tenses: ['passe-recent'], negation: { share: 1, words: ['jamais', 'pas', 'plus'] } })
      const onlyOthers = exercise({ tenses: ['passe-recent'], negation: { share: 1, words: ['jamais', 'plus'] } })
      for (let seed = 1; seed <= 30; seed++) {
        expect(build(fixture, mixed, key, seed).prompt).toMatchObject({ negation: 'pas' })
        expect(build(fixture, onlyOthers, key, seed).prompt).toMatchObject({ negation: null })
      }
      const present = exercise({ tenses: ['present'], negation: { share: 1, words: ['jamais', 'pas'] } })
      const words = new Set(
        Array.from({ length: 30 }, (_, i) => {
          const prompt = build(fixture, present, 'conj:se-lever:present', i).prompt
          return prompt.kind === 'conjugate' ? prompt.negation : undefined
        }),
      )
      expect(words).toEqual(new Set(['jamais', 'pas']))
    })

    it('lists no negation rules for the passé récent when its words lack pas', () => {
      const rules = (words: ('pas' | 'jamais' | 'plus')[]) =>
        prepareExercise(fixture, exercise({ tenses: ['passe-recent'], verbs: { ids: ['se-lever'] }, negation: { share: 0.5, words } }))
          .seeds[0].rules
      expect(rules(['pas'])).toContain('negation-compound')
      expect(rules(['jamais', 'plus'])).not.toContain('negation-compound')
    })

    it('negates with the configured share and words', () => {
      const never = exercise({ tenses: ['present'] })
      const always = exercise({ tenses: ['present'], negation: { share: 1, words: ['jamais', 'plus'] } })
      for (let seed = 1; seed <= 20; seed++) {
        expect(build(fixture, never, 'conj:se-lever:present', seed).prompt).toMatchObject({ negation: null })
        const item = build(fixture, always, 'conj:se-lever:present', seed)
        if (item.prompt.kind !== 'conjugate') throw new Error('expected a conjugate prompt')
        expect(['jamais', 'plus']).toContain(item.prompt.negation)
        expect(item.french).toMatch(/ ne | n'/)
      }
    })

    it('with a rule, draws only subjects and negations that practise it', () => {
      const present = prepareExercise(fixture, exercise({ tenses: ['present'] }))
      const pcNegated = prepareExercise(
        fixture,
        exercise({ tenses: ['passe-compose'], verbs: { ids: ['s-habiller'] }, negation: { share: 0.01, words: ['pas', 'jamais'] } }),
      )
      const words = new Set<string | null>()
      for (let seed = 1; seed <= 30; seed++) {
        const elided = present.build('conj:aller:present', mulberry32(seed), { rule: 'elision-je' })
        expect(elided.prompt).toMatchObject({ subject: { pronoun: 'je' } })
        expect(elided.rules).toContain('elision-je')
        const negated = pcNegated.build('conj:s-habiller:passe-compose', mulberry32(seed), { rule: 'negation-compound' })
        expect(negated.rules).toContain('negation-compound')
        if (negated.prompt.kind === 'conjugate') words.add(negated.prompt.negation)
      }
      expect(words).toEqual(new Set(['pas', 'jamais']))
    })

    it('with a rule, builds the same item for the same rng and throws for a rule the item cannot practise', () => {
      const prepared = prepareExercise(fixture, exercise({ tenses: ['present'] }))
      const build = (seed: number) => prepared.build('conj:aller:present', mulberry32(seed), { rule: 'elision-je' })
      expect(build(5)).toEqual(build(5))
      expect(() => prepared.build('conj:aller:present', mulberry32(1), { rule: 'pc-agreement-etre' })).toThrow(
        /item "conj:aller:present" cannot practise rule "pc-agreement-etre"/,
      )
    })

    it('builds the prompt, the check request and the distractors from the engine and the checker', () => {
      const ex = exercise({ tenses: ['passe-compose'], pronouns: ['elle'] })
      const item = build(fixture, ex, 'conj:se-lever:passe-compose')
      expect(item).toMatchObject({
        key: 'conj:se-lever:passe-compose',
        topic: 'routine',
        exerciseId: 'vervoegen',
        prompt: { kind: 'conjugate', subject: { pronoun: 'elle' }, verbLabel: 'se lever', verbNl: 'opstaan', tense: 'passe-compose', negation: null },
        french: "elle s'est levée",
        interactions: ['choice', 'tiles', 'type', 'listen'],
        // The words of the wrong forms that the answer lacks, in their order: s'a levé, s'est levé, se est levée.
        tiles: { answer: ['elle', "s'", 'est', 'levée'], distractors: ['a', 'levé', 'se'] },
      })
      expect(item.check.expected).toBe("elle s'est levée")
      const texts = item.distractors.map((d) => d.text)
      // Single-rule forms first, then person forms.
      expect(texts.slice(0, 4)).toEqual(["elle s'a levé", "elle s'est levé", 'elle est levée', 'elle se est levée'])
      expect(texts).toContain("elle se sont levée")
      const firstPersonForm = item.distractors.findIndex((d) => d.rules.includes('person-form'))
      expect(item.distractors.slice(0, firstPersonForm).every((d) => d.rules.length === 1)).toBe(true)
      // The person whose form it is reaches the feedback ("Jij schreef de vorm van ...").
      expect(item.distractors.find((d) => d.text === 'elle se sont levée')?.facts).toEqual({ person: 'ils' })
      expect(item.check.candidates?.find((c) => c.text === 'elle se sont levée')?.facts).toEqual({ person: 'ils' })
      expect(item.rules).toContain('pc-agreement-etre')
      expect(item.derivation.some((s) => s.rule === 'pc-auxiliary-pronominal')).toBe(true)
    })

    it('builds tiles only for a negated form or a pronominal verb of four words or more', () => {
      const negated = exercise({ tenses: ['present'], pronouns: ['je'], negation: { share: 1, words: ['jamais'] } })
      const item = build(fixture, negated, 'conj:finir:present')
      expect(item.tiles?.answer).toEqual(['je', 'ne', 'finis', 'jamais'])
      // The new words of the wrong forms, in their order: the wrong elisions of je and ne, then the nous form.
      expect(item.tiles?.distractors).toEqual(["j'", "n'", 'finissons'])
      expect(item.interactions).toContain('tiles')
      const plain = build(fixture, exercise({ tenses: ['passe-compose'], pronouns: ['il'] }), 'conj:finir:passe-compose')
      expect(plain.tiles).toBeUndefined()
      expect(plain.interactions).toEqual(['choice', 'type', 'listen'])
      const short = build(fixture, exercise({ tenses: ['present'], pronouns: ['il'] }), 'conj:se-lever:present')
      expect(short.french).toBe('il se lève')
      expect(short.tiles).toBeUndefined()
    })

    it('labels the verb with se, s\' and the direct object', () => {
      const ex = exercise({ tenses: ['present'] })
      expect(build(fixture, ex, 'conj:s-habiller:present').prompt).toMatchObject({ verbLabel: "s'habiller" })
      expect(build(fixture, ex, 'conj:se-brosser-les-dents:present').prompt).toMatchObject({ verbLabel: 'se brosser les dents' })
      expect(build(fixture, ex, 'conj:finir:present').prompt).toMatchObject({ verbLabel: 'finir' })
    })

    it('accepts the -ayer spelling with y as an alternative', () => {
      const ex = exercise({ tenses: ['present'], pronouns: ['je'] })
      const item = build(fixture, ex, 'conj:payer:present')
      expect(item.check).toMatchObject({ expected: 'je paie', alternatives: ['je paye'] })
      expect(item.distractors.map((d) => d.text)).not.toContain('je paye')
    })
  })

  describe('check and diagnosable rules', () => {
    it('reports unknown topics and verb ids, and listed verbs without an item', () => {
      const ex = exercise({ tenses: ['futur-proche'], verbs: { topics: ['routine', 'bestaat-niet'], ids: ['onbekend', 'finir'] } })
      expect(checkExercise(fixture, ex)).toEqual([
        { path: ['config', 'verbs', 'topics', 1], message: 'unknown topic id "bestaat-niet"' },
        { path: ['config', 'verbs', 'ids', 0], message: 'unknown verb id "onbekend"' },
        {
          path: ['config', 'verbs', 'ids', 1],
          message:
            'verb "finir" yields no item: none of its tenses (present, passe-compose) is in the config, or only the passé composé of a verb with a direct object',
        },
      ])
    })

    it('reports config that fails the schema', () => {
      expect(checkExercise(fixture, exercise({ tenses: [] }))).toMatchObject([{ path: ['config', 'tenses'] }])
      expect(checkExercise(fixture, exercise({ tenses: ['present'], extra: 1 }))).toMatchObject([{ path: ['config', 'extra'] }])
      const share = exercise({ tenses: ['present'], negation: { share: 2, words: ['pas'] } })
      expect(checkExercise(fixture, share)).toMatchObject([{ path: ['config', 'negation', 'share'] }])
    })

    it('diagnoses person-form and the practised rules, each needing a rule card', () => {
      const ex = exercise({ tenses: ['present'], verbs: { ids: ['se-lever', 's-habiller', 's-appeler', 'repeter'] } })
      const issues = checkExercise(fixture, ex)
      const missing = issues.map((issue) => /^rule "([^"]+)"/.exec(issue.message)?.[1])
      expect(missing).toEqual(expect.arrayContaining(['person-form', 'reflexive-pronoun', 'stem-acheter', 'stem-appeler']))
      expect(missing).not.toContain('negation')
      expect(issues.every((issue) => issue.message.includes('has no rule card'))).toBe(true)
    })
  })

  describe('on the real proefwerk-1 content', () => {
    if (real === undefined) throw new Error('content/2026-2027/proefwerk-1 is missing')
    // Every verb but habiter, the only verb of its topic, which alone cannot fill a round.
    const topics = ['d1-er2-wederkerende-werkwoorden', 'd1-er3-passe-compose', 'd1-er3-activiteiten', 'd2-er1-film-woordenschat']
    const ex = exercise({ tenses: ALL_TENSES, verbs: { topics }, negation: { share: 0.5, words: ['pas', 'jamais', 'plus'] } })
    const prepared = prepareExercise(real, ex)

    it('passes checkExercise apart from missing rule cards', () => {
      const issues = checkExercise(real, ex)
      expect(issues).toEqual([])
    })

    it('yields at least 4 items per topic it covers', () => {
      const perTopic = new Map<string, number>()
      for (const seed of prepared.seeds) perTopic.set(seed.topic, (perTopic.get(seed.topic) ?? 0) + 1)
      for (const count of perTopic.values()) expect(count).toBeGreaterThanOrEqual(4)
      expect(prepared.seeds.some((seed) => seed.key === 'conj:se-brosser-les-dents:passe-compose')).toBe(false)
    })

    it('builds every item, whose distractors are distinct wrong answers and whose expected answer is exact', () => {
      for (const seed of prepared.seeds) {
        for (let rngSeed = 1; rngSeed <= 8; rngSeed++) {
          const item = prepared.build(seed.key, mulberry32(rngSeed))
          expect(checkAnswer(item.check, item.check.expected).kind).toBe('exact')
          const texts = item.distractors.map((d) => d.text)
          expect(texts.length).toBeGreaterThanOrEqual(3)
          expect(new Set(texts).size).toBe(texts.length)
          for (const distractor of item.distractors) {
            const result = checkAnswer(item.check, distractor.text)
            expect(['exact', 'alternative'], `${seed.key}: "${distractor.text}"`).not.toContain(result.kind)
            expect(distractor.rules.length).toBeGreaterThan(0)
          }
          for (const rule of item.rules) expect(seed.rules).toContain(rule)
        }
      }
    })
  })
})
