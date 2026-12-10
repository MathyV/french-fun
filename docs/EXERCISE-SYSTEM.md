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
    T4["Oefentype: Passé composé: avoir of être?"]
  end
  subgraph gen["Generators (code, reusable)"]
    G1[mapping]
    G2[preposition]
    G3[theory]
    G3b[theory-auto]
    G4[conjugation]
    G5[vocab]
    G6[template]
    G7[reading]
    G9[phrases]
  end
  subgraph ui["Interactions (code, reusable)"]
    I1[multiple choice]
    I2[match pairs]
    I3[tiles]
    I4[typing]
    I5[sort into groups]
    I6[true / false]
    I7[listen]
    I8[chat]
  end
  T1 --> G1
  T2 --> G2
  T3 --> G3
  T4 --> G3b
  G1 --> I1 & I4 & I5
  G2 --> I1 & I4
  G4 --> I1 & I3 & I4 & I7
  G6 --> I1 & I3 & I4
  G3 --> I1 & I6 & I4
  G3b --> I1 & I4 & I5
  G5 --> I1 & I2 & I4 & I5 & I7
  G9 --> I1 & I2 & I3 & I4 & I7 & I8
```

## 1. Interactions (UI building blocks)

These are generic and know nothing about French:

| Interaction | Student does | Good for |
|---|---|---|
| `choice` | select 1 of 3–4 options, then *Controleer* | recognition, theory |
| `truefalse` | waar / niet waar | theory |
| `match` | put every French card next to its Dutch word (drag, tap-to-place or keyboard), then check all pairs at once | vocab, verb ↔ translation |
| `tiles` | build a sentence from word tiles (tap into a row or drag to any place in it, tap or drag out to take back), then *Controleer* | word order, negation, elision |
| `type` | type the answer (with accent bar) | recall, conjugation |
| `sort` | put every card (4 to 6) into one of 2 to 4 labelled groups (drag, tap-to-place or keyboard), then check all cards at once | gender, categories, avoir/être |
| `chat` | answer Coco's French question in a chat: pick an answer bubble or build the answer from tiles, then *Controleer* | actes de parole |
| `listen` | hear French (text-to-speech, *Speel af*, *Langzamer*) and type it (with accent bar) | spelling, pronunciation |

A round plays all of them (`src/ui/interactions/`); `chat` is a presentation of a choice or tiles step (see
[Chat](#chat)). `truefalse` is shown by the choice
component with the options *waar* and *niet waar*. A tap or key 1 to 4 only selects an option (a radio group;
arrow keys move the selection); *Controleer* or Enter submits it, so a misclick is not yet an answer. A `sort` step
shows the cards of several items and the groups they share; an item fits `sort` when its generator gives it a card
and a group (`Item.sort`, see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#sort-cards)): a verb into *avoir* or *être*
(`theory-auto`, family `auxiliary`), a country into *le*, *la* or *les* (`theory-auto`, family `country-gender`), a
noun into *mannelijk* or *vrouwelijk* (`theory-auto`, family `noun-gender`) or *un* or *une* (`vocab`), a piece of clothing into the weather it fits (`mapping`).

### Listen

A listen step reads the item's French and the student types what they hear, in French (`ListenInteraction`). An item
fits `listen` when its French is its own answer and is written in words: Dutch to French words (`vocab`), verb forms
(`conjugation`) and phrases (`phrases`), not a text with digits (*il fait 20 degrés*), a French to Dutch word, a
theory question or a preposition in a gap. An exercise offers it when it lists `listen` next to `type`. It is a
modest share of the typed steps of items from box 3 on (15%), never of a new item, and only while a French voice is
available and the sound is on; otherwise the step is typed (see [SESSION.md](SESSION.md#listening)).

The step reads the French once by itself when it appears, again with *Speel af* and slower with *Langzamer*. The
prompt stays visible, as some forms sound alike (*il se lève*, *ils se lèvent*). The answer is checked as a typed
answer, with the same XP weight, retype and tips; once checked the step shows the written French, and the feedback
offers *Beluister*. Proefwerk 1 lists `listen` in its vocab and conjugation exercises, not in its phrases ones (long
sentences with names such as *Pierre Niney*).

### Chat

A chat step asks a question of the actes de parole the way a conversation goes (`ChatThread` in
`src/ui/interactions/`): Coco asks the French question in a speech bubble, under the situation of the conversation,
and *Wat betekent dit?* shows its Dutch meaning under it. The student answers below, as a choice step whose options
are answer bubbles or as a tiles step that builds the answer; nothing is judged until *Controleer*. Then the answer
appears as the student's bubble (marked ✓ or ✗ and coloured) and Coco reacts in the chat with a short line in a
happy or encouraging mood (`onAnswer` in `src/ui/mascot/mascot.ts`), instead of under the question; the feedback
follows as for any step. The conversation is a list (*Gesprek met Coco*) whose messages each start with their speaker
for screen readers (*Coco:*, *Jij:*). Coco is drawn small, next to its latest message only, so the question, the
answers and *Controleer* fit a phone screen.

A chat step is a reply item of the `phrases` generator (a question with `answers`, see [4b](#4b-actes-de-parole-speaking-expressions))
whose exercise lists `chat`: the item then lists `choice`, `tiles` (when the answer has four words or more) and
`chat` (`isChat` in `src/core/session/mode.ts`). Whether it is chosen or built follows the same mode rule as every
item that fits choice and tiles (see [SESSION.md](SESSION.md#typing-tiles-or-choosing)): mostly chosen in box 1,
always built from box 4; with *Alleen typen* it is chosen, as it cannot be typed. It is checked and earns XP as the
choice or tiles step it is (choice ×1, tiles ×1.25).

A question has several answers that fit, and a built answer is right when it is any of them: the item accepts every
answer of the question, and each of its other word orders, with and without a leading *Moi,*, filled with the words
that fit the question (a slot the question shares takes one of the question's words, any other slot any word it
lists), that the step's tiles can build. The wrong tiles are those of a tiles step, the words of the wrong options
last.

### Tiles

A tiles step shows the words of the answer and one to three wrong tiles, shuffled (`TilesInteraction`, row logic in
`src/ui/interactions/tiles.ts`). A tap puts a tile at the end of the row; a tap on a placed tile puts it back; a used
tile leaves an empty place in the bank, so the other tiles stay where they are. With a finger, pen or mouse a tile is
dragged to any place in the row (between two words, at the start or the end; a caret shows where it lands, also
across wrapped lines), a placed tile is dragged to another place, or out of the row to put it back. A press that
moves less than 8 px stays a tap, and a drag aborted by the system changes nothing. The tiles do not scroll the page
under a finger; a swipe that starts beside them does. With the keyboard every tile is a
button (Tab, Enter or Space), and on a placed tile the arrow keys move it one place and Delete or Backspace puts it
back. The row is announced (`aria-live`). Nothing is judged until *Controleer*; then the feedback compares the built
sentence with the right one, as for a typed answer. The tiles wrap, so a long sentence fits a phone.

**Tokenisation** (`tokenise` in `src/core/generators/tiles.ts`): a sentence is split at spaces; punctuation is no
tile; an elided word (*j'*, *n'*, *l'*, *m'*, *s'*, *d'*, *c'*, *qu'*) is a tile of its own, so eliding is part of the
puzzle and *ne* or *je* can be a wrong tile next to it; a word with an inner apostrophe or hyphen (*aujourd'hui*,
*est-ce*) stays whole. The first word of a sentence loses its capital, which would give the start away, unless the
next word starts with a capital too (a name: *Pierre Niney*).

**Checking**: the row is joined into a sentence (`joinTiles`: spaces, none after an elided word, a capital at the
start) and checked by the checker like a typed answer, so alternatives (another accepted word order) are accepted
and a wrong form with a known rule is diagnosed and explained: *je me ne suis pas levé* breaks `negation-reflexive`.
Every other outcome is `wrong`: the student typed nothing, so an accent or spelling slip can only be a wrong tile,
and there is nothing to retype.

**Wrong tiles**: the generator's own first (the conjugation generator takes the words of its wrong forms), then
the French rules of `frenchDistractorTiles`: the other auxiliary (*suis* for *ai*), *pas* as a second negation next
to *jamais* or *plus*, the unelided word (*je* for *j'*), the determiner of the other gender or number or the other
preposition before a place (*la* for *le*, *au* for *en*); then the generator's fallback (the phrases generator
takes the words of its wrong options). A wrong tile is never a word of the answer. A test on the real content
checks that no wrong tile, put in place of a word or added anywhere, makes an accepted sentence; another right word
order is accepted through the phrase's `alternatives` (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#phrasesjson)).

## 2. Generators (item sources)

A generator takes content data and produces **items**: prompt, correct answer(s), distractors,
derivation (for explanations), and a rule id. Each generator supports one or more interactions.

| Generator | Produces | Example |
|---|---|---|
| `vocab` | word ↔ translation, gender, article | *een sjaal* → *une écharpe* |
| `conjugation` | verb forms in any tense in scope | *(se lever, PC, elle)* → *elle s'est levée* |
| `preposition` | preposition + place | *J'habite … Belgique* → *en* |
| `template` | full sentences from templates + engines | *Hij is gisteren vroeg opgestaan.* → *Hier, il s'est levé tôt.* |
| `theory` | questions about the rules themselves | *Een land dat eindigt op -e is meestal …?* → *vrouwelijk* |
| `theory-auto` | theory questions derived by the engines from the verbs and words | *Welk hulpwerkwoord gebruik je bij se lever in de passé composé?* → *être* |
| `mapping` | situation → fitting items, from a mapping table in the content | *Il neige. Je porte …* → *un bonnet* |
| `reading` | questions about an original short text/ad | *Welk kamp is het goedkoopst?* |
| `phrases` | expression ↔ meaning / situation | *Ik verkies …* → *Je préfère …* |

The generators that exist are `vocab`, `conjugation`, `preposition`, `theory`, `theory-auto`, `phrases`, `mapping`
and `reading`, registered in `GENERATOR_MODULES` (`src/core/generators/registry.ts`); their configs and items are in
[CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#exercisesjson-config).

The `template` generator reads the sentence templates of `templates.json` (see
[CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#templatesjson)): a verb or an activity (*faire du camping*), a subject, a tense,
an optional negation and time expression, and a fixed rest, in French and Dutch. The student translates the Dutch
sentence (*Gisteren zijn we naar het buitenland gereisd.*), choosing it, building it from tiles or typing it; the
conjugation engine makes the form, so a wrong auxiliary, a missing agreement or a misplaced negation is diagnosed
with its rule, and a time expression of another tense (*Demain, nous avons voyagé à l'étranger.*) with the
exercise's time rule. Proefwerk 1 has one exercise per topic: the passé composé, what you did on holiday, and the
futur proche and passé récent.

The `mapping` generator reads a table of `mappings.json` (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#mappingsjson)):
situations described by expressions from the vocab, and for each the items that fit and those that clearly do not.
Proefwerk 1 maps the weather to clothes (*Wat trek je aan bij dit weer?*): choose the piece that fits among pieces
that clearly do not, sort pieces into *Il fait chaud. Il y a du soleil.* or *Il fait froid.*, or type the piece the
Dutch names in the sentence.

**Reading**: the `reading` generator asks the questions written with each original text of `texts.json` (see
[CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#textsjson)): a set of camp ads, a film poster, a postcard, an infographic, a
filled-in questionnaire. The question is Dutch and asked as `choice`, `truefalse` or `type` (a number or a short
French answer). The text is shown above the question in a panel that scrolls on its own (`ReadingText.svelte`, with
the cue *Scrol voor meer tekst* while part of the text is out of view), laid out by its kind (ads as cards side by
side, a poster with a large title), so on a phone the text stays in view while the student answers. The questions
are written by hand, not generated from the fields of the ads: a written question can ask what a student must find
in a real ad (*Je bent 16 en je houdt van water: welk kamp?*), and its `why` quotes the place in the text. The first
tip is the question's `tip`, which says where to look (the reading strategy of the book: titles, key words, the
parts of an ad).

A generator module (`GeneratorModule` in `src/core/generators/types.ts`) lists an exercise's **seeds**, its finite
item pool without randomness: each seed has the item key, its topic and every rule its items can practise. `build`
turns a seed key into an item with an `rng`; that is where the random choices are (a subject, a negation, a frame,
the words of a phrase), so one built item may practise fewer rules than its seed lists (a conjugation item with
subject *tu* does not practise `elision-je`). `build(key, rng, { rule })` asks for an item that practises `rule`, one
of the seed's rules: a generator whose items may practise fewer rules than their seed restricts its random choices
to those that practise it (the conjugation generator draws only subjects and negations whose form practises the
rule); a generator whose items always practise every rule of their seed ignores the option. A build with a rule the
item does not practise throws (`defineGenerator` checks the item), and content validation builds every seed with each
rule it lists, so a seed lists only rules some item of it practises. The rule round builds its items this way.

**Distractors** are generated smartly: same category and plausible mistakes (e.g. `au` vs `en`,
`levé` vs `levée`, a word of the same topic). Random noise is avoided.

## 3. Exercise types (declared per proefwerk)

`exercises.json` lists the exercise types the student can pick from the menu:

```json
[
  {
    "id": "kleding-weer",
    "title": "Kleding & weer",
    "icon": "🧣",
    "topic": "d1-er2-kleding-weer",
    "generator": "vocab",
    "interactions": ["choice", "match", "type"],
    "config": {},
    "baseXp": 8
  },
  {
    "id": "passe-compose",
    "title": "Passé composé",
    "icon": "⏪",
    "topic": "d1-er3-passe-compose",
    "generator": "conjugation",
    "interactions": ["choice", "type"],
    "config": { "tenses": ["passe-compose"], "negation": { "share": 0.2, "words": ["pas"] } },
    "baseXp": 12
  },
  {
    "id": "theorie",
    "title": "Theorie-quiz",
    "icon": "📘",
    "generator": "theory",
    "interactions": ["choice", "truefalse", "type"],
    "config": {},
    "baseXp": 8
  }
]
```

These are entries of `content/2026-2027/proefwerk-1/exercises.json`. Content validation checks every exercise
against its generator: the config, the interactions, at least 4 items overall and per topic (overall only for a
proefwerk-wide exercise, `scope: "proefwerk"`), and a rule card for every rule the exercise can diagnose (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#exercisesjson-config)).

When a new proefwerk is added:

- **Same mechanics, different content**: only `exercises.json` and data files change. No code.
- **A new mechanic** (e.g. "telling the time", "number dictation"): add one generator module in
  `src/core/generators/`, register it by name in `GENERATOR_MODULES`, and reuse the existing interactions. Its
  config and items are documented in [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#exercisesjson-config).

## 4. Theory exercises

Every rule card in `rules.json` includes its own theory questions, written in Dutch, each with a stable `id`:

```json
{
  "id": "country-gender-e",
  "questions": [
    { "id": "er1-geslacht-op-e", "kind": "choice", "q": "Een land dat eindigt op -e is meestal ...",
      "tip": "Denk aan een land dat je goed kent en dat op -e eindigt. Welk lidwoord krijgt het?",
      "a": "vrouwelijk", "options": ["vrouwelijk", "mannelijk", "meervoud"] },
    { "id": "er1-geslacht-maroc", "kind": "type", "q": "Is le Maroc mannelijk of vrouwelijk?",
      "tip": "Het lidwoord staat al in de vraag. Wat vertelt dat lidwoord je?", "a": "mannelijk",
      "why": "Maroc eindigt niet op -e, dus het is mannelijk." },
    { "id": "er1-geslacht-turquie", "kind": "truefalse", "q": "Turquie is vrouwelijk.",
      "tip": "Kijk naar de laatste letter van Turquie. En staat het land op het lijstje uitzonderingen?", "a": true,
      "why": "Turquie eindigt op -e: la Turquie." }
  ]
}
```

The `theory` generator asks these questions, one item per question, with the question's `kind` as its
interaction; a wrong answer shows the question's rule card. The first tip is the question's `tip`, never the card,
which would all but answer it (see
[CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#theory)).

The `theory-auto` generator produces theory questions **automatically** from the engines over the proefwerk's
`verbs.json` and `vocab.json`: the answer, the wrong options and the rule each question asks about come from an
engine, never from typed text, so a new verb or country gets its questions without writing any. Its families:

| Family | Question | Answer from | Rule asked |
|---|---|---|---|
| `auxiliary` | *Welk hulpwerkwoord gebruik je bij se lever in de passé composé?* → *être* | conjugation engine, auxiliary step | `pc-auxiliary-pronominal`, `pc-auxiliary-etre` or `pc-auxiliary-avoir` |
| `agreement` | *Vul de juiste vorm van het voltooid deelwoord in: Elles sont … (partir)* → *parties* | conjugation engine, participle | `pc-agreement-etre` |
| `country-gender` | *Is Mexique mannelijk, vrouwelijk of meervoud?* → *mannelijk* | article engine, country steps | `country-gender-e`, `country-gender-exceptions` or `country-plural` |
| `noun-gender` | *Vul un of une in: … écharpe* → *une*, *Vul le, la of l' in: … neige* → *la* | article engine, noun-gender and elision steps | `noun-gender`, `elision-article` for *l'* |
| `preposition` | *Je komt uit een land in het meervoud. Welk voorzetsel gebruik je?* → *des* | preposition engine, over all places of that kind | the preposition rule of the kind (`prep-des-plural`), `elision-de` for *d'* |
| `elision-je`, `elision-ne`, `elision-reflexive` | *Vul ne of n' in: Je … m'amuse pas* → *ne* | conjugation engine, elision step | `elision-je`, `elision-ne`, `elision-reflexive` |
| `elision-article` | *Vul le, la of l' in: … hiver* → *l'* | article engine, elision step | `elision-article` |

Each item carries the rule it asks about as its only rule, so spaced repetition per rule works as for the other
items, and takes the topic of that rule's card, as the hand-written questions do; a `noun-gender` item takes the
topic of its noun instead, so a topic selection asks the nouns of that topic. A wrong option or a typed wrong
answer is diagnosed with the rule the engine reversed to produce it, so the feedback shows that rule card; the
derivation steps that decide the answer feed "Zo kom je eraan", and `why` names the reason (*habite begint met een
stomme h, dus j'.*) or, for a kind of place, examples from the content (*Bijvoorbeeld: aux États-Unis, aux
Pays-Bas.*). Every item can be chosen or typed, so it is typed more often as it moves up the Leitner boxes. The
config, the item keys and the exact selection per family are in
[CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#theory-auto).

Proefwerk 1 asks them in three exercises next to the theory quiz, each a group of families with one focus:
*Passé composé: avoir of être?* (`auxiliary`, `agreement`), *Landen: geslacht en voorzetsel* (`country-gender`,
`preposition`) and *Inkorten of niet?* (the four elision families). A fourth, *Mannelijk of vrouwelijk?* (`noun-gender`,
choice and sort), practises the gender of every singular noun of the proefwerk with the article it is learnt with. It is proefwerk-wide
(`scope: "proefwerk"`): its nouns keep their own topics, and some topics have fewer than 4 of them, so the
per-topic minimum does not apply to it; a topic selection shows it only for topics with at least 4 of its nouns. Their pools are large (the agreement family alone
has four subjects per être verb), so a separate exercise keeps them from crowding out the hand-written questions of
the theory quiz.

## 4b. Actes de parole (speaking expressions)

Phrase frames from the actes de parole (e.g. *Je recommande ce film parce que…*) are stored in
`phrases.json` with their Dutch meaning, the situation they belong to, and **slots** that can be filled with
in-scope words. They are practised at four levels:

1. **Herkennen**: match Dutch ↔ French (`match`, `choice`), and pick the answer to a French question from the
   frames (`choice`, prompt *Wat antwoord je?* with the question's Dutch meaning and situation).
2. **Bouwen**: build a sentence from tiles. Slots are filled with studied words, e.g.
   *Je ne recommande pas ce film parce qu'il est prévisible.* (`tiles`, see [Tiles](#tiles))
3. **Chat met de avatar**: Coco asks a question from the frames (*Tu préfères voyager à vélo ou en avion ?*), and
   the student picks or builds a fitting answer. Question ↔ answer pairing is the skill (`chat`: choice or tiles
   inside a chat, see [Chat](#chat)).
4. **Typen**: type the French phrase from a Dutch prompt, with full feedback including agreement
   (*acteur préféré* / *actrice préférée*) (`type`).

The `phrases` generator builds all four levels: one item per phrase (Dutch to French as `choice`, `match`, `tiles`
for a sentence of four words or more, or `type`) and one per question with answers (`choice`, or a chat step when the
exercise lists `chat`), with the slots filled from vocab each time; see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#phrases).
Proefwerk 1 lists `chat` in every *spreken* exercise whose topic has questions with answers (all but *Een film
aanraden of afraden*).

## 5. Menu & free choice

- The proefwerk home (`src/ui/ProefwerkHome.svelte`) shows, top to bottom:
  - a full-width bar with the progress over all topics, the student's total XP (`totalXp`, over all
    proefwerken) and a pill with a ring for today's XP goal and 🔥 with the daily streak (see
    [PROGRESS.md](PROGRESS.md#daily-goal-and-streak)); tapping the bar selects all topics;
  - the section *Doelen*: a grid of small squares, one per topic with exercise items, each with the topic's `icon`
    inside a progress ring over the items of that topic in the exercises its selection shows (see below). The label
    is the square's name and tooltip; the selected topic is named once under the grid, and tapping it again selects
    all topics;
  - the section "Achievements" (the one English word in the UI, chosen as a known motivator): a grid of squares with
    the badges (`src/ui/BadgeGrid.svelte`, see
    [PROGRESS.md](PROGRESS.md#badges)): reached ones in colour, locked ones dimmed with a 🔒. A counting badge shows
    its level as five dots, filled up to the level reached, with its border in the level's colour (brons to diamant),
    and under them the progress toward the next level (*37/50*, *max* at diamant). Each square is named with its level
    and progress for screen readers (*Juist op rij: zilver, 37 van 50 voor goud*). Tapping a badge shows its name,
    description, the level reached and the day, and what the next level needs under that grid; badges filter nothing;
  - the exercise types as tiles, under the switch *Alleen typen* ("Enkel typen, geen meerkeuze", the global
    setting `onlyTyping`). Above the tiles, the full-width button *🎲 Mix: een beetje van alles* ("10 vragen uit
    verschillende oefeningen") starts a mix round for students who don't want to choose
    (`#/p/<schoolyear>/<id>/mix?onderwerp=<topicId>`, see [SESSION.md](SESSION.md#mix-round)): 10 items over the
    exercises the tiles show, due items first, spread over the exercises. It follows the topic selection like the
    tiles (no `?onderwerp=` when all topics are selected) and is hidden when no tile is shown;
  - the section "Mijn fouten" (`src/ui/MistakeList.svelte`), only while there is something in it: at most 5 rules the
    student missed recently and has not got back on track, ranked by `rankMistakes` (see
    [PROGRESS.md](PROGRESS.md#mijn-fouten)). A row shows the rule card's title as a button that opens the card under
    it (RuleCard, as in the feedback), the number of mistakes (*3× fout*, not by colour alone) and the link
    *Oefen dit*, offered when at least one item practises the rule. *Oefen dit* starts a rule round
    (`#/p/<schoolyear>/<id>/regel/<ruleId>`): up to 10 items from every exercise whose seeds carry the rule, about 60%
    of that rule and 40% contrast items with another answer, mixed, also when fewer than 4 exist (see [SESSION.md](SESSION.md#rule-round)). It does not follow the topic
    selection.
- The student picks **any** type, optionally filtered by topic: selecting a topic shows only the tiles with at
  least 4 items of that topic and starts their rounds on that topic. There is no fixed path or locked levels.
- Bars, rings and tiles show progress as a percentage, where every Leitner box counts (box 1 is 0%, box 5 is 100%,
  see [PROGRESS.md](PROGRESS.md#progress-and-mastery)), so every correct answer is visible. The round header also
  shows the total XP.
- A tile shows the exercise's **discovery bonus** (*Ontdekbonus*) as a small badge in its top right corner: *×2* for
  an exercise never finished, *×1,5* for the least recently played third of the played ones when not played for 3
  days or more (`discoveryMultipliers`, see [SESSION.md](SESSION.md#xp-and-bonuses) and PLAN.md §7). The badge
  names the bonus for screen readers (*Ontdekbonus: dubbele XP*).

## 6. Rounds

A round is `itemsPerRound` items of the chosen type (default 10, from 4 to 20), picked by spaced repetition. An
item that can be typed as well as recognised is typed by chance, more often the higher its Leitner box: 20% in box
1, 40% in box 2, 70% in box 3, 85% in box 4 and always in box 5. While the student's recent first typed answers in
the exercise go badly (below 60% correct), typing is halved, and below 40% only items from box 4 on are still typed;
this adapts within the round as well. An item that can also be built from tiles is built in a share of the steps
it is not typed in, growing with its box (40% in box 1 to all of them from box 4), so tiles are the step between
choosing and typing, and the typing a struggling student loses goes to tiles first. From box 3 on, 15% of the typed steps of an item that
fits `listen` are listen steps, while a French voice is available and the sound is on. With *Alleen typen* every item
that can be typed is typed, there are no tiles and there is no match or sort step. Items that fit only one
interaction keep it. When the exercise lists `sort`, 4 to 6 choice items
with a card in the same groups are joined into one sort step; otherwise, when it lists `match`, four choice items
with a pair are joined into one match step. Either is checked as a whole once every card is placed. A first answer that counts as a
mistake comes back 3 steps later in the round; a wrong pair or card comes back as the item's choice step. The details are
in [SESSION.md](SESSION.md#building-a-round).

```mermaid
flowchart LR
  N[new item: box 1] -->|"typed 20%, else tiles or choice"| A[answer]
  A -->|correct: up one box| U["higher box: typed more often (box 5: always)"]
  A -->|mistake: back to box 1| N
  U --> A
  H[typed answers going badly] -.->|less typing| A
```
