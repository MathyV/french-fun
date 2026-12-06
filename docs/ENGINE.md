# Conjugation engine

`src/core/engine/` conjugates the verbs of a proefwerk and returns every answer **with its derivation**: the
ordered rule steps that produced it. The feedback screen explains a mistake from these steps, and the answer
checker builds plausible wrong answers by reversing one step at a time
(see [FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md)).

The engine is plain TypeScript that runs in the browser and in Node 24 with type stripping. It has no verb
hardcoded: forms of irregular verbs, participles and auxiliaries come from `verbs.json`
(see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#verbsjson)). Invalid input throws an `Error` with a clear message; the
engine never guesses.

## Scope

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

## API

All exports come from `src/core/engine/index.ts`.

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

### `conjugate(verbs, request): Conjugation`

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

### `ruleVariants(verbs, request): RuleVariant[]`

For each flippable rule in the derivation of the correct answer, the answer with only that rule reversed:
`{ rule, conjugation }`. Variants equal to the correct answer or to one of its `alternatives` are left out (for
example "no agreement" for *il*, where the ending is empty anyway). The request must not contain `flip`.

The checker compares the student's answer with these variants: a match names the rule the student got wrong.
For combined mistakes it calls `conjugate` with several rules in `flip`.

`ruleVariants` builds the auxiliary variant from the other helper verb, so a proefwerk that uses the passé composé
needs both `avoir` and `etre` in `verbs.json` for it; otherwise it throws.

## Derivation steps

Each step (`DerivationStep`):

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
`direct-object` (why there is no agreement), `vowel`, `mute-h`, `aspirated-h`, `consonant` (elision).

Steps come in this order: subject person; the tense (présent stem and ending, or helper form, auxiliary choice,
participle and agreement); reflexive pronoun; negation; elisions from left to right. Every elidable word gets a
step, also when it is not elided, so "je me leve" vs "j'me lève" can both be explained.

Example, *elle ne s'est pas levée*:

| rule | part | input → output | because | facts |
|---|---|---|---|---|
| `subject-person` | subject | elle → il | subject | |
| `pc-auxiliary-pronominal` | auxiliary | lever → être | pronominal | auxiliary: etre |
| `passe-compose` | auxiliary | être → est | tense | person: il |
| `pc-participle` | participle | lever → levé | verb-data | |
| `pc-agreement-etre` | participle | levé → levée | subject | gender: f, number: sg, ending: e, genderSource: pronoun |
| `reflexive-pronoun` | reflexive | elle → se | pronominal | |
| `negation-compound` | negation | pas → ne ... pas | tense | around: est |
| `negation-reflexive` | ne | ne → ne | pronominal | |
| `elision-ne` | ne | ne → ne (not applied) | consonant | next: s' |
| `elision-reflexive` | reflexive | se → s' | vowel | next: est |

## Rule ids

Rule ids are global constants, exported as `CONJUGATION_RULES` (keys in camelCase, values are the ids) and as the
list `CONJUGATION_RULE_IDS`. Rule cards in `rules.json` use the same ids. They stay stable once published, because
mistakes are counted per rule id.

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
| `negation-reflexive` | ne before the reflexive pronoun (présent, passé composé) | *je me ne lève pas*, *elle se n'est pas levée* |
| `elision-je` | je → j' | toggled: *je achète* |
| `elision-ne` | ne → n' | toggled: *je ne achète pas* |
| `elision-reflexive` | me/te/se → m'/t'/s' | toggled: *je me amuse* |
| `elision-de` | de → d' | toggled: *je viens de habiter* |

### Flipping rules

`flip` reverses the decision of the listed rules, everywhere they occur in the derivation; the other rules still
apply to the changed form (flipping the auxiliary of *se lever* gives *je m'ai levé*: the reflexive still elides
before *ai*). Only the rules in `FLIPPABLE_RULES` (the ones with an entry in the "Flip gives" column) can be
flipped, and each flipped rule must occur in the derivation; otherwise `conjugate` throws. Elision flips toggle:
an elided word is written in full, a word before a consonant is elided.

## Agreement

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

### Agreement exception

A pronominal verb with a `directObject` (*se brosser les dents*) has an indirect reflexive pronoun: the direct
object is *les dents*, placed after the verb, so the participle does not agree (*elle s'est brossé les dents*). The
engine produces this correct form, records the step `pc-no-agreement-direct-object`, and sets
`agreementException: true` on every passé composé result of such a verb, whatever the subject. Whether exercises
use these items is a product decision; generators can filter on the flag.

Not modelled: pronominal verbs whose reflexive pronoun is always indirect without a direct object
(*elles se sont parlé*, *se téléphoner*, *se plaire*). `verbs.json` has no field for them; the engine would make
them agree. The content validator rejects such verbs (see CONTENT-SCHEMA.md, verbs.json).

## Sources

Expected forms in `tests/engine-conjugate.test.ts` were written by hand and checked against:

- Bescherelle conjugation tables (conjugaison.bescherelle.com): lever, sécher, ennuyer, appeler, payer (both
  *paie* and *paye*), habiller, manger, voyager, commencer, finir, attendre, aller, partir, faire, prendre (*pris*:
  s, se, s, ses), voir, boire, avoir, être, venir.
- Office québécois de la langue française, Banque de dépannage linguistique, "Accord du participe passé des verbes
  occasionnellement pronominaux": no agreement when the direct object follows the verb, and when *se* is an
  indirect object.
- Agreement with *on*: masculine singular when indefinite, agreement by meaning admitted when *on* means *nous*
  (summarised from several French grammar sites; no single normative page).
