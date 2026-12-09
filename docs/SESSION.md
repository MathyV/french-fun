# Practice round

A round is one play of an exercise, of one rule over all exercises (a [rule round](#rule-round)) or of a mix of exercises (a [mix round](#mix-round)): about ten items, asked one step at a time, each answer judged and explained.
The logic is plain TypeScript in `src/core/session/` (the round) and `src/core/feedback/` (what the feedback
screen shows), Node-runnable and tested without a DOM. The Svelte screens only render a `Round` and a `Feedback`
and call the functions below.

Which seeds a round asks is decided before it starts (`src/core/session/select.ts`). How a typed answer is
classified is in [CHECKER.md](CHECKER.md); what an explanation contains is in
[FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md).

## API

```ts
import { answer, buildRound, buyHint, hintOffer, next, retype, summary } from '../core/session/index.ts'
import { buildFeedback, hintExplanation } from '../core/feedback/index.ts'

const bonus = discoveryMultipliers(exerciseIds, progress.exercises, today)   // Map: exercise id -> 1, 1.5 or 2
let round = buildRound(prepared, seeds, progress, rng, { onlyTyping: settings.onlyTyping, discovery: bonus.get(id), canListen })
round = setListening(round, false)                 // the voice is gone or the sound is off: listen steps are typed
hintOffer(round, exercise.baseXp, totalXp)         // { level: 1, cost: 8, affordable: true }, or null
const tip = buyHint(round, exercise.baseXp)        // { round, level: 1, cost: 8 }
store.spendXp(pwKey, tip.cost)
round = tip.round
hintExplanation(item, rulesById)                   // the first tip's neutral rule cards
const result = answer(round, { kind: 'text', text: 'je me leve' }, exercise.baseXp)
result.records.forEach((record) => store.recordAnswer(pwKey, record, questContext))  // the exercise, for the daily quest
const feedback = buildFeedback(item, result.outcome, rulesById)
round = result.round                               // phase 'retype'
round = retype(round, 'je me lève').round          // phase 'feedback'
round = next(round)                                // phase 'ask' or 'done'
summary(round)                                     // { correct, total, xp, bonus, spent, weakRules }
```

`Round` is immutable: every function returns a new one. Invalid calls throw: answering outside `ask`, a response
that does not fit the step (or picks an option a tip struck out), `next` outside `feedback`, `retype` outside
`retype`, buying a tip outside `ask`, on a match or sort step or beyond the step's last tip.

## Building a round

`buildRound(prepared, seeds, progress, rng, settings)` builds one item per seed with `rng` and picks its
interaction from those both the item (`item.interactions`) and the exercise list (decision D1):

- with "Alleen typen" (`settings.onlyTyping`, see [below](#alleen-typen)), `type` whenever it fits, and never
  `tiles` unless nothing else fits;
- of the three modes typing (`type`), building from tiles (`tiles`) and recognising (`choice`, else `truefalse`),
  the only one if there is one (theory questions list only their own kind; with two recognising ones, `choice`);
- otherwise the mode is drawn as described in [Typing, tiles or choosing](#typing-tiles-or-choosing). An item that
  also fits `listen` (next to `type`) draws too, also with "Alleen typen", since a share of its typed steps can be
  listen steps ([Listening](#listening)).

A reply item of an exercise that lists `chat` (see [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md#chat)) is planned like any
item that fits `choice` and `tiles`; `isChat(step)` (`src/core/session/mode.ts`) tells that its choice or tiles step is
shown as a chat with Coco. The chat changes only how the step looks: its response, outcome and XP are those of the
choice or tiles step.

An item that fits none of `choice`, `truefalse`, `tiles` and `type` throws, and so does one that fits `listen` but not
`type`, the mode a listen step falls back to.

Tiles of a step: the item's `tiles` (the answer's words and the wrong tiles, see
[EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md#tiles)) shuffled with `rng`, and shuffled again (up to 10 times) while the
answer's words lie in order.

Options of a choice: the correct answer and up to 3 distractors (most plausible first), shuffled with `rng`. An item
with `fixedOptions` (theory, gender questions) uses those: a choice shuffles them, a truefalse step keeps the order
*waar* / *niet waar*. An option is correct when it equals the expected answer or an alternative after
normalisation; a fixed wrong option takes the rules of the distractor with the same text. A generated choice without
distractors, a truefalse step without fixed options, or options without a correct one throw.

**Match step.** When the exercise lists `match` and "Alleen typen" is off, the first 4 items that became `choice`,
list `match` and have a `pair` whose left and right sides differ from the pairs picked before are joined into one
match step, at the place of the first of them. Its right sides are shuffled with `rng`, and each item's choice step
(with its options, without its `mix`) is kept as well, to be asked again for a wrong pair. With fewer than 4 such
items there is no match step.

**Sort step.** When the exercise lists `sort` and "Alleen typen" is off, the items that became `choice`, list `sort`
and have a `sort` (see [CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#sort-cards)) are grouped by their groups, in round
order, each card once per group of items (compared normalised and without letter case). The largest set (the first
on a tie), cut to `SORT_MAX_CARDS` (6) items, becomes one sort step at the place of its first item, when it has at
least `SORT_MIN_CARDS` (4); its cards keep the round order. Each item's choice step is kept, as for a match step.
A round has at most one match or sort step, so enough single steps are left: when both can be built, the sort step
is built, as it needs more fitting items and so fits fewer rounds.

### Typing, tiles or choosing

An item that fits two or more of the modes draws a number `draw` in [0, 1) with the round's `rng` when the round is
built, and is typed while `draw < typeShare(box, history)` (`src/core/session/mode.ts`). `box` is the item's
Leitner box (box 1 when it has no progress yet); `history` holds the results of the exercise's last first typed
answers (`exercises[exerciseId].typed` in the progress, see [PROGRESS.md](PROGRESS.md#proefwerk-version-2)).

```
typeShare(box, history) = TYPE_SHARE_BY_BOX[box] x typingFactor(history, box)
```

| Box | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| `TYPE_SHARE_BY_BOX` | 0.2 | 0.4 | 0.7 | 0.85 | 1 |

So a new item is mostly chosen and a mastered one always typed, and typing grows gradually as an item moves up.
`typingFactor` lowers the share while typing goes badly, by the share of correct answers (`exact` or
`alternative`) among the last first typed answers:

| History | Factor |
|---|---|
| fewer than 4 answers, or at least 60% correct | 1 |
| 40% up to 60% correct | 0.5 |
| below 40% correct | 0.5 for items in box 4 or higher, 0 for the others |

Below 40% only the items the student knows well are still typed, at half their share, so the share never rises
when accuracy falls. Choice answers raise an item's box too, so a struggling student still reaches box 4 and types
again, which refreshes the history.

A step that is not typed is built from tiles (when the item fits `tiles`) while
`draw < t + (1 - t) × TILES_SHARE_BY_BOX[box]`, with `t` the typing share (0 when the item cannot be typed), and
recognised otherwise; an item that cannot be recognised is built whenever it is not typed (`mixedMode`).

| Box | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| `TILES_SHARE_BY_BOX` (share of the steps not typed) | 0.4 | 0.6 | 0.8 | 1 | 1 |
| typed / tiles / choice, with a good history | 20 / 32 / 48% | 40 / 36 / 24% | 70 / 24 / 6% | 85 / 15 / 0% | 100 / 0 / 0% |

Tiles are the step between recognising and typing: a new item is mostly chosen, and the higher its box, the more of
its steps that are not typed are built. The typing share a struggling student loses goes to tiles first, so the
student still produces the words in order while typing goes badly.

Such a step carries its `mix`: the draw, the box, whether it can be typed, the recognising step with its options and
the shuffled tiles, built up front. Every first typed answer appends its result to the round's `typedHistory` (the
stored history followed by this round's, the last 10) and **re-plans** the round: each mixed step after the current
one whose item has not been answered yet gets its mode again by the same rule with the new history, so later steps
switch from typing to tiles or choosing as soon as the student struggles, and back when the typing goes well again.
A repeated step and the current one keep their mode. The draw stays the same, so the re-planning is pure and
reproducible. A tiles answer adds nothing to the typing history.

### Listening

A listen step reads the item's French aloud and the student types what they hear (`listen`, see
[EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md#listen)). It is a share of the typed steps of items the student has seen
written a few times: when the item fits `listen` (its `french` is its expected answer, see
[CONTENT-SCHEMA.md](CONTENT-SCHEMA.md#exercisesjson-config)), the exercise lists `listen`, the item is in box
`LISTEN_MIN_BOX` (3) or higher and the round can listen, a typed step is a listen step while

```
draw < LISTEN_SHARE × typed range
```

with `LISTEN_SHARE` 0.15 and the typed range the typing share `t` ([0, t)), or the whole [0, 1) for an item that
can only be typed (or with "Alleen typen"). So 15% of the typed steps of such an item are listen steps, at most 10.5%
of its steps in box 3, 12.75% in box 4 and 15% in box 5; a new item never is one, and the share falls with the
typing share while the student struggles. The draw is the step's own draw, so no extra random number is taken.

Whether the round can listen is not core knowledge: the screen knows whether a French voice exists and the sound is
on, and passes it as `RoundSettings.canListen` (false when left out); the round keeps it as `round.canListen`.
`setListening(round, canListen)` changes it during the round, as a voice can turn up after the round started or the
student can switch the sound off: the steps after the current one are re-planned as by a typed answer (an
unanswered item gets its mode again; a repeat keeps its mode, except that a listen step is typed without
listening), and the current step, while it is in `ask`, is typed when the round can no longer listen. A typed step on
screen stays typed when listening becomes possible, so the step does not change under the student's hands.

A listen answer counts as a typed answer: its first answer carries `typed` in its record, appends to the typing
history and re-plans the round, as a type answer does. It is checked, weighted, retyped and tipped as a typed step.

### Alleen typen

The global setting `onlyTyping` (default off, switch *Alleen typen* on the proefwerk home) types every item that
fits `type`, without adapting; an item that cannot be typed (a French to Dutch word) stays a choice. A share of the
typed steps of items in box 3 or higher can still be listen steps ([Listening](#listening)), which are typed too. A
round with "Alleen typen" has no tiles (unless an item fits nothing else) and no match or sort step.

### Rounds over several exercises

The rule round and the mix round ask items of several exercises in one round. The mix round is built by
`buildMultiRound({ pools, progress, today, rng, n, settings, build })` in `src/core/session/multi-round.ts`, where a
pool is an exercise with the seeds it offers; it chooses the seeds with `chooseMultiSeeds` and plans the items with
`planMultiRound`, which the rule round also uses for its two kinds of items:

- **Seeds.** Every pool ranks its seeds with `selectSeeds` (its best `n`). The pools then take turns in a random
  order, one seed each: first only their due seeds, until none is left or `n` are chosen, then their other seeds in
  the order `selectSeeds` ranked them (a few seen seeds training a weak rule, a share of new seeds, the other seen seeds).
  So due items come first over the whole round, and the round mixes the exercises instead of following the largest
  pool. A key that two pools share is asked once, from the pool whose turn it was. Pools with fewer seeds in total
  give a shorter round; no seeds give a round without steps.
- **Items.** Each item is built by its own exercise (or by `build`) and planned with that exercise's interactions
  (`planStep`).
- **Mode.** There is no match step: a match step needs four items of one vocabulary, while these rounds spread over
  exercises, and its XP would come from one of them. The typing history starts empty, so the typing share follows
  each item's box alone, and it adapts to the round's own first typed answers as usual. The records still carry
  each item's own exercise id, so the stored history of every exercise is kept up to date.
- **Play.** Each answer earns XP with the `baseXp` of its item's exercise, without a discovery bonus. A finished
  round counts as no exercise's play (`recordRoundEnd` with null): its exercises keep their `plays` and get no
  `last` from the round end (a typed answer still sets `last`, as in any round). The discovery bonus and *Alles
  geprobeerd* are about the exercises the student chose, and these rounds were not chosen by exercise. Badges are
  awarded as for any round.

### Rule round

*Oefen dit* in "Mijn fouten" (see [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md#5-menu--free-choice)) practises one rule
over the whole proefwerk. `buildRuleRound({ exercises, ruleId, related, progress, today, rng, n, settings })` in
`src/core/session/rule-round.ts` asks `n` = `RULE_ROUND_SIZE` (10) items by default: about 60% items of the rule and
`CONTRAST_SHARE` (40%) contrast items, so the student has to choose the rule instead of repeating one answer
(a round of the *du* rule also asks *au*, *de* and *en*). `related` is the rule card's `related` list.

- **Items of the rule.** `chooseMultiSeeds` (see above) over a pool per exercise whose seeds carry the rule
  (`seed.rules`), with those seeds, so due items come first. A seed lists every rule its items can practise (a
  conjugation seed those of all its subjects), so each item is built with the rule (`build(key, rng, { rule })`, see
  [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md#2-generators-item-sources)) and always practises it.
- **Contrast items.** `contrastPools(exercises, ruleId, related)` takes, per exercise with seeds of the rule, its
  seeds without the rule, in two tiers: seeds with a rule of `related` (any topic), then the other seeds that
  compete with the rule: with at least one rule and in a topic where the exercise also has seeds of the rule.
  `chooseMultiSeeds` ranks each tier (due first), the related tier before the competing one. A contrast item is
  built as its exercise builds it, so it practises its own rules and its answer updates their progress, not the
  progress of the round's rule. A contrast item whose correct answer (expected or alternative, normalised) is also
  a correct answer of a chosen item of the rule is skipped: it would train the same answer.
- **Share.** A full round has 6 items of the rule and 4 contrast items. Each contrast item needs 1.5 items of the
  rule: a rule with 3 items gets 2 contrast items (a round of 5), a rule with 1 item none. Missing contrast is
  filled with items of the rule; a rule without contrast (in proefwerk-1 `hoofdletters-landen-talen`,
  `kleding-bij-weer`, and `negation` with its single item) gives a round of its own items only. A rule with fewer
  items gives a shorter round, also below 4.
- **Order.** The items of the rule and the contrast items are shuffled each, and the contrast items are spread at
  evenly spaced places from a random start, so no two of them follow each other. Each item is planned with
  `planMultiRound`.

The quest *fouten* counts a finished rule round, whatever its items (see [PROGRESS.md](PROGRESS.md)).

### Mix round

*Mix* on the proefwerk home (see [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md#5-menu--free-choice)) gives a varied round
to a student who doesn't want to choose. `buildMixRound({ exercises, topicId, progress, today, rng, n, settings })`
in `src/core/session/multi-round.ts` is `buildMultiRound` over `mixPools(exercises, topicId)` with `n` =
`MIX_ROUND_SIZE` (10) by default. `mixPools` offers exactly the exercises the home shows as tiles for the topic
selection: with no topic every exercise with all its seeds; with a topic every exercise with at least `MIN_SEEDS`
(4) seeds of it, with those seeds only. With all topics selected the proefwerk has more exercises than the round has
items, so a round without due items asks each item from another exercise; due items come first, wherever they are.

## Answering

| Step | Response | Outcome |
|---|---|---|
| `type` | `{ kind: 'text', text }` | `checkItemAnswer(item, typedAnswer(item, text))`: any of the seven kinds; the broken rules are the checker's `rules` for `diagnosis` and `accent`. An answer equal to a bare word in the item's `withoutArticle` (a noun without its article, up to accents and letter case) is `article`, even when the checker finds a typo, and breaks `article-required`. |
| `listen` | `{ kind: 'text', text }` | As `type`: what the student typed after hearing the item's French. |
| `choice`, `truefalse` | `{ kind: 'option', index }` | `exact` for a correct option; `diagnosis` for a distractor with rules (those are the broken rules); `wrong` otherwise. |
| `tiles` | `{ kind: 'tiles', order }` (indices into the step's tiles, at least one, each once) | The tiles joined into a sentence (`joinTiles`) and checked with `checkItemAnswer` like a typed answer: `exact`, `alternative` or `diagnosis` (the checker's rules); any other result is `wrong`, without a retype. |
| `match` | `{ kind: 'pairs', pairs: [{ itemKey, right }] }` | All pairs at once, one per item, each right side used once: per item `exact` or `wrong`, one outcome and one record each. |
| `sort` | `{ kind: 'groups', placements: [{ itemKey, group }] }` | All cards at once, one group id per item: per item `exact` in its own group, otherwise `diagnosis` with the rules the item's sort names for the chosen group (`wrong` if it names none); `given` is the chosen group's label. One outcome and one record each. |

### XP and bonuses

`answerXp` in `src/core/session/xp.ts` is the one place that computes the XP of an answer:

```
xp = round(baseXp × OUTCOME_POLICY[kind].xpFactor × INTERACTION_XP[interaction] × HINT_XP_FACTOR[hints]
           × combo × discovery)
```

rounded once at the end, with `INTERACTION_XP` choice 1 (a chosen chat answer too), truefalse 0.5, match 0.5 per
pair, sort 0.5 per card, tiles 1.25 (a chat answer built from tiles too), type and listen 1.5 (decision D5, see [CHECKER.md](CHECKER.md#xp-per-interaction)) and `HINT_XP_FACTOR` 1 without tips, 0.5
after the first and 0 after the second (see [Tips](#tips)). A card is weighted like a pair: one pick among 2 to 4
groups, often two, is closer to a true/false guess than to a choice among four options. Without bonuses and with
`baseXp` 10: a typed exact answer earns 15, a sentence built right from tiles 13, a typed
accent error, missing article or typo 8, a choice 10, a
true/false answer, a pair or a card 5, a diagnosis or wrong answer 0. The answer's `bonus` is its `xp` minus the XP
rounded without `combo` and `discovery`; an outcome keeps both, and `combo` too.

- **Combo.** `round.streak` counts the correct steps in a row of the round, the step just answered included. A step
  is correct when every answer of it is `exact` or `alternative` (also after a tip); a match or sort step is one
  step, correct only when every pair or card is right. A *bijna goed* or a mistake sets the streak to 0.
  `comboMultiplier(streak)` is ×1.5 from `COMBO_START` (3) and ×2 from `COMBO_HIGH_START` (6), the cap; every answer
  of a correct step (each pair or card of a match or sort step) gets the factor of the streak after it, any other
  answer ×1. The round's sounds and Coco read the same streak.
- **Discovery bonus** (*Ontdekbonus*). `discoveryMultipliers(exerciseIds, progress.exercises, today)` gives each
  exercise of the proefwerk ×2 when it has no finished round (`plays` 0), ×1.5 when it is among the least recently
  played third of the played exercises (at least one; ties on the same day count too) and was last practised 3
  days or more ago (`DISCOVERY_REST_DAYS`), and ×1 otherwise. The round takes its exercise's bonus when it is built
  (`RoundSettings.discovery`, `round.discovery`) and keeps it to the end, even when the bonus would change.

With `baseXp` 10 and ×2 discovery, a typed exact answer as the sixth correct step in a row earns
`round(15 × 2 × 2)` = 60 XP, 45 of it bonus.

**Answer prefix.** An item with `answerPrefix` (such as the subject `je` of a theory question) shows that text in
front of the input, and the student types only the rest. `typedAnswer` makes the whole answer: the prefix and the
typed text, joined by a space unless the prefix ends in an apostrophe (`j'` + `ai`). A typed text that already starts
with the prefix (up to letter case, apostrophe style and spacing) is also read as the whole answer, and the reading
the checker rates higher counts, the joined one on a tie: after `nous`, `nous reposons` is the rest of
*nous nous reposons*. The outcome's `given`, the feedback and the retype all work on the whole answer.

**Records.** Every answer returns an `AnswerRecord` (`{ itemKey, outcome, xp, rules: item.rules, brokenRules }`)
for the progress store, with `hints: 1 | 2` when tips were bought for it. An item's first answer in the round that
was typed (a `type` or `listen` step) also carries `typed: { exerciseId, correct }` (correct for `exact` and `alternative` without the second
tip), which the store appends to the exercise's typing history. Only an item's first answer in the round updates the Leitner boxes; a later answer to the
same item is marked `repeat: true`: it earns XP, stored and shown in the summary alike, and changes no box.

**Repetition.** A first answer that counts as a mistake (`OUTCOME_POLICY[kind].countsAsMistake`) on a single step
inserts a step again 3 steps later (at the end when fewer steps follow), once per item: the same step for a single
step; for each wrong pair of a match step or wrong card of a sort step that item's choice step (the interaction it
was planned with before the match or sort step took it), in the order of the step's items. Its answer is a repeat.

**Retyping.** When the outcome's policy asks for it (accent errors, missing articles and typos), the round goes to `retype`.
`retype(round, text)` reads the text after the answer prefix as `answer` does and accepts only an exact answer or an accepted alternative and then moves to `feedback`;
anything else leaves the round in `retype`. Retyping earns no XP.

## Tips

`src/core/session/hints.ts`. A single step (choice, true/false, tiles, typed, listen) offers tips while the round is in `ask`; a
match or sort step offers none. `round.hints` counts the tips bought for the current step (0, 1 or 2) and `next` resets it;
`round.spent` adds up their cost.

| | First tip | Second tip |
|---|---|---|
| Cost (`hintCost`) | `round(full × 0.5)` | `full` minus the first |
| Shows | `hintExplanation` (see [FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md#3b-tips)) | typed and listen: `maskedAnswer`; choice: `removedOptions` struck out |
| The answer then earns | half its XP | no XP |

`full` is `fullXp(baseXp, interaction)` = `round(baseXp × INTERACTION_XP[interaction])`, the XP of a correct answer
without tips, so both tips together cost exactly that. With `baseXp` 10 a typed step's tips cost 8 and 7, a choice's
5 and 5, a true/false step's 3.

- `maskedAnswer(item)`: the expected answer without its answer prefix, each word with the first half of its letters
  (rounded down, at least one) and every further letter replaced by `_`; apostrophes, hyphens and punctuation stay:
  *je me lève* is `j_ m_ lè__`, *d'Italie* is `d'It____`.
- `removedOptions(step)`: half of a choice's wrong options, rounded up, but at most all but one; the least plausible
  first (a distractor later in `item.distractors`, a fixed option before those). The option indices stay as they
  are; answering a struck-out option throws.
- `hintLevels(step)`: 0 for a match or sort step, 1 for true/false, for tiles (the tiles already show every word),
  for a choice with one wrong option and for a typed or listen answer the mask would show whole (such as *à*), 2 otherwise.
- `hintOffer(round, baseXp, totalXp)`: the next tip of the current step with its cost and whether the total XP pays
  it; null outside `ask` or when there is none.
- `buyHint(round, baseXp)`: records the tip and returns its level and cost. The caller pays it with
  `ProgressStore.spendXp(pwKey, cost)`, which subtracts it from the total XP and the proefwerk's XP at once, never
  below 0 (see [PROGRESS.md](PROGRESS.md#recording-answers)).

A correct answer after tips is still `exact` or `alternative`: the feedback says *goed* and the sound streak goes on.
After the second tip the item is not known yet: its record has `hints: 2`, so its Leitner box does not rise (see
[PROGRESS.md](PROGRESS.md#updating-after-an-answer)) and its typed result counts as not correct (`notKnown`); it is
not asked again in the round, as it was no mistake, but comes back by its box. After the first tip it counts as
known. For the badges a correct answer after tips is a correct answer: it extends the run of correct answers, and a
round whose first answers were all correct is perfect.

## Phases

```mermaid
stateDiagram-v2
  [*] --> ask: buildRound (steps)
  [*] --> done: buildRound (no steps)
  ask --> retype: answer (accent, article, typo)
  ask --> feedback: answer (other kinds, all pairs or cards of a match or sort step)
  retype --> retype: retype not accepted
  retype --> feedback: retype accepted
  feedback --> ask: next (steps left)
  feedback --> done: next (last step)
  done --> [*]
```

## Summary

`summary(round)` returns `correct` (first answers that are `exact` or `alternative`, with or without tips), `total`
(items answered), `xp` (every answer, repeats included, bonuses included), `bonus` (the part of `xp` from the combo
and discovery bonus), `spent` (XP paid for tips) and `weakRules` (rules broken in the round, in the order they were first
broken).

The stored XP grows by the summary's `xp`: the record of a repeat (including the choice step asked again for a wrong
pair) adds its XP and changes no Leitner box.

## Feedback model

`buildFeedback(item, outcome, rules)` turns one answer into what the feedback screen shows. `rules` are the
proefwerk's rule cards by id.

| Field | Content |
|---|---|
| `verdict` | `goed` (exact, alternative), `bijna` (accent, article, typo), `fout` (diagnosis, wrong). |
| `given` | The typed answer or the sentence built from tiles as the checker normalised it (as built, for a wrong one), the chosen option or the chosen right side. |
| `correct` | The accepted answer it was compared with as written in the content: the matched alternative, the right side of a pair, otherwise the expected answer. |
| `highlight` | `given` and `correct` as spans `{ text, mark }` that join to the full text. Nothing is marked for `goed`. For an accent error the characters with the wrong accent are marked (from the checker's `accents`); for everything else the words that the two texts do not share, compared normalised, with an elided word (*j'*, *m'*) a word of its own. |
| `explanation` | Dutch sentences: per broken rule the rule applied to this item (*Royaume-Uni eindigt niet op -e, dus het is mannelijk: au Royaume-Uni.*, see [FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md#2-diagnosis-which-step-did-the-student-get-wrong)), or the card's summary when the rule has no step in the item's derivation; for `person-form` first the person whose form the student used (*Jij schreef de vorm van tu.*, from the candidate's or distractor's `facts.person`); for a distractor with a gloss its meaning (*un bonnet = een muts.*; a meaning that ends with its own punctuation gets no full stop: *Je viens de France. = Ik kom uit Frankrijk.*); the item's own `why`. |
| `steps` | "Zo kom je eraan": the item's derivation steps whose rule has a card, `{ ruleId, title, from, to }`; the codes of a place or noun step in Dutch (*land*, *mannelijk*, *meervoud*). |
| `cards` | Rule cards for "Meer uitleg": the broken rules first, then the other rules the item practises that have a card. |
| `note` | Accent error: *Op het proefwerk telt dit als fout. Let goed op de accenten!* Typo: *Op het proefwerk telt dit als fout. Let goed op de spelling!* Missing article: *Op het proefwerk telt dit als fout. Vergeet het lidwoord niet!*, with the accent or capital remark added when the bare word has such errors. |

A broken rule without a rule card throws: content validation guarantees a card for every rule an exercise can
diagnose (decision D7), so a missing one is a bug.

## Round screen

`src/ui/RoundScreen.svelte` plays one round of the route `#/p/<schoolyear>/<id>/oefen/<exerciseId>?onderwerp=<topicId>`,
of a rule round, `#/p/<schoolyear>/<id>/regel/<ruleId>`, or of a mix round, `#/p/<schoolyear>/<id>/mix?onderwerp=<topicId>`.
Its `source` (`RoundSource` in round-view.ts) is the exercise with its topic, the rule, or the mix with its topic. App keys it per source, so a new route starts a new round. The glue between the reducer and the screen
is pure and lives in `src/ui/round-view.ts`; `tests/ui-round-smoke.test.ts` plays whole rounds of every exercise on
the real content through it.

1. **Start.** `startSourceRound` starts each kind: a rule round with `buildRuleRound`, a mix round with
   `buildMixRound`, an exercise round with
   `startRound`, which selects the seeds (`selectSeeds` with `n` = the exercise's `itemsPerRound`, today's local
   day, an rng seeded from the clock, the route's topic as filter) from the progress that `loadPrepared` opened, and
   builds the round with the global *Alleen typen* setting and, for a round of an exercise, the exercise's discovery
   bonus of that moment (`exerciseDiscovery` in `src/ui/bonus.ts`; a rule or mix round has none). A round without
   steps (no seed fits the topic) shows a Dutch message with *Terug*. The header of a rule round shows *Oefen dit*
   and the rule card's title, that of a mix round 🎲 *Mix* and the selected topic.
2. **Ask.** The header shows the exercise, the total XP, the discovery bonus as a pill (*🧭 ×2* or *🧭 ×1,5*, for
   screen readers *Ontdekbonus: dubbele XP*), a progress bar (step x of n; n grows when a mistake comes back), the
   combo once the streak reaches 3 (*🔥 ×1,5*, then *🔥 ×2*; for screen readers *Combo: anderhalve keer XP*) and
   *Stoppen*, which asks for confirmation inline and goes back to the proefwerk home. `stepView` turns the current
   step into what PromptView and ChoiceInteraction, TypeInteraction, ListenInteraction or MatchInteraction show. A
   listen step shows the prompt (it tells apart forms that sound alike: *il se lève*, *ils se lèvent*), *Luister en
   typ in het Frans wat je hoort.*, the buttons *Speel af* and *Langzamer* and the text input of a typed step with
   the accent bar; once answered it shows *Zo schrijf je het:* with the written French, above the feedback with
   *Beluister*. A chat step (`view.chat`) shows ChatThread instead of PromptView: Coco's question in a speech bubble
   with *Wat betekent dit?* for its Dutch meaning, then the choice (as answer bubbles) or the tiles. Once answered,
   the thread adds the student's bubble (`chatAnswer`: the chosen option or the built sentence, with the verdict)
   and Coco's reaction, and the mascot under the question card is left out.
3. **Answer.** `playAnswer` calls `answer` with the `baseXp` of the exercise the current step's item comes from
   (`stepBaseXp`; in a rule or mix round the items come from several exercises) and builds the feedback with the
   proefwerk's rule cards. The screen shows the earned XP briefly, with the combo and discovery factors that raised it
   (*+23 XP 🔥 ×1,5*), and FeedbackPanel; an accent error, missing article or typo asks to
   retype the answer first (`playRetype`). In a choice or true/false step a tap or key 1 to 4 only selects an option (marked by border and check mark); *Controleer*
   (or Enter, once an option is selected) submits it, and a later tap changes the selection until then. In a tiles
   step the student builds the sentence in a row (see [EXERCISE-SYSTEM.md](EXERCISE-SYSTEM.md#tiles)); *Controleer*
   submits the row, and the feedback shows the built sentence next to the right one, the differences marked. Once a
   gap step is answered (typed or chosen), the gap keeps the student's own answer (`gapFill` in
   `src/ui/interactions/prompt-text.ts`): a right one (also an accepted alternative) underlined with a check mark; a
   wrong or almost right one struck through (`<del>`), followed by the correct answer (`<ins>`, highlighted), each
   with the differing characters or words marked, as in *Je vais ~~en~~ **au** Royaume-Uni.* Screen readers hear
   *jouw antwoord: en, juist: au*. The correct answer never replaces the student's. Below the
   answer field of a single step, HintPanel offers the next tip (*Tip kopen (−8 XP)*, then *Nog een tip kopen
   (−7 XP)*) with one line on what it does, or, when the total XP is too low, a disabled button with *Je hebt nog te
   weinig XP voor deze tip.* `playHint` buys it, priced with the same `baseXp` as the answer, and the screen pays it with `spendXp` at once. The bought tips show
   in the same place: *Zo begint het antwoord:* with the masked answer, then the first tip's cards; struck-out
   options stay in place, dashed and crossed out, and cannot be picked by tap, number key or arrow key. In a match step the student first builds every pair: a French card
   goes into a Dutch slot by dragging it (Pointer Events, so finger and mouse alike; only the cards have
   `touch-action: none`, the page still scrolls), by tapping the card and then the slot, or with the keyboard
   (Enter or Space on a card, then on a slot; Escape drops the selection). A placed card can be dragged or tapped
   into another slot (swapping with the card there) or taken back (dragged to the cards, or *Terugleggen*). Nothing
   is judged until *Controleer*, enabled once every slot has a card; `matchResponse` turns the pairs into the
   response. Then each slot shows its result with an icon and text (*Goed*, or *Hier hoort:* and the correct
   French), and the screen shows the pairs right with *Verder*. The board logic is pure, in
   `src/ui/interactions/match.ts`.
   In a sort step the cards lie in a pool above the labelled groups (two columns on a phone). A card goes into a group
   by dragging it there, by tapping the card and then the group's label, or with the keyboard (Enter or Space on a
   card moves the focus to the first group label, Enter or Space on a label places it; Escape drops the selection).
   A placed card can be dragged or tapped into another group, or taken back (dragged to the pool, or
   *Terugleggen*). *Controleer* is enabled once every card is in a group; `sortResponse` turns the placements into
   the response. Then each card stays in the group the student chose and shows *Goed*, or is struck through with
   *Hoort bij:* and the correct group's label and the item's `why` when it has one (icon and text, not colour
   alone). Under the board `SortFeedback` names how many cards are right and, for wrong cards, offers the rule cards
   of the rules they broke behind *Meer uitleg* (`sortRuleCards`), then *Verder*. The board logic is pure, in
   `src/ui/interactions/sort.ts`.
4. **Verder.** `playNext` goes to the next step. After the last one the round is `done`: the screen calls
   `recordRoundEnd` with the exercise whose play the round counts (`playedExerciseId`: none for a rule or mix round) and
   `roundEnd(round, kind, exercises, rules)` (whether the round was perfect, the kind of round, the exercises and seeds
   of the proefwerk and the rules "Mijn fouten" can offer, for the badges and the daily quest) and shows RoundSummary
   (the earned XP with *(waarvan 12 XP bonus)* when bonuses added some, and *Aan tips besteed* when tips were
   bought), with
   *Nog een ronde* (a new round) and *Terug naar het overzicht*. The summary lists the badge levels the round reached, each as name and level
   (*Juist op rij (zilver)*): `newBadges` compares the badge levels at the start of the round with those at its end. The screen keeps them in `earnedBadges`, the signal for the mascot's
   celebrating mood. When the round completed today's quest (`roundQuest`), the summary says so with its reward
   (*Dagopdracht voltooid! +20 XP extra.*), and Coco is proud.

**Sounds.** The screen calls `sounds.answered` with the answers of each judged step and `round.streak`, and `sounds.ended` with the
summary when the round is done (`src/ui/audio/round-sounds.ts`, see [PLAN.md](PLAN.md#motivation-first-avatar--audio)).

**Speech.** Right after a single step is judged the screen calls `speaker.afterAnswer` with the step's `french`
(from `stepView`), which reads it when auto-speak is on and the sound is not muted; FeedbackPanel shows the
*Beluister* button. A listen step is read once when it appears: `listenText(play)` gives its French, which the screen
reads from the *Verder* or *Nog een ronde* click that showed it (a user gesture, see
[PLAN.md](PLAN.md#motivation-first-avatar--audio)). The screen derives `canListen(speaker.available, settings)`
(`src/ui/audio/speech.ts`), passes it when it starts a round and calls `playListening` whenever it changes.
*Verder*, a new round and leaving the screen cancel the speech (`src/ui/audio/speaker.svelte.ts`,
see [PLAN.md](PLAN.md#motivation-first-avatar--audio)).

**Coco.** The mascot sits under the question card (in a chat step: in the chat) and reacts with `src/ui/mascot/mascot.ts`: `onAnswer` after each
judged step (happy, celebrating at every 5th step of `round.streak`, encouraging after a mistake), back to idle on
*Verder*, `onRoundEnd` above the summary. See [PLAN.md](PLAN.md#motivation-first-avatar--audio).

**Where progress is saved.** Every record `answer` returns goes to `progress.store.recordAnswer`, with
`questContext(play, exercises, rules)` (the exercise of the step's items) for the daily quest, the moment the answer is judged, so an answer counts even when the student stops halfway or closes the tab. Only a finished round
adds a play (`recordRoundEnd`); stopping saves no play.
