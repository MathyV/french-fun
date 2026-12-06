// The generic answer checker: normalisation, edit distance, outcome policy and classification with hand-built
// candidates. The preposition shapes of docs/FEEDBACK-AND-EXPLANATIONS.md section 2 are tested here with rule ids
// of the form the preposition engine will use; the conjugation rows are in checker-conjugation.test.ts.
import { describe, expect, it } from 'vitest'
import {
  accentDiff,
  checkAnswer,
  damerauLevenshtein,
  maxTypoDistance,
  normalise,
  OUTCOME_KINDS,
  OUTCOME_POLICY,
  stripAccents,
} from '../src/core/checker/index.ts'
import type { Candidate } from '../src/core/checker/index.ts'

describe('normalise', () => {
  it('trims, collapses whitespace and lowercases', () => {
    expect(normalise('  Je   me\tlève   ')).toBe('je me lève')
  })

  it('composes decomposed accents (NFC)', () => {
    expect(normalise('je me le\u0300ve')).toBe('je me l\u00e8ve')
  })

  it('turns typographic apostrophes into a plain apostrophe', () => {
    for (const apostrophe of ['’', '‘', 'ʼ', '′', '´', '`']) {
      expect(normalise(`j${apostrophe}habite`)).toBe("j'habite")
    }
  })

  it('drops the space after an apostrophe', () => {
    expect(normalise("J' achète")).toBe("j'achète")
    expect(normalise("je m'  amuse")).toBe("je m'amuse")
  })

  it('ignores final punctuation, also after a space', () => {
    expect(normalise('Elle s’est levée.')).toBe("elle s'est levée")
    expect(normalise('Je vais en France !')).toBe('je vais en france')
    expect(normalise('Tu viens?!…')).toBe('tu viens')
  })

  it('keeps punctuation inside the answer', () => {
    expect(normalise('oui, je viens')).toBe('oui, je viens')
  })

  it('writes the ligatures œ and æ out', () => {
    expect(normalise('Un Œuf')).toBe('un oeuf')
    expect(normalise('ex æquo')).toBe('ex aequo')
  })

  it('rejects a non-string', () => {
    expect(() => normalise(42 as unknown as string)).toThrow(/expected a string/)
  })
})

describe('accents', () => {
  it('strips accents', () => {
    expect(stripAccents('élève, garçon, où, naïf')).toBe('eleve, garcon, ou, naif')
  })

  it('finds the characters whose accents differ', () => {
    expect(accentDiff('je me leve', 'je me lève')).toEqual([{ position: 7, expected: 'è', actual: 'e' }])
    expect(accentDiff('je séche', 'je sèche')).toEqual([{ position: 4, expected: 'è', actual: 'é' }])
    expect(accentDiff('je mangé', 'je mange')).toEqual([{ position: 7, expected: 'e', actual: 'é' }])
  })

  it('returns an empty list for equal texts and null for other differences', () => {
    expect(accentDiff('je lève', 'je lève')).toEqual([])
    expect(accentDiff('je leve', 'je lèves')).toBeNull()
    expect(accentDiff('je lave', 'je lève')).toBeNull()
  })
})

describe('damerauLevenshtein', () => {
  it('counts insertions, deletions and substitutions', () => {
    expect(damerauLevenshtein('kitten', 'sitting')).toBe(3)
    expect(damerauLevenshtein('', 'abc')).toBe(3)
    expect(damerauLevenshtein('abc', 'abc')).toBe(0)
  })

  it('counts a transposition of adjacent characters as 1', () => {
    expect(damerauLevenshtein('amsue', 'amuse')).toBe(1)
    expect(damerauLevenshtein('ab', 'ba')).toBe(1)
  })

  it('allows edits on top of a transposition (unrestricted variant)', () => {
    expect(damerauLevenshtein('ca', 'abc')).toBe(2)
  })

  it('counts an accented letter as one character', () => {
    expect(damerauLevenshtein('lève', 'leve')).toBe(1)
  })
})

describe('outcome policy', () => {
  it('has an entry for every outcome kind', () => {
    expect(Object.keys(OUTCOME_POLICY).sort()).toEqual([...OUTCOME_KINDS].sort())
  })

  it('scores the decided outcomes', () => {
    expect(OUTCOME_POLICY.exact).toEqual({ xpFactor: 1, retype: false, countsAsMistake: false })
    expect(OUTCOME_POLICY.alternative).toEqual({ xpFactor: 1, retype: false, countsAsMistake: false })
    expect(OUTCOME_POLICY.accent).toEqual({ xpFactor: 0.5, retype: true, countsAsMistake: true })
    expect(OUTCOME_POLICY.wrong.xpFactor).toBe(0)
    expect(OUTCOME_POLICY.wrong.countsAsMistake).toBe(true)
  })

  it('gives short answers no typo tolerance', () => {
    expect(maxTypoDistance(2)).toBe(0)
    expect(maxTypoDistance(3)).toBe(0)
  })
})

describe('checkAnswer', () => {
  const belgique = {
    expected: "J'habite en Belgique",
    candidates: [
      { text: "j'habite au belgique", rules: ['country-gender-e'] },
      { text: "j'habite à belgique", rules: ['prep-country-vs-city'] },
    ],
  }

  it('accepts the expected answer after normalisation', () => {
    expect(checkAnswer(belgique, '  j’habite en belgique. ')).toEqual({
      kind: 'exact',
      answer: "j'habite en belgique",
      expected: "j'habite en belgique",
    })
  })

  it('accepts an alternative as fully correct', () => {
    const result = checkAnswer({ expected: 'je paie', alternatives: ['je paye'] }, 'Je paye.')
    expect(result).toEqual({ kind: 'alternative', answer: 'je paye', expected: 'je paie', matched: 'je paye' })
  })

  it('reports accent-only errors against the expected answer', () => {
    const result = checkAnswer({ expected: 'à Paris' }, 'a paris')
    expect(result).toMatchObject({
      kind: 'accent',
      matched: 'à paris',
      accents: [{ position: 0, expected: 'à', actual: 'a' }],
      candidate: null,
      rules: [],
    })
  })

  it('reports accent-only errors against an alternative', () => {
    const result = checkAnswer({ expected: 'il fait chaud', alternatives: ["c'est l'été"] }, "C'est l'ete")
    expect(result).toMatchObject({ kind: 'accent', matched: "c'est l'été" })
  })

  // FEEDBACK table: "J'habite au Belgique": the country treated as masculine.
  it('diagnoses "J\'habite au Belgique"', () => {
    const result = checkAnswer(belgique, "J'habite au Belgique")
    expect(result.kind).toBe('diagnosis')
    if (result.kind !== 'diagnosis') return
    expect(result.rules).toEqual(['country-gender-e'])
    expect(result.candidate).toBe(belgique.candidates[0])
    expect(result.accents).toEqual([])
  })

  // FEEDBACK table: "Je vais en Mexique": the -e rule applied, the exception missed.
  it('diagnoses "Je vais en Mexique"', () => {
    const request = {
      expected: 'je vais au Mexique',
      candidates: [
        { text: 'je vais en mexique', rules: ['country-gender-exceptions'] },
        { text: 'je vais à mexique', rules: ['prep-country-vs-city'] },
      ],
    }
    expect(checkAnswer(request, 'Je vais en Mexique')).toMatchObject({
      kind: 'diagnosis',
      rules: ['country-gender-exceptions'],
    })
  })

  // FEEDBACK table: "Je vais à Portugal": the country treated as a city. Typed without the accent.
  it('diagnoses "Je vais à Portugal", also with an accent error on top', () => {
    const request = {
      expected: 'je vais au Portugal',
      candidates: [
        { text: 'je vais en portugal', rules: ['country-gender-e'] },
        { text: 'je vais à portugal', rules: ['prep-country-vs-city'] },
      ],
    }
    expect(checkAnswer(request, 'Je vais à Portugal')).toMatchObject({
      kind: 'diagnosis',
      rules: ['prep-country-vs-city'],
      accents: [],
    })
    expect(checkAnswer(request, 'Je vais a Portugal')).toMatchObject({
      kind: 'diagnosis',
      rules: ['prep-country-vs-city'],
      accents: [{ position: 8, expected: 'à', actual: 'a' }],
    })
  })

  // FEEDBACK table: "Il vient de Brésil": de + le not contracted.
  it('diagnoses "Il vient de Brésil"', () => {
    const request = {
      expected: 'il vient du Brésil',
      candidates: [{ text: 'il vient de brésil', rules: ['prep-du-masculine'] }],
    }
    expect(checkAnswer(request, 'Il vient de Brésil')).toMatchObject({ kind: 'diagnosis', rules: ['prep-du-masculine'] })
  })

  it('diagnoses a one-word answer without typo tolerance', () => {
    const request = { expected: 'du', candidates: [{ text: 'de', rules: ['prep-du-masculine'] }] }
    expect(checkAnswer(request, 'de')).toMatchObject({ kind: 'diagnosis', rules: ['prep-du-masculine'] })
    expect(checkAnswer(request, 'des').kind).toBe('wrong')
  })

  it('prefers the candidate with the fewest rules, then the first', () => {
    const candidates: Candidate[] = [
      { text: 'x y', rules: ['a', 'b'] },
      { text: 'x y', rules: ['c'] },
      { text: 'x y', rules: ['d'] },
    ]
    expect(checkAnswer({ expected: 'x z', candidates }, 'x y')).toMatchObject({ kind: 'diagnosis', rules: ['c'] })
  })

  it('prefers an exact candidate over one matched up to accents', () => {
    const candidates: Candidate[] = [
      { text: 'il a mangé', rules: ['first'] },
      { text: 'il a mange', rules: ['second'] },
    ]
    expect(checkAnswer({ expected: 'il est parti', candidates }, 'il a mange')).toMatchObject({
      kind: 'diagnosis',
      rules: ['second'],
      accents: [],
    })
  })

  it('reports a typo within the distance of the expected answer', () => {
    const result = checkAnswer({ expected: "j'habite en Belgique" }, "j'habite en Belgqiue")
    expect(result).toMatchObject({ kind: 'typo', matched: "j'habite en belgique", distance: 1 })
  })

  it('falls back to wrong', () => {
    expect(checkAnswer(belgique, 'je ne sais pas')).toEqual({
      kind: 'wrong',
      answer: 'je ne sais pas',
      expected: "j'habite en belgique",
    })
    expect(checkAnswer(belgique, '').kind).toBe('wrong')
  })

  it('rejects invalid requests', () => {
    expect(() => checkAnswer({ expected: ' . ' }, 'x')).toThrow(/expected answer is empty/)
    expect(() => checkAnswer({ expected: 'a b', alternatives: [''] }, 'x')).toThrow(/alternative 0 is empty/)
    expect(() => checkAnswer({ expected: 'a b', candidates: [{ text: 'a c', rules: [] }] }, 'x')).toThrow(
      /at least one non-empty rule id/,
    )
    expect(() => checkAnswer({ expected: 'a b', candidates: [{ text: 'A b.', rules: ['r'] }] }, 'x')).toThrow(
      /is an accepted answer/,
    )
  })
})
