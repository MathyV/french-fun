# Content schema

All course content is JSON data under `/content`. This document describes every file and field.
Field values shown to students are Dutch (or French where they are French content); field names are English.

```
/content
  index.json                    ← all proefwerken
  /<schoolyear>/<proefwerk-id>  ← e.g. 2026-2027/proefwerk-1
    meta.json                   ← required
    vocab.json                  ← optional, the files below default to an empty list
    verbs.json
    phrases.json
    rules.json
    exercises.json
```

TODO: schema for `templates.json` (sentence templates) and `texts.json` (original reading texts), milestone 4.
Until then the validator rejects these files.

TODO: schema for mapping tables (e.g. weather to clothing) used by the `mapping` generator.

## Source of truth

The schemas are written with [Valibot](https://valibot.dev) in `src/core/content/schema.ts`. The TypeScript
types (`VocabItem`, `Verb`, `Rule`, …) are inferred from those schemas, so code and validation cannot drift.
Cross-file checks live in `src/core/content/validate.ts`.

## General rules

- **Unknown fields are errors.** Every object is strict, so a typo such as `"gendre"` is reported.
- **Ids** are lowercase kebab-case (`a-z`, `0-9`, single hyphens), e.g. `se-lever`, `pays-bas`. Progress is
  stored per id, so ids stay stable once a proefwerk is published.
- **Item ids** of vocab, verbs and phrases share one namespace per proefwerk and must be unique across these
  three files. Topic ids, rule ids and exercise ids are each unique within their own list.
- **Text** fields are non-empty and have no leading or trailing whitespace.
- **`page`** is the book page number (an integer from 1) the item was taken from. Dossier 1 and 2 number their
  pages continuously, so a page number identifies the source.
- **`topic`** is the id of a topic in the same proefwerk's `meta.json`.

## index.json

Lists every proefwerk. The folder of an entry is `content/<schoolyear>/<id>`.

```json
{
  "proefwerken": [
    { "id": "proefwerk-1", "title": "Proefwerk 1", "schoolyear": "2026-2027", "visible": false, "current": true }
  ]
}
```

| Field | Type | Meaning |
|---|---|---|
| `id` | id | Folder name, e.g. `proefwerk-1`. Unique per schoolyear. |
| `title` | text | Short Dutch label in the proefwerk menu. |
| `schoolyear` | `"YYYY-YYYY"` | Consecutive years, e.g. `2026-2027`. |
| `visible` | boolean | `false` hides the proefwerk from the menu while it is being prepared. Its files are still deployed. |
| `current` | boolean | Shown on top of the menu. At most one proefwerk is current. |

Every registered folder must exist and contain `meta.json`. A file under `/content` that belongs to no
registered proefwerk is an error, so a new proefwerk is registered with `visible: false` before validation.

## meta.json

```json
{
  "title": "Proefwerk 1: Adieu les vacances en Au cinéma",
  "topics": [
    { "id": "d1-er1-landen", "label": "Ik kan landen, nationaliteiten en talen benoemen." }
  ]
}
```

| Field | Type | Meaning |
|---|---|---|
| `title` | text | Heading of the proefwerk home screen. |
| `topics` | list, at least one | The rows of the studiewijzer. |
| `topics[].id` | id | Referenced by `topic` everywhere else. |
| `topics[].label` | text | The Dutch "Ik kan …" row. |

## vocab.json

A list of words. Every word has these fields, plus the fields of its `pos` (part of speech):

| Field | Type | Meaning |
|---|---|---|
| `id` | id | Item id. |
| `pos` | `noun`, `adjective`, `country`, `city`, `other` | Kind of word, decides the other fields. |
| `fr` | text | French form, without article. |
| `nl` | text | Dutch meaning. |
| `topic` | topic id | Studiewijzer row. |
| `page` | integer | Book page. |

Verbs are not listed here: they live in `verbs.json`, and the vocab generator uses both files.

Articles are not stored. They follow from `gender`, `number` and the first letter: `le`/`la`, `l'` before a vowel
or mute h, `les` in the plural, `un`/`une`/`des`.

### noun

```json
{ "id": "acteur", "pos": "noun", "fr": "acteur", "nl": "acteur", "gender": "m", "feminine": "actrice", "plural": "acteurs", "topic": "d2-er1-film-woordenschat", "page": 101 }
```

| Field | Type | Meaning |
|---|---|---|
| `gender` | `m`, `f` | Grammatical gender. |
| `number` | `sg`, `pl`, default `sg` | `pl` for plural-only nouns such as *les vacances*. |
| `plural` | text, optional | Plural form, when it is practised. Not allowed with `number: "pl"`. |
| `feminine` | text, optional | Feminine counterpart (*acteur* → *actrice*). The noun is then listed by its masculine form, `gender: "m"`. Equal to `fr` for words such as *élève*. |
| `aspiratedH` | `true`, optional | The word starts with an aspirated h: no elision (*le haricot*). Only for words starting with h. |

### adjective

Also used for nationalities.

```json
{ "id": "belge", "pos": "adjective", "fr": "belge", "nl": "Belgisch", "feminine": "belge", "topic": "d1-er1-landen", "page": 21 }
```

| Field | Type | Meaning |
|---|---|---|
| `fr` | text | Masculine singular. |
| `feminine` | text | Feminine singular (may equal `fr`). |
| `plural` | text, optional | Masculine plural, when it is practised. |
| `femininePlural` | text, optional | Feminine plural, when it is practised. |

### country

Gender and number are stored per country. The preposition engine derives *en / au / aux* and *de / d' / du / des*
from them, and explains the gender with the -e rule: a country whose stored gender differs from what the -e rule
predicts is an exception (*le Mexique*).

```json
{ "id": "pays-bas", "pos": "country", "fr": "Pays-Bas", "nl": "Nederland", "gender": "m", "number": "pl", "topic": "d1-er1-landen", "page": 20 }
```

| Field | Type | Meaning |
|---|---|---|
| `fr` | text | Name without article. |
| `gender` | `m`, `f` | Grammatical gender. |
| `number` | `sg`, `pl` | Required. |
| `aspiratedH` | `true`, optional | As for nouns (*la Hongrie*, *en Hongrie*). |

### city

Cities and villages take *à* / *de*.

```json
{ "id": "paris", "pos": "city", "fr": "Paris", "nl": "Parijs", "topic": "d1-er1-voorzetsels", "page": 30 }
```

### other

Words without grammatical data: adverbs, time markers, fixed expressions.

```json
{ "id": "hier", "pos": "other", "fr": "hier", "nl": "gisteren", "topic": "d1-er3-passe-compose", "page": 75 }
```

## verbs.json

A list of the verbs in scope, with the data the conjugation engine needs. No verb is hardcoded in code.

```json
[
  {
    "id": "se-lever", "infinitive": "lever", "nl": "opstaan", "pronominal": true,
    "group": "er", "stemChange": "acheter", "auxiliary": "etre", "participle": "levé",
    "tenses": ["present", "futur-proche", "passe-recent", "passe-compose"],
    "topic": "d1-er2-wederkerende-werkwoorden", "page": 52
  },
  {
    "id": "aller", "infinitive": "aller", "nl": "gaan", "pronominal": false,
    "group": "irregular", "auxiliary": "etre", "participle": "allé",
    "present": { "je": "vais", "tu": "vas", "il": "va", "nous": "allons", "vous": "allez", "ils": "vont" },
    "tenses": ["present", "passe-compose"], "topic": "d1-er3-passe-compose", "page": 74
  }
]
```

| Field | Type | Meaning |
|---|---|---|
| `id` | id | Item id. The helper verbs have fixed ids, see below. |
| `infinitive` | text | Without *se* / *s'*: `lever` for *se lever*. |
| `nl` | text | Dutch infinitive. |
| `pronominal` | boolean | Reflexive verb (*se lever*). Requires `auxiliary: "etre"`. |
| `group` | `er`, `ir`, `re`, `irregular` | Regular conjugation group, or irregular. `ir` is the *finir* type (*nous finissons*); verbs such as *partir* are `irregular`. A regular verb must end in its group. |
| `stemChange` | optional, `-er` verbs only | `acheter` (e → è: *je lève*), `repeter` (é → è: *je répète*), `payer` (y → i: *je paie*), `appeler` (consonant doubles: *je m'appelle*, *je jette*). The infinitive must fit the type. |
| `auxiliary` | `avoir`, `etre` | Auxiliary in the passé composé. |
| `participle` | text | Past participle, masculine singular. Agreement is derived. |
| `present` | optional | Présent forms of an irregular verb, without subject or reflexive pronoun: `{ "je": "ai", … }`, keys `je`, `tu`, `il`, `nous`, `vous`, `ils` (`il` also stands for *elle* and *on*). Only for irregular verbs. |
| `tenses` | list | Tenses practised for this verb: `present`, `futur-proche`, `passe-recent`, `passe-compose`. |
| `aspiratedH` | `true`, optional | Infinitive starts with an aspirated h: no elision of *me / te / se*. |
| `topic`, `page` | | As everywhere. |

An irregular verb needs `present` when `present` is one of its tenses, or when it is a helper verb.

**Helper verbs.** The engine builds compound tenses from these verbs, which must then be in `verbs.json`
with their `present` forms:

| Tense in use | Needs verb id | Infinitive |
|---|---|---|
| `futur-proche` | `aller` | aller |
| `passe-recent` | `venir` | venir |
| `passe-compose` with `auxiliary: "avoir"` | `avoir` | avoir |
| `passe-compose` with `auxiliary: "etre"` | `etre` | être |

TODO: once the conjugation engine exists, the validator conjugates every verb in each of its tenses.

## phrases.json

Phrase frames from the actes de parole.

```json
[
  {
    "id": "film-aanraden-vraag", "fr": "Tu recommandes ce film ?", "nl": "Raad je deze film aan?",
    "situation": "Een film aanraden of afraden", "answers": ["film-aanraden"],
    "topic": "d2-er1-film-aanbevelen", "page": 106
  },
  {
    "id": "film-aanraden", "fr": "Je recommande ce film parce qu'il est {reason}.",
    "nl": "Ik raad deze film aan omdat hij {reason} is.", "situation": "Een film aanraden of afraden",
    "slots": { "reason": { "vocab": ["drole", "passionnant"] } },
    "topic": "d2-er1-film-aanbevelen", "page": 106
  }
]
```

| Field | Type | Meaning |
|---|---|---|
| `id` | id | Item id. |
| `fr` | text | French frame. `{name}` marks a slot. |
| `nl` | text | Dutch meaning, with the same slots. |
| `situation` | text | Dutch label of the situation the phrase belongs to; phrases with the same label are grouped. |
| `slots` | optional | Slot name (camelCase) → `{ "vocab": [vocab ids] }`: the words that may fill it. A slot is filled with the word's `fr` in `fr` and its `nl` in `nl`. Every slot appears in both texts and every placeholder has a slot. |
| `answers` | list of phrase ids, optional | Marks the phrase as a question and lists the phrases that answer it (chat with the avatar). |
| `topic`, `page` | | As everywhere. |

## rules.json

Rule cards in the app's own Dutch wording, with theory questions. The engines tag every derivation step with a
rule id, which links a mistake to its card.

```json
{
  "id": "country-gender-e",
  "title": "Is een land mannelijk of vrouwelijk?",
  "summary": "Landen die eindigen op -e zijn vrouwelijk, de andere zijn mannelijk.",
  "examples": [{ "fr": "la Belgique", "nl": "vrouwelijk: eindigt op -e" }],
  "exceptions": ["le Mexique", "le Cambodge"],
  "related": ["prep-en-feminine"],
  "questions": [
    { "kind": "choice", "q": "Een land dat eindigt op -e is meestal …", "a": "vrouwelijk", "options": ["vrouwelijk", "mannelijk", "meervoud"] },
    { "kind": "truefalse", "q": "Le Mexique is vrouwelijk, want het eindigt op -e.", "a": false, "why": "Mexique is een uitzondering: le Mexique is mannelijk." },
    { "kind": "type", "q": "Is la Belgique mannelijk of vrouwelijk?", "a": "vrouwelijk" }
  ],
  "topic": "d1-er1-voorzetsels"
}
```

| Field | Type | Meaning |
|---|---|---|
| `id` | id | Rule id, unique in the file. |
| `title` | text | Card title. |
| `summary` | text | The rule in one or two sentences. |
| `examples` | list, at least one | `{ "fr", "nl" }`: a French example and a Dutch note. |
| `exceptions` | list of text, optional | Exceptions as shown on the card. |
| `related` | list of rule ids, optional | Other cards to show; not the rule itself. |
| `questions` | list, optional | Theory questions, see below. |
| `topic` | topic id, optional | Studiewijzer row the rule belongs to. |

Theory questions, by `kind`:

| `kind` | `q` | `a` | Other fields |
|---|---|---|---|
| `choice` | text | text, one of `options` | `options`: 2 to 4 unique texts |
| `truefalse` | text | boolean | |
| `type` | text | text | |

Every question may have `why`: a Dutch explanation shown after the answer.

## exercises.json

The exercise types the student can pick, as in [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md) §3.

```json
{
  "id": "landen-voorzetsels", "title": "Landen & voorzetsels", "icon": "🌍", "topic": "d1-er1-voorzetsels",
  "generator": "preposition", "interactions": ["choice", "type"], "config": { "itemsPerRound": 8 }, "baseXp": 10
}
```

| Field | Type | Meaning |
|---|---|---|
| `id` | id | Unique in the file. |
| `title` | text | Dutch tile label. |
| `icon` | text | Emoji on the tile. |
| `topic` | topic id, optional | Limits the exercise to one topic. |
| `generator` | `vocab`, `conjugation`, `preposition`, `template`, `theory`, `mapping`, `reading`, `phrases` | Item source. |
| `interactions` | list, at least one, unique | `choice`, `truefalse`, `match`, `tiles`, `type`, `sort`, `chat`, `listen`. |
| `config` | object | Generator settings. |
| `baseXp` | integer from 1 | XP per correct answer before bonuses. |

TODO: each generator validates its own `config` and the interactions it supports, once the generators exist.

A visible proefwerk needs at least one exercise.

## Validation

```
npm run validate-content
```

Validates every file under `/content` against the schemas and the cross-file checks above, prints every
problem as `<file> <JSON path>: <message>` to stderr, and exits non-zero if there is at least one:

```
content/2026-2027/proefwerk-1/vocab.json $[3].gender: Invalid type: Expected ("m" | "f") but received "x"
content/2026-2027/proefwerk-1/rules.json $[0].related[1]: unknown rule id "prep-au"
```

It runs in CI before the build. In the app, `src/core/content/loader.ts` (`loadIndex`, `loadProefwerk`) runs the
same validation on the files it loads and throws a `ContentError` with all problems instead of returning partial
content.

The script is `scripts/validate-content.ts`, run by plain Node with type stripping, and it imports the same
modules the browser bundle uses. Therefore `src/core` (and anything it imports) **must stay Node-runnable**:
explicit `.ts` extensions in relative imports, `import type` for types, no `enum`, `namespace` or constructor
parameter properties, and no Vite-only APIs such as `import.meta.glob` outside `loader.ts`, which the script does
not import.
