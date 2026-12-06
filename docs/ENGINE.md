# Engines

`src/core/engine/` holds three engines that return every answer **with its derivation**: the ordered rule steps that
produced it. The feedback screen explains a mistake from these steps, and the answer checker builds plausible
wrong answers by reversing one step at a time (see [FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md)).

- [Conjugation engine](#conjugation-engine): verb forms in four tenses.
- [Preposition engine](#preposition-engine): *à / en / au / aux* and *de / d' / du / des* before countries and
  cities.
- [Article engine](#article-engine): *le / la / l' / les* and *un / une / des* before nouns, *le / la / l' / les*
  before countries.

All are plain TypeScript that runs in the browser and in Node 24 with type stripping. They hardcode no word: verb
forms come from `verbs.json`, the gender and number of nouns and countries from `vocab.json`
(see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md)). Invalid input throws an `Error` with a clear message; the engines
never guess. All exports come from `src/core/engine/index.ts`.

All engines share the result pattern: `text`, `parts` (each `{ role, text }`), `steps` (`DerivationStep`, see
[Derivation steps](#derivation-steps)), `alternatives`, `flipped`, and an echo of the request. Each has a variants
function that returns `{ rule, <result> }` per flippable rule, so the answer checker turns any of them into
`{ expected: text, alternatives, candidates: [{ text, rules: [rule] }] }` with the same adapter pattern
(see [CHECKER.md](CHECKER.md)).

## Rule ids

Rule ids are one global namespace shared by all engines: an id names a grammar rule, whichever engine applies it.
Rule cards in `rules.json` use the same ids, and mistakes are counted per rule id, so ids stay stable once
published. `ENGINE_RULE_IDS` lists every id of every engine once (type `EngineRuleId`), which content validation
checks every rule card id against (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#rulesjson)). Each engine also exports its own list:
`CONJUGATION_RULE_IDS`, `PREPOSITION_RULE_IDS` and `ARTICLE_RULE_IDS`. An id used by two engines is in both lists:
`elision-de` (conjugation and preposition), `country-gender-e`, `country-gender-exceptions` and `country-plural`
(preposition and article).

## Conjugation engine

The conjugation engine conjugates the verbs of a proefwerk. Forms of irregular verbs, participles and auxiliaries
come from `verbs.json` (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#verbsjson)).

### Scope

| | |
|---|---|
| Tenses | `present`, `futur-proche` (aller + infinitive), `passe-recent` (venir de + infinitive), `passe-compose` (avoir/être + participle) |
| Subjects | je, tu, il, elle, on, nous, vous, ils, elles |
| Verbs | regular -er, -ir (finir type), -re (vendre type, infinitives in -dre except -indre, -oudre and the prendre family), irregular from data |
| Stem changes (-er, présent, je/tu/il/ils) | `acheter` e → è, `repeter` é → è, `payer` y → i, `appeler` l/t doubles |
| Spelling | -ger: nous mangeons; -cer: nous commençons |
| Pronominal verbs | reflexive pronoun per person; elision me/te/se → m'/t'/s'; être in the passé composé |
| Elision | je → j', ne → n', me/te/se → m'/t'/s', de → d' before a vowel or mute h; `aspiratedH` blocks it |
| Negation | ne ... pas / jamais / plus |

### API

```ts
import { conjugate, ruleVariants, CONJUGATION_RULES } from '../core/engine/index.ts'

const result = conjugate(content.verbs, {
  verb: seLever,                       // a Verb from verbs.json
  tense: 'passe-compose',
  subject: { pronoun: 'elle' },
  negation: 'pas',                     // optional: 'pas' | 'jamais' | 'plus'
})
result.text   // "elle ne s'est pas levée"
```

#### `conjugate(verbs, request): Conjugation`

`verbs` is the proefwerk's verb list. It must hold the helper verbs the tense needs, by their fixed ids:
`aller` (futur proche), `venir` (passé récent), `avoir` and `etre` (passé composé). Each must have its `present`
forms and the expected infinitive.

`request`:

| Field | Meaning |
|---|---|
| `verb` | The verb. The tense must be in its `tenses`. |
| `tense` | One of the four tenses. |
| `subject` | `{ pronoun, gender?, number? }`, see [Agreement](#agreement). |
| `negation` | Optional `pas`, `jamais` or `plus`. |
| `flip` | Optional list of rule ids whose decision is reversed, see [Flipping rules](#flipping-rules). |

Result (`Conjugation`):

| Field | Meaning |
|---|---|
| `text` | The answer in lower case, without final punctuation: `je ne me suis pas levée`. |
| `parts` | The words in order, each `{ role, text }`. An elided word ends in `'` and joins the next word without a space. |
| `steps` | The derivation, see [Derivation steps](#derivation-steps). |
| `agreementException` | `true` for a pronominal verb with a `directObject` in the passé composé, see [below](#agreement-exception). |
| `alternatives` | Other spellings that are also correct French. Today only the -ayer verbs: `je paie` has `je paye`. The checker accepts these. |
| `flipped` | The rule ids flipped on request; empty for the correct answer. |
| `verbId`, `tense`, `subject`, `negation` | Echo of the request (`negation` is `null` when absent). |

Part roles, by tense:

| Tense | Order of the parts |
|---|---|
| présent | `subject` `ne` `reflexive` `verb` `negation` `directObject` |
| futur proche | `subject` `ne` `helper` `negation` `reflexive` `infinitive` `directObject` |
| passé récent | `subject` `ne` `helper` `negation` `de` `reflexive` `infinitive` `directObject` |
| passé composé | `subject` `ne` `reflexive` `auxiliary` `negation` `participle` `directObject` |

Parts that do not apply are left out. `joinParts(parts)` joins parts into text the same way `text` is built.

#### `ruleVariants(verbs, request): RuleVariant[]`

For each flippable rule in the derivation of the correct answer, the answer with only that rule reversed:
`{ rule, conjugation }`. Variants equal to the correct answer or to one of its `alternatives` are left out (for
example "no agreement" for *il*, where the ending is empty anyway). The request must not contain `flip`.

The checker compares the student's answer with these variants: a match names the rule the student got wrong.
For combined mistakes it calls `conjugate` with several rules in `flip`.

`ruleVariants` builds the auxiliary variant from the other helper verb, so a proefwerk that uses the passé composé
needs both `avoir` and `etre` in `verbs.json` for it; otherwise it throws.

### Derivation steps

Each step (`DerivationStep`, shared by all engines; `DerivationStep<ConjugationRuleId>` in a conjugation,
`DerivationStep<PrepositionRuleId>` in a preposition result, `DerivationStep<ArticleRuleId>` in an article result):

| Field | Meaning |
|---|---|
| `rule` | Rule id, see [Rule ids](#rule-ids). |
| `part` | Role of the part the rule produced or changed. |
| `input` | What the rule looked at: the stem `lev`, the infinitive, the pronoun `me`. |
| `output` | What it produced: `lèv`, `m'`, `suis`, `levée`. Empty when the part is left out. |
| `applied` | Whether the rule's change was made in this result. Fact-only rules are always applied. For conditional rules (elision, stem change) it is the condition, reversed when flipped. |
| `because` | Reason code (`StepReason`), see below. |
| `flipped` | The caller asked to reverse this rule. |
| `facts` | Extra facts for the explanation, e.g. `{ next: "amuse" }`, `{ gender: "f", number: "sg", ending: "e" }`. |

Reason codes: `subject` (the subject decided: person, agreement), `group` (regular endings), `verb-data` (from
verbs.json: irregular form, participle, auxiliary), `boot-person` / `nous-vous` (stem change applies / does not),
`before-o` (ge / ç before -ons), `pronominal`, `tense` (structure of the tense, place of the negation), `avoir` and
`direct-object` (why there is no agreement), `vowel`, `mute-h`, `aspirated-h`, `consonant` (elision). The
preposition engine adds its own, see [Preposition derivation](#preposition-derivation).

Steps come in this order: subject person; the tense (présent stem and ending, or helper form, auxiliary choice,
participle and agreement); reflexive pronoun; negation; elisions from left to right. Every elidable word gets a
step, also when it is not elided, so "je me leve" vs "j'me lève" can both be explained. The stem change steps
and the auxiliary step carry `verb`, the verb as a student names it (*se lever*, *s'amuser*, *aller*), so the
feedback can name it.

Example, *elle ne s'est pas levée*:

| rule | part | input → output | because | facts |
|---|---|---|---|---|
| `subject-person` | subject | elle → il | subject | |
| `pc-auxiliary-pronominal` | auxiliary | lever → être | pronominal | auxiliary: etre, verb: se lever |
| `passe-compose` | auxiliary | être → est | tense | person: il |
| `pc-participle` | participle | lever → levé | verb-data | |
| `pc-agreement-etre` | participle | levé → levée | subject | gender: f, number: sg, ending: e, genderSource: pronoun |
| `reflexive-pronoun` | reflexive | elle → se | pronominal | |
| `negation-compound` | negation | pas → ne ... pas | tense | around: est |
| `negation-before-auxiliary` | negation | pas → est pas | tense | around: est |
| `negation-reflexive` | ne | ne → ne | pronominal | |
| `elision-ne` | ne | ne → ne (not applied) | consonant | next: s' |
| `elision-reflexive` | reflexive | se → s' | vowel | next: est |

### Conjugation rule ids

The conjugation rules are exported as `CONJUGATION_RULES` (keys in camelCase, values are the ids) and as the list
`CONJUGATION_RULE_IDS`; `FLIPPABLE_RULES` holds the ones that can be flipped.

| Id | Rule | Flip gives |
|---|---|---|
| `subject-person` | elle/on take the il form, elles the ils form | (fact) |
| `present-er` | -er: e, es, e, ons, ez, ent | (fact) |
| `present-ir` | -ir (finir): is, is, it, issons, issez, issent | (fact) |
| `present-re` | -re (vendre): s, s, -, ons, ez, ent | (fact) |
| `present-irregular` | présent form from verbs.json | (fact) |
| `stem-acheter` | e → è in je/tu/il/ils | *je me leve*; in nous/vous: *nous nous lèvons* |
| `stem-repeter` | é → è in je/tu/il/ils | *je me séche* |
| `stem-payer` | y → i in je/tu/il/ils | *je m'ennuye* (for -ayer verbs this is correct and appears in `alternatives`) |
| `stem-appeler` | l/t doubles in je/tu/il/ils | *je m'appele* |
| `spelling-ger` | nous mangeons | *nous mangons* |
| `spelling-cer` | nous commençons | *nous commencons* |
| `reflexive-pronoun` | me, te, se, nous, vous, se | reflexive left out: *je vais lever* |
| `reflexive-infinitive` | futur proche / passé récent: reflexive matches the subject, before the infinitive | *je vais se lever* |
| `futur-proche` | aller + infinitive | (fact) |
| `passe-recent` | venir de + infinitive | (fact) |
| `passe-compose` | auxiliary + participle | (fact) |
| `pc-auxiliary-pronominal` | pronominal verbs take être | *je m'ai levé* |
| `pc-auxiliary-etre` | verb takes être (data) | *elle a allé* |
| `pc-auxiliary-avoir` | verb takes avoir (data) | *elle est mangée* |
| `pc-participle` | participle from verbs.json | (fact) |
| `pc-agreement-etre` | with être the participle agrees with the subject | *elle s'est levé* |
| `pc-no-agreement-avoir` | with avoir no agreement with the subject | *elle a mangée* |
| `pc-no-agreement-direct-object` | pronominal verb + direct object: no agreement | *elle s'est brossée les dents* |
| `negation` | présent: ne before the verb (and reflexive), pas after it | (fact) |
| `negation-compound` | ne ... pas around the auxiliary / aller / venir | pas after the participle or infinitive: *je ne vais me lever pas* |
| `negation-before-auxiliary` | compound tenses: pas after the auxiliary / aller / venir, not before it | pas before the helper: *je ne pas ai mangé*, *elle ne se pas est maquillée*, *je ne pas vais me lever*, *je ne pas viens de manger* |
| `negation-reflexive` | ne before the reflexive pronoun (présent, passé composé) | *je me ne lève pas*, *elle se n'est pas levée* |
| `elision-je` | je → j' | toggled: *je achète* |
| `elision-ne` | ne → n' | toggled: *je ne achète pas* |
| `elision-reflexive` | me/te/se → m'/t'/s' | toggled: *je me amuse* |
| `elision-de` | de → d' (shared with the preposition engine) | toggled: *je viens de habiter* |
| `person-form` | the verb form belongs to the subject's person | (checker only) |

`person-form` is in `CONJUGATION_RULE_IDS` so rule cards and mistake statistics can use it, but no derivation step
carries it and it cannot be flipped: the answer checker produces it by putting the finite verb of another person
into the correct answer (*je m'amuses*, see [CHECKER.md](CHECKER.md#conjugationcandidatesverbs-request-conjugationcandidate)).

#### Flipping rules

`flip` reverses the decision of the listed rules, everywhere they occur in the derivation; the other rules still
apply to the changed form (flipping the auxiliary of *se lever* gives *je m'ai levé*: the reflexive still elides
before *ai*). Only the rules in `FLIPPABLE_RULES` (the ones with an entry in the "Flip gives" column) can be
flipped, and each flipped rule must occur in the derivation; otherwise `conjugate` throws. Elision flips toggle:
an elided word is written in full, a word before a consonant is elided.

In the compound tenses the place of *pas* (*jamais*, *plus*) is decided by two rules, each with one wrong place:
`negation-compound` (after the participle or infinitive) and `negation-before-auxiliary` (before the helper). Both
steps follow each other in the derivation of the correct answer. A flip of one moves the negation word away from
the helper, so the other rule no longer applies and its step is left out; flipping both together throws. The
changed form is elided as usual: *je n'ai pas mangé* becomes *je ne pas ai mangé*, *elle ne s'est pas maquillée*
becomes *elle ne se pas est maquillée*. In the présent the place of *pas* after the verb is the fact rule
`negation`, which cannot be flipped: *je ne pas mange* is not derived.

### Agreement

The participle agrees in the passé composé with être: `e` for feminine, `s` for plural, `es` for both. A
masculine participle in -s or -x stays unchanged in the plural (*ils se sont assis*).

The subject's gender and number:

| Pronoun | Gender | Number |
|---|---|---|
| il / ils | m (fixed) | sg / pl (fixed) |
| elle / elles | f (fixed) | sg / pl (fixed) |
| je, tu | **required** in the passé composé | sg (fixed) |
| nous | **required** in the passé composé | pl (fixed) |
| vous | **required** in the passé composé | **required**: `sg` for polite *vous*, `pl` for several people |
| on | default `m` | default `sg` |

Gender and number are required for every passé composé request, also with avoir, so the auxiliary variants can be
built and a missing value fails at once. A value that contradicts the pronoun (`elle` with `m`) throws.

**On** is conjugated as third person singular. By default the participle stays masculine singular
(*on s'est levé*, *on est parti*): that is the rule for indefinite *on*, and correct in every reading. When *on*
stands for *nous*, agreement with the people meant is also correct and common (*on est parties* for a group of
girls); pass the gender and number to get it: `{ pronoun: 'on', gender: 'f', number: 'pl' }`. The agreement step's
`facts.genderSource` / `numberSource` say whether a value came from the pronoun, the request or the `on` default.

#### Agreement exception

A pronominal verb with a `directObject` (*se brosser les dents*) has an indirect reflexive pronoun: the direct
object is *les dents*, placed after the verb, so the participle does not agree (*elle s'est brossé les dents*). The
engine produces this correct form, records the step `pc-no-agreement-direct-object`, and sets
`agreementException: true` on every passé composé result of such a verb, whatever the subject. Whether exercises
use these items is a product decision; generators can filter on the flag.

Not modelled: pronominal verbs whose reflexive pronoun is always indirect without a direct object
(*elles se sont parlé*, *se téléphoner*, *se plaire*). `verbs.json` has no field for them; the engine would make
them agree. The content validator rejects such verbs (see CONTENT-SCHEMA.md, verbs.json).

### Conjugation sources

Expected forms in `tests/engine-conjugate.test.ts` were written by hand and checked against:

- Bescherelle conjugation tables (conjugaison.bescherelle.com): lever, sécher, ennuyer, appeler, payer (both
  *paie* and *paye*), habiller, manger, voyager, commencer, finir, attendre, aller, partir, faire, prendre (*pris*:
  s, se, s, ses), voir, boire, avoir, être, venir.
- Office québécois de la langue française, Banque de dépannage linguistique, "Accord du participe passé des verbes
  occasionnellement pronominaux": no agreement when the direct object follows the verb, and when *se* is an
  indirect object.
- Agreement with *on*: masculine singular when indefinite, agreement by meaning admitted when *on* means *nous*
  (summarised from several French grammar sites; no single normative page).

## Preposition engine

The preposition engine gives the preposition before a country, city or village, for going to or being in a place
(*je vais en Belgique*, *j'habite à Paris*) and for coming from it (*il vient du Brésil*). Gender and number of a
country come from `vocab.json` (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#country)).

### Preposition scope

| Place | Going to / being in | Coming from |
|---|---|---|
| Feminine country | *en Belgique*, *en Italie*, *en Hongrie* | *de Belgique*, *d'Italie*, *de Hongrie* |
| Masculine country | *au Portugal*, *au Honduras* | *du Portugal*, *du Honduras* |
| Masculine country, vowel or mute h | *en Iran*, *en Équateur* | *d'Iran*, *d'Équateur* |
| Plural country (any gender) | *aux Pays-Bas*, *aux États-Unis* | *des Pays-Bas*, *des États-Unis* |
| City or village | *à Paris*, *à Amsterdam* | *de Paris*, *d'Amsterdam*, *de Hambourg* |

The gender is explained with the -e rule: a country ending in -e is feminine, other countries are masculine. A
country whose stored gender differs from that prediction is an exception (*le Mexique*, *le Cambodge*,
*le Mozambique*, *le Zimbabwe*, *le Bengale*). `aspiratedH` on a country or city blocks elision and makes a
masculine country take *au* / *du* (*au Honduras*).

Not modelled, and rejected or left to the content: islands (*à Cuba*, *en Corse*), US states and regions, place
names with an article (*Le Havre*, *La Haye*: throws), and names in y- (*le Yémen*: throws, as the y can be a vowel
or a consonant).

### Preposition API

```ts
import { placePreposition, placePrepositionVariants } from '../core/engine/index.ts'

const result = placePreposition({ place: italie, direction: 'from' })  // a country or city item from vocab.json
result.text    // "d'"
result.phrase  // "d'Italie"
```

#### `placePreposition(request): PlacePreposition`

`request`:

| Field | Meaning |
|---|---|
| `place` | A `VocabItem`; anything other than a `country` or `city` throws. |
| `direction` | `to` (going to or being in) or `from` (coming from), listed in `PLACE_DIRECTIONS`. |
| `flip` | Optional list of rule ids whose decision is reversed, as in the conjugation engine. |

Result (`PlacePreposition`):

| Field | Meaning |
|---|---|
| `text` | The preposition alone, as it fills a gap before the place name: `en`, `au`, `aux`, `à`, `de`, `d'`, `du`, `des`. This is what the checker compares for a gap exercise and what a choice exercise offers. |
| `phrase` | Preposition and place name, as written: `d'Italie`, `aux Pays-Bas`. For display and for exercises that ask for the whole phrase. |
| `parts` | `[{ role: 'preposition' }, { role: 'place' }]`; `joinParts(parts)` gives `phrase` (no space after `d'`). |
| `steps` | The derivation, see [below](#preposition-derivation). |
| `alternatives` | Other correct prepositions; empty for every place modelled. |
| `flipped` | The rule ids flipped on request. |
| `placeId`, `pos`, `direction` | Echo of the request (`pos` is `country` or `city`). |

The place name keeps the capital of `vocab.json`.

#### `placePrepositionVariants(request): PlacePrepositionVariant[]`

For each flippable rule in the derivation of the correct answer, the answer with only that rule reversed:
`{ rule, preposition }`, in derivation order. Variants equal to the correct answer are left out. Several rules can
give the same wrong preposition; then only the rule whose step comes last in the derivation is kept, as the most
specific diagnosis: for *de Brésil* that is the missing contraction `prep-du-masculine`, not the country taken for
a city. The request must not contain `flip`.

### Preposition derivation

Steps come in this order: country or city; for a plural country the number; for a singular country the -e rule
and the exception check; the preposition rule; `elision-de` when the preposition is *de*. Gender steps are left
out for a plural country, because its preposition does not depend on the gender.

Parts are `preposition` (the preposition rules) and `place` (facts about the place). Reason codes: `vocab-data`
(country or city, stored gender, number), `ending-e` / `other-ending` (-e rule), `feminine`, `masculine`,
`plural`, `city`, and `vowel`, `mute-h`, `aspirated-h`, `consonant` (elision, en before a masculine country).

Example, *en Belgique* (the derivation of [FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md#1-how-it-works-answers-come-with-their-reasoning)):

| rule | part | input → output | because | facts |
|---|---|---|---|---|
| `prep-country-vs-city` | place | Belgique → country | vocab-data | pos: country, city: à (the preposition a city would take) |
| `country-gender-e` | place | Belgique → f | ending-e | ending: e |
| `country-gender-exceptions` | place | f → f (not applied) | vocab-data | gender: f |
| `prep-en-feminine` | preposition | Belgique → en | feminine | gender: f |

Example, *au Mexique*: `country-gender-e` predicts f, `country-gender-exceptions` is applied (f → m, gender: m),
then `prep-au-masculine` gives au.

### Preposition rule ids

Exported as `PREPOSITION_RULES` and `PREPOSITION_RULE_IDS`; `PREPOSITION_FLIPPABLE_RULES` holds the ones that can
be flipped. Flipping works as in the conjugation engine: the other rules still apply to the changed form
(*d'Iran* with `prep-masculine-vowel` and `prep-du-masculine` flipped is still *d'Iran*, because the plain *de*
elides).

| Id | Rule | Flip gives |
|---|---|---|
| `prep-country-vs-city` | countries take an article, cities and villages do not | the country taken for a city: *à Portugal*, *à Belgique*, *de Brésil* |
| `country-gender-e` | a country ending in -e is feminine, others masculine | prediction reversed: *au Belgique*, *en Portugal*, *du Belgique*. For an exception the stored gender still wins (*au Mexique*) |
| `country-gender-exceptions` | stored gender differs from the -e rule (le Mexique) | the exception missed: *en Mexique*, *de Mexique*. Only for a country that is an exception; otherwise throws |
| `country-plural` | the country is plural (les Pays-Bas) | taken as singular: *au Pays-Bas*, *du Pays-Bas*, *en États-Unis* |
| `prep-en-feminine` | feminine country: en | (fact) |
| `prep-masculine-vowel` | masculine country before a vowel or mute h: en / de (elided to d'), like a feminine one | toggled: *au Iran*, *du Iran*, *en Honduras* |
| `prep-au-masculine` | masculine country: à + le = au | (fact) |
| `prep-aux-plural` | plural country: à + les = aux | (fact) |
| `prep-de-feminine` | from a feminine country: de, without article | (fact) |
| `prep-du-masculine` | from a masculine country: de + le = du | contraction missed: *de Brésil* |
| `prep-des-plural` | from a plural country: de + les = des | contraction missed: *de Pays-Bas*, *d'États-Unis* |
| `prep-a-city` | city or village: à | (fact) |
| `prep-de-city` | from a city or village: de | (fact) |
| `elision-de` | de → d' before a vowel or mute h | toggled: *de Italie*, *de Amsterdam*, *d'Hongrie* |

`prep-au-masculine` and `prep-aux-plural` are facts: *à* without the article is the city rule, so that mistake is
diagnosed as `prep-country-vs-city`, as in the feedback table.

`elision-de` is the conjugation engine's rule id: *je viens d'arriver* and *je viens d'Italie* are the same
spelling rule, explained by one rule card and counted as one weak point.

### Preposition sources

Expected forms in `tests/engine-preposition.test.ts` were written by hand and checked against:

- Office québécois de la langue française, Banque de dépannage linguistique, "Les prépositions devant un nom de
  pays": *en* before feminine names and before names starting with a vowel or mute h (*en Iran*, *en Équateur*,
  *en Hongrie*); *au* (à + le) before masculine names starting with a consonant or aspirated h (*au Honduras*,
  *au Mexique*).
- Same source, "Élision avec un nom propre" and "Élision interdite": no elision before an aspirated h
  (*de Hongrie*, *de Hambourg*).
- *aux* / *des* before plural names and *de* / *d'* / *du* for coming from (*de France*, *d'Iran*, *du Japon*,
  *des États-Unis*): summarised from several French grammar sites (Gymglish Frantastique, Francorium, IFprofs); the
  OQLF page does not cover them.

## Article engine

The article engine gives the article before a noun or a country: the definite *le / la / l' / les* and the
indefinite *un / une / des* before a noun, the definite article before a country (*la Belgique*). Typed vocab
answers include the article, so the vocab exercises take the expected answer and the plausible wrong articles from
this engine. Gender and number come from `vocab.json` (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#noun)).

### Article scope

| Word | Definite | Indefinite |
|---|---|---|
| Masculine noun | *le chapeau*, *le haricot* (aspirated h) | *un chapeau*, *un haricot* |
| Feminine noun | *la cravate*, *la hache* (aspirated h) | *une cravate* |
| Noun starting with a vowel or mute h | *l'écharpe*, *l'accessoire*, *l'hôtel* | *une écharpe*, *un accessoire*, *un hôtel* |
| Plural-only noun (`number: "pl"`) | *les lunettes de soleil*, *les vêtements* | *des lunettes de soleil*, *des vêtements* |
| Plural of a noun with `plural` (`number: "pl"` in the request) | *les gants*, *les accessoires* | *des gants*, *des accessoires* |
| Noun with a feminine form (`feminine`) | *l'acteur*, *l'actrice*, *le Belge*, *la Belge* | *un acteur*, *une actrice* |
| Singular country | *la Belgique*, *le Portugal*, *le Mexique*, *l'Espagne*, *la Hongrie* | throws |
| Plural country | *les Pays-Bas*, *les États-Unis* | throws |

Not modelled, and rejected: words in y- (*yaourt*, *le Yémen*: throws, as in the preposition engine), words stored
with an article (*les vacances*: throws), the indefinite article before a country, and the feminine plural of a
noun with `feminine` (`vocab.json` does not store it).

### Article API

```ts
import { nounArticle, articleVariants } from '../core/engine/index.ts'

const result = nounArticle({ item: acteur, kind: 'indefinite', form: 'f' })  // a noun or country from vocab.json
result.text    // "une"
result.phrase  // "une actrice"
```

#### `nounArticle(request): NounArticle`

`request` (`ArticleRequest`):

| Field | Meaning |
|---|---|
| `item` | A `VocabItem`; anything other than a `noun` or `country` throws. |
| `kind` | `definite` or `indefinite`, listed in `ARTICLE_KINDS`. `indefinite` throws for a country. |
| `form` | Optional `m` or `f` (`NOUN_FORMS`), only for a noun with a `feminine` form: `f` gives the feminine form with feminine gender (*une actrice*), `m` or no value the listed masculine form. For a country or a noun without `feminine` it throws, so a caller cannot ask for a form the data does not have. |
| `number` | Optional `sg` or `pl`, only for a noun: `pl` gives the noun's `plural` form with *les* / *des* (*des gants*), `sg` or no value the listed form. `pl` throws for a noun without `plural` (a plural-only noun is plural already) and with `form: "f"`; `sg` throws for a plural-only noun; any value throws for a country. |
| `flip` | Optional list of rule ids whose decision is reversed, as in the other engines. |

Result (`NounArticle`):

| Field | Meaning |
|---|---|
| `text` | The article alone: `le`, `la`, `l'`, `les`, `un`, `une`, `des`. |
| `phrase` | Article and word, as written: `l'écharpe`, `une actrice`, `les Pays-Bas`. This is what a typed vocab answer is compared with. |
| `parts` | `[{ role: 'article' }, { role: 'noun' }]` for a noun, `[{ role: 'article' }, { role: 'place' }]` for a country; `joinParts(parts)` gives `phrase`. |
| `steps` | The derivation, see [below](#article-derivation). |
| `alternatives` | Other correct articles; empty for every word modelled. |
| `flipped` | The rule ids flipped on request. |
| `itemId`, `pos`, `kind`, `form`, `number` | Echo of the request (`pos` is `noun` or `country`, `form` and `number` are `null` when absent). |

The word keeps the spelling of `vocab.json`, capitals included (*le Belge*).

#### `pluralArticleVariant(request): NounArticleVariant | null`

For a plural noun (a plural-only noun or `number: "pl"`), the phrase with the other plural article under
`plural-des-les`: *les gants* for *des gants*, *des vacances* for *les vacances*. `null` for a singular and for a
country. Which of the two is right depends on the Dutch the caller shows (none: *des*; *de*: *les*). The request
must not contain `flip`.

#### `articleVariants(request): NounArticleVariant[]`

For each flippable rule in the derivation of the correct answer, the answer with only that rule reversed:
`{ rule, article }`, in derivation order. Variants equal to the correct answer are left out: the gender of an
elided *l'écharpe* cannot be seen, so `noun-gender` gives no variant there. When several rules give the same wrong
article, only the rule whose step comes last is kept, as in the preposition engine. The request must not contain
`flip`.

### Article derivation

Steps come in this order: the number of a plural-only noun or plural country; for a singular noun its gender, for a singular
country the -e rule and the exception check (the preposition engine's steps, so *la Mexique* is diagnosed as the
missed exception); the article rule; for a definite singular article `elision-article`. Gender steps are left out
in the plural, because *les* and *des* do not depend on the gender. `elision-article` is recorded also when the
article is not elided, so *l'chapeau* can be explained. *un*, *une*, *les* and *des* never elide and get no
elision step. The plural form of a noun with `plural` (`number: "pl"`) has the article step only: its number is
the request, not a rule, so it has nothing to flip and no variants.

Parts are `article` (the article rules) and `noun` or `place` (facts about the word). Reason codes: `vocab-data`
(stored gender and number), `ending-e` / `other-ending` (-e rule of a country), `masculine`, `feminine`, `plural`
(the article rule), and `vowel`, `mute-h`, `aspirated-h`, `consonant` (elision). The `noun-gender` step has the
facts `gender` (the stored gender, feminine for `form: "f"`) and `form` when the request had one.

Example, *l'écharpe*:

| rule | part | input → output | because | facts |
|---|---|---|---|---|
| `noun-gender` | noun | écharpe → f | vocab-data | gender: f |
| `article-definite` | article | écharpe → la | feminine | number: sg, gender: f |
| `elision-article` | article | la → l' | vowel | next: écharpe |

### Article rule ids

Exported as `ARTICLE_RULES` and `ARTICLE_RULE_IDS`; `ARTICLE_FLIPPABLE_RULES` holds the ones that can be flipped.
Flipping works as in the other engines: the other rules still apply to the changed form (*les États-Unis* taken as
singular elides: *l'États-Unis*).

| Id | Rule | Flip gives |
|---|---|---|
| `article-definite` | le (masculine), la (feminine), les (plural) | (fact) |
| `article-indefinite` | un (masculine), une (feminine), des (plural) | (fact) |
| `noun-gender` | the stored gender of the noun, learnt with the word | gender reversed: *la chapeau*, *le cravate*, *un écharpe*, *un actrice*. Before an elided *l'* no variant |
| `noun-plural-only` | the noun is only used in the plural (`number: "pl"`) | taken as singular, as the Dutch word often is: *la lunettes de soleil*, *une lunettes de soleil*, *un vêtements* |
| `elision-article` | le / la → l' before a vowel or mute h | toggled: *la écharpe*, *le hôtel*, *l'chapeau*, *l'haricot* |
| `country-gender-e` | a country ending in -e is feminine, others masculine (shared) | prediction reversed: *le Belgique*. For an exception the stored gender still wins (*le Mexique*) |
| `country-gender-exceptions` | stored gender differs from the -e rule (shared) | the exception missed: *la Mexique*. Only for a country that is an exception; otherwise throws |
| `country-plural` | the country is plural (shared) | taken as singular: *le Pays-Bas*, *l'États-Unis* |
| `article-required` | French puts an article where Dutch has none (*la Belgique* for *België*) | (checker only) |
| `plural-des-les` | a plural takes *des* where Dutch has no article, *les* where it has *de* | (`pluralArticleVariant`) |

`article-required` and `plural-des-les` are in `ARTICLE_RULE_IDS` so rule cards and mistake statistics can use them,
but no derivation step carries them and they cannot be flipped. `checkItemAnswer` diagnoses `article-required` for a
noun or country typed without its article; `pluralArticleVariant` gives a plural noun the other plural article under
`plural-des-les`. Their explanations are built from the article step.

The country rules are the preposition engine's ids: *la Belgique* and *en Belgique* follow from the same gender,
explained by one rule card and counted as one weak point.

### Article sources

Expected articles in `tests/engine-article.test.ts` were written by hand from the nouns and countries of
proefwerk 1 and checked against:

- Office québécois de la langue française, Banque de dépannage linguistique, "Élision obligatoire": *le* and *la*
  elide before a vowel or mute h, before common and proper nouns alike (*l'écharpe*, *l'Espagne*).
- Same source, "Cas où l'élision est interdite": no elision before an aspirated h, nor before foreign words in y-
  such as *yaourt*.
- Same source, "H aspiré : prononciation et liste de mots": *haricot* and *hache* have an aspirated h.
- Same source, "Noms propres : quand faire l'élision": aspirated h in many foreign place names (*Hongrie*).
- *un / une / des*, which never elide, and *les / des* before plural nouns: basic French grammar, summarised from
  the same pages.
