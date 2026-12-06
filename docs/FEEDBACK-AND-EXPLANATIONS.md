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

| Student wrote | Diagnosis | Feedback (NL) |
|---|---|---|
| `J'habite au Belgique` | treated the country as masculine (step 4) | ❌ **au** → ✅ **en**. *Belgique* eindigt op **-e**, dus het is een **vrouwelijk** land. Voor een vrouwelijk land gebruik je **en**. |
| `Je vais en Mexique` | applied the -e rule but missed the exception (step 3) | ❌ **en** → ✅ **au**. *Mexique* eindigt op -e, maar is een **uitzondering**: *le* Mexique is mannelijk → **au**. |
| `Je vais à Portugal` | treated the country as a city (step 1) | ❌ **à** → ✅ **au**. *À* gebruik je voor steden en dorpen. Portugal is een land, mannelijk (eindigt niet op -e) → **au**. |
| `Il vient de Brésil` | forgot contraction *de + le* | ❌ **de** → ✅ **du**. *Le* Brésil is mannelijk: *de + le* = **du**. |
| `Elle s'est levé` | missing agreement | ⚠️ Bijna! Bij de passé composé met **être** pas je het voltooid deelwoord aan bij het onderwerp. *Elle* is vrouwelijk → levé**e**. |
| `Je me ai levé` | wrong auxiliary + elision | ❌ Wederkerende werkwoorden krijgen altijd **être** in de passé composé → *je me suis levé(e)*. |
| `Je me amuse` | missing elision | ⚠️ Voor een klinker of stomme h wordt *me* → **m'**: *je **m'**amuse*. |
| `Je me leve` | stem change forgotten | ⚠️ *Se lever* is van het type *acheter*: e → **è** in je/tu/il/ils → *je me l**è**ve*. |
| `Elle ne se pas est maquillée` | negation in wrong place | ❌ *Ne … pas* staat rond het **hulpwerkwoord**: *elle **ne** s'est **pas** maquillée*. |
| `Je vais lever` (futur proche of *se lever*) | reflexive pronoun missing | ❌ Het wederkerend voornaamwoord blijft bij het werkwoord: *je vais **me** lever*. |
| `écharpe` → picked *un bonnet* (MC) | vocab confusion | ❌ *Un bonnet* = een muts. *Une écharpe* = een sjaal. (+ 🔊 pronunciation) |

If no specific step can be identified, the feedback falls back to showing the correct answer with the full
derivation ("Zo kom je eraan: …").

## 2b. Accent errors

An answer that is correct except for accents gets **"Bijna goed!"** with the accent highlighted
(e.g. *l**è**ve*). It earns **half XP**, the student **retypes it correctly** to continue, and it counts as a mistake
for spaced repetition. Message: *"Op het proefwerk telt dit als fout. Let goed op de accenten!"*
Where an accent rule exists (e.g. *se lever* → type *acheter*: e → è), the rule is explained as well.

A wrong capital is treated the same way (*un belge* for *un Belge*, *le Français* for *le français*), with the
letter highlighted and the message *"Op het proefwerk telt dit als fout. Let op de hoofdletter!"*; with accent and
capital errors together, both are named. The first letter of the answer is free: a sentence start or a phone's
auto-capitalisation is never an error.

## 3. What the feedback screen shows

1. **Your answer vs. the correct answer**, with the differing part highlighted.
2. **One-sentence explanation** of the specific mistake (table above).
3. **Contrast example** showing the other case, e.g. *en Belgique* (f) ↔ *au Portugal* (m) ↔ *aux Pays-Bas* (mv).
4. A **"Meer uitleg"** button that opens the full **rule card**: a short theory summary in our own words
   with examples and exceptions.
5. Buttons: *Opnieuw proberen* (a similar new item is generated) and *Verder*.

## 4. Rule cards (content)

Rule cards live in the content data (`rules.json`), one per grammar rule, so new proefwerken
can add their own:

```json
{
  "id": "country-gender-e",
  "title": "Is een land mannelijk of vrouwelijk?",
  "summary": "Landen die eindigen op -e zijn vrouwelijk, de andere zijn mannelijk.",
  "examples": [
    { "fr": "la Belgique", "nl": "vrouwelijk: eindigt op -e" },
    { "fr": "le Portugal", "nl": "mannelijk: eindigt niet op -e" }
  ],
  "exceptions": ["le Mexique", "le Cambodge", "le Mozambique", "le Zimbabwe", "le Bengale"],
  "related": ["prep-en-feminine", "prep-au-masculine", "prep-aux-plural"]
}
```

Rule cards can also be browsed outside of exercises in a **"Spiekbriefje"** (cheat sheet)
section per proefwerk, as a study aid.

## 5. Learning from mistakes over time

- Every mistake is logged **per rule** (not just per word): "3× verkeerd: vrouwelijk land → en".
- A **"Mijn fouten"** screen lists the rules you get wrong most often, each with its rule card and a
  "Oefen dit" button that starts a short session targeting only that rule.
- The session builder brings back items that exercise weak rules sooner (spaced repetition per rule
  *and* per item).
- Badge: *"Foutenjager"* for turning a weak rule into a mastered one.

## 6. Testing

Every diagnosis in the table above becomes a unit test (`input → expected diagnosis id`), so
explanations stay correct as rules are added.
