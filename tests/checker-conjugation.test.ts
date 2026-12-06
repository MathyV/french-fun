// The answer checker fed by the conjugation engine. Every conjugation row of the diagnosis table in
// docs/FEEDBACK-AND-EXPLANATIONS.md section 2 is a test here (input to outcome kind and rule ids).
import { describe, expect, it } from 'vitest'
import { parseProefwerk } from '../src/core/content/validate.ts'
import type { Verb } from '../src/core/content/schema.ts'
import { checkConjugation, conjugationCandidates } from '../src/core/checker/index.ts'
import { conjugate, CONJUGATION_RULES as R } from '../src/core/engine/index.ts'
import type { ConjugationRequest, Subject } from '../src/core/engine/index.ts'
import checkerMeta from './fixtures/checker/meta.json?raw'
import checkerVerbs from './fixtures/checker/verbs.json?raw'
import engineMeta from './fixtures/engine/meta.json?raw'
import engineVerbs from './fixtures/engine/verbs.json?raw'

function load(id: string, meta: string, verbsText: string): readonly Verb[] {
  return parseProefwerk(
    { id, title: id, schoolyear: '2026-2027', visible: false, current: false },
    new Map([
      ['meta.json', meta],
      ['verbs.json', verbsText],
    ]),
  ).verbs
}

const verbs = load('checker-test', checkerMeta, checkerVerbs)

function verb(id: string): Verb {
  const found = verbs.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`fixture has no verb "${id}"`)
  return found
}

function request(id: string, tense: ConjugationRequest['tense'], subject: Subject, negation?: 'pas'): ConjugationRequest {
  return { verb: verb(id), tense, subject, negation }
}

describe('diagnosis table (FEEDBACK-AND-EXPLANATIONS.md section 2)', () => {
  it('"Elle s\'est levé": missing agreement', () => {
    const result = checkConjugation(verbs, request('se-lever', 'passe-compose', { pronoun: 'elle' }), "Elle s'est levé")
    expect(result.kind).toBe('diagnosis')
    if (result.kind !== 'diagnosis') return
    expect(result.rules).toEqual([R.agreementEtre])
    expect(result.accents).toEqual([])
    expect(result.correct.text).toBe("elle s'est levée")
    expect(result.correct.steps.some((s) => s.rule === R.agreementEtre && s.facts.ending === 'e')).toBe(true)
  })

  it('"Je me ai levé": wrong auxiliary and missing elision', () => {
    const result = checkConjugation(
      verbs,
      request('se-lever', 'passe-compose', { pronoun: 'je', gender: 'm' }),
      'Je me ai levé',
    )
    expect(result).toMatchObject({ kind: 'diagnosis', rules: [R.auxiliaryPronominal, R.elisionReflexive] })
    expect(result.correct.text).toBe('je me suis levé')
  })

  it('"Je m\'ai levé": wrong auxiliary alone', () => {
    const result = checkConjugation(
      verbs,
      request('se-lever', 'passe-compose', { pronoun: 'je', gender: 'f' }),
      "je m'ai levé",
    )
    expect(result).toMatchObject({ kind: 'diagnosis', rules: [R.auxiliaryPronominal] })
  })

  it('"Je me amuse": missing elision', () => {
    const result = checkConjugation(verbs, request('s-amuser', 'present', { pronoun: 'je' }), 'Je me amuse')
    expect(result).toMatchObject({ kind: 'diagnosis', rules: [R.elisionReflexive], accents: [] })
    expect(result.correct.text).toBe("je m'amuse")
  })

  it('"Je me leve": accent-only, with the stem change rule that explains it', () => {
    const result = checkConjugation(verbs, request('se-lever', 'present', { pronoun: 'je' }), 'Je me leve')
    expect(result.kind).toBe('accent')
    if (result.kind !== 'accent') return
    expect(result.matched).toBe('je me lève')
    expect(result.accents).toEqual([{ position: 7, expected: 'è', actual: 'e', kind: 'accent' }])
    expect(result.rules).toEqual([R.stemAcheter])
    expect(result.candidate?.conjugation.flipped).toEqual([R.stemAcheter])
  })

  it('"Je vais lever" (futur proche of se lever): reflexive pronoun missing', () => {
    const result = checkConjugation(verbs, request('se-lever', 'futur-proche', { pronoun: 'je' }), 'Je vais lever')
    expect(result).toMatchObject({ kind: 'diagnosis', rules: [R.reflexivePronoun] })
    expect(result.correct.text).toBe('je vais me lever')
  })

  const maquillee = request('se-maquiller', 'passe-compose', { pronoun: 'elle' }, 'pas')

  it('"Elle ne se pas est maquillée": negation in the wrong place', () => {
    const result = checkConjugation(verbs, maquillee, 'Elle ne se pas est maquillée')
    expect(result).toMatchObject({ kind: 'diagnosis', rules: [R.negationBeforeAuxiliary] })
    expect(result.correct.text).toBe("elle ne s'est pas maquillée")
  })
})

describe('checkConjugation', () => {
  it('accepts the correct answer', () => {
    const result = checkConjugation(verbs, request('se-lever', 'present', { pronoun: 'je' }), ' Je me lève. ')
    expect(result.kind).toBe('exact')
  })

  it('accepts "je paye" next to "je paie" as fully correct', () => {
    const payer = request('payer', 'present', { pronoun: 'je' })
    expect(checkConjugation(verbs, payer, 'je paie').kind).toBe('exact')
    expect(checkConjugation(verbs, payer, 'Je paye')).toMatchObject({ kind: 'alternative', matched: 'je paye' })
  })

  it('never pairs the two placements of the negation word', () => {
    for (const tense of ['passe-compose', 'futur-proche', 'passe-recent'] as const) {
      const candidates = conjugationCandidates(verbs, request('se-lever', tense, { pronoun: 'elle' }, 'pas'))
      const both = candidates.filter((c) => c.rules.includes(R.negationCompound) && c.rules.includes(R.negationBeforeAuxiliary))
      expect(both).toEqual([])
      expect(candidates.some((c) => c.rules.length === 2 && c.rules.includes(R.negationBeforeAuxiliary))).toBe(true)
    }
  })

  it('does not treat the kept y of -ayer verbs as a mistake in combinations', () => {
    const candidates = conjugationCandidates(verbs, request('payer', 'present', { pronoun: 'je' }, 'pas'))
    expect(candidates.some((c) => c.rules.includes(R.stemPayer))).toBe(false)
  })

  it('diagnoses the stem change of -oyer/-uyer verbs, where the y is wrong', () => {
    const result = checkConjugation(verbs, request('s-ennuyer', 'present', { pronoun: 'je' }), "je m'ennuye")
    expect(result).toMatchObject({ kind: 'diagnosis', rules: [R.stemPayer] })
  })

  it('reports accent errors on top of a diagnosis', () => {
    const result = checkConjugation(
      verbs,
      request('se-lever', 'passe-compose', { pronoun: 'je', gender: 'm' }),
      'je me ai leve',
    )
    expect(result).toMatchObject({
      kind: 'diagnosis',
      rules: [R.auxiliaryPronominal, R.elisionReflexive],
      accents: [{ position: 12, expected: 'é', actual: 'e' }],
    })
  })

  it('reports an accent-only error in nous with the stem change flip', () => {
    const result = checkConjugation(verbs, request('se-lever', 'present', { pronoun: 'nous' }), 'nous nous lèvons')
    expect(result).toMatchObject({ kind: 'accent', rules: [R.stemAcheter] })
  })

  it('reports an accent-only error without a rule', () => {
    const result = checkConjugation(verbs, request('habiter', 'present', { pronoun: 'il' }), 'il habité')
    expect(result).toMatchObject({ kind: 'accent', rules: [], candidate: null })
  })

  it('reports a typo', () => {
    const result = checkConjugation(verbs, request('s-amuser', 'present', { pronoun: 'je' }), "je m'amsue")
    expect(result).toMatchObject({ kind: 'typo', distance: 1, matched: "je m'amuse" })
  })

  it('accepts a space after the apostrophe', () => {
    expect(checkConjugation(verbs, request('s-amuser', 'present', { pronoun: 'je' }), "Je m' amuse").kind).toBe('exact')
  })

  it('leaves out candidates equal to the answer or to a simpler candidate', () => {
    const req = request('se-lever', 'passe-compose', { pronoun: 'elle' }, 'pas')
    const candidates = conjugationCandidates(verbs, req)
    const texts = candidates.map((c) => c.text)
    expect(new Set(texts).size).toBe(texts.length)
    expect(texts).not.toContain("elle ne s'est pas levée")
    for (const c of candidates) {
      if (c.rules.includes(R.personForm)) expect(c.conjugation.flipped).toEqual([])
      else expect(c.conjugation.flipped).toEqual(c.rules)
    }
  })
})

describe('person-form: the verb form of another person', () => {
  it('"je m\'amuses": the tu form', () => {
    const result = checkConjugation(verbs, request('s-amuser', 'present', { pronoun: 'je' }), "je m'amuses")
    expect(result).toMatchObject({ kind: 'diagnosis', rules: [R.personForm], accents: [] })
    if (result.kind !== 'diagnosis') return
    expect(result.candidate.facts).toEqual({ person: 'tu' })
    expect(result.candidate.conjugation.text).toBe("tu t'amuses")
  })

  it('"nous mangez": the vous form', () => {
    const result = checkConjugation(verbs, request('manger', 'present', { pronoun: 'nous' }), 'nous mangez')
    expect(result).toMatchObject({ kind: 'diagnosis', rules: [R.personForm], candidate: { facts: { person: 'vous' } } })
  })

  it('"ils mange": the il form, nearer than the je form it equals', () => {
    const result = checkConjugation(verbs, request('manger', 'present', { pronoun: 'ils' }), 'ils mange')
    expect(result).toMatchObject({ kind: 'diagnosis', rules: [R.personForm], candidate: { facts: { person: 'il' } } })
  })

  it('"elle ont mangé": the ils form of the auxiliary', () => {
    const result = checkConjugation(verbs, request('manger', 'passe-compose', { pronoun: 'elle' }), 'elle ont mangé')
    expect(result).toMatchObject({ kind: 'diagnosis', rules: [R.personForm], candidate: { facts: { person: 'ils' } } })
  })

  it('keeps the requested reflexive pronoun, negation and agreement, and elides again before the new form', () => {
    const req = request('se-lever', 'passe-compose', { pronoun: 'je', gender: 'f' }, 'pas')
    const forms = conjugationCandidates(verbs, req)
      .filter((c) => c.rules.includes(R.personForm))
      .map((c) => [c.facts.person, c.text])
    expect(forms).toEqual([
      ['nous', 'je ne me sommes pas levée'],
      ['tu', "je ne m'es pas levée"],
      ['il', "je ne m'est pas levée"],
      ['vous', "je ne m'êtes pas levée"],
      ['ils', 'je ne me sont pas levée'],
    ])
    const avoir = conjugationCandidates(verbs, request('manger', 'passe-compose', { pronoun: 'je', gender: 'm' }))
    expect(avoir.filter((c) => c.rules.includes(R.personForm)).map((c) => c.text)).toContain("j'ont mangé")
  })

  it('leaves out a person form equal to the correct answer (je and il mange)', () => {
    const candidates = conjugationCandidates(verbs, request('manger', 'present', { pronoun: 'je' }))
    const persons = candidates.filter((c) => c.rules.includes(R.personForm)).map((c) => c.facts.person)
    expect(persons).toEqual(['nous', 'tu', 'vous', 'ils'])
  })

  // A plural agreement for je is an agreement mistake, which no engine flip produces (the agreement-etre flip
  // drops the ending), so it is only within typo distance.
  it('"je suis allés" is not a person form: the auxiliary is the je form', () => {
    const req = request('aller', 'passe-compose', { pronoun: 'je', gender: 'm' })
    const result = checkConjugation(verbs, req, 'je suis allés')
    expect(result).toMatchObject({ kind: 'typo', matched: 'je suis allé', distance: 1 })
  })

  it('a real typo stays a typo', () => {
    const result = checkConjugation(verbs, request('s-amuser', 'present', { pronoun: 'je' }), "je m'amsue")
    expect(result).toMatchObject({ kind: 'typo', distance: 1 })
  })
})

describe('conjugationCandidates on the engine fixture', () => {
  const all = load('engine-test', engineMeta, engineVerbs)
  const subjects: Subject[] = [
    { pronoun: 'je', gender: 'f' },
    { pronoun: 'tu', gender: 'm' },
    { pronoun: 'il' },
    { pronoun: 'elle' },
    { pronoun: 'on' },
    { pronoun: 'nous', gender: 'f' },
    { pronoun: 'vous', gender: 'm', number: 'sg' },
    { pronoun: 'ils' },
    { pronoun: 'elles' },
  ]

  it('builds candidates for every verb, tense, subject and negation without throwing', () => {
    let count = 0
    for (const v of all) {
      for (const tense of v.tenses) {
        for (const subject of subjects) {
          for (const negation of [undefined, 'pas'] as const) {
            const req = { verb: v, tense, subject, negation }
            for (const candidate of conjugationCandidates(all, req)) {
              expect(candidate.rules.length).toBeGreaterThan(0)
              count++
            }
            expect(checkConjugation(all, req, conjugate(all, req).text).kind).toBe('exact')
          }
        }
      }
    }
    expect(count).toBeGreaterThan(1000)
  })
})
