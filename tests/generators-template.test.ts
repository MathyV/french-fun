import { describe, expect, it } from 'vitest'
import { checkAnswer, normalise } from '../src/core/checker/index.ts'
import type { Exercise, ProefwerkContent, Template } from '../src/core/content/schema.ts'
import { dutchSentence, frenchSentence, subjectVariants } from '../src/core/content/templates.ts'
import { checkExercise, checkItemAnswer, GENERATOR_MODULES, joinTiles, mulberry32, prepareExercise } from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import { templateGenerator } from '../src/core/generators/template.ts'
import { ALL_PROEFWERKEN } from './support/real-content.ts'

const found = ALL_PROEFWERKEN.find((content) => content.entry.schoolyear === '2026-2027' && content.entry.id === 'proefwerk-1')
if (found === undefined) throw new Error('content/2026-2027/proefwerk-1 is missing')
const real: ProefwerkContent = found

function exercise(config: Record<string, unknown> = { timeRule: 'tijdsaanduidingen-pc' }, topic?: string): Exercise {
  return {
    id: 'zinnen',
    title: 'Zinnen',
    icon: '🧩',
    ...(topic === undefined ? {} : { topic }),
    generator: 'template',
    interactions: ['choice', 'tiles', 'type'],
    config,
    baseXp: 12,
  }
}

function template(id: string): Template {
  const found = real.templates.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`no template "${id}"`)
  return found
}

function build(key: string, seed = 1, rule?: string, ex = exercise()): Item {
  return prepareExercise(real, ex).build(key, mulberry32(seed), rule === undefined ? undefined : { rule })
}

const accepted = (item: Item, text: string): boolean => ['exact', 'alternative'].includes(checkItemAnswer(item, text).kind)

describe('template generator', () => {
  it('is registered under its name', () => {
    expect(GENERATOR_MODULES.template).toBe(templateGenerator)
  })

  describe('sentences', () => {
    const opgestaan = template('pc-vroeg-opgestaan')
    const lever = { infinitive: 'opstaan', participle: 'opgestaan', auxiliary: 'zijn' } as const
    const douchen = { infinitive: 'zich douchen', participle: 'gedoucht', auxiliary: 'hebben' } as const

    it('builds the Dutch with the time after the verb group or first with the subject after the verb', () => {
      expect(dutchSentence(opgestaan, 'il', lever, 'gisteren', false)).toBe('Hij is gisteren vroeg opgestaan.')
      expect(dutchSentence(opgestaan, 'il', lever, 'gisteren', true)).toBe('Gisteren is hij vroeg opgestaan.')
      expect(dutchSentence(opgestaan, 'tu', lever, 'gisteren', false)).toBe('Je bent gisteren vroeg opgestaan.')
      expect(dutchSentence(opgestaan, 'tu', lever, 'gisteren', true)).toBe('Gisteren ben je vroeg opgestaan.')
      const cousine = { fr: 'ma cousine', nl: 'mijn nicht', gender: 'f', number: 'sg' } as const
      expect(dutchSentence(opgestaan, cousine, lever, null, false)).toBe('Mijn nicht is vroeg opgestaan.')
    })

    it('puts the Dutch reflexive pronoun after the finite verb, net in the passé récent and gaan in the futur proche', () => {
      const routine = template('pc-routine')
      expect(dutchSentence(routine, 'je', douchen, 'vanmorgen', false)).toBe('Ik heb me vanmorgen gedoucht.')
      expect(dutchSentence(routine, 'je', douchen, 'vanmorgen', true)).toBe('Vanmorgen heb ik me gedoucht.')
      expect(dutchSentence(template('pr-net-gedaan'), 'vous', douchen, null, false)).toBe('Jullie hebben je net gedoucht.')
      expect(dutchSentence(template('fp-routine'), 'tu', douchen, 'morgen', true)).toBe('Morgen ga je je douchen.')
      expect(dutchSentence(template('fp-niet-vroeg-opstaan'), 'nous', lever, 'morgen', false)).toBe('We gaan morgen niet vroeg opstaan.')
    })

    it('builds the French with the time first and a comma, or last', () => {
      expect(frenchSentence(opgestaan, 'je me suis levé', null, 'hier', 'front')).toBe('Hier, je me suis levé tôt.')
      expect(frenchSentence(opgestaan, 'je me suis levé', null, 'hier', 'end')).toBe('Je me suis levé tôt hier.')
      expect(frenchSentence(template('vv-activiteit'), "j'ai fait", 'du camping', null, 'end')).toBe("J'ai fait du camping.")
    })

    it('writes je, tu, nous and vous with both genders in the passé composé and ze as ils or elles', () => {
      expect(subjectVariants('je', 'passe-compose').map((v) => v.subject)).toEqual([
        { pronoun: 'je', gender: 'm' },
        { pronoun: 'je', gender: 'f' },
      ])
      expect(subjectVariants('je', 'futur-proche').map((v) => v.subject)).toEqual([{ pronoun: 'je' }])
      expect(subjectVariants('vous', 'passe-compose').map((v) => v.subject.number)).toEqual(['pl', 'pl'])
      expect(subjectVariants('elles', 'passe-compose').map((v) => v.subject.pronoun)).toEqual(['elles', 'ils'])
    })
  })

  describe('seeds and build', () => {
    it('keys an item by template and verb, with the template topic', () => {
      const seeds = prepareExercise(real, exercise({}, 'd1-er3-vakantie-verleden')).seeds
      expect(seeds.map((seed) => seed.key)).toContain('tpl:vv-activiteit:faire-du-camping')
      expect(seeds.every((seed) => seed.topic === 'd1-er3-vakantie-verleden')).toBe(true)
      const listed = prepareExercise(real, exercise({ templates: ['pr-net-gedaan'] })).seeds
      expect(listed.map((seed) => seed.key)).toEqual(template('pr-net-gedaan').verbs.map((verb) => `tpl:pr-net-gedaan:${verb}`))
    })

    it('is deterministic for a given rng and throws for an unknown key', () => {
      expect(build('tpl:pc-vroeg-opgestaan:se-lever', 3)).toEqual(build('tpl:pc-vroeg-opgestaan:se-lever', 3))
      expect(() => build('tpl:pc-vroeg-opgestaan:bestaat-niet')).toThrow(/unknown item key/)
    })

    it('translates the Dutch into French and accepts every subject the Dutch allows and both places of the time', () => {
      for (let seed = 1; seed <= 2000; seed++) {
        const item = build('tpl:pc-vroeg-opgestaan:se-lever', seed)
        if (item.prompt.kind !== 'translate' || item.prompt.text !== 'Ik ben gisteren vroeg opgestaan.') continue
        expect(item.prompt.from).toBe('nl')
        for (const text of ['Hier, je me suis levé tôt.', 'Je me suis levée tôt hier.']) expect(accepted(item, text)).toBe(true)
        expect(accepted(item, 'Hier, nous nous sommes levés tôt.')).toBe(false)
        return
      }
      throw new Error('no build asked Ik ben gisteren vroeg opgestaan.')
    })

    it('diagnoses a wrong form with the engine rule and a time of another tense with the time rule', () => {
      const item = build('tpl:vv-niet-naar-buitenland:partir', 2)
      const wrongAuxiliary = item.distractors.find((d) => d.rules.includes('pc-auxiliary-etre'))
      expect(wrongAuxiliary).toBeDefined()
      expect(checkAnswer(item.check, wrongAuxiliary!.text)).toMatchObject({ kind: 'diagnosis', rules: ['pc-auxiliary-etre'] })
      const time = item.distractors.find((d) => d.rules.includes('tijdsaanduidingen-pc'))
      expect(time).toBeDefined()
      expect(checkAnswer(item.check, time!.text)).toMatchObject({ kind: 'diagnosis', rules: ['tijdsaanduidingen-pc'] })
      expect(item.rules).toContain('tijdsaanduidingen-pc')
    })

    it('offers no time distractor without a time rule', () => {
      const item = build('tpl:vv-niet-naar-buitenland:partir', 2, undefined, exercise({}))
      expect(item.distractors.some((d) => d.rules.length === 0 || d.rules.includes('tijdsaanduidingen-pc'))).toBe(false)
      expect(item.rules).not.toContain('tijdsaanduidingen-pc')
    })

    it('with a rule, draws only subjects that practise it: agreement is not practised by je or tu', () => {
      for (let seed = 1; seed <= 30; seed++) {
        const item = build('tpl:pc-vroeg-opgestaan:se-lever', seed, 'pc-agreement-etre')
        expect(item.rules).toContain('pc-agreement-etre')
        expect(item.check.expected).not.toMatch(/^(Hier, |Ce matin, |Samedi passé, )?(je|tu) /i)
      }
      expect(() => build('tpl:pc-film-gezien:voir', 1, 'pc-agreement-etre')).toThrow(/without rule|cannot practise/)
    })

    it('reports unknown template ids and fields', () => {
      const bound = templateGenerator.bind(real, exercise({ templates: ['bestaat-niet'] }))
      expect(bound.ok && bound.generator.check()).toEqual([
        { path: ['config', 'templates', 0], message: 'unknown template id "bestaat-niet"' },
      ])
      expect(templateGenerator.bind(real, exercise({ tijd: 'x' })).ok).toBe(false)
    })
  })

  describe('on the real proefwerk-1 content', () => {
    const exercises = real.exercises.filter((candidate) => candidate.generator === 'template')

    it('has a valid exercise for each template topic', () => {
      expect(exercises.map((candidate) => candidate.topic).sort()).toEqual([...new Set(real.templates.map((t) => t.topic))].sort())
      for (const candidate of exercises) expect(checkExercise(real, candidate)).toEqual([])
    })

    it('yields these seeds per topic', () => {
      const counts = Object.fromEntries(exercises.map((candidate) => [candidate.topic, prepareExercise(real, candidate).seeds.length]))
      expect(counts).toEqual({
        'd1-er3-passe-compose': 15,
        'd1-er3-vakantie-verleden': 12,
        'd1-er2-wederkerende-werkwoorden': 19,
      })
    })

    // The tiles of these items are checked with those of every other exercise in generators-tiles.test.ts.
    it('builds every seed for every listed rule: exact answer, alternatives accepted, wrong options diagnosed', () => {
      for (const candidate of exercises) {
        const prepared = prepareExercise(real, candidate)
        for (const seed of prepared.seeds) {
          for (const rule of [undefined, ...seed.rules]) {
            for (const rng of rule === undefined ? [1, 2, 3] : [1]) {
              const item = prepared.build(seed.key, mulberry32(rng), rule === undefined ? undefined : { rule })
              const label = `${seed.key} ${rule ?? ''} ${rng}`
              expect(checkAnswer(item.check, item.check.expected).kind, label).toBe('exact')
              for (const alternative of item.check.alternatives ?? []) expect(accepted(item, alternative), label).toBe(true)
              const texts = item.distractors.map((d) => normalise(d.text).toLowerCase())
              expect(texts.length, label).toBeGreaterThanOrEqual(3)
              expect(new Set(texts).size, label).toBe(texts.length)
              for (const distractor of item.distractors) {
                expect(checkAnswer(item.check, distractor.text), `${label}: ${distractor.text}`).toMatchObject({
                  kind: 'diagnosis',
                  rules: distractor.rules,
                })
              }
              expect(item.french).toBe(item.check.expected)
              if (item.tiles !== undefined) expect(checkItemAnswer(item, joinTiles(item.tiles.answer)).kind, label).toBe('exact')
            }
          }
        }
      }
    }, 60_000)
  })
})
