# French Fun: project plan

**French=FUN** is a browser-based, Duolingo-style practice app to study French for school tests (*proefwerken*).
It is made for **one class** of Dutch-speaking students (2nd year secondary, 13–14 years old). It is a static site
hosted on GitHub Pages, with no accounts and no server. The repository is `french-fun`, served at
`https://<github-user>.github.io/french-fun/`.

The display name is **French=FUN**, shown in the UI and the browser title.

> Status: in development. Milestones 1 to 3 (section 9) are built; proefwerk 1 is published.
> Scope of the first test: [scope/frans-2026-2027-proefwerk-1.md](scope/frans-2026-2027-proefwerk-1.md).

## 1. Goals

| Goal | Meaning |
|---|---|
| Motivating | **The main purpose.** An original avatar that reacts happily to correct answers and encourages after mistakes, plus audio feedback (applause, cheers). |
| Fun | Short sessions (5 to 10 min), instant feedback, XP, streaks and badges. Tone suits 13–14-year-olds: playful but not childish. |
| Focused | **Only** words and grammar that occur in the course PDFs on the pages listed in the studiewijzer. No extra words, even if they fit the topic. |
| Generative | Exercises are **generated** from structured data (vocab + verb engine + sentence templates), not copied from the book. Every session has new combinations. |
| Free choice | The student picks which **exercise type** and which **topic** to practise. There is no fixed order. Less-played types give bonus XP. |
| Helpful typing | Typed answers get fuzzy comparison with *specific* feedback, not just right or wrong. |
| Explain every mistake | Every wrong answer shows **why** it is wrong and which rule applies. See [FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md). |
| Theory too | Rules are practised directly as well ("Een land op -e is …? → vrouwelijk"). |
| Extensible | Each proefwerk is a data folder. Exercise types are **defined per proefwerk**, so a later proefwerk can drop or add exercise kinds. See [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md). |
| Copyright-safe | No images, audio, texts or example sentences from the book are published. The book is used only as a data source for facts. `assets/` is git-ignored. |

**Languages:** the UI is **Dutch**. Exercise content is French and Dutch. **No English anywhere.**

**Devices:** phone and tablet first (touch, portrait), but fully usable on a PC (mouse and keyboard).

## 2. Non-goals

- Accounts, server, syncing between devices, export/import of progress, multiple profiles per device.
- Grading free writing (taaltaken). Guided sentence building is used instead.
- A countdown to the test date.

## 3. Architecture

```mermaid
flowchart LR
  A["assets/ (private, git-ignored)<br/>PDFs + studiewijzer photos"] -->|extraction by Claude, reviewed by you| B["content/&lt;schoolyear&gt;/&lt;proefwerk&gt;/*.json<br/>(own wording, public)"]
  M[Start menu<br/>choose a proefwerk] --> E
  B --> X[Exercise definitions<br/>per proefwerk]
  X --> C[Generators]
  D["French engines<br/>conjugation · prepositions · articles · diagnosis"] --> C
  C --> E[Session builder<br/>chosen type + topic, spaced repetition]
  E --> F[Interaction components<br/>MC · match · tiles · type · sort]
  F --> G[Answer checker<br/>fuzzy + error diagnosis]
  G --> H[Progress store<br/>localStorage]
  H --> E
```

### 3.1 Tech stack

- **Vite + TypeScript** with **Svelte** for the UI. The output is plain static files.
- **Valibot** validates all content at runtime. The content types are inferred from its schemas, so code and
  validation cannot drift. See [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md).
- **Node 24** runs the scripts directly with type stripping (`node scripts/validate-content.ts`), without tsx.
  `package.json` declares `engines` node `^24.0.0 || >=26.0.0`.
- **Vitest** for unit tests on the engines, the answer checker, the generators, the round and feedback logic, the
  content loading and the storage migrations. These are the parts where mistakes would teach students wrong French
  or lose progress. No DOM environment is installed: Svelte components are checked by `svelte-check`, and the
  logic behind them lives in pure `.ts` files (`src/ui/route.ts`, `src/ui/home.ts`, `src/ui/round-view.ts`, …) that
  are unit tested, including whole rounds on the real content (`tests/ui-round-smoke.test.ts`).
- **Playwright** for end-to-end tests in Chromium at a phone (360px) and a desktop viewport (`e2e/`, `npm run test:e2e`),
  with the layout and accessibility audit of milestone 6 on every screen they visit:
  start screen to proefwerk home, a multiple choice round, a typed answer with an accent error retyped with the
  accent bar, a match step by drag and drop and by tapping, a sort step by drag and drop, tapping and keyboard, XP, progress and "Alleen typen" surviving a
  reload, reading the answer aloud and a listen step (with `speechSynthesis` replaced by a recorder, since a headless browser has
  no voices), without console or page errors. They run on `dist-e2e/`, a build that includes hidden proefwerken
  (`vite build --mode e2e`; the content plugin refuses that mode for any other output directory), served through
  request interception, with a fixed clock and progress seeded in `localStorage` instead of test hooks in the app.
- **GitHub Actions** (`.github/workflows/deploy.yml`) runs content validation, check, test, the end-to-end tests and build on every push to `main` and deploys `dist/` to GitHub Pages.
- A plain website: every visit loads the latest deployed version and needs a connection.
- Drag and drop uses **Pointer Events** so it works on touch screens, with tap-to-place as a fallback.
- **Web Speech API** (`speechSynthesis`) for pronunciation: a *Beluister* button in the feedback of every answer
  and auto-speak right after the answer (default on, switch on the proefwerk home, silenced by mute). It is hidden
  when no French voice is available, and listen steps (the French is read, the student types it). See section 7,
  "Speech".

### 3.2 Repository layout

```
/docs                     ← all documentation
/content
  index.json              ← all proefwerken (title, schoolyear, visible yes/no, current)
  /<schoolyear>/<proefwerk>   ← e.g. 2026-2027/proefwerk-1
    meta.json             ← title, topics (= studiewijzer rows)
    vocab.json            ← words: fr, nl, pos-specific fields, topic, source page
    verbs.json            ← verbs in scope + conjugation data
    phrases.json          ← "actes de parole" expressions
    rules.json            ← rule cards + theory questions (own wording)
    mappings.json         ← situation → fitting items (weather → clothing)
    exercises.json        ← which exercise types exist for this proefwerk + their config
    templates.json        ← sentence templates (milestone 4)
    texts.json            ← original short reading texts/ads with questions (own writing)
/src
  /core
    /content              ← Valibot schemas, validation, loader (`virtual:content`)
    /engine               ← conjugation, agreement, prepositions, with derivations
    /generators           ← item generators (see EXERCISE-SYSTEM.md)
    /checker              ← normalisation, fuzzy matching, error diagnosis, outcome policy and XP weights
    /progress             ← versioned storage, XP totals, spaced repetition (Leitner), mastery (see PROGRESS.md)
    /session              ← round: seed selection, round builder, answer reducer, summary (see SESSION.md)
    /feedback             ← what the feedback screen shows for one answer (see SESSION.md)
  /ui                     ← Svelte screens plus the pure .ts logic behind them
    route.ts, router.svelte.ts   ← hash routes
    StartScreen, ProefwerkHome, TopicGrid, ExerciseTile, ProgressBar, XpTotal, RoundScreen, …
    /interactions         ← choice (also true/false), match, sort, type with accent bar, prompt view
    /feedback             ← feedback panel, answer diff, rule card, round summary, Dutch messages
    /audio                ← sound cues and voice choice (pure), Web Audio synthesis, speechSynthesis, the round's sound hook
    /mascot               ← Coco the mascot: SVG drawing, moods and speech-bubble phrases
    /state                ← loaded content and the progress store as Svelte state
  App.svelte, main.ts     ← app shell: header, routing to the screens
/plugins                  ← Vite plugin providing `virtual:content`
/scripts                  ← Node scripts, e.g. validate-content.ts
/tests                    ← Vitest tests (core logic, pure UI logic, content loading and validation)
  /node                   ← tests that run in plain Node, e.g. the Vite plugin
/assets                   ← PRIVATE, git-ignored
```

Everything under `src/core` is plain TypeScript that runs in the browser and in Node 24 (type stripping),
so scripts and tests can use it directly. Everything that needs Svelte or the DOM lives under `src/ui`.

## 3.3 Navigation

```mermaid
flowchart LR
  P["Start: kies een proefwerk<br/>#/<br/>current one on top,<br/>older ones under 'Vorige proefwerken'"] --> H["Proefwerk home<br/>#/p/&lt;schoolyear&gt;/&lt;id&gt;<br/>progress, topic boxes + exercise tiles"]
  H --> R["Round<br/>#/p/&lt;schoolyear&gt;/&lt;id&gt;/oefen/&lt;exerciseId&gt;?onderwerp=&lt;topicId&gt;"]
  H -->|Mijn fouten: Oefen dit| RR["Rule round<br/>#/p/&lt;schoolyear&gt;/&lt;id&gt;/regel/&lt;ruleId&gt;"]
  RR -->|Stoppen| H
  RR --> S
  H -->|Mix| MR["Mix round<br/>#/p/&lt;schoolyear&gt;/&lt;id&gt;/mix?onderwerp=&lt;topicId&gt;"]
  MR -->|Stoppen| H
  MR --> S
  R -->|Stoppen| H
  R --> S[Summary inside the round screen]
  S -->|Nog een ronde| R
  S -->|Terug naar het overzicht| H
  H -->|Alle proefwerken| P
```

- Navigation uses **hash routes** (`src/ui/route.ts`), so the static site needs no server-side routing. The round
  route takes the selected topic as `?onderwerp=`; without it the round covers all topics. The rule round route
  (`/regel/<ruleId>`) plays one rule over all exercises; the mix round route (`/mix`, with the same optional
  `?onderwerp=`) plays a mix of the exercises of the topic selection. An unknown route, proefwerk, exercise, topic or rule shows a Dutch "not found" message with a way back.
- A round ends in its **summary**, shown inside the round screen: score, XP, the rules broken in the round, and
  the buttons *Nog een ronde* and *Terug naar het overzicht*. *Stoppen* during a round asks for confirmation and
  goes back to the proefwerk home. See [SESSION.md](SESSION.md#round-screen).

- The **start screen** is the choice of a proefwerk. The **current** proefwerk is on top. **Older proefwerken stay
  available** under "Vorige proefwerken" for revision (e.g. before exams).
- Proefwerken marked `visible: false` in `content/index.json` are **not deployed**: the production build
  (`npm run build`) leaves them out through the `virtual:content` module (`plugins/content.ts`), so they do not appear
  in the app, not even their title. Their content files are in the repository like all content. `npm run dev` includes them for preview, so the next
  proefwerk can be prepared and tried out. See [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#indexjson).
- The French engines (conjugation, prepositions, articles) and error diagnosis are shared by all proefwerken. Generic
  generators (vocab, theory, mapping, reading, phrases) read the proefwerk's data.
- **Global** across all proefwerken: avatar, unlocks, total XP, streak, badges, settings. **Per proefwerk**: learning
  progress and mastery.

## 4. Content model

All content is **data**, validated by [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md), which is the reference for every
file and field. Every vocab, verb and phrase item records its **source page**, so it's easy to verify that
nothing outside the studied pages slipped in.

- **Vocab item**: a word with a part of speech (`noun`, `adjective`, `country`, `city`, `other`) and the fields
  of that kind. Articles are derived from gender, number and the first letter, not stored. Countries carry
  gender and number so the preposition engine can derive `en / au / aux` and `de / d' / du / des`; cities
  take `à / de`.
- **Verb**: infinitive, Dutch meaning, pronominal, group, stem change, auxiliary, participle, tenses, and the
  `present` forms of irregular verbs. Only verbs and tenses that are in scope.
- **Phrase**: a frame from the actes de parole, with slots filled from vocab, and optionally the phrases that answer it.
- **Rule card**: a grammar rule in Dutch with examples, exceptions and **theory questions**. Every theory question
  has a stable id, which spaced repetition uses. The engine tags every derivation step with a rule id, which is
  how mistakes get explained.
- **Template**: a sentence pattern with slots and a Dutch prompt, filled with random in-scope values (milestone 4).
- **Topic**: one row of the studiewijzer ("Ik kan …"), used for progress and for choosing what to practise.
- **Exercise definition**: see [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md).

## 5. Exercises

The full design is in [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md). In short:

- **Interactions** are generic UI building blocks: multiple choice, match pairs, sentence tiles,
  typing, sorting into groups, true/false.
- **Generators** are reusable sources of items: vocab, conjugation, preposition, template sentence,
  theory question, mapping (e.g. weather → clothing), reading text.
- **Exercise types** are what the student sees and picks ("Werkwoorden vervoegen", "Landen & voorzetsels",
  "Theorie-quiz", …). Each one is declared in the proefwerk's `exercises.json` as *generator + interaction(s) + config*.
  A new proefwerk can therefore define new exercise types without code changes, as long as existing
  generators fit. A genuinely new mechanic needs one new generator module.

## 6. Answer checking

Typed answers: normalise → exact → alternative → accent or capital only → known grammar error patterns →
typo → wrong. Before answering, a student who is stuck can buy tips with XP (section 7). Every answer comes with its
**derivation**, so the specific step that went wrong is explained. Full design: [FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md); implementation:
[CHECKER.md](CHECKER.md).

**Accent-only errors** (and capitals, apart from the first letter) and **typos**: "Bijna goed!" earns half XP,
the student retypes the answer correctly, and it counts as a mistake for spaced repetition. The message reminds
them that the teacher counts it as wrong on the test. A recognised grammar mistake earns no XP
(`OUTCOME_POLICY` in `src/core/checker/policy.ts`).

An on-screen accent bar (`é è ê à â ç ù û î ï ô ë œ`) helps on phones and PCs.

## 7. Gamification

- **XP** per answer: `round(baseXp × outcome factor × interaction weight × tip factor × combo × discovery bonus)`,
  rounded once at the end (`answerXp` in `src/core/session/xp.ts`). `baseXp` is set per exercise type in
  `exercises.json`; the outcome factor is 1 for a correct answer, 0.5 for "bijna goed" and 0 otherwise; the
  interaction weight (`INTERACTION_XP` in `src/core/checker/policy.ts`) makes recall worth more than recognition:
  type 1.5, tiles 1.25, choice 1, true/false 0.5, a match pair 0.5, a sort card 0.5; the tip factor is below. The round summary shows the XP
  earned and, when bonuses added some, how much (*waarvan 12 XP bonus*). See
  [SESSION.md](SESSION.md#xp-and-bonuses).
- **Tips bought with XP** (*Tip kopen*). A student who doesn't know the answer to a question (choice, true/false,
  tiles or typed; a match or sort step has no tips) can buy tips before answering. Together they cost what a correct answer without
  tips earns (`round(baseXp × interaction weight)`); the cost is subtracted from the total XP and the proefwerk's XP
  right away, never below 0, and a tip the total XP cannot pay is disabled with a short explanation.
  - First tip, for half that XP (rounded as XP is rounded): the explanation of the rules behind the question, worded
    neutrally so it does not solve it: the rule cards without the sentences, examples or cards that would give the
    answer away, or, without such a card, how many words and letters the answer has. The question then earns half
    its XP.
  - Second tip, for the rest: part of the answer. A typed answer shows the first half of the letters of each word
    (at least the first letter), a choice strikes out half of the wrong options (rounded up, always leaving one). The
    question then earns no XP, but a correct answer still keeps the streak of correct answers going. True/false, tiles, a
    choice with one wrong option and a typed answer the mask would show whole have only the first tip.

  A correct answer after the second tip does not count as known for spaced repetition: the item's Leitner box does
  not rise. See [SESSION.md](SESSION.md#tips) and
  [FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md#3b-tips).
- **Ontdekbonus** (discovery bonus), to nudge students to try everything: an exercise of the proefwerk never
  finished earns **×2** XP; the least recently played third of the played exercises (at least one) earns **×1.5**,
  when not played for 3 days or more. The tile in the menu shows the bonus as a small badge (*×2*, *×1,5*; for screen
  readers *Ontdekbonus: dubbele XP*), and the round header as *🧭 ×2*. A round keeps the bonus it had when it
  started.
- **Daily quest** (*Dagopdracht*), global over all proefwerken: one task per day, such as "Speel een ronde in 3
  verschillende oefeningen" or "Typ 10 antwoorden juist zonder tip". The days go through eleven quests in a fixed order;
  a quest that cannot be done in the proefwerk being played (no exercise of its kind, nothing to come back to, nothing
  in "Mijn fouten") passes the day to the next one. Only what happens that day counts. A completed quest earns `QUEST_REWARD_XP` (20) XP once,
  which counts toward the daily goal and the total XP. The proefwerk home shows the quest as one line under the total
  XP and the daily goal: icon, task and progress ("2/3"), and once done a check mark with *Gehaald!*; the round
  summary of the round that completes it says so in one line. The quests, the choice and the counting are in
  [PROGRESS.md](PROGRESS.md#daily-quest).
- **Daily XP goal and daily streak** 🔥, over all proefwerken. The goal is `DAILY_GOAL_XP` (60) XP in one calendar
  day, about one good round. A day counts for the streak when its goal is reached; the streak is the run of counted
  days ending today or yesterday, so it is not shown as lost before today is over. The best streak is kept. The
  proefwerk home shows a ring for today's goal (with a check mark once reached) and 🔥 with the streak next to the
  total XP; the round summary of the round that reaches the goal says so in one line. See
  [PROGRESS.md](PROGRESS.md#daily-goal-and-streak).
- **Progress per topic** (studiewijzer row) as progress rings, i.e. "wat moet ik nog studeren".
- **Spaced repetition** per item and per rule: mistakes come back sooner.
- **"Mijn fouten"**: a section of the proefwerk home, under the exercises, with at most 5 rules the student
  missed recently and has not got back on track (ranked from the rule progress, see
  [PROGRESS.md](PROGRESS.md#mijn-fouten)). Each row shows the rule card's title, which opens the card, the number of
  mistakes (*3× fout*) and *Oefen dit*: a round of that rule's items from every exercise that practises it, mixed with contrast items that ask another answer
  (see [SESSION.md](SESSION.md#rule-round)). The section is hidden while nothing went wrong.
- **Badges**, global over all proefwerken, kept for good. A badge that counts something grows in five levels
  (*brons*, *zilver*, *goud*, *platina*, *diamant*): rounds, perfect rounds, correct answers in a row, days in a row
  with the daily goal, Foutenjager, total XP, and per proefwerk *Proefwerk-pro* (its weakest topic); *5 rondes per
  uur* and *Alles geprobeerd* are earned once. The proefwerk home shows them in the section "Achievements", under the
  topic squares of the section *Doelen*: reached badges in colour, locked ones dimmed with a lock; a counting badge
  shows its level as filled dots and a border in the level's colour, and its progress toward the next level
  (*37/50*). Tapping one shows its name, description, level and what the next level needs under the grid. The round
  summary of a round that raises badges lists them (icon, name and level) under *Nieuw behaald!*, and Coco
  celebrates. Levels are awarded at the end of a finished round. The badges, their levels and the stored counters
  are in [PROGRESS.md](PROGRESS.md#badges); mastery of one topic is shown by its square, so there is no badge per
  topic.
- **Combo** multiplier for correct steps in a row within a round: **×1.5** from the 3rd, **×2** from the 6th (the
  cap). It counts the same steps as the combo sound: a match or sort step is one step, correct only when every pair
  or card is right, and "bijna goed" or a mistake ends the combo. The round header shows it next to the progress bar
  (*🔥 ×1,5*), and the XP an answer earns shows the factors that raised it. Confetti in moderation.

### Motivation first: avatar & audio

The app is meant **first of all as a motivational tool**. Feedback should always feel encouraging.

**Avatar / mascot**
- **Coco**, an original little rooster (le coq, the French national symbol): round, cream-coloured, with a red comb
  and wattle and a blue-white-red tail. It is designed for this app and not based on any existing app's mascot. It is
  inline SVG in `src/ui/mascot/Mascot.svelte`, animated with CSS; the drawing is decorative (`aria-hidden`) and the
  speech bubble next to it carries what Coco says. With `prefers-reduced-motion` every animation stops and each mood
  keeps a still pose.
- **Moods** (`src/ui/mascot/mascot.ts`, unit tested in `tests/ui-mascot.test.ts`):
  - *idle*: waiting, blinks and looks around. Shown during a question, without a bubble.
  - *happy*: a correct answer, with a small jump and closed, smiling eyes.
  - *celebrating*: every 5 correct steps in a row (`COMBO_STEP`, on the round's streak, as the XP combo counts) and the end of a good round (at least 80% of the
    first answers right, the bar of the summary's "Heel goed!"), the end of a round that earned a badge, and the end
    of a round that unlocked something for Coco (these two go before the proud mood, the unlock first): the
    celebration dance chosen in the wardrobe, with light confetti.
  - *encouraging*: a mistake or "bijna goed", and the end of any other round. Raised eyebrows and a waving wing: it
    is **never** sad, angry or mocking.
  - *proud*: puffed chest and a little bob, with its own phrases: at the end of the round that completes the daily
    quest, or else at the end of the round that reaches the daily goal (and so extends the streak).
  - *sleepy*: on the proefwerk home when nothing of that proefwerk was practised for 3 days or more
    (`SLEEPY_AFTER_DAYS`; the last day is the latest `last` of its items and exercises): eyes closed, slow breathing
    and floating z's, with "Ik heb je gemist!"-like phrases.
- Short Dutch speech bubbles, with a French word now and then. Every cue (welcome, greeting, missed, correct,
  mistake, combo, good round, other round, goal, quest, badge, unlock, wardrobe opened, dressed) has its own list of phrases; one picker for the whole app draws at
  random and never repeats the previous phrase of a cue.
- **Placement.** On the proefwerk home Coco greets under the title: a welcome the first time, a greeting, or sleepy
  after some days away. On the round screen it sits under the question card, so it never pushes the question down
  or covers an input or button, and reacts there when an answer is checked; the feedback panel follows below it. On
  the round summary it sits above the summary card.
- **Unlockables** (*Coco aankleden*): the highest total XP ever reached and badges unlock 11 accessories, 4
  colours, 3 celebration dances and 8 backgrounds for Coco. Everything is earned, with no real money and no ads; tips lower the
  total XP but never take an unlock away.
- **Shop**: XP buys what nothing else unlocks: 6 accessories, 2 colours, 2 dances, 2 backgrounds and 12 French
  titles for Coco (*Coco, le Petit Génie*), from 600 to 12000 XP, some 110000 XP in all (see
  [PROGRESS.md](PROGRESS.md#cocos-wardrobe)). Buying lowers the total XP, as a tip does, never the highest total, so
  the earned unlocks stay. The shop lives in *Coco aankleden* (below). The avatar and its unlocks are **global** and carry over to every
  proefwerk, so the collection grows through the school year. The catalogue and its conditions are in
  `src/core/progress/coco.ts` and [PROGRESS.md](PROGRESS.md#cocos-wardrobe); a first round unlocks the beret and
  the scarf, and the last items take weeks (a 7-day streak, 2500 XP, *Proefwerk-pro*).
  - *Accessories* are small SVG drawings (`src/ui/mascot/Accessory.svelte`) in the anchor groups of the drawing,
    each with its origin on that spot: `head` (beret, headphones, flower, chef's hat, party hat, crown; in the
    shop a bonnet with a pompom, a kepi and a pirate hat), `eyes` (sunglasses, glasses; in the shop heart glasses
    and a monocle) and `neck` (blue-white-red scarf, bow tie, medal; in the shop a gold chain). Coco wears at most one per anchor.
  - *Colours* are subtle palettes of the body, the wings and the comb and wattle (`src/ui/mascot/palette.ts`):
    *Klassiek* (the start), *Zonnig*, *Munt*, *Lavendel*, *Goud*, and in the shop *Flamingo* (pink) and *Nacht*
    (night blue with twinkling stars, a light outline and light eyes so Coco stays visible on dark scenes). The
    tail stays blue-white-red.
  - *Dances* replace the celebrating mood's dance: *Dansje* (the start), *Pirouette* (a turn on the spot),
    *Salto* (a somersault), *Kraaien* (head back and chest out, with music notes), and in the shop *Cancan* (high
    kicks left and right while hopping) and *Breakdance* (a windmill, a head-spin and a freeze). With
    `prefers-reduced-motion` they all keep the same still pose.
  - *Backgrounds* are still scenes behind Coco (`src/ui/mascot/Scene.svelte`, inline SVG): *Weide*, *Strand*,
    *Parijs*, *Bergen*, *Lavendelveld*, *Sterrenhemel*, *Regenboog* and *Vuurwerk*. Apart from *Weide* (10 rounds)
    they need the gold, platinum or diamond level of a badge, so the higher badge levels have something to earn.
    The shop sells *Bakkerij* (a boulangerie front) and *Mont-Saint-Michel* (the abbey across the bay at sunset).
    The scene fills Coco's own box with rounded corners, the ground under Coco's feet and the details at the edges;
    the speech bubble stays on the page, so its text keeps its contrast. Coco starts without one.
  - **Coco aankleden.** On the proefwerk home Coco is a button labelled *Aankleden* (`aria-expanded`). It opens a
    panel under it with every item by section (*Op het hoofd*, *Voor de ogen*, *Rond de nek*, *Kleur*,
    *Feestdansje*, *Achtergrond*, *Titel*). An unlocked item is a button with a thumbnail and its name (`aria-pressed`, a
    thicker border and a check mark for what Coco wears): a tap puts an accessory, a background or a title on, or
    takes it off again, or chooses the colour or the dance. An item newly earned with XP or a badge has a small golden
    dot in its upper right corner (and *, nieuw* in its name for screen readers) until it is tapped once; what was
    unlocked before the dot existed, a free item and a bought one have none. A locked item is dimmed with a lock and its condition in short Dutch (*Bij 800 XP*,
    *Achievement: 7 dagen op rij*). A shop item not bought yet is a button with a dashed border and its price
    (*🛒 1600 XP*, muted while the total XP cannot pay it); a title shows its Dutch meaning under it. A tap tries it
    on: Coco shows it and a bar at the bottom of the screen offers *Kopen* and *Terug*, or says how much XP is still
    missing (*Nog 600 XP sparen!*), and takes the focus. *Kopen* buys it, puts it on, and Coco celebrates with the
    applause of a perfect round; *Terug*, a second tap or closing the panel puts it back. Coco itself is the live
    preview: it grows, reacts to every change and plays a chosen or tried dance at once. *Klaar* closes the panel
    and puts the focus back on Coco.
  - Coco wears its outfit everywhere: the proefwerk home, the round and the round summary. Its title stands above
    its speech bubble on the proefwerk home and the round summary (*Coco, le Petit Génie*). The background shows
    on the proefwerk home (with the wardrobe's live preview) and the round summary, not during the round, where
    Coco stays small next to the question. The summary of a round that unlocked something says so in one line
    (*Nieuw voor Coco: de sjaal en de kleur Zonnig! Kleed Coco aan op het overzicht.*, a background as *de
    achtergrond Parijs*) and Coco celebrates with the *unlock* cue.

**Audio feedback**

Every sound is synthesised in the browser with the Web Audio API, so there are no audio files. The sounds are short
and quiet:

- *Correct*: a short two-note "ding".
- *Combo*: from the third correct step in a row a rising four-note arpeggio replaces the ding. It starts two semitones
  higher with every further correct step, up to one octave. A *bijna goed* or a mistake ends the streak. The streak
  is the round's own (`Round.streak`), the one the XP combo uses.
- *Bijna goed*: one softer note.
- *Mistake*: a low, soft "boop" gliding slightly down, never a buzzer.
- *Combo milestone*: every 5 correct steps in a row (`COMBO_STEP`, when Coco dances) a 1.2 s burst of applause
  plays on top of the arpeggio.
- *End of round*: applause from band-passed noise bursts (claps), scaled to the share of right first answers. Every
  round gets some: 1.5 s of sparse clapping for a weak round, up to 4.5 s of dense, louder clapping for a perfect
  one, with one "hoera" swell (noise through a band-pass filter that sweeps up and down) from 70 % and two at 100 %.
  Each highlight of the round (a new badge level, something new for Coco, the daily goal reached, the daily quest
  completed) adds 1 s and a cheer, up to four cheers.
- The applause is the loudest sound: a weak round's claps are about as loud as the "ding", a perfect round's with
  cheers about 8 dB louder.

A match or sort step counts as one step: correct when every pair or card is right, *bijna goed* when some are, a
mistake when none is.

Which sound plays for which event and the applause plan are pure logic in `src/ui/audio/sounds.ts`
(unit tested in `tests/ui-sounds.test.ts`); `src/ui/audio/player.ts` synthesises them, and
`src/ui/audio/round-sounds.ts` is what the round screen calls once per judged step and at the end of the round. One
shared `AudioContext` is created at the first sound, which is always played from a click or key press, so autoplay
policies let it start; it is resumed whenever it is not running (iOS suspends it after a call or app switch). A
browser without Web Audio stays silent.

A **mute button** (speaker icon, crossed out when muted; label *Geluid uit*, `aria-pressed`) sits in the header
on every screen. It silences the sounds and the speech (see "Speech" below) and sets `settings.muted` in the global
progress, so it is remembered. No browser lets a web page read the device's silent switch or ringer mode. Where the
Audio Session API exists (Safari) the app sets the session type to `ambient`, so the iPhone's silent switch silences
the sounds; on other devices only the media volume and the mute button do.

**Speech**

After every answered single step the feedback has a **Beluister** button (speaker icon and the word, a `<button>`)
that reads the item's `french` (`Item.french`: the correct French; empty for theory questions, which then have no
button) with the browser's `speechSynthesis`. Match steps are not read.

- **Auto-speak.** With *Antwoord automatisch voorlezen* on (`settings.autoSpeak`, default on; a switch under
  *Alleen typen* on the proefwerk home) the answer is read once by itself as soon as it is judged, **right or wrong
  alike**: after a mistake the student hears the correct form, which is when it matters most. It is started from
  the same click or key press that submits the answer, because Safari on iOS and Chrome only start speech from a
  user gesture. A retype or *Beluister* does not repeat it by itself.
- **Listen steps.** A listen step ([SESSION.md](SESSION.md#listening)) reads the item's French once by itself
  when it appears, whatever the auto-speak switch says, and again with *Speel af* or slower with *Langzamer*. The
  automatic reading is started from the click or key press on *Verder* (or *Nog een ronde*) that shows the step,
  synchronously in its handler: Safari on iOS ignores `speak()` outside a user gesture until the page has spoken
  once from a gesture, without an error or event, and Chrome refuses speech before the page had a user activation.
  A listen step that opens a round entered from another screen has no such click, so on an iPhone that has not
  spoken yet it may stay silent until *Speel af* is tapped. Listen steps exist only while a French voice is
  available and the sound is on (`canListen`); otherwise, also when the voice turns up late or the student mutes in
  the middle of a round, they are typed steps (`setListening`).
- **Mute.** The mute button silences speech too: while muted the answer is not read, *Beluister* is hidden, listen
  steps are typed steps, and muting cuts off what is being read. *Geluid uit* means everything is quiet.
- **Stopping.** *Beluister* and every new answer cut off what was still being read. *Verder*, *Nog een ronde* and
  leaving the round screen (*Stoppen*, the back button) cancel the speech.
- **Voice.** `pickFrenchVoice` takes the best French voice of `speechSynthesis.getVoices()`: French of France or
  Belgium before other regions (`fr-CA`, `fr-CH`, a bare `fr`), then a voice other than Apple's robotic Eloquence
  voices (Eddy, Flo, Grandma, …, recognised by `.eloquence.` in the `voiceURI`), then a local voice before a network
  one (it works offline and starts at once), and among equals the browser's order. Language tags are normalised
  first, as Chrome on Android reports `fr_FR`. The utterance gets the voice and the voice's own tag as `lang`
  (`fr-FR` for a voice without a region), so engine and voice agree. The voice is chosen again on every
  `voiceschanged` event, without polling. Speech uses the browser's default rate and pitch, except *Langzamer* in a
  listen step (rate 0.7, `SLOW_RATE`).
- **No French voice, no speech.** Without `speechSynthesis` or without any French voice, *Beluister* and the
  auto-speak switch are hidden and nothing is read, instead of French read with a Dutch or English voice. How the
  browsers behave:
  - *Chrome (desktop)*: `getVoices()` is empty at page load and fills in later with a `voiceschanged` event; the
    list has the system's voices and Google's network voices (*Google français*, `fr-FR`). On Linux it depends on
    speech-dispatcher, and often there is no French voice.
  - *Chrome (Android)*: the voices of the Android text-to-speech engine, also after a `voiceschanged` event, with
    tags such as `fr_FR`. A French voice may have to be downloaded in the Android settings first.
  - *Firefox*: the system's voices (Windows, macOS; speech-dispatcher on Linux), mostly at once, with
    `voiceschanged` when the list changes. Firefox for Android uses the Android engine.
  - *Safari (iOS, and every browser on iOS, as they all use WebKit)*: only the built-in voices are listed, not the
    ones downloaded in the settings, on some iOS versions only the Eloquence voices; the list can be empty at first.
    The first utterance must come from a user gesture.
  When the list fills in later, the button and the switch appear then.

The choice of the voice and the rules for when to read are pure logic in `src/ui/audio/speech.ts` (unit tested in
`tests/ui-speech.test.ts`); `src/ui/audio/speaker.svelte.ts` makes the `speechSynthesis` calls and
`src/ui/SpeakButton.svelte` is the button. `french` holds plain French (words with their article, verb forms with
their pronouns, whole sentences with their punctuation), so it is read as it is: only the no-break spaces of French
typography (before `?`, `!`, `:`) become plain spaces, and the text is trimmed.

### Storage

There are no accounts and there is one profile per device. Progress is stored in **`localStorage`**.
A cookie is too small (≈4 KB) for per-item and per-rule data. There is **no export/import**: progress
lives on one device and is lost if browser data is cleared. Stored data is versioned so it can be migrated
when the app changes. Learning progress (items, rules, mastery) is kept **per proefwerk**. Avatar, unlocks,
total XP, streak and badges are **global** across proefwerken.

Storage failures are never silent:

- Stored progress is validated on load. If it cannot be parsed, has an unknown or newer version, or a migration
  fails, the raw value is kept under a backup key, the student sees a visible notice (in Dutch), and the app
  starts fresh. Progress is never wiped silently.
- If saving fails (quota exceeded, private mode), the student sees a visible notice. Failures are never swallowed.
- Migrations between storage versions are covered by unit tests.

## 8. Content pipeline

See [CONTENT-PIPELINE.md](CONTENT-PIPELINE.md).

## 9. Milestones

1. **Foundation**: project setup, deploy pipeline, content schema, engines **with derivations**,
   answer checker + error diagnosis + tests.
2. **Content PW1**: extract and review all data for proefwerk 1 (both dossiers).
3. **Core loop**: exercise menu (free choice), session builder, MC, match pairs, typing with feedback, and the
   theory quiz (theory generator; true/false shown with the choice component).
4. **More exercise types**: tiles, sorting, mapping scenarios, reading texts.
5. **Gamification**: avatar with moods, audio feedback, XP per type, discovery bonus, quests, streaks, mastery, badges, unlockables.
6. **Polish**: mobile layout, accessibility, and the guide for adding proefwerken
   ([CONTENT-PIPELINE.md](CONTENT-PIPELINE.md)).
   - **Layout and accessibility audit** (`e2e/audit.ts`): every screen the end-to-end tests visit (start, proefwerk
     home with Achievements, badges, the daily quest and "Mijn fouten", dressing Coco, every kind of step, feedback with
     tips, the round summary with badges, unlocks and bonus) is checked at a 360px phone with mobile emulation and at a
     desktop: nothing reaches past the screen's edge and no text runs out of its box, the page does not zoom out, touch
     targets are at least 44x44px (a link inside running text excepted), text fields have a font size of at least
     16px, every control and image has an accessible name, and there is one h1 with headings that skip no level.
     The audit runs on each step of every round the tests play and on each screenshot.
   - **Keyboard and screen readers**: a round can be played with the keyboard alone, with a visible focus ring on
     every element Tab reaches (a solid ring in the primary colour with a gap). The round screen has one live
     region, present from the first step on, that announces the verdict of each answered step (the phrase of the
     feedback, or the score of a match or sort step). After a bought tip, the focus goes back to the answer field.
   - **Contrast**: the palette in `src/app.css` meets WCAG AA, checked by `tests/node/palette-contrast.test.ts`: 4.5:1
     for text on its backgrounds, 3:1 for the edge of a control (`--color-control-border`) and for the focus ring.
