# French Fun: project plan

A browser-based, Duolingo-style practice app to study for school tests (*proefwerken*). It starts with
**French**, and other subjects can be added later.
It is made for **one class** of Dutch-speaking students (2nd year secondary, 13–14 years old). It is a static site
hosted on GitHub Pages, with no accounts and no server. The repository is `french-fun`, served at
`https://<github-user>.github.io/french-fun/`.

TODO: choose the Dutch display name of the app.

> Status: in development, milestone 1.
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
| Multi-subject | The start page has a **menu**: choose a subject (Frans, later others) → choose a proefwerk → practise. Subject-specific logic lives in a subject module. |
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
  A["assets/ (private, git-ignored)<br/>PDFs + studiewijzer photos"] -->|extraction by Claude, reviewed by you| B["content/&lt;subject&gt;/&lt;year&gt;/&lt;proefwerk&gt;/*.json<br/>(own wording, public)"]
  M[Start menu<br/>subject → proefwerk] --> E
  B --> X[Exercise definitions<br/>per proefwerk]
  X --> C[Generators]
  D["Subject module (e.g. Frans)<br/>conjugation · prepositions · diagnosis"] --> C
  C --> E[Session builder<br/>chosen type + topic, spaced repetition]
  E --> F[Interaction components<br/>MC · match · tiles · type · sort]
  F --> G[Answer checker<br/>fuzzy + error diagnosis]
  G --> H[Progress store<br/>localStorage]
  H --> E
```

### 3.1 Tech stack

- **Vite + TypeScript** with **Svelte** for the UI. The output is plain static files.
- **Vitest** for unit tests on the engines and answer checker. These are the parts where mistakes would teach students wrong French.
- **GitHub Actions** (`.github/workflows/deploy.yml`) runs check, test and build on every push to `main` and deploys `dist/` to GitHub Pages.
- A plain website: every visit loads the latest deployed version and needs a connection.
- Drag and drop uses **Pointer Events** so it works on touch screens, with tap-to-place as a fallback.
- **Web Speech API** (`speechSynthesis`, `fr-FR`) for pronunciation: a 🔊 button on French text,
  a "Luister en typ" exercise type, and auto-speak after a correct answer (default on, can be switched off in settings,
  follows mute). It is hidden when no French voice is available.

### 3.2 Repository layout

```
/docs                     ← all documentation
/content
  index.json              ← subjects and their proefwerken (title, visible yes/no, current)
  /frans/2026-2027/proefwerk-1
    meta.json             ← title, topics (= studiewijzer rows)
    vocab.json            ← words: fr, nl, gender, plural, topic, source page
    verbs.json            ← verbs in scope + conjugation data
    phrases.json          ← "actes de parole" expressions
    rules.json            ← rule cards + theory questions (own wording)
    templates.json        ← sentence templates
    texts.json            ← original short reading texts/ads (own writing)
    exercises.json        ← which exercise types exist for this proefwerk + their config
/src
  /core                   ← subject-independent: menu, sessions, generic generators, checker base
  /subjects
    /frans                ← French module: conjugation, agreement, prepositions (with derivations),
                            French-specific generators and error diagnosis
  /generators             ← generic item generators (vocab, theory, mapping, reading, …)
  /interactions           ← UI per interaction kind (MC, match, tiles, type, sort)
  /checker                ← normalisation, fuzzy matching, error diagnosis
  /progress               ← storage, XP, streaks, spaced repetition, badges
  /ui                     ← screens
/tests
/assets                   ← PRIVATE, git-ignored
```

## 3.3 Navigation & subjects

```mermaid
flowchart LR
  S[Start: kies een vak<br/>🇫🇷 Frans · later others] --> P[Kies een proefwerk<br/>current one on top,<br/>older ones under 'Vorige proefwerken']
  P --> H[Proefwerk home<br/>topics + exercise types + mastery]
  H --> R[Round]
  R --> H
```

- The **start page** lists the subjects. With only one subject it can go straight to it, but the menu is
  always reachable.
- Per subject, the **current** proefwerk is on top. **Older proefwerken stay available** for revision (e.g. before
  exams). Proefwerken marked `visible: false` in `content/index.json` are hidden, so the next one can
  be prepared without students seeing it.
- A **subject module** registers its own generators, engines and error diagnosis (e.g. `frans` provides
  conjugation and prepositions). Generic generators (vocab, theory, mapping, reading, phrases) work for any
  subject. Adding a subject means a content folder plus, if needed, a subject module.
- **Global** across all subjects: avatar, unlocks, total XP, streak, badges, settings. **Per proefwerk**: learning
  progress and mastery.

## 4. Content model

All content is **data**. Every vocab item records its **source page**, so it's easy to verify that
nothing outside the studied pages slipped in.

- **Vocab item**: `{ id, fr, nl, gender, article, plural?, feminine?, topic, page }`.
  Countries carry gender and number so the preposition engine can derive `en / au / aux / à`.
- **Verb**: `{ infinitive, nl, pronominal, stemChange, participle, auxiliary, page }`.
  Only verbs and tenses that are in scope.
- **Template**: a sentence pattern with slots and a Dutch prompt, filled with random in-scope values.
- **Rule card**: a grammar rule in Dutch with examples, exceptions and **theory questions**.
  The engine tags every derivation step with a rule id, which is how mistakes get explained.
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

Typed answers: normalise → exact → accent-only → known grammar error patterns → typo → wrong with
progressive hints. Every answer comes with its **derivation**, so the specific step that went wrong
is explained. Full design: [FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md).

**Accent-only errors:** "Bijna goed!" earns half XP, the student retypes the word correctly, and it counts as a
mistake for spaced repetition. The message reminds them that the teacher counts it as wrong on the test.

An on-screen accent bar (`é è ê à â ç ù û î ï ô ë œ`) helps on phones and PCs.

## 7. Gamification

- **XP** per correct answer. The base value depends on the exercise type: recall (typing) is worth more than recognition (MC).
- **Ontdekbonus** (discovery bonus): exercise types the student played least recently/least often show a
  **×1.5 / ×2 badge** on their tile in the menu. This nudges them to try everything.
- **Daily quest**, e.g. "Speel 3 verschillende soorten oefeningen", "Typ 10 antwoorden zonder hint".
- **Daily streak** 🔥 and a daily XP goal.
- **Mastery per topic** (studiewijzer row) as progress bars, i.e. "wat moet ik nog studeren".
- **Spaced repetition** per item and per rule: mistakes come back sooner.
- **"Mijn fouten"**: the rules you get wrong most often, each with a "Oefen dit" button.
- **Badges**, e.g. "Alle oefentypes geprobeerd", "Passé composé-kampioen", "7 dagen op rij", "Foutenjager".
- **Combo** multiplier for consecutive correct answers. Confetti in moderation.

### Motivation first: avatar & audio

The app is meant **first of all as a motivational tool**. Feedback should always feel encouraging.

**Avatar / mascot**
- An **original** mascot drawn as SVG and animated with CSS. It is designed for this app and not based on any
  existing app's mascot.
- **Moods** that react to the student:
  - *idle*: waiting, blinks and looks around
  - *happy*: a correct answer, with a small jump
  - *celebrating*: a combo, the end of a round, a new badge (dance + confetti)
  - *encouraging*: a mistake. It is **never** sad, angry or mocking. It says something like "Bijna! Kijk even naar de uitleg 👇"
  - *proud*: daily goal reached / streak extended
  - *sleepy*: the student hasn't played for a few days ("Ik heb je gemist!")
- Short Dutch speech bubbles with varied phrases so it doesn't get repetitive.
- **Unlockables:** XP milestones and badges unlock accessories (beret, sunglasses, scarf, …), colours,
  backgrounds and celebration moves. Some are tied to specific badges (e.g. "Alle oefentypes geprobeerd").
  Everything is earned, with no real money and no ads. The avatar and its unlocks are **global** and carry over to every
  proefwerk, so the collection grows through the school year.

**Audio feedback**
- Correct: a short "ding". Combo/streak: a rising sound. End of round: **applause / cheers**,
  scaled to the score. Mistake: a soft, neutral sound (no harsh buzzer).
- Sounds are either **synthesised in the browser** (Web Audio API) or come from **CC0 / public-domain**
  sound libraries. Each file's source and licence is documented in `docs/CREDITS.md`.
- A **mute button** is always visible. Sound is muted automatically if the device is in silent
  mode where the browser allows it. The setting is remembered.

### Storage

There are no accounts and there is one profile per device. Progress is stored in **`localStorage`**.
A cookie is too small (≈4 KB) for per-item and per-rule data. There is **no export/import**: progress
lives on one device and is lost if browser data is cleared. Stored data is versioned so it can be migrated
when the app changes. Learning progress (items, rules, mastery) is kept **per proefwerk**. Avatar, unlocks,
total XP, streak and badges are **global**.

## 8. Content pipeline

See [CONTENT-PIPELINE.md](CONTENT-PIPELINE.md).

## 9. Milestones

1. **Foundation**: project setup, deploy pipeline, content schema, engines **with derivations**,
   answer checker + error diagnosis + tests.
2. **Content PW1**: extract and review all data for proefwerk 1 (both dossiers).
3. **Core loop**: exercise menu (free choice), session builder, MC, match pairs, typing with feedback.
4. **More exercise types**: tiles, sorting, theory quiz, mapping scenarios, reading texts.
5. **Gamification**: avatar with moods, audio feedback, XP per type, discovery bonus, quests, streaks, mastery, badges, unlockables.
6. **Polish**: mobile layout, accessibility, docs for adding proefwerken.
