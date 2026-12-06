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
  it('lowercases the first letter only', () => {
    expect(normalise('Je mange')).toBe('je mange')
    expect(normalise('  Un Belge ')).toBe('un Belge')
    expect(normalise('Belgique')).toBe('belgique')
    expect(normalise('Élève')).toBe('élève')
    expect(normalise('LE FRANÇAIS')).toBe('lE FRANÇAIS')
  })

  it('trims, collapses whitespace and lowercases the first letter', () => {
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
    expect(normalise('Je vais en France !')).toBe('je vais en France')
    expect(normalise('Tu viens?!…')).toBe('tu viens')
  })

  it('ignores punctuation between words, with or without the French space before it', () => {
    expect(normalise('oui, je viens')).toBe('oui je viens')
    expect(normalise('Moi , j’aime le sport.')).toBe("moi j'aime le sport")
    expect(normalise('Ce camp est intéressant : on peut y faire du kayak.')).toBe('ce camp est intéressant on peut y faire du kayak')
    expect(normalise('Ce camp est intéressant: on peut y faire du kayak')).toBe('ce camp est intéressant on peut y faire du kayak')
    expect(normalise('Et toi?Tu aimes lire des livres ?')).toBe('et toi tu aimes lire des livres')
  })

  it('lowercases the first letter of every sentence, as of the first one', () => {
    expect(normalise('Et toi ? Tu aimes lire des livres ?')).toBe('et toi tu aimes lire des livres')
    expect(normalise('Chouette ! Moi, j’adore faire du kayak.')).toBe("chouette moi j'adore faire du kayak")
    expect(normalise('Je viens. Il part.')).toBe('je viens il part')
  })

  it('keeps a full stop between letters, hyphens and the capitals of names inside a sentence', () => {
    expect(normalise('Est-ce que tu viens ?')).toBe('est-ce que tu viens')
    expect(normalise('Pierre Niney est mon acteur préféré.')).toBe('pierre Niney est mon acteur préféré')
    expect(normalise('a.b')).toBe('a.b')
  })

  it('writes the ligatures œ and æ out', () => {
    expect(normalise('un œuf')).toBe('un oeuf')
    expect(normalise('Un Œuf')).toBe('un Oeuf')
    expect(normalise('Œuf')).toBe('oeuf')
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
    expect(accentDiff('je me leve', 'je me lève')).toEqual([
      { position: 7, expected: 'è', actual: 'e', kind: 'accent' },
    ])
    expect(accentDiff('je séche', 'je sèche')).toEqual([{ position: 4, expected: 'è', actual: 'é', kind: 'accent' }])
    expect(accentDiff('je mangé', 'je mange')).toEqual([{ position: 7, expected: 'e', actual: 'é', kind: 'accent' }])
  })

  it('finds the characters whose letter case differs, alone or with the accents', () => {
    expect(accentDiff('un belge', 'un Belge')).toEqual([{ position: 3, expected: 'B', actual: 'b', kind: 'case' }])
    expect(accentDiff('le Français', 'le français')).toEqual([
      { position: 3, expected: 'f', actual: 'F', kind: 'case' },
    ])
    expect(accentDiff('un eleve', 'un Élève')).toEqual([
      { position: 3, expected: 'É', actual: 'e', kind: 'both' },
      { position: 5, expected: 'è', actual: 'e', kind: 'accent' },
    ])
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
      { text: "j'habite au Belgique", rules: ['country-gender-e'] },
      { text: "j'habite à Belgique", rules: ['prep-country-vs-city'] },
    ],
  }

  it('accepts the expected answer after normalisation', () => {
    expect(checkAnswer(belgique, '  j’habite en Belgique. ')).toEqual({
      kind: 'exact',
      answer: "j'habite en Belgique",
      expected: "j'habite en Belgique",
    })
  })

  it('accepts an alternative as fully correct', () => {
    const result = checkAnswer({ expected: 'je paie', alternatives: ['je paye'] }, 'Je paye.')
    expect(result).toEqual({ kind: 'alternative', answer: 'je paye', expected: 'je paie', matched: 'je paye' })
  })

  it('reports accent-only errors against the expected answer', () => {
    const result = checkAnswer({ expected: 'à Paris' }, 'a Paris')
    expect(result).toMatchObject({
      kind: 'accent',
      matched: 'à Paris',
      accents: [{ position: 0, expected: 'à', actual: 'a', kind: 'accent' }],
      candidate: null,
      rules: [],
    })
  })

  it('reports accent-only errors against an alternative', () => {
    const result = checkAnswer({ expected: 'il fait chaud', alternatives: ["c'est l'été"] }, "C'est l'ete")
    expect(result).toMatchObject({ kind: 'accent', matched: "c'est l'été" })
  })

  // Card hoofdletters-landen-talen: an inhabitant takes a capital, an adjective or a language does not.
  it('reports a wrong capital as bijna goed, with its position', () => {
    expect(checkAnswer({ expected: 'un Belge' }, 'un belge')).toEqual({
      kind: 'accent',
      answer: 'un belge',
      expected: 'un Belge',
      matched: 'un Belge',
      accents: [{ position: 3, expected: 'B', actual: 'b', kind: 'case' }],
      candidate: null,
      rules: [],
    })
    expect(checkAnswer({ expected: 'Elle est une Brésilienne.' }, 'elle est une brésilienne')).toMatchObject({
      kind: 'accent',
      accents: [{ position: 13, expected: 'B', actual: 'b', kind: 'case' }],
    })
    expect(checkAnswer({ expected: 'le français' }, 'le Français')).toMatchObject({
      kind: 'accent',
      accents: [{ position: 3, expected: 'f', actual: 'F', kind: 'case' }],
    })
  })

  it('ignores the case of the first letter of the answer', () => {
    expect(checkAnswer({ expected: 'un Belge' }, 'Un Belge').kind).toBe('exact')
    expect(checkAnswer({ expected: 'Je mange.' }, 'je mange').kind).toBe('exact')
    expect(checkAnswer({ expected: 'je mange' }, 'Je mange').kind).toBe('exact')
    expect(checkAnswer({ expected: 'Belgique' }, 'belgique').kind).toBe('exact')
  })

  it('reports accent and case errors together as bijna goed', () => {
    const result = checkAnswer({ expected: 'elle est une Brésilienne' }, 'Elle est une bresilienne')
    expect(result).toMatchObject({
      kind: 'accent',
      accents: [
        { position: 13, expected: 'B', actual: 'b', kind: 'case' },
        { position: 15, expected: 'é', actual: 'e', kind: 'accent' },
      ],
    })
    expect(checkAnswer({ expected: 'un Élève' }, 'un eleve')).toMatchObject({
      kind: 'accent',
      accents: [
        { position: 3, expected: 'É', actual: 'e', kind: 'both' },
        { position: 5, expected: 'è', actual: 'e', kind: 'accent' },
      ],
    })
  })

  it('diagnoses a candidate up to case and reports the case error', () => {
    const request = {
      expected: 'je vais au Mexique',
      candidates: [{ text: 'je vais en Mexique', rules: ['country-gender-exceptions'] }],
    }
    expect(checkAnswer(request, 'je vais en mexique')).toMatchObject({
      kind: 'diagnosis',
      rules: ['country-gender-exceptions'],
      accents: [{ position: 11, expected: 'M', actual: 'm', kind: 'case' }],
    })
  })

  it('compares case-insensitively for typos', () => {
    expect(checkAnswer({ expected: "j'habite en Belgique" }, "j'habite en belgqiue")).toMatchObject({
      kind: 'typo',
      matched: "j'habite en Belgique",
      distance: 1,
    })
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
        { text: 'je vais en Mexique', rules: ['country-gender-exceptions'] },
        { text: 'je vais à Mexique', rules: ['prep-country-vs-city'] },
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
        { text: 'je vais en Portugal', rules: ['country-gender-e'] },
        { text: 'je vais à Portugal', rules: ['prep-country-vs-city'] },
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
      candidates: [{ text: 'il vient de Brésil', rules: ['prep-du-masculine'] }],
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
    expect(result).toMatchObject({ kind: 'typo', matched: "j'habite en Belgique", distance: 1 })
  })

  describe('typos per word', () => {
    const au = { expected: 'au Portugal' }
    const typoOf = (request: { expected: string }, answer: string) => checkAnswer(request, answer).kind === 'typo'

    it('never lets a short grammar word be a typo', () => {
      expect(checkAnswer(au, 'aux Portugal').kind).toBe('wrong')
      expect(checkAnswer(au, 'du Portugal').kind).toBe('wrong')
      expect(checkAnswer({ expected: 'ils mangent' }, 'il mangent').kind).toBe('wrong')
      expect(checkAnswer({ expected: 'ils mangent' }, 'il mange').kind).toBe('wrong')
    })

    it('accepts a typo in a long word next to a correct short one', () => {
      expect(checkAnswer(au, 'au Portgual')).toMatchObject({ kind: 'typo', distance: 1 })
    })

    it('sums the distances of several typo words', () => {
      const request = { expected: 'la grande maison' }
      expect(checkAnswer(request, 'la grnade miason')).toMatchObject({ kind: 'typo', distance: 2 })
      expect(checkAnswer(request, 'la grnade xxxxxx').kind).toBe('wrong')
    })

    it('refuses a word count mismatch other than one space', () => {
      expect(typoOf({ expected: 'je mange' }, 'je mange bien')).toBe(false)
      expect(typoOf({ expected: 'je mange' }, 'mange')).toBe(false)
    })

    it('counts a missing or extra space as one typo', () => {
      expect(checkAnswer({ expected: 'je mange' }, 'jemange')).toMatchObject({ kind: 'typo', distance: 1 })
      expect(checkAnswer({ expected: 'jemange' }, 'je mange')).toMatchObject({ kind: 'typo', distance: 1 })
      expect(typoOf({ expected: 'je mange' }, 'j emang')).toBe(false)
    })
  })

  it('falls back to wrong', () => {
    expect(checkAnswer(belgique, 'je ne sais pas')).toEqual({
      kind: 'wrong',
      answer: 'je ne sais pas',
      expected: "j'habite en Belgique",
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
    expect(() => checkAnswer({ expected: 'il nait', candidates: [{ text: 'il naît', rules: ['r'] }] }, 'x')).toThrow(
      /is an accepted answer/,
    )
  })
})

// The 1990 spelling rectifications make the circumflex on i and u optional, except where it tells words apart.
describe('optional circumflex on i and u', () => {
  it('accepts the traditional spelling for the rectified one', () => {
    expect(checkAnswer({ expected: 'il nait' }, 'il naît')).toEqual({
      kind: 'alternative',
      answer: 'il naît',
      expected: 'il nait',
      matched: 'il nait',
    })
    expect(checkAnswer({ expected: "s'il vous plait" }, "S'il vous plaît !").kind).toBe('alternative')
    expect(checkAnswer({ expected: 'le gout' }, 'le goût').kind).toBe('alternative')
    expect(checkAnswer({ expected: 'mure' }, 'mûre').kind).toBe('alternative')
    expect(checkAnswer({ expected: 'surement' }, 'sûrement').kind).toBe('alternative')
  })

  it('accepts the rectified spelling for the traditional one', () => {
    expect(checkAnswer({ expected: 'naître' }, 'naitre')).toEqual({
      kind: 'alternative',
      answer: 'naitre',
      expected: 'naître',
      matched: 'naître',
    })
    expect(checkAnswer({ expected: 'en août' }, 'en aout').kind).toBe('alternative')
    expect(checkAnswer({ expected: 'un Gîte' }, 'un Gite').kind).toBe('alternative')
  })

  it('matches an alternative up to the circumflex', () => {
    const result = checkAnswer({ expected: 'je connais', alternatives: ['il connait'] }, 'il connaît')
    expect(result).toMatchObject({ kind: 'alternative', matched: 'il connait' })
  })

  it('keeps the distinctive circumflex of dû, mûr, sûr, jeûne and croître', () => {
    expect(checkAnswer({ expected: "j'ai dû" }, "j'ai du")).toMatchObject({
      kind: 'accent',
      accents: [{ position: 6, expected: 'û', actual: 'u', kind: 'accent' }],
    })
    expect(checkAnswer({ expected: 'du pain' }, 'dû pain')).toMatchObject({
      kind: 'accent',
      accents: [{ position: 1, expected: 'u', actual: 'û', kind: 'accent' }],
    })
    expect(checkAnswer({ expected: 'un fruit mûr' }, 'un fruit mur').kind).toBe('accent')
    expect(checkAnswer({ expected: 'un mur' }, 'un mûr').kind).toBe('accent')
    expect(checkAnswer({ expected: "j'en suis sûr" }, "j'en suis sur").kind).toBe('accent')
    expect(checkAnswer({ expected: 'Sûr' }, 'sur').kind).toBe('accent')
    expect(checkAnswer({ expected: 'le jeûne' }, 'le jeune').kind).toBe('accent')
    expect(checkAnswer({ expected: 'il croît' }, 'il croit').kind).toBe('accent')
  })

  it('still reports other accents and letter case, leaving the optional circumflex out', () => {
    expect(checkAnswer({ expected: 'il nait à Paris' }, 'il naît a Paris')).toMatchObject({
      kind: 'accent',
      matched: 'il nait à Paris',
      accents: [{ position: 8, expected: 'à', actual: 'a', kind: 'accent' }],
    })
    expect(checkAnswer({ expected: 'il nait' }, 'il nâit')).toMatchObject({
      kind: 'accent',
      accents: [{ position: 4, expected: 'a', actual: 'â', kind: 'accent' }],
    })
    expect(checkAnswer({ expected: 'il naît' }, 'il nâit')).toMatchObject({
      kind: 'accent',
      accents: [{ position: 4, expected: 'a', actual: 'â', kind: 'accent' }],
    })
    expect(checkAnswer({ expected: 'il nait' }, 'il naìt')).toMatchObject({
      kind: 'accent',
      accents: [{ position: 5, expected: 'i', actual: 'ì', kind: 'accent' }],
    })
    expect(checkAnswer({ expected: 'il naît' }, 'il naìt')).toMatchObject({
      kind: 'accent',
      accents: [{ position: 5, expected: 'î', actual: 'ì', kind: 'accent' }],
    })
    expect(checkAnswer({ expected: 'un Gîte' }, 'un gite')).toMatchObject({
      kind: 'accent',
      accents: [{ position: 3, expected: 'G', actual: 'g', kind: 'case' }],
    })
    expect(checkAnswer({ expected: 'il a dû naitre' }, 'il a du naître')).toMatchObject({
      kind: 'accent',
      accents: [{ position: 6, expected: 'û', actual: 'u', kind: 'accent' }],
    })
  })

  it('diagnoses a candidate up to the optional circumflex', () => {
    const request = { expected: 'ils naissent', candidates: [{ text: 'ils naitent', rules: ['r'] }] }
    expect(checkAnswer(request, 'ils naîtent')).toMatchObject({ kind: 'diagnosis', rules: ['r'], accents: [] })
  })
})

describe('circumflex in the endings of the tenses a proefwerk asks for', () => {
  const passeSimple = ['passe-simple'] as const
  const subjonctif = ['imparfait-subjonctif'] as const

  it('keeps the circumflex of the passé simple endings when the proefwerk asks for the passé simple', () => {
    expect(checkAnswer({ expected: 'nous finîmes', circumflexTenses: passeSimple }, 'nous finimes')).toMatchObject({
      kind: 'accent',
      accents: [{ position: 8, expected: 'î', actual: 'i', kind: 'accent' }],
    })
    expect(checkAnswer({ expected: 'vous fûtes', circumflexTenses: passeSimple }, 'vous futes').kind).toBe('accent')
    expect(checkAnswer({ expected: 'nous vînmes', circumflexTenses: passeSimple }, 'nous vinmes').kind).toBe('accent')
    expect(checkAnswer({ expected: 'vous eûtes', circumflexTenses: passeSimple }, 'vous eutes').kind).toBe('accent')
    expect(checkAnswer({ expected: 'vous futes', circumflexTenses: passeSimple }, 'vous fûtes').kind).toBe('accent')
  })

  it('keeps the circumflex of the imparfait du subjonctif when the proefwerk asks for it', () => {
    expect(checkAnswer({ expected: "qu'il fût", circumflexTenses: subjonctif }, "qu'il fut").kind).toBe('accent')
    expect(checkAnswer({ expected: "qu'il vînt", circumflexTenses: subjonctif }, "qu'il vint").kind).toBe('accent')
    expect(checkAnswer({ expected: "qu'il fût", circumflexTenses: passeSimple }, "qu'il fut").kind).toBe('alternative')
    expect(checkAnswer({ expected: 'vous fûtes', circumflexTenses: subjonctif }, 'vous futes').kind).toBe('alternative')
  })

  it('treats these endings by the general rule without those tenses', () => {
    expect(checkAnswer({ expected: 'nous finîmes' }, 'nous finimes').kind).toBe('alternative')
    expect(checkAnswer({ expected: "qu'il fût" }, "qu'il fut").kind).toBe('alternative')
    expect(checkAnswer({ expected: 'les abîmes' }, 'les abimes').kind).toBe('alternative')
    expect(checkAnswer({ expected: 'les boîtes' }, 'les boites').kind).toBe('alternative')
  })

  it('leaves words with a or o before the circumflex and other circumflexes to the general rule', () => {
    const both = { circumflexTenses: [...passeSimple, ...subjonctif] }
    expect(checkAnswer({ expected: 'les boîtes', ...both }, 'les boites').kind).toBe('alternative')
    expect(checkAnswer({ expected: 'il plait', ...both }, 'il plaît').kind).toBe('alternative')
    expect(checkAnswer({ expected: 'il connaît', ...both }, 'il connait').kind).toBe('alternative')
    expect(checkAnswer({ expected: 'le goût', ...both }, 'le gout').kind).toBe('alternative')
    expect(checkAnswer({ expected: 'un gîte', ...both }, 'un gite').kind).toBe('alternative')
    expect(checkAnswer({ expected: 'les abîmes', ...both }, 'les abimes').kind).toBe('accent')
  })

  it('applies to candidates and the missing-accent candidate match', () => {
    const request = { expected: 'nous finîmes', circumflexTenses: passeSimple, candidates: [{ text: 'nous finimes', rules: ['r'] }] }
    expect(checkAnswer(request, 'nous finimes')).toMatchObject({ kind: 'accent', rules: ['r'] })
    expect(() => checkAnswer({ expected: 'nous finîmes', candidates: [{ text: 'nous finimes', rules: ['r'] }] }, 'x')).toThrow(
      /is an accepted answer/,
    )
  })
})
