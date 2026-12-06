# Exercise system

Each proefwerk has different content, so the set of exercises must be **defined per proefwerk**.
The weather → clothing scenario fits proefwerk 1 but won't return next time. The system
therefore separates three layers.

```mermaid
flowchart TB
  subgraph content["content/…/exercises.json (per proefwerk)"]
    T1["Oefentype: Weerbericht & kleding"]
    T2["Oefentype: Landen & voorzetsels"]
    T3["Oefentype: Theorie-quiz"]
  end
  subgraph gen["Generators (code, reusable)"]
    G1[mapping]
    G2[preposition]
    G3[theory]
    G4[conjugation]
    G5[vocab]
    G6[template]
    G7[reading]
  end
  subgraph ui["Interactions (code, reusable)"]
    I1[multiple choice]
    I2[match pairs]
    I3[tiles]
    I4[typing]
    I5[sort into groups]
    I6[true / false]
  end
  T1 --> G1
  T2 --> G2
  T3 --> G3
  G1 --> I1 & I5
  G2 --> I1 & I4
  G3 --> I1 & I6 & I4
```

## 1. Interactions (UI building blocks)

These are generic and know nothing about French:

| Interaction | Student does | Good for |
|---|---|---|
| `choice` | tap 1 of 3–4 options | recognition, theory |
| `truefalse` | waar / niet waar | theory |
| `match` | connect pairs (drag or tap-tap) | vocab, verb ↔ translation |
| `tiles` | build a sentence from word tiles | word order, negation |
| `type` | type the answer (with accent bar) | recall, conjugation |
| `sort` | drag items into 2–4 groups | gender, categories, avoir/être |
| `chat` | answer the avatar's question in a chat layout (choice or tiles) | actes de parole |
| `listen` | hear French (text-to-speech) and type it | spelling, pronunciation |

## 2. Generators (item sources)

A generator takes content data and produces **items**: prompt, correct answer(s), distractors,
derivation (for explanations), and a rule id. Each generator supports one or more interactions.

| Generator | Produces | Example |
|---|---|---|
| `vocab` | word ↔ translation, gender, article | *een sjaal* → *une écharpe* |
| `conjugation` | verb forms in any tense in scope | *(se lever, PC, elle)* → *elle s'est levée* |
| `preposition` | preposition + place | *J'habite … Belgique* → *en* |
| `template` | full sentences from templates + engines | *Hij is gisteren vroeg opgestaan.* → … |
| `theory` | questions about the rules themselves | *Een land dat eindigt op -e is meestal …?* → *vrouwelijk* |
| `mapping` | situation → fitting items, from a mapping table in the content | weather → clothing |
| `reading` | questions about an original short text/ad | *Welk kamp is het goedkoopst?* |
| `phrases` | expression ↔ meaning / situation | *Ik verkies …* → *Je préfère …* |

**Distractors** are generated smartly: same category and plausible mistakes (e.g. `au` vs `en`,
`levé` vs `levée`, a word of the same topic). Random noise is avoided.

## 3. Exercise types (declared per proefwerk)

`exercises.json` lists the exercise types the student can pick from the menu:

```json
[
  {
    "id": "weer-kleding",
    "title": "Weerbericht & kleding",
    "icon": "🌦️",
    "topic": "er2-kleding-weer",
    "generator": "mapping",
    "interactions": ["choice", "sort"],
    "config": { "mapping": "weather-to-clothing", "itemsPerRound": 8 },
    "baseXp": 10
  },
  {
    "id": "theorie",
    "title": "Theorie-quiz",
    "icon": "📘",
    "generator": "theory",
    "interactions": ["choice", "truefalse", "type"],
    "config": { "rules": "all" },
    "baseXp": 8
  }
]
```

When a new proefwerk is added:

- **Same mechanics, different content**: only `exercises.json` and data files change. No code.
- **A new mechanic** (e.g. "telling the time", "number dictation"): add one generator module in
  `src/core/generators/`, register it by name, and reuse the existing interactions. It is
  documented in `docs/` when added.

## 4. Theory exercises

Every rule card in `rules.json` includes its own theory questions, written in Dutch:

```json
{
  "id": "country-gender-e",
  "questions": [
    { "kind": "choice", "q": "Een land dat eindigt op -e is meestal …", "a": "vrouwelijk", "options": ["vrouwelijk", "mannelijk", "meervoud"] },
    { "kind": "truefalse", "q": "Le Mexique is vrouwelijk, want het eindigt op -e.", "a": false,
      "why": "Mexique is een uitzondering: le Mexique is mannelijk." },
    { "kind": "choice", "q": "Welk land is een uitzondering op de -e-regel?", "a": "le Cambodge", "options": ["le Cambodge", "la France", "la Chine"] }
  ]
}
```

The `theory` generator can also produce questions **automatically** from engine data, e.g.
"Welk hulpwerkwoord gebruik je bij *se lever* in de passé composé?" or
"Welk voorzetsel gebruik je voor een land in het meervoud?".

## 4b. Actes de parole (speaking expressions)

Phrase frames from the actes de parole (e.g. *Je recommande ce film parce que…*) are stored in
`phrases.json` with their Dutch meaning, the situation they belong to, and **slots** that can be filled with
in-scope words. They are practised at four levels:

1. **Herkennen**: match Dutch ↔ French (`match`, `choice`).
2. **Bouwen**: build a sentence from tiles. Slots are filled with studied words, e.g.
   *Je ne recommande pas ce film parce qu'il est prévisible.* (`tiles`)
3. **Chat met de avatar**: the avatar asks a question from the frames (*Tu préfères quels moyens de
   transport ?*), and the student picks or builds a fitting answer. Question ↔ answer pairing is the skill
   (`chat` interaction: choice or tiles inside a chat layout).
4. **Typen**: type the French phrase from a Dutch prompt, with full feedback including agreement
   (*acteur préféré* / *actrice préférée*) (`type`).

## 5. Menu & free choice

- The home screen shows the topics (studiewijzer rows) and all exercise types as tiles.
- The student picks **any** type, optionally filtered by topic. There is no fixed path or locked levels.
- A "Mix" button gives a varied session for students who don't want to choose.
- Tiles show mastery, and a **discovery bonus** badge (×1.5 / ×2 XP) on types the student has
  played least. See PLAN.md §7.

## 6. Rounds

A round is about 8–12 items of the chosen type. Within a round, items that the student has already
mastered move to harder interactions (choice → tiles → type), and mistakes return later in the round.
