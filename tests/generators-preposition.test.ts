// The preposition generator: gap sentences with en / au / aux / à and de / d' / du / des before a place, on the engine
// fixture and on the real proefwerk-1 content.
import { describe, expect, it } from 'vitest'
import { checkAnswer } from '../src/core/checker/index.ts'
import { parseProefwerk } from '../src/core/content/validate.ts'
import type { Exercise, ProefwerkContent } from '../src/core/content/schema.ts'
import { checkExercise, GENERATOR_MODULES, mulberry32, prepareExercise } from '../src/core/generators/index.ts'
import type { Item } from '../src/core/generators/index.ts'
import metaText from './fixtures/engine/meta.json?raw'
import vocabText from './fixtures/engine/vocab.json?raw'

const ENTRY = { id: 'engine-test', title: 'Engine', schoolyear: '2026-2027', visible: false, current: false }

const parsed = parseProefwerk(ENTRY, new Map([['meta.json', metaText], ['vocab.json', vocabText]]))
/** The engine fixture without le Havre, whose article the engine rejects. */
const content: ProefwerkContent = { ...parsed, vocab: parsed.vocab.filter((item) => item.id !== 'le-havre') }

const FRAMES = {
  to: [{ fr: "J'habite {place}.", nl: 'Ik woon in {place}.' }],
  from: [{ fr: 'Je viens {place}.', nl: 'Ik kom uit {place}.' }],
}

function exercise(config: Record<string, unknown> = {}, extra: Partial<Exercise> = {}): Exercise {
  return {
    id: 'landen-voorzetsels',
    title: 'Landen en voorzetsels',
    icon: '🌍',
    generator: 'preposition',
    interactions: ['choice', 'type'],
    config: { frames: FRAMES, ...config },
    baseXp: 10,
    ...extra,
  }
}

function build(key: string, ex = exercise(), on = content): Item {
  return prepareExercise(on, ex).build(key, mulberry32(1))
}

/** Issues of checkExercise apart from missing rule cards, which the engine fixture has none of. */
function issues(ex: Exercise, on = content): string[] {
  return checkExercise(on, ex)
    .filter((issue) => !issue.message.includes('no rule card'))
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
}

/** Every item of the exercise: deterministic, distractors usable, the checker consistent with the item. */
function expectSoundItems(on: ProefwerkContent, ex: Exercise): void {
  const prepared = prepareExercise(on, ex)
  for (const seed of prepared.seeds) {
    const item = prepared.build(seed.key, mulberry32(7))
    expect(prepared.build(seed.key, mulberry32(7))).toEqual(item)
    expect(item).toMatchObject({ key: seed.key, topic: seed.topic, rules: seed.rules, interactions: ['choice', 'type'] })
    expect(checkAnswer(item.check, item.check.expected).kind).toBe('exact')
    for (const alternative of item.check.alternatives ?? []) expect(checkAnswer(item.check, alternative).kind).toBe('alternative')
    const texts = item.distractors.map((d) => d.text)
    expect(new Set(texts).size, seed.key).toBe(texts.length)
    expect(texts.length, seed.key).toBeGreaterThanOrEqual(3)
    for (const distractor of item.distractors) {
      const result = checkAnswer(item.check, distractor.text)
      expect(['diagnosis', 'wrong'], `${seed.key} ${distractor.text}`).toContain(result.kind)
      if (result.kind === 'diagnosis') expect(result.rules).toEqual(distractor.rules)
    }
    if (item.prompt.kind !== 'gap') throw new Error('expected a gap prompt')
    expect(item.french.startsWith(item.prompt.before)).toBe(true)
    expect(item.french.endsWith(item.prompt.after)).toBe(true)
  }
}

describe('preposition generator', () => {
  it('is registered', () => {
    expect(GENERATOR_MODULES.preposition?.name).toBe('preposition')
    expect(GENERATOR_MODULES.preposition?.interactions).toEqual(['choice', 'type'])
  })

  it('has one seed per place and direction, keyed prep:<place>:<direction>', () => {
    const { seeds } = prepareExercise(content, exercise())
    const places = content.vocab.filter((item) => item.pos === 'country' || item.pos === 'city')
    expect(seeds).toHaveLength(places.length * 2)
    expect(seeds.slice(0, 2)).toEqual([
      { key: 'prep:belgique:to', topic: 'landen', rules: ['prep-country-vs-city', 'country-gender-e', 'country-gender-exceptions', 'prep-en-feminine'] },
      { key: 'prep:belgique:from', topic: 'landen', rules: ['prep-country-vs-city', 'country-gender-e', 'country-gender-exceptions', 'prep-de-feminine', 'elision-de'] },
    ])
  })

  it('selects places by kind, direction and topic', () => {
    const cities = prepareExercise(content, exercise({ places: ['city'], directions: ['from'] })).seeds
    expect(cities.map((seed) => seed.key)).toEqual(['prep:paris:from', 'prep:amsterdam:from', 'prep:hambourg:from', 'prep:giverny:from'])
    expect(prepareExercise(content, exercise({ topics: ['werkwoorden'] })).seeds).toEqual([])
  })

  it('uses the exercise topic for the items when the exercise has one', () => {
    const seeds = prepareExercise(content, exercise({}, { topic: 'werkwoorden' })).seeds
    expect(seeds.every((seed) => seed.topic === 'werkwoorden')).toBe(true)
  })

  it('builds a gap with the Dutch sentence, the preposition as answer and the phrase as alternative', () => {
    const item = build('prep:belgique:to')
    expect(item).toMatchObject({
      key: 'prep:belgique:to',
      topic: 'landen',
      exerciseId: 'landen-voorzetsels',
      prompt: { kind: 'gap', before: "J'habite ", after: 'Belgique.', nl: 'Ik woon in België.' },
      check: { expected: 'en', alternatives: ['en Belgique'] },
      french: "J'habite en Belgique.",
    })
    expect(item.check.candidates?.map((c) => [c.text, c.rules])).toEqual([
      ['à', ['prep-country-vs-city']],
      ['au', ['country-gender-e']],
      ['à Belgique', ['prep-country-vs-city']],
      ['au Belgique', ['country-gender-e']],
    ])
    expect(item.derivation.map((s) => s.rule)).toEqual(item.rules)
  })

  it("joins d' to the place without a space", () => {
    const item = build('prep:italie:from')
    expect(item).toMatchObject({
      prompt: { before: 'Je viens ', after: 'Italie.', nl: 'Ik kom uit Italië.' },
      check: { expected: "d'", alternatives: ["d'Italie"] },
      french: "Je viens d'Italie.",
    })
    expect(checkAnswer(item.check, "d'Italie").kind).toBe('alternative')
    expect(checkAnswer(item.check, 'de Italie')).toMatchObject({ kind: 'diagnosis', rules: ['elision-de'] })
  })

  it('orders distractors: engine variants first, then the rest of the direction without a rule', () => {
    expect(build('prep:belgique:to').distractors.map((d) => [d.text, d.rules])).toEqual([
      ['à', ['prep-country-vs-city']],
      ['au', ['country-gender-e']],
      ['aux', []],
    ])
    expect(build('prep:bresil:from').distractors.map((d) => [d.text, d.rules])).toEqual([
      ['de', ['prep-du-masculine']],
      ["d'", []],
      ['des', []],
    ])
    const variant = build('prep:belgique:to').distractors[1]
    expect(variant.derivation?.some((s) => s.flipped && s.rule === 'country-gender-e')).toBe(true)
  })

  it('treats aux before a singular country as a plain wrong answer', () => {
    const item = build('prep:portugal:to')
    expect(checkAnswer(item.check, 'aux').kind).toBe('wrong')
  })

  it('leaves out the Dutch sentence when the frame has none', () => {
    const item = build('prep:paris:to', exercise({ frames: { ...FRAMES, to: [{ fr: 'Je vais {place}.' }] } }))
    expect(item.prompt).toEqual({ kind: 'gap', before: 'Je vais ', after: 'Paris.' })
    expect(item.french).toBe('Je vais à Paris.')
  })

  it('picks the frame with the rng', () => {
    const frames = { ...FRAMES, to: [{ fr: "J'habite {place}." }, { fr: 'Je vais {place}.' }] }
    const prepared = prepareExercise(content, exercise({ frames }))
    const used = new Set(Array.from({ length: 20 }, (_, i) => prepared.build('prep:paris:to', mulberry32(i)).french))
    expect(used).toEqual(new Set(["J'habite à Paris.", 'Je vais à Paris.']))
  })

  it('throws for an unknown key', () => {
    for (const key of ['prep:atlantide:to', 'prep:belgique:in', 'vocab:belgique:to', 'prep:belgique:to:x']) {
      expect(() => build(key)).toThrow(`unknown item key "${key}"`)
    }
    expect(() => build('prep:belgique:from', exercise({ directions: ['to'] }))).toThrow(/unknown item key/)
  })

  it('diagnoses the union of the variant rules', () => {
    const bound = GENERATOR_MODULES.preposition?.bind(content, exercise())
    if (bound === undefined || !bound.ok) throw new Error('expected a valid config')
    expect(new Set(bound.generator.diagnosableRules())).toEqual(
      new Set([
        'prep-country-vs-city',
        'country-gender-e',
        'country-gender-exceptions',
        'prep-masculine-vowel',
        'prep-du-masculine',
        'country-plural',
        'prep-des-plural',
        'elision-de',
      ]),
    )
    const toCities = GENERATOR_MODULES.preposition?.bind(content, exercise({ places: ['city'], directions: ['to'] }))
    if (toCities === undefined || !toCities.ok) throw new Error('expected a valid config')
    expect(toCities.generator.diagnosableRules()).toEqual([])
  })

  it('builds sound items for every seed of the engine fixture', () => {
    expect(issues(exercise())).toEqual([])
    expectSoundItems(content, exercise())
  })

  describe('config checks', () => {
    it('requires frames and one {place} per frame after a word', () => {
      expect(issues(exercise({ frames: undefined }))).toEqual([expect.stringMatching(/^config\.frames: /)])
      expect(issues(exercise({ frames: { to: [{ fr: 'J’habite.' }], from: FRAMES.from } }))).toEqual([
        expect.stringMatching(/^config\.frames\.to\.0\.fr: must contain \{place\} exactly once/),
        expect.stringMatching(/^config\.frames\.to\.0\.fr: \{place\} must follow a word and a space/),
      ])
      expect(issues(exercise({ frames: { to: [{ fr: '{place}, c’est beau.' }], from: FRAMES.from } }))).toEqual([
        'config.frames.to.0.fr: {place} must follow a word and a space',
      ])
      expect(issues(exercise({ frames: { ...FRAMES, from: [{ fr: 'Je viens {place}.', nl: 'Ik kom uit {place} of {place}.' }] } }))).toEqual([
        'config.frames.from.0.nl: must contain {place} exactly once',
      ])
      expect(issues(exercise({ frames: { ...FRAMES, at: FRAMES.to } }))).toEqual([expect.stringMatching(/^config\.frames\.at: /)])
    })

    it('requires a frame for every direction asked', () => {
      expect(issues(exercise({ frames: { to: FRAMES.to } }))).toEqual([
        'config.frames.from: direction "from" is asked, so it needs at least one frame',
      ])
      expect(issues(exercise({ frames: { to: FRAMES.to, from: [] }, directions: ['to'] }))).toEqual([])
    })

    it('reports unknown topics and a selection without places', () => {
      expect(issues(exercise({ topics: ['bestaat-niet'] }))).toEqual(['config.topics.0: unknown topic "bestaat-niet"'])
      expect(issues(exercise({ topics: ['werkwoorden'] }))).toEqual(['config: selects no country or city in vocab.json'])
    })

    it('reports a place the engine cannot handle', () => {
      expect(issues(exercise({ places: ['city'] }), parsed)).toEqual([
        expect.stringMatching(/^config: cannot ask "le-havre" \(to\): .*starts with an article/),
        expect.stringMatching(/^config: cannot ask "le-havre" \(from\): .*starts with an article/),
      ])
    })

    it('reports diagnosable rules without a rule card', () => {
      const missing = checkExercise(content, exercise({ places: ['city'], directions: ['from'] }))
      expect(missing).toEqual([
        { path: [], message: 'rule "elision-de" can be diagnosed in this exercise but has no rule card in rules.json' },
      ])
    })
  })
})

describe('preposition generator on the real proefwerk-1 content', () => {
  const DIR = '../content/2026-2027/proefwerk-1/'
  const files = new Map(
    Object.entries(
      import.meta.glob<string>('../content/2026-2027/proefwerk-1/*.json', { query: '?raw', import: 'default', eager: true }),
    ).map(([path, text]) => [path.slice(DIR.length), text]),
  )
  const real = parseProefwerk({ id: 'proefwerk-1', title: 'Proefwerk 1', schoolyear: '2026-2027', visible: false, current: true }, files)
  const frames = {
    to: [
      { fr: "J'habite {place}.", nl: 'Ik woon in {place}.' },
      { fr: 'Je vais {place}.', nl: 'Ik ga naar {place}.' },
    ],
    from: [{ fr: 'Je viens {place}.', nl: 'Ik kom uit {place}.' }],
  }

  it('passes checkExercise, rule cards included', () => {
    expect(checkExercise(real, exercise({ frames }))).toEqual([])
    expect(checkExercise(real, exercise({ frames }, { topic: 'd1-er1-voorzetsels' }))).toEqual([])
  })

  it('builds sound items for every seed', () => {
    expectSoundItems(real, exercise({ frames }))
  })

  it('yields 26 seeds for d1-er1-landen and 84 for d1-er1-voorzetsels', () => {
    const counts = new Map<string, number>()
    for (const seed of prepareExercise(real, exercise({ frames })).seeds) counts.set(seed.topic, (counts.get(seed.topic) ?? 0) + 1)
    expect(Object.fromEntries(counts)).toEqual({ 'd1-er1-landen': 26, 'd1-er1-voorzetsels': 84 })
  })
})
