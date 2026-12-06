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
The feedback text is the **summary of the rule card** of each broken rule, in the card's own wording, plus facts
about the mistake; the texts below paraphrase the cards of proefwerk 1. ❌ is the verdict *fout* (0 XP), ⚠️ is
*bijna* (half XP, retype).

| Student wrote | Diagnosis (rule id) | Feedback (NL) |
|---|---|---|
| `J'habite au Belgique` | treated the country as masculine (`country-gender-e`) | ❌ **au** → ✅ **en**. *Belgique* eindigt op **-e**, dus het is een **vrouwelijk** land. |
| `Je vais en Mexique` | applied the -e rule but missed the exception (`country-gender-exceptions`) | ❌ **en** → ✅ **au**. *Mexique* eindigt op -e, maar is een **uitzondering**: *le* Mexique is mannelijk. |
| `Je vais à Portugal` | treated the country as a city (`prep-country-vs-city`) | ❌ **à** → ✅ **au**. *À* gebruik je voor steden en dorpen; landen krijgen een lidwoord. |
| `Il vient de Brésil` | forgot the contraction *de + le* (`prep-du-masculine`) | ❌ **de** → ✅ **du**. *Le* Brésil is mannelijk: *de + le* = **du**. |
| `Elle s'est levé` | missing agreement (`pc-agreement-etre`) | ❌ Bij de passé composé met **être** pas je het voltooid deelwoord aan bij het onderwerp. *Elle* is vrouwelijk → levé**e**. |
| `Je me ai levé` | wrong auxiliary and elision (`pc-auxiliary-pronominal` + `elision-reflexive`) | ❌ Wederkerende werkwoorden krijgen altijd **être** in de passé composé → *je me suis levé(e)*. |
| `Je me amuse` | missing elision (`elision-reflexive`) | ❌ Voor een klinker of stomme h wordt *me* → **m'**: *je **m'**amuse*. |
| `Je m'amuses` | the verb form of another person (`person-form`) | ❌ Het werkwoord past zich aan bij het onderwerp. *Dit is de vorm van tu.* |
| `Je me leve` | stem change forgotten, accent only (`accent` with `stem-acheter`) | ⚠️ *Se lever* is van het type *acheter*: e → **è** in je/tu/il/ils → *je me l**è**ve*. |
| `Elle ne se pas est maquillée` | *pas* before the auxiliary (`negation-before-auxiliary`) | ❌ *Pas* staat **na** het hulpwerkwoord: *elle **ne** s'est **pas** maquillée*. |
| `Je vais lever` (futur proche of *se lever*) | reflexive pronoun missing (`reflexive-pronoun`) | ❌ Het wederkerend voornaamwoord blijft bij het werkwoord: *je vais **me** lever*. |
| `écharpe` for *une écharpe* (typed) | article missing, the word itself right (`Item.withoutArticle`) | ⚠️ *Op het proefwerk telt dit als fout. Vergeet het lidwoord niet!* (`article` outcome, also when the answer is close enough to count as a typo). |
| `Au Portgual` for *au Portugal* | typo (per word) | ⚠️ *Op het proefwerk telt dit als fout. Let goed op de spelling!* |
| `écharpe` → picked *un bonnet* (MC) | vocab confusion (a distractor without a rule) | ❌ *un bonnet = een muts.* |

A typo is judged per word: each word that differs may be off by 0 letters up to 4 characters, 1 up to 12, and 2
above, so a short word that carries grammar (*au*, *du*, *il*) is never a typo
(see [CHECKER.md](CHECKER.md#order-of-the-checks)).

An explanation never stands alone: every answer also offers **"Zo kom je eraan"**, the derivation steps of the
correct answer whose rule has a card, so a mistake without a specific diagnosis still shows how the answer is
built.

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
retype, a mistake for spaced repetition, no rule diagnosed. "The word is right" means the bare answer equals the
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
5. **The explanation** of the specific mistake (table above).
6. **"Zo kom je eraan"**, collapsed: the derivation steps of the correct answer.
7. A **"Meer uitleg"** button that opens the **rule cards** inline, below the button: a short theory summary in our
   own words with examples and exceptions, of the broken (diagnosed) rules only. Without a diagnosed rule (an
   accent or case error, a typo, an article outcome, a plain wrong answer) there are no cards and no button.
8. For an accent error, a missing article or a typo, a field to **retype** the correct answer; otherwise the button *Verder*.

The fields behind each part are in [SESSION.md](SESSION.md#feedback-model).

TODO: a **contrast example** showing the other case, e.g. *en Belgique* (f) ↔ *au Portugal* (m) ↔ *aux Pays-Bas*
(mv), and an *Opnieuw proberen* button that generates a similar new item.

## 3b. Tips

Before answering, a student can buy two tips with XP (costs and XP in [SESSION.md](SESSION.md#tips)). The first
is the explanation of the rules behind the question, worded neutrally so it does not solve it; the second gives
part of the answer.

**First tip** (`hintExplanation(item, rules)` in `src/core/feedback/hint.ts`): the rule card of every rule the item
practises, in the order of `item.rules`, with its title, the sentences of its summary and at most
`MAX_HINT_EXAMPLES` (2) examples, leaving out whatever gives the answer away. What gives it away:

- the words of the accepted answers (without the answer prefix) and of the other options (fixed options other than
  *waar* / *niet waar*, distractors), except French function words (articles, pronouns, prepositions, *ne*, *pas*,
  *plus*, *jamais*), compared without accents and case;
- the word asked about: the infinitive of a conjugation (and its forms, by the stem without its last two letters
  when the infinitive has 5 letters or more, so *lève* for *lever*), the words of a gap sentence (the place), the
  French word of a French to Dutch question;
- the whole answer as a word sequence, such as *en* or *à + le*.

A card is left out when a derivation step of its rule yields the whole answer, or works on the same part of the
answer as such a step (the preposition: *en voor een vrouwelijk land*, and with an elided *d'* also *de uit een
vrouwelijk land*), or when its title contains a giving-away word or the answer. Of the other cards, a summary
sentence is dropped when it contains a giving-away word or the answer (the answers *en* and *de* are also Dutch
words, so in a Dutch title or summary they do not count), and an example when it contains either; a card without a sentence
left is left out. So for *Je vais … Allemagne.* the tip explains country versus city, the -e rule and its
exceptions, but not which preposition a feminine country takes.

Without any card the tip is the item's own `tip` when it has one: a reading question says where to look in the text
(*Kijk bij Prix in elke advertentie.*, see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#textsjson)). Otherwise it says how
long the answer is: *Het antwoord is één woord van 9 letters.*, *Het antwoord bestaat uit 2 woorden, van 2 en 6
letters.* or, for a number, *Het antwoord is een getal van 3 cijfers.* A true/false question, where counting would
solve it, gets *Lees de zin nog eens rustig, woord voor woord: klopt alles?* instead.

TODO: a theory question asks about the rule card itself, so the filtered card can still all but answer a true/false
question about it (*Na en zet je nog het lidwoord: en la France.* gets the card *en voor een vrouwelijk land*, whose
summary says the article drops); a per-question neutral hint in the content would fix that.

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

TODO: a **"Spiekbriefje"** (cheat sheet) section per proefwerk where rule cards can be browsed outside of
exercises, as a study aid.

## 5. Learning from mistakes over time

- Every mistake is logged **per rule** (not just per word), with its own Leitner box and `wrong` count (see
  [PROGRESS.md](PROGRESS.md#spaced-repetition)).
- The round summary lists the rules broken in that round under *Hier kun je nog op oefenen*.
- The session builder brings back items that exercise weak rules sooner (spaced repetition per rule
  *and* per item, see [PROGRESS.md](PROGRESS.md)).
- TODO: a **"Mijn fouten"** screen that lists the rules you get wrong most often ("3× verkeerd: vrouwelijk land →
  en"), each with its rule card and a "Oefen dit" button that starts a short session targeting only that rule
  (milestone 5).
- TODO: badge *"Foutenjager"* for turning a weak rule into a mastered one (milestone 5).

## 6. Testing

Every diagnosis in the table above is a unit test (`input → expected diagnosis id`, in
`tests/checker-conjugation.test.ts`, `tests/checker-preposition.test.ts` and the generator tests), and what the
feedback model makes of an outcome is tested in `tests/feedback.test.ts`, so explanations stay correct as rules are
added.
