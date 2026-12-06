# Answer checker

`src/core/checker/` classifies a typed answer: correct, an accepted alternative, an error in accents or capitals
only, a known grammar mistake (with the rules behind it), a typo, or wrong. What the feedback screen does with each
outcome is in [FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md).

The checker has two layers:

- **Generic core** (`check.ts`): takes the expected answer, its accepted alternatives and a list of candidate wrong
  answers, each tagged with the rule ids it reverses. It knows nothing about grammar, so every engine (conjugation,
  prepositions) feeds it the same way.
- **Adapters** per engine. `conjugation.ts` builds the inputs from the conjugation engine
  and `preposition.ts` from the preposition engine (see [ENGINE.md](ENGINE.md)).

Like the engine, the checker is plain TypeScript that runs in the browser and in Node with type stripping. Invalid
input throws an `Error`.

## API

All exports come from `src/core/checker/index.ts`.

```ts
import { checkConjugation, checkAnswer, OUTCOME_POLICY } from '../core/checker/index.ts'

const result = checkConjugation(content.verbs, { verb: seLever, tense: 'present', subject: { pronoun: 'je' } }, 'Je me leve')
result.kind                  // 'accent'
result.accents               // [{ position: 7, expected: 'è', actual: 'e', kind: 'accent' }]
result.rules                 // ['stem-acheter']
result.correct.steps         // derivation of "je me lève"
OUTCOME_POLICY[result.kind]  // { xpFactor: 0.5, retype: true, countsAsMistake: true }
```

### `checkAnswer(request, answer): CheckResult`

`request`:

| Field | Meaning |
|---|---|
| `expected` | The correct answer. |
| `alternatives` | Optional. Other spellings that are fully correct (`je paye` next to `je paie`). |
| `candidates` | Optional. Known wrong answers `{ text, rules }`; `rules` lists the rule ids the student got wrong, at least one. A candidate may carry more fields (the adapter adds the wrong form's derivation); the result returns the same object. |

It throws when the expected answer or an alternative is empty after normalisation, when a candidate has no text or
no rules, and when a candidate equals an accepted answer (up to an [optional circumflex](#optional-circumflex-on-i-and-u)).

Every result has `kind`, `answer` (the student's answer, normalised) and `expected` (normalised). Per kind:

| Kind | Extra fields | When |
|---|---|---|
| `exact` | | The answer equals the expected answer. |
| `alternative` | `matched` | The answer equals an alternative, or an accepted answer up to an [optional circumflex](#optional-circumflex-on-i-and-u) on i or u; `matched` is that accepted text. |
| `accent` | `matched`, `accents`, `candidate`, `rules` | The answer equals the expected answer or an alternative (`matched`) except for accents and letter case (optional circumflexes left out of `accents`). If a candidate equals the answer exactly, it is `candidate` and its rules are in `rules`; otherwise `candidate` is `null` and `rules` is empty. |
| `article` | | Not a checker result: `checkItemAnswer` reports it for a typed answer that equals the bare word of a noun, without its article, exactly or up to accents and letter case (`Item.withoutArticle`). The checker's own result for it is `wrong`; the answer breaks `article-required` (`ItemAnswer.rules`, which holds the checker's `rules` for `diagnosis` and `accent`). A misspelled bare word stays `wrong` or `typo`. It wins over `typo`: *Afghanistan* is close to *l'Afghanistan*. |
| `diagnosis` | `candidate`, `rules`, `accents` | The answer equals a candidate, or equals one except for accents and letter case; `accents` lists those errors (empty for an exact match). |
| `typo` | `matched`, `distance` | The answer is within the per-word typo distance of the expected answer or an alternative. |
| `wrong` | | Nothing matched. |

`accents` is a list of `{ position, expected, actual, kind }`: the characters whose accents or letter case differ,
with their position in both normalised texts (a letter with its accents counts as one character), so the UI can
highlight the *è* in *lève* or the *B* in *Belge*. `kind` says what differs, so the feedback can name it ("Let goed
op de accenten" or "Let op de hoofdletter"):

| `kind` | Example (typed for expected) |
|---|---|
| `accent` | *e* for *è* |
| `case` | *b* for *B*, *F* for *f* |
| `both` | *e* for *É* |

### Letter case

A wrong capital counts like a wrong accent: *un belge* for *un Belge* and *le Français* for *le français* are
`accent` results with a `case` entry, so "bijna goed" (half XP, retype, a mistake). The course teaches the
difference (rule card `hoofdletters-landen-talen`: *un Belge*, *une Brésilienne* against *belge*, *le français*).
The first letter of every sentence is the exception: normalisation lowercases it, so a sentence start or a phone's
auto-capitalisation is never an error (*Un Belge* for *un Belge*, *je mange* for *Je mange.* and *et toi ? tu aimes*
for *Et toi ? Tu aimes* are `exact`).

Case errors reuse the `accent` outcome rather than adding an outcome kind of their own: the policy is the same, an
answer with accent and case errors together needs no rule for which kind wins, and the per-entry `kind` already tells
the UI what to say.

When several candidates match, the one with the fewest rules wins, and on a tie the first in the list. An exact
candidate match beats a match up to accents.

### `checkConjugation(verbs, request, answer): ConjugationCheck`

Conjugates `request` (a `ConjugationRequest` without `flip`), builds the candidates with
`conjugationCandidates` and calls `checkAnswer`. The result is the `CheckResult` plus `correct`: the correct
`Conjugation`, whose `steps` explain the answer ("Zo kom je eraan: ...") whatever the outcome. A candidate's
`conjugation` holds the wrong form's derivation with the flipped steps marked; for a `person-form` candidate it is
the correct conjugation for the person whose form the student wrote (*tu t'amuses* for *je m'amuses*). A
candidate's `facts` holds facts for the explanation: `{ person }` for `person-form` (the présent key `je`, `tu`,
`il`, `nous`, `vous` or `ils`, so the UI can say "dit is de vorm van tu"), empty otherwise.

### `conjugationCandidates(verbs, request): ConjugationCandidate[]`

1. Every single-rule variant from `ruleVariants`.
2. The person forms, rule `person-form`: the correct answer with its finite verb replaced by the form of each
   other person in the same tense and negation (*je m'amuses*, *nous mangez*, *elle ont mangé*, *je ne me sont
   pas levée*). The finite verb is the présent form, the auxiliary of the passé composé, or *aller*/*venir* in the
   futur proche and passé récent. The subject, the reflexive pronoun, the negation and the participle agreement
   stay those of the requested subject, and the word before the finite verb is elided again for the new form
   (*j'ont mangé*). So a person-form mistake is only the finite verb of another person; a wrong reflexive pronoun
   (*je te lève*) or a wrong agreement (*je suis allés*) is not one. Persons are the présent keys, so *elle* and
   *on* have no person form *il*. When two persons share a form, the nearer one is kept: the same grammatical
   person in the other number first, then the same number (*ils mange* is the *il* form, not the *je* form).
3. Every combination of two of those rules, built with `conjugate` and `flip: [a, b]` (*je me ai levé*: the
   auxiliary and the elision of *me*). Two rules are combined only when each still occurs in the derivation after
   the other is flipped: flipping the auxiliary replaces the agreement rule, leaving out the reflexive pronoun
   removes its elision.

A form equal to an accepted answer or to an earlier candidate is left out, so a form is always explained by the
fewest rules, and a single-rule variant wins over a person form with the same text. A rule whose single flip gives an accepted answer (`stem-payer` for -ayer verbs, *je paye*) is not a
mistake and is left out of the combinations too.

### `checkPreposition(request, answer, options?): PrepositionCheck`

Builds the correct `PlacePreposition` for `request` (a `PlacePrepositionRequest` without `flip`), the candidates
with `prepositionCandidates` and calls `checkAnswer`. The result is the `CheckResult` plus `correct`, whose `steps`
explain the answer. `options.target` selects what the student types: `'preposition'` (default, the gap `au`) or
`'phrase'` (`aux Pays-Bas`).

### `prepositionCandidates(request, options?): PrepositionCandidate[]`

One candidate per variant of `placePrepositionVariants` (single-rule flips; variants with the same text are already
reduced to the most specific rule), with the text of the chosen target. A candidate's `preposition` holds the wrong
form's derivation with the flipped step marked.

## Normalisation

`normalise(text)` is applied to the answer and to every accepted and candidate text before comparing:

| Step | Example | Why |
|---|---|---|
| Unicode NFC | `e` + combining grave → `è` | Keyboards and phones may send decomposed accents. |
| Ligatures written out | `œuf` → `oeuf`, `æ` → `ae`, `Œ` → `Oe` | *oe* is accepted as fully correct: the ligature is a typographic convention, not an accent, and neither Dutch nor French keyboards have a key for it. The owner decided that *oe* stays fully correct. |
| Apostrophes | `’ ‘ ʼ ′ ´ \`` → `'` | Phones type curly apostrophes; dead-key layouts produce ´ or \`. |
| Whitespace | runs of spaces, tabs, non-breaking spaces → one space; trimmed | |
| Space after an apostrophe dropped | `j' achète` → `j'achète` | The elision is right; the space is a typing habit. |
| Final punctuation dropped | `levée.`, `France !` → no punctuation | Punctuation is not what an answer practises. |
| Punctuation between words dropped | `Moi, j'aime` → `moi j'aime`; `Et toi ? Tu`, `Et toi? Tu` → `et toi tu`; `intéressant : on` → `intéressant on` | `,` `;` `:` `!` `?` `…` with the spaces around them, and a full stop followed by a space, become one space. A typed sentence (a phrase of the actes de parole) is not wrong for a missing comma or for writing *toi?* without the French space before `?`. Apostrophes and hyphens are part of words and stay (*est-ce que*); a full stop between letters stays. |
| First letter of every sentence lowercased | `Un Belge` → `un Belge`; `Et toi ? Tu aimes` → `et toi tu aimes` | A sentence start, at the beginning or after `.` `!` `?` `…`, or a phone's auto-capitalisation. Every other capital stays (see [Letter case](#letter-case)). |

Accents and capitals other than at a sentence start are never normalised away: they decide between `exact` and
`accent`.

### Optional circumflex on i and u

The content uses the 1990 rectified spelling, like the book (*connaitre*, *il plait*, *le gout*). The traditional
spelling is just as correct, so an answer that differs from an accepted answer only in a circumflex on i or u is
`alternative`, in both directions: *il naît* for *il nait* and *naitre* for *naître*. `significantAccentDiff` in
`normalise.ts` is `accentDiff` without these differences; `checkAnswer` uses it for the accent step, the
accent-matched candidates and the check that no candidate is an accepted answer, and the missing-article match in
`src/core/generators/answer.ts` uses it too.

The rule, as in the 1990 report and the OQLF summary: the circumflex on i and u is no longer required, except where
it tells words apart. The checker keeps it as an accent error in these words (the word around the letter that has
the circumflex, in lower case):

- *dû*, *mûr*, *sûr*: masculine singular only (*due*, *mure*, *surs* and derived words such as *surement* or *murir*
  follow the general rule). *du* for *dû* or *sur* for *sûr* is another word, so it stays an accent error, in both
  directions.
- *jeûne*, *jeûnes* (noun or verb).
- The forms of *croître* that would otherwise be forms of *croire*: *croîs*, *croît*, *crû*, *crûs*, *crût*,
  *crûmes*, *crûtes*, *crûrent*, *crûsse*, *crûsses*, *crûssions*, *crûssiez*, *crûssent*.

Other accents and letter case still count: *il naît a Paris* for *il nait à Paris* is `accent` with only the *à*
listed, and *nâit* or *naìt* for *nait* is `accent`.

The report also keeps the circumflex in the verb endings of the passé simple (*nous finîmes*, *vous fûtes*) and of
the imparfait du subjonctif (*qu'il fût*). These endings cannot be told apart from nouns by their letters
(*abîmes*), so the checker keeps them only when the proefwerk asks for the tense (`CIRCUMFLEX_TENSES` in
`normalise.ts`: `passe-simple`, `imparfait-subjonctif`):

| Tense | Circumflexed i or u followed by, at the end of the word | Examples |
|---|---|---|
| `passe-simple` | `mes`, `tes`, `nmes`, `ntes` | *nous finîmes*, *vous fûtes*, *vous eûtes*, *nous vînmes* |
| `imparfait-subjonctif` | `t`, `nt` | *qu'il fût*, *qu'il vînt* |

No form of these tenses has *a* or *o* before the circumflexed letter, so words such as *il plaît*, *il connaît*,
*le goût* and *les boîtes* keep the general rule in every proefwerk. A noun with one of these endings and another
letter before it (*les abîmes*) counts as distinctive too in a proefwerk that asks for the tense.

A proefwerk asks for a tense when its verbs are practised in it (`tenses` in verbs.json) or a template uses it:
`circumflexTenses` in `src/core/generators/registry.ts` derives the list from the content, and `prepareExercise`
puts it on every item's `check.circumflexTenses` (left out when empty). `checkAnswer` passes it to every
`significantAccentDiff` call, and the missing-article match takes it from the item. The content schema has neither
tense yet (`TENSES` in `src/core/content/schema.ts`), so every current proefwerk uses the general rule for these
endings.

Sources: Conseil supérieur de la langue française,
[*Les rectifications de l'orthographe*](https://www.academie-francaise.fr/sites/academie-francaise.fr/files/rectifications_1990.pdf),
Journal officiel, 6 December 1990 (published by the Académie française), and the Office québécois de la langue
française,
[*Rectifications liées à l'accent circonflexe*](https://vitrinelinguistique.oqlf.gouv.qc.ca/23166/lorthographe/rectifications-de-lorthographe/rectifications-liees-aux-accents-et-au-trema/rectifications-liees-a-laccent-circonflexe).

## Order of the checks

normalise → exact → alternative (also up to an optional circumflex) → accent or case only → diagnosis → typo → wrong
(as in [PLAN.md](PLAN.md#6-answer-checking)).

**Accent-only wins over a diagnosis.** *Je me leve* for *je me lève* is both accent-only and the `stem-acheter`
flip. It is reported as `accent` with `rules: ['stem-acheter']`, because section 2b of
[FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md#2b-accent-errors) treats an answer that differs only in
accents as "Bijna goed!" (half XP, retype) and names *se lever* as the example where the accent rule is explained as
well, and the "Je me leve" row in the table is a ⚠️ ("bijna"), not a ❌. The student scores as for any accent error
and still sees the rule.

**Typo** is measured per word (`typoDistance` in `check.ts`), against the expected answer and each alternative.
The distance is Damerau-Levenshtein (`damerauLevenshtein`, unrestricted: insertions, deletions, substitutions and
transpositions of adjacent characters each cost 1). Both texts are normalised and split on spaces; an apostrophe
belongs to its word, so *m'amuse* is one word. Letter case is ignored.

- Same number of words: every word that differs must be within `maxTypoDistance(length)` of the expected word's own
  length: 0 up to 4 characters, 1 up to 12, 2 above. The reported `distance` is the sum over the words. A short word
  that carries grammar is therefore never a typo: *aux Portugal* and *du Portugal* for *au Portugal* are `wrong`,
  *au Portgual* is a `typo`, and *il mange* for *ils mangent* is not (*il* against *ils* is 0 tolerance).
- Different number of words: a typo only when the answer differs by exactly one space (*jemange* for *je mange*, or
  the reverse), so the letters are the same; the distance is 1. Any other difference in word count is `wrong`.

An accented letter typed without its accent counts as one edit.

## Outcome policy

`OUTCOME_POLICY` in `policy.ts` is the only place that decides what an outcome means for the student:

| Kind | `xpFactor` | `retype` | `countsAsMistake` |
|---|---|---|---|
| `exact` | 1 | no | no |
| `alternative` | 1 | no | no |
| `accent` | 0.5 | yes | yes |
| `article` | 0.5 | yes | yes |
| `diagnosis` | 0 | no | yes |
| `typo` | 0.5 | yes | yes |
| `wrong` | 0 | no | yes |

Only answers wrong in accents or capitals only, typos and a missing article are "bijna goed" (half XP, retype). Every recognised
grammar mistake (`diagnosis`) earns 0 XP, is not retyped and counts as a mistake; a gentler tone for some diagnoses
is a UI concern, not a policy difference.

### XP per interaction

`INTERACTION_XP` in `policy.ts` weights the XP by how the item was answered: recalling and typing the answer is
harder than recognising it, building it from word tiles sits between the two (every word is given, but the order and
the wrong tiles are the student's), typing what a French voice reads (`listen`) weighs as much as typing, and a
true/false guess, one pair of a match step or one card of a sort step (a
pick among 2 to 4 groups) is easier still.

| Interaction | Weight |
|---|---|
| `choice` | 1 |
| `truefalse` | 0.5 |
| `match` | 0.5 per pair |
| `sort` | 0.5 per card |
| `tiles` | 1.25 |
| `type` | 1.5 |
| `listen` | 1.5 |

An answer earns `round(baseXp × xpFactor × weight)`, with `baseXp` from the exercise, before tips and the combo and
discovery bonus ([SESSION.md](SESSION.md#xp-and-bonuses)). A choice answer is `exact`,
`diagnosis` (the chosen distractor names rules) or `wrong`; a sentence built from tiles is `exact`, `alternative`,
`diagnosis` or `wrong`; only typed answers reach the other kinds. The round
flow is in [SESSION.md](SESSION.md).
