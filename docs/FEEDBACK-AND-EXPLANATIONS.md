# Feedback & explanations on mistakes

**Principle:** a mistake is a learning moment. Every wrong answer, whether typed, multiple choice
or drag and drop, shows **what** went wrong, **why**, and **the rule** behind it, in Dutch,
in the app's own wording.

## 1. How it works: answers come with their reasoning

The engine never stores just "the answer". When it generates an item, it produces the correct
answer **together with the chain of rule steps** that led to it (a *derivation*).
The explanation therefore always matches the answer, including exceptions.

Example: *J'habite … Belgique.*

```
step 1  "Belgique" is een land (geen stad)           → rule: prep-country-vs-city
step 2  "Belgique" eindigt op -e                      → rule: country-gender-e
step 3  geen uitzondering (Mexique, Cambodge, …)      → rule: country-gender-exceptions
step 4  ⇒ vrouwelijk land                             
step 5  vrouwelijk land ⇒ "en"                        → rule: prep-en-feminine
answer  en
```

## 2. Diagnosis: which step did the student get wrong?

The checker compares the student's answer with the alternatives each step *could* have produced.
That shows which step went wrong, so the feedback points at the actual misconception.
How answers are compared and classified is in [CHECKER.md](CHECKER.md).

The table shows what the checker and the feedback model (`src/core/feedback/feedback.ts`) do with typical mistakes.
❌ is the verdict *fout* (0 XP), ⚠️ is *bijna* (half XP, retype).

The feedback text states, per broken rule, **the rule applied to this item**: one short Dutch sentence built from the
step of that rule in the derivation of the correct answer (its input, output and facts), so the student reads why
the answer is what it is here, not only the general rule (`appliedExplanation` in `src/core/feedback/applied.ts`).
It replaces the card's summary, which stays one tap away behind *Meer uitleg*. Every engine rule a checker can
diagnose (`DIAGNOSABLE_RULE_IDS`: the flippable rules of every engine, `person-form`, `article-required` and
`plural-des-les`) has a sentence; a test fails when a new one has none. The rules without a step of their own are
built from the step that carries what they need: `person-form` from the subject, the two article rules from the
article step. The article sentences also quote the Dutch when the prompt shows it without an article
(`Item.nlBare`: *België*, *handschoenen*). A rule without a step in the derivation (a content rule such as *tijdsaanduidingen-pc*, a
theory question that keeps only part of the derivation) gets the card's summary instead. A French word keeps its own
case at the start of a sentence (*habite begint met een stomme h, dus j'habite.*), and every French word is
marked to show in italics ([section 3a](#3a-french-words-in-dutch-text)). For `person-form` the
person whose form the student wrote comes first (*Jij schreef de vorm van tu.*).

| Student wrote | Diagnosis (rule id) | Feedback (NL) |
|---|---|---|
| `J'habite au Belgique` | treated the country as masculine (`country-gender-e`) | ❌ *Belgique eindigt op -e, dus het is vrouwelijk: en Belgique.* |
| `Je vais en Royaume-Uni` | treated the country as feminine (`country-gender-e`) | ❌ *Royaume-Uni eindigt niet op -e, dus het is mannelijk: au Royaume-Uni.* |
| `Je vais en Mexique` | applied the -e rule but missed the exception (`country-gender-exceptions`) | ❌ *Mexique eindigt op -e, maar is een uitzondering: le Mexique, dus au Mexique.* |
| `Je vais à Portugal` | treated the country as a city (`prep-country-vs-city`) | ❌ *Portugal is een land en geen stad, dus niet à maar au Portugal.* |
| `Il vient de Brésil` | forgot the contraction *de + le* (`prep-du-masculine`) | ❌ *Brésil is mannelijk: de + le wordt du, dus du Brésil.* |
| `Elle s'est levé` | missing agreement (`pc-agreement-etre`) | ❌ *Met être past het deelwoord zich aan bij het onderwerp: elle is vrouwelijk enkelvoud, dus levée.* |
| `Je me ai levé` | wrong auxiliary and elision (`pc-auxiliary-pronominal` + `elision-reflexive`) | ❌ *se lever is wederkerend en gebruikt dus être in de passé composé.* |
| `Je me amuse` | missing elision (`elision-reflexive`) | ❌ *amuse begint met een klinker, dus m'amuse.* |
| `Je m'amuses` | the verb form of another person (`person-form`) | ❌ *Jij schreef de vorm van tu. Bij je hoort amuse.* |
| `Je me leve` | stem change forgotten, accent only (`accent` with `stem-acheter`) | ⚠️ *se lever is van het type acheter: bij je wordt de e een è, dus lève.* |
| `Elle ne se pas est maquillée` | *pas* before the auxiliary (`negation-before-auxiliary`) | ❌ *pas komt na est, niet ervoor: est pas.* |
| `Je vais lever` (futur proche of *se lever*) | reflexive pronoun missing (`reflexive-pronoun`) | ❌ *Een wederkerend werkwoord krijgt een voornaamwoord dat bij het onderwerp past: bij je hoort me.* |
| `Belgique` for *België* (typed) | article missing, the word itself right (`article-required`, `Item.withoutArticle`) | ⚠️ *Op het proefwerk telt dit als fout. Vergeet het lidwoord niet!* and *Belgique krijgt in het Frans een lidwoord, ook al zegt het Nederlands gewoon België: la Belgique.* (`article` outcome, also when the answer is close enough to count as a typo). |
| `écharpe` for *een sjaal* (typed) | article missing where the Dutch shows one (`article-required`) | ⚠️ the note above and *Ook in het Frans hoort er een lidwoord bij: une écharpe.* |
| `les gants` for *handschoenen* | definite plural where Dutch has no article (`plural-des-les`) | ❌ *Het Nederlands zegt gewoon handschoenen, zonder lidwoord, en dan wordt het in het Frans des gants. les gants betekent de handschoenen.* |
| `des prévisions` for *de weersvoorspellingen* | indefinite plural where Dutch has *de* (`plural-des-les`) | ❌ *Het Nederlands zet er een lidwoord voor, en dan wordt het in het Frans les prévisions. des prévisions gebruik je als het Nederlands geen lidwoord heeft.* |
| `Au Portgual` for *au Portugal* | typo (per word) | ⚠️ *Op het proefwerk telt dit als fout. Let goed op de spelling!* |
| `écharpe` → picked *un bonnet* (MC) | vocab confusion (a distractor without a rule) | ❌ *un bonnet = een muts.* |

A typo is judged per word: each word that differs may be off by 0 letters up to 4 characters, 1 up to 12, and 2
above, so a short word that carries grammar (*au*, *du*, *il*) is never a typo
(see [CHECKER.md](CHECKER.md#order-of-the-checks)).

An explanation never stands alone: every answer also offers **"Zo kom je eraan"**, the derivation steps of the
correct answer whose rule has a card, so a mistake without a specific diagnosis still shows how the answer is
built. A step of a place or noun shows the engine's codes in Dutch (*land*, *stad*, *mannelijk*, *vrouwelijk*,
*enkelvoud*, *meervoud*).

## 2b. Accent errors

An answer that is correct except for accents gets **"Bijna goed!"** with the accent highlighted
(e.g. *l**è**ve*). It earns **half XP**, the student **retypes it correctly** to continue, and it counts as a mistake
for spaced repetition. Message: *"Op het proefwerk telt dit als fout. Let goed op de accenten!"*
Where an accent rule exists (e.g. *se lever* → type *acheter*: e → è), the rule is explained as well.

A wrong capital is treated the same way (*un belge* for *un Belge*, *le Français* for *le français*): it is an
`accent` outcome with the letter highlighted. The first letter of the answer is free: a sentence start or a phone's
auto-capitalisation is never an error.

The note names what differs. The checker marks each difference as `accent`, `case` or `both`. Only capitals:
*"Op het proefwerk telt dit als fout. Let op de hoofdletter!"* Only accents: the accent message above. Both kinds
(or a letter wrong in both): *"Op het proefwerk telt dit als fout. Let goed op de accenten en de hoofdletters!"*
(`accentNote` in `src/core/feedback/feedback.ts`).

## 2c. Missing article

A noun typed without its article, with the word itself right, is "Bijna goed!" like an accent error: half XP,
retype, a mistake for spaced repetition. It breaks `article-required` (card *Frans houdt van lidwoorden*): the
explanation says that French needs the article here, quoting the Dutch when it has none (*België*), and the card is
behind *Meer uitleg*. "The word is right" means the bare answer equals the
word exactly or up to accents and capitals; a misspelled bare word stays a typo or wrong. Message: *"Op het
proefwerk telt dit als fout. Vergeet het lidwoord niet!"*, extended with *en let goed op de accenten* or *en let op
de hoofdletter* (or both) when the bare word has such errors (`articleNote` in `src/core/feedback/feedback.ts`).

## 3. What the feedback screen shows

1. **A verdict** with an encouraging phrase that varies (*Goed zo!*, *Bijna goed!*, *Geen probleem, hiervan leer
   je!*), never mocking (`src/ui/feedback/messages.ts`), the **+N XP** and the button *Verder*. For a right answer
   (*goed*) this is all: no comparison, no explanation, no steps, no cards.
2. For *bijna* and *fout*, everything below. Which parts show is decided by `feedbackSections`
   (`src/ui/feedback/sections.ts`) from the verdict, the interaction and the kind of prompt.
3. **Your answer vs. the correct answer**, with the differing part highlighted: the characters with a wrong accent
   or capital, otherwise the words the two texts do not share. An answer that is already visible is not repeated:
   - Choice and true/false: the options show the chosen and the correct one, so there is no comparison.
   - Typed answers: both lines, because the marks show where the mistake is.
   - Gap prompts: the sentence shows the student's answer struck through next to the correct one, both with their
     marks (see [SESSION.md](SESSION.md), Answer), so there is no comparison.
4. For *bijna*, the **note** that the test counts it as wrong.
5. **The explanation** of the specific mistake: the rule applied to this item (table above).
6. **"Zo kom je eraan"**, collapsed: the derivation steps of the correct answer. It is a `<details>` disclosure with
   an arrow (▸ closed, turned down when open, without animation under `prefers-reduced-motion`) in the link colour,
   so it reads as something to open, not as an empty heading; Enter or Space opens it.
7. A **"Meer uitleg"** button that opens the **rule cards** inline, below the button: a short theory summary in our
   own words with examples and exceptions, of the broken (diagnosed) rules only. Without a diagnosed rule (an
   accent or case error without an accent rule, a typo, a plain wrong answer) there are no cards and no button.
8. For an accent error, a missing article or a typo, a field to **retype** the correct answer; otherwise the button *Verder*.

The fields behind each part are in [SESSION.md](SESSION.md#feedback-model).

## 3a. French words in Dutch text

French words inside a Dutch text are shown in italics, so the student sees at once which words are French, also
those spelt like a Dutch word (*en*, *de*, *le*) and French endings and letters (*-e*, *+es*, een stomme *h*): in the
applied explanation (*Royaume-Uni* and *au Royaume-Uni* in the sentence above, *tu*, *je* and *amuse* in *Jij
schreef de vorm van tu. Bij je hoort amuse.*), the gloss of a chosen option, an item's `why`, the titles of the
"Zo kom je eraan" steps, the rule cards (title, summary, the Dutch notes of the examples), the tips, the prompt of
a theory or reading question, the sort group labels (*un* (mannelijk), *être*) and the sort explanation, the rule
titles of the round summary, *Mijn fouten* and the rule round. A French prompt or answer is French as a whole and is not marked.

All these texts are plain strings with the French parts between asterisks (`Bij *je* hoort *amuse*.`), one
representation for content and generated text (`src/core/content/mixed-text.ts`):

- content authors write the markup in the Dutch fields ([CONTENT-PIPELINE.md](CONTENT-PIPELINE.md#dutch-text-with-french-words)),
  and the validator rejects unbalanced markup;
- code that builds a sentence wraps every French word, form, phrase, ending or letter it inserts with `fr()`, which refuses an
  empty value, a value with surrounding spaces or one containing `*`: the applied explanation, the person-form
  sentence and the gloss (`src/core/feedback/`), the questions, explanations and tips of `theory-auto`, and the
  meaning of a reply (`phrases`). Tests check that no French word of the derivation, no French ending or letter and no French
  function word that is no Dutch word is left unmarked in an applied sentence (every place, noun and conjugation of
  proefwerk 1), in a `theory-auto` question or in the content;
- `textParts` splits a text into its Dutch and French parts and throws on broken markup; `plainText` drops the
  markup. The tips compare words with the markup ignored and split a summary into sentences only outside a French
  part.

The UI renders every such text through one component, `src/ui/MixedText.svelte`, which shows a French part as
`<i lang="fr">` (italic, and read out with French pronunciation by a screen reader), never as HTML from a string.

## 3b. Tips

Before answering, a student can buy two tips with XP (costs and XP in [SESSION.md](SESSION.md#tips)). The first
is the explanation of the rules behind the question, worded neutrally so it does not solve it; the second gives
part of the answer.

**First tip** (`hintExplanation(item, rules)` in `src/core/feedback/hint.ts`): the item's own `tip` when it has one,
and otherwise the rule card of every rule the item practises, in the order of `item.rules`, with its title, the sentences of its summary and at most
`MAX_HINT_EXAMPLES` (2) examples, leaving out whatever gives the answer away. What gives it away:

- the words of the accepted answers (without the answer prefix) and of the other options (fixed options other than
  *waar* / *niet waar*, distractors), except French function words (articles, pronouns, prepositions, *ne*, *pas*,
  *plus*, *jamais*), compared without accents and case;
- the word asked about: the infinitive of a conjugation (and its forms, by the stem without its last two letters
  when the infinitive has 5 letters or more, so *lève* for *lever*), the words of a gap sentence (the place), the
  French word of a French to Dutch question;
- the whole answer as a word sequence, such as *en* or *à + le*; in the card's Dutch text *en* and *de* count only
  in a French part, as the Dutch words are spelt the same.

A card is left out when a derivation step of its rule yields the whole answer, or works on the same part of the
answer as such a step (the preposition: *en voor een vrouwelijk land*, and with an elided *d'* also *de uit een
vrouwelijk land*), or when its title contains a giving-away word or the answer. Of the other cards, a summary
sentence is dropped when it contains a giving-away word or the answer (the answers *en* and *de* are also Dutch
words, so in a Dutch title or summary they do not count), and an example when it contains either; a card without a sentence
left is left out. So for *Je vais … Allemagne.* the tip explains country versus city, the -e rule and its
exceptions, but not which preposition a feminine country takes.

An item with its own `tip` shows only that sentence, never a card:

- a reading question says where to look in the text (*Kijk bij Prix in elke advertentie.*, see
  [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#textsjson));
- a theory question asks about its own rule card, so the card would all but answer it (*Na en zet je nog het
  lidwoord: en la France.* would get the card *en voor een vrouwelijk land*, whose summary says the article drops).
  Every hand-written question in `rules.json` therefore has a `tip` that points the way without the answer (*Wat
  gebeurt er met het lidwoord van een vrouwelijk land als je erheen gaat?*, see
  [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#rulesjson)). The validator requires it and reports a tip that names the
  answer of a choice or typed question (for a choice, unless it names every other option too, as *avoir of
  être?*); whether a tip gives a true/false answer away is up to the author. A `theory-auto` item gets the tip of
  its family (`THEORY_AUTO_TIPS` in `src/core/generators/theory-auto.ts`), which names neither the answer nor an
  option: *Kijk naar de eerste letter van het woord direct na het gat: een klinker, een stomme h of een
  medeklinker?* for the elision families.

Without a tip and without any card, the first tip says how
long the answer is: *Het antwoord is één woord van 9 letters.*, *Het antwoord bestaat uit 2 woorden, van 2 en 6
letters.* or, for a number, *Het antwoord is een getal van 3 cijfers.* A true/false question, where counting would
solve it, gets *Lees de zin nog eens rustig, woord voor woord: klopt alles?* instead.

**Second tip:** for a typed answer the start of each word (*Zo begint het antwoord:* `j_ m_ lè__`); for a choice
half of the wrong options struck out. True/false has no second tip.

## 4. Rule cards (content)

Rule cards live in the content data (`rules.json`), one per grammar rule, so new proefwerken
can add their own:

```json
{
  "id": "country-gender-e",
  "title": "Is een land mannelijk of vrouwelijk?",
  "summary": "Eindigt de naam van een land op -e, dan is het land vrouwelijk (la). Eindigt het op een andere letter, dan is het mannelijk (le).",
  "examples": [
    { "fr": "la Norvège", "nl": "eindigt op -e: vrouwelijk" },
    { "fr": "le Danemark", "nl": "eindigt niet op -e: mannelijk" }
  ],
  "exceptions": ["le Bengale", "le Cambodge", "le Mexique", "le Mozambique", "le Zimbabwe"],
  "related": ["country-gender-exceptions", "prep-en-feminine", "prep-au-masculine"]
}
```

## 5. Learning from mistakes over time

- Every mistake is logged **per rule** (not just per word), with its own Leitner box and `wrong` count (see
  [PROGRESS.md](PROGRESS.md#spaced-repetition)).
- The round summary lists the rules broken in that round under *Hier kun je nog op oefenen*.
- The session builder brings back items that exercise weak rules sooner (spaced repetition per rule
  *and* per item, see [PROGRESS.md](PROGRESS.md)).
- The *Mijn fouten* screen lists the rules you get wrong most often, each with its rule card and an *Oefen dit*
  button that starts a rule round (see [PROGRESS.md](PROGRESS.md#mijn-fouten) and
  [SESSION.md](SESSION.md#rule-round)).

## 6. Testing

Every diagnosis in the table above is a unit test (`input → expected diagnosis id`, in
`tests/checker-conjugation.test.ts`, `tests/checker-preposition.test.ts` and the generator tests), what the
feedback model makes of an outcome is tested in `tests/feedback.test.ts`, and the applied sentence of every
diagnosable rule, one example per sentence template on the real content of proefwerk 1, in
`tests/feedback-applied.test.ts`; a sweep there over every place, noun and conjugation of that content checks that
every diagnosable rule in a derivation gets a sentence.
