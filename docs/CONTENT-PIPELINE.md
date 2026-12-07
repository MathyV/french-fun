# Content pipeline: adding a new proefwerk

This is the guide a person or an AI agent follows to add proefwerk 2, 3, … end to end. It gives the order of the
work and the decisions to make; the fields and checks themselves are specified in
[CONTENT-SCHEMA.md](CONTENT-SCHEMA.md), the generators in [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md), and the stored
progress in [PROGRESS.md](PROGRESS.md). Proefwerk 1 (`content/2026-2027/proefwerk-1/`, scope in
[frans-2026-2027-proefwerk-1.md](scope/frans-2026-2027-proefwerk-1.md)) is the worked example throughout.

Same mechanics, different content needs no code: only files under `content/` and a scope document change. A new
mechanic needs a generator module (see [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md#3-exercise-types-declared-per-proefwerk)).

## Copyright rules (always)

- `assets/` is **git-ignored** and never published.
- Nothing visual or audio from the book goes into the app: no images, scans, layouts or recordings.
- Facts are used as data: word ↔ translation, gender, conjugation rules.
- Example sentences, texts and exercises are **always newly written**, never copied. Reading texts follow the
  format of the book's ads, posters and texts, never their content (see [Reading texts](#reading-texts)).
- Pronunciation comes from the browser's own text-to-speech.

## Steps

1. **Drop the assets** in `assets/<schoolyear>/<proefwerk-N>/`: the course PDF(s) and photos of the studiewijzer.
2. **Scope document**: Claude transcribes the studiewijzer into
   `docs/scope/frans-<schoolyear>-<proefwerk-N>.md`, following the layout of
   [frans-2026-2027-proefwerk-1.md](scope/frans-2026-2027-proefwerk-1.md): the sources with the offset between PDF
   page and book page per PDF, the scope rules, one table per En route with every "Ik kan …" row mapped to book
   pages and to how the app covers it (in scope, out of scope or unclear), and the vocabulary sources.
   **You confirm the scope.** Link the new scope document from the documentation list in `README.md`.
3. **Register** the proefwerk in `content/index.json` with `"visible": false` and create its folder with a
   `meta.json` (see [index.json](CONTENT-SCHEMA.md#indexjson)). The validator rejects a content folder that is not
   registered and an entry without `meta.json`, so this comes before extraction and validation. A hidden proefwerk
   is not deployed: `npm run build` leaves it out of the app, title included. Leave `current` on the published
   proefwerk for now: the validator rejects a hidden `current` proefwerk, because the production build drops it and
   the start screen would have no "Nu aan de beurt" (`src/ui/StartScreen.svelte`).
4. **Topics** in `meta.json`: one topic per "Ik kan …" row, with the row as Dutch `label`. Topic ids name the
   dossier and En route (`d1-er2-kleding-weer`). Give every topic its own `icon` (see
   [Rules that commonly bite](#rules-that-commonly-bite)).
5. **Extraction**: Claude reads the referenced pages and fills
   `content/<schoolyear>/<proefwerk-N>/*.json` following the schema
   (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md)):
   1. **Text per book page.** PDF text is extracted locally with `pdfjs-dist`, installed in a temp dir and not
      part of the project, one text per book page. The scope document gives the offset between PDF page and book
      page per PDF, so every item can record its book `page`.
   2. **One fragment per section.** Each En route (studiewijzer section) is extracted on its own into vocab,
      verbs, phrases and rule cards with theory questions, limited to the pages and rows the scope document marks
      in scope.
   3. **Integration.** The fragments are merged into one proefwerk folder: an item that occurs in two sections
      becomes one item (one id, the first page, one topic), rule cards on the same rule are merged with all their
      examples and questions, `related` links are added across sections, and examples that come close to a
      sentence of the book are rewritten.
   4. **Reading texts.** The reading rows get original texts in `texts.json`, see [Reading texts](#reading-texts).
   5. **Exercises.** `exercises.json` declares the exercise types over the existing generators, see
      [Choosing exercises](#choosing-exercises).
   6. **Review document.** Claude reports the merges, the additions one section found and another did not list,
      the rewrites and the open questions, for your review.
6. **Validate**: `npm run validate-content` checks every file against the schemas and the cross-file checks
   (ids, topics, references between files, rule card ids against the engines' rule ids), then runs every
   exercise through its generator: the config, the interactions, the minimum number of items per exercise and per
   topic, that every item builds, and that every rule the exercise can diagnose has a rule card. It reports every
   problem as file plus JSON path and exits non-zero if there is any. It validates hidden proefwerken too. CI runs
   it before the build. Templates are checked against the verbs and vocab they use (see
   [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#templatesjson)).
7. **Review**: you review the content and try it out, see [Checking locally](#checking-locally).
8. **Publish**, see [Publishing](#publishing).

Content that builds on earlier proefwerken (e.g. "déjà vu" vocab) can be
referenced by id instead of duplicated.

## Choosing exercises

Each exercise in `exercises.json` is one tile on the proefwerk home. The generator follows from the kind of
"Ik kan …" row; its config is specified in [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#exercisesjson-config).

| Kind of row | Generator | Proefwerk 1 example (`id`: config) |
|---|---|---|
| Words to name (*… benoemen*, *woordenschat*) | `vocab` with the row's `topic` | `kleding-weer`: `{}`; `landen-talen`: `{ "forms": ["m", "f"] }` for nationalities with two forms |
| Verbs of a vocabulary row, as meanings | `vocab` with `sources` including `verbs` | `routine-werkwoorden`: `{ "sources": ["verbs"] }`; `vakantieactiviteiten`: `{ "sources": ["vocab", "verbs"] }` |
| Conjugating in given tenses | `conjugation`, split by `verbs` filters where the row is long | `wederkerende-werkwoorden` and `werkwoorden-vervoegen` (`verbs.pronominal` `true` and `false`), `passe-compose`: `{ "tenses": ["passe-compose"], … }` |
| Prepositions before places | `preposition` with frames written for the app | `voorzetsels` |
| Actes de parole (speaking) | `phrases` with the row's `topic`, one exercise per row | `spreken-voorstellen`, `spreken-film-aanbevelen` |
| Grammar theory on the rule cards | one `theory` exercise without `topic` | `theorie` |
| Grammar the engines can derive (auxiliary, agreement, country gender, prepositions, elision) | `theory-auto` without `topic`, a few `families` per exercise | `regels-passe-compose`: `{ "families": ["auxiliary", "agreement"] }`, `regels-landen`, `regels-inkorten` |
| Matching things to a situation (*zeggen hoe ik me kleed* for the weather) | `mapping` with a table in `mappings.json` and its own rule card | `wat-trek-je-aan`: `{ "table": "weer-kleding" }` |
| Telling what happened or will happen (*beschrijven wat ik op vakantie gedaan heb*, tenses of a grammar row) in whole sentences | `template` with sentence templates in `templates.json`, one exercise per row, `timeRule` the card on time expressions | `zinnen-passe-compose`, `zinnen-vakantie-verleden`, `zinnen-straks-en-net`: `{ "timeRule": "tijdsaanduidingen-pc" }` |
| Reading (texts, ads, posters) | one `reading` exercise without `topic` over all texts of `texts.json` | `lezen`: `{}` |

- **Templates.** Write templates for a row where the student must make whole sentences in a tense the conjugation
  engine knows (passé composé, futur proche, passé récent): routines, activities, trips. Use only in-scope words in
  the fixed rest of both frames, give each verb and activity its `nlVerb` and each time expression its `time`, and
  write a natural Dutch frame (*niet* where Dutch puts it). Put verbs with être and with avoir in one template only
  where the sentence fits both (*partir* and *voyager à l'étranger*): each gets its own item. Negate a template
  only when its object is not indefinite (*pas de camping* is not derived). Keep a sentence that tiles can build in
  another right order out of templates: only the place of the time expression is accepted both ways.

- **Interactions.** List every interaction the generator supports that suits the row: `choice` and `type` almost
  always, `match` for word and phrase lists, `truefalse` for `theory`, `sort` where the items have
  [sort cards](CONTENT-SCHEMA.md#sort-cards) (nouns with *un*/*une*, auxiliaries, country genders), and `tiles` for
  `phrases` and `conjugation` (word order). With `tiles`, give a phrase whose parts can be put in another right order
  (a time at the start or the end, two words joined by *et* or *ou*) that order in its `alternatives`, so the built
  sentence is not marked wrong.
- **Topic.** An exercise with `topic` covers that one row. Without `topic` (the theory exercises) each item takes
  the topic of its rule card, and the exercise shows under every such topic with at least 4 items
  (`tiles` in `src/ui/home.ts`).
- **`baseXp`.** Proefwerk 1 uses 8 for vocab, phrases, `theory` and `theory-auto`, 10 for prepositions and reading,
  and 12 for conjugation. Keep the new proefwerk on the same scale, so XP compares across proefwerken.
- **Title and icon.** A short Dutch title that says what is practised, and an emoji; proefwerk 1 reuses the topic's
  icon for its main exercise (🧣 for `kleding-weer`).

## Reading texts

The reading rows (*gericht informatie uit een advertentie / affiche / tekst halen*) are practised with short texts
written for the app, in `texts.json` ([schema](CONTENT-SCHEMA.md#textsjson)), each with its questions.

- **Format from the book, content of your own.** Read the book's pages of the row (the scope document lists them) to
  see what kind of text it uses and which facts it shows: proefwerk 1 compares camp ads by theme, price, duration,
  age, place and lodging (book p. 61 to 64), reads film posters for title, genre, actors, director, release date and
  the public (p. 95 and 96), and an infographic of tips (p. 38). Then write a new text of that kind: other names,
  places, numbers and sentences. Never copy or paraphrase a sentence of the book; a camp or film of your own is the
  safest.
- **Level.** A 2nd-year student (A1 to A2): short sentences, the words of `vocab.json`, `verbs.json` and
  `phrases.json`, the tenses in scope (a postcard in the passé composé with *hier*, *samedi passé*). A few
  transparent words that a Dutch-speaking student understands without help (*téléphone*, *stress*) are fine; a
  word that blocks the answer is not.
- **Kind.** `ads` for 3 or 4 offers to compare (give each the same fields in the same order, so the student can
  compare them), `poster` for a film poster, `message` for a postcard or e-mail, `infographic` for facts and tips,
  `questionnaire` for a filled-in form. One text per kind of text in the book's row, two or three texts per row.
- **Questions.** At least 6 per text, so every row has at least 4 (`MIN_SEEDS`). In Dutch, as a 13-year-old asks
  them, about what the text says (not about opinions), each with one right answer. Mix the kinds: comparing (*Welk
  kamp is het goedkoopst?*), finding a fact (*Hoeveel dagen duurt …? Typ alleen het getal.*), true or false about a
  detail (a negation, a time word), and a question that combines two facts (*Je bent 16 en je houdt van water*). Make
  the wrong options plausible: facts of the other ads, a number that is also in the text. Give `why` with the
  French words that answer it and `tip` with the place to look, without the answer.
- **One exercise.** A single `reading` exercise without `topic` (*Lezen*) asks all texts, each question under its
  text's row, so every reading row gets its square on the home.

## Theory questions

- **Tip.** Every question in `rules.json` needs a `tip`: the first tip the student can buy, shown instead of the rule
  card, since the card states the rule the question asks about. In Dutch, playful, one or two sentences that point
  the way without the answer: name what to look at (the last letter, the subject, the auxiliary in the sentence), or
  ask the question that leads there (*Is Chine mannelijk of vrouwelijk, en ga je erheen of kom je eruit?*). Never
  name the answer; for a choice, name either no option or all of them. For a true/false statement, do not repeat
  the part that is right or wrong with its correction. The validator catches a tip that names a choice or typed
  answer; a true/false tip it cannot check.

## Dutch text with French words

Whenever a Dutch text names French words, the app shows them in italics so they stand out, and has them read out as
French. The author marks them with asterisks: `"*Royaume-Uni* eindigt niet op -e, dus het is mannelijk: *au
Royaume-Uni*."`. The markup goes in the Dutch fields of rule cards (`title`, `summary`, `examples[].nl`) and of
theory and reading questions (`q`, `tip`, `why`); other fields reject it
([CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#general-rules)).

- **Mark** every French word, phrase or sentence: words and forms (*se lever*, *lève*), places with their
  preposition or article (*au Royaume-Uni*), French grammar terms (*passé composé*, *être*, *accent grave*), and
  labels, titles and quotes from a reading text (`Kijk bij *Prix*`).
- **Also words spelt like a Dutch word**: French *en*, *de*, *à*, *le*, *la*, *des*, *on*, *me*, *te*, *ne*, *pas*,
  *je* are marked like any other French word (`dan gebruik je *en*`), since unmarked they read as Dutch. The same
  word used as Dutch stays plain (`Kijk naar de zin en kies.`). Judge each occurrence by hand.
- **Also endings and letters** of French spelling: `eindigt op *-e*`, `de *-e*-regel`, `*-er* wordt *-é*`,
  `*+es* voor vrouwelijk meervoud`, `de *e* wordt een *è*`, `een stomme *h*`, `verdubbelt de *l*`.
- **One part per phrase**: `*au Royaume-Uni*`, not `*au* *Royaume-Uni*`. A French sentence keeps its own
  punctuation inside (`*Je viens de France.*`); the punctuation of the Dutch sentence stays outside.
- **Not marked**: numbers, Dutch words, person names and place names written as in Dutch (*Portugal*, *Canada*).
  A French quote replaces quotation marks: `*Je vais à Portugal* is juist.`, not `"Je vais à Portugal" is juist.`.

Sentences the app builds itself (the applied explanation, the theory questions of `theory-auto`, the sort group
labels) mark their French words, endings and letters the same way. A test over the content and over the generated
sentences finds unmarked endings, letters and French function words that are no Dutch words (`tests/support/french-markup.ts`);
French words spelt like Dutch ones need the author's judgement.

## Rules that commonly bite

All of these are reported by `npm run validate-content`; the fix is in the content.

- **At least 4 items per exercise and per topic** (`MIN_SEEDS` in `src/core/generators/registry.ts`). A
  `theory-auto` family or a rule card whose topic has only 2 or 3 questions fails with *topic "…" has 3 items*.
  Add questions, move the card to a related topic, or leave the family out.
- **A rule card for every diagnosable rule.** An exercise reports *rule "…" can be diagnosed in this exercise but has
  no rule card in rules.json*. Which rules an exercise diagnoses depends on its generator and the words it selects
  (each generator lists them under **Diagnoses** in CONTENT-SCHEMA.md): adding a verb whose derivation uses a new
  conjugation rule, or a country that is an exception, can require a new card. Card ids are the engines' rule ids
  ([ENGINE.md](ENGINE.md#rule-ids)); a card that explains no engine step has `"theoryOnly": true`.
- **Unique topic icons.** Two topics of one proefwerk cannot share an emoji, also when one is written with the
  emoji selector U+FE0F and the other without.
- **`nlPlural` with `plural`.** A noun with a French `plural` needs its Dutch plural in `nlPlural`, different from
  `nl`; without `plural`, `nlPlural` is not allowed ([noun](CONTENT-SCHEMA.md#noun)). Likewise `nlFeminine` needs
  `feminine` and must differ from `nl`.
- **Article cues.** Articles are derived, not stored. A noun that French learns with the definite article (a
  language, region, uncountable noun, sport) needs `"article": "definite"`, or it is asked as *un français*; a
  language also needs `"kind": "language"` so it is told apart from the nationality with the same Dutch text
  (*Chinees (taal)* and *Chinees (persoon)*). A noun with `"article": "definite"` also needs its Dutch article,
  `"nlArticle"`: `de` or `het` (a list with one per meaning when they differ), or `none` where Dutch uses no article
  (a region such as *Vlaanderen*). Dutch de / het does not follow from the French gender, so look it up. See
  `article`, `nlArticle` and `kind` under [noun](CONTENT-SCHEMA.md#noun) and the Dutch text under
  [vocab](CONTENT-SCHEMA.md#vocab).
- **Enough wrong options.** A choice item needs 3 wrong options (`MIN_DISTRACTORS` in the `vocab`, `conjugation` and
  `phrases` generators); an item that cannot get them fails to build.
- **One id space.** Item ids of `vocab.json`, `verbs.json` and `phrases.json` are unique across the three files
  (a verb and a noun spelt the same need different ids).

## Stored progress: what must stay stable

Progress is stored per device in two kinds of documents ([PROGRESS.md](PROGRESS.md#keys-and-documents)):

- **Global**, shared by all proefwerken: total XP, settings, daily goal and streak, and badges (the *Proefwerk-pro*
  badge is earned per proefwerk). A new proefwerk changes nothing here.
- **Per proefwerk**, under `french-fun/progress/<schoolyear>/<id>`: XP, the spaced repetition boxes per item key
  and per rule id, and plays per exercise id.

So once a proefwerk is published, keep these stable:

- `schoolyear` and `id` in `index.json`: they name the progress document.
- Item ids in `vocab.json`, `verbs.json` and `phrases.json`, theory question ids in `rules.json`, table and situation
  ids in `mappings.json`, text and question ids in `texts.json`, and template ids
  in `templates.json`: item keys are built from them
  (`vocab:echarpe:nl-fr`, `conj:se-lever:passe-compose`, `theory:<question id>`,
  `theory-auto:elision-article:<noun id>`, `reading:<text id>:<question id>`,
  `tpl:pc-vroeg-opgestaan:se-lever`).
- Exercise ids: plays, the typing history and the discovery bonus are kept per exercise id.
- Rule ids are the engines' global ids and do not change with the content.

Progress stored under a renamed id is no longer read, so the student starts that item or exercise over. Fixing a
translation, an example or a title keeps the id and the progress. Before publishing, ids can change freely.

## Checking locally

Run `npm ci` once after cloning, then:

| Command | What to check |
|---|---|
| `npm run validate-content` | No problems reported. |
| `npm run dev` | The dev server includes hidden proefwerken, marked *Voorbeeld* on the start screen. Open the proefwerk, check that every topic with exercises has its square and every tile appears, and play a few rounds of every exercise, with mistakes, to read the feedback and rule cards. |
| `npm test` | The unit tests, including the content tests. |
| `npm run test:e2e` | Builds `dist-e2e/` with hidden proefwerken (`npm run build:e2e`) and runs the Playwright tests. |
| `npm run build`, then `npm run preview` | The production build: the hidden proefwerk is absent until it is published. |

CI (`.github/workflows/deploy.yml`) runs `npm run validate-content`, `npm run check`, `npm test`,
`npm run test:e2e` and `npm run build` on every push to `main`, and deploys `dist/` only when all pass.

`tests/content-exercises.test.ts` and `tests/ui-round-smoke.test.ts` run over every proefwerk registered in
`content/index.json`, hidden ones included (`tests/support/real-content.ts` loads and validates the tree and lists
them); the proefwerk key is in every test name, so a new proefwerk is covered without editing a test. The first builds
full rounds of every exercise per topic; the second plays whole rounds with simulated students. The tests that check
facts of proefwerk 1 (the synthetic per-generator exercises of the smoke test, `tests/session-mix-round.test.ts`,
`tests/generators-*.test.ts`) and the end-to-end tests (`e2e/fixtures.ts`) stay on proefwerk 1.

## Publishing

1. In `content/index.json`, set `"visible": true` on the new proefwerk and move `"current": true` from the previous
   one to it (at most one proefwerk is current). The previous proefwerk stays under "Vorige proefwerken".
2. Run the checks above once more.
3. Commit and push to `main`: GitHub Actions validates, tests, builds and deploys to GitHub Pages.

From then on the ids are stable, see [Stored progress](#stored-progress-what-must-stay-stable).
