# Practice round

A round is one play of an exercise: about ten items, asked one step at a time, each answer judged and explained.
The logic is plain TypeScript in `src/core/session/` (the round) and `src/core/feedback/` (what the feedback
screen shows), Node-runnable and tested without a DOM. The Svelte screens only render a `Round` and a `Feedback`
and call the functions below.

Which seeds a round asks is decided before it starts (`src/core/session/select.ts`). How a typed answer is
classified is in [CHECKER.md](CHECKER.md); what an explanation contains is in
[FEEDBACK-AND-EXPLANATIONS.md](FEEDBACK-AND-EXPLANATIONS.md).

## API

```ts
import { answer, buildRound, next, retype, summary } from '../core/session/index.ts'
import { buildFeedback } from '../core/feedback/index.ts'

let round = buildRound(prepared, seeds, progress, rng)
const result = answer(round, { kind: 'text', text: 'je me leve' }, exercise.baseXp)
result.records.forEach((record) => store.recordAnswer(pwKey, record))
const feedback = buildFeedback(item, result.outcome, rulesById)
round = result.round                               // phase 'retype'
round = retype(round, 'je me lève').round          // phase 'feedback'
round = next(round)                                // phase 'ask' or 'done'
summary(round)                                     // { correct, total, xp, weakRules }
```

`Round` is immutable: every function returns a new one. Invalid calls throw: answering outside `ask`, a response
that does not fit the step, `next` outside `feedback`, `retype` outside `retype`.

## Building a round

`buildRound(prepared, seeds, progress, rng)` builds one item per seed with `rng` and picks its interaction from
those both the item (`item.interactions`) and the exercise list (decision D1):

- if only one of `choice`, `truefalse`, `type` fits, that one (theory questions list only their own kind);
- otherwise by the item's Leitner box (box 1 when it has no progress yet): up to box 2 recognising (choice, then
  truefalse, then type), from box 3 recalling (type, then choice, then truefalse).

An item that fits none of the three throws.

Options of a choice: the correct answer and up to 3 distractors (most plausible first), shuffled with `rng`. An item
with `fixedOptions` (theory, gender questions) uses those: a choice shuffles them, a truefalse step keeps the order
*waar* / *niet waar*. An option is correct when it equals the expected answer or an alternative after
normalisation; a fixed wrong option takes the rules of the distractor with the same text. A generated choice without
distractors, a truefalse step without fixed options, or options without a correct one throw.

**Match step.** When the exercise lists `match`, the first 4 items that became `choice`, list `match` and have a
`pair` whose left and right sides differ from the pairs picked before are joined into one match step, at the place of
the first of them. Its right sides are shuffled with `rng`. With fewer than 4 such items there is no match step.

## Answering

| Step | Response | Outcome |
|---|---|---|
| `type` | `{ kind: 'text', text }` | `checkItemAnswer(item, text)`: any of the six kinds; the broken rules are the checker's `rules` for `diagnosis` and `accent`. An answer listed in one of the item's hints (a noun without its article) is `wrong` and the outcome carries the hint. |
| `choice`, `truefalse` | `{ kind: 'option', index }` | `exact` for a correct option; `diagnosis` for a distractor with rules (those are the broken rules); `wrong` otherwise. |
| `match` | `{ kind: 'pair', itemKey, right }` | One pair: `exact` or `wrong`. |

XP of an answer:

```
xp = round(baseXp × OUTCOME_POLICY[kind].xpFactor × INTERACTION_XP[interaction])
```

with `INTERACTION_XP` choice 1, truefalse 0.5, match 0.5 per pair, type 1.5 (decision D5, see
[CHECKER.md](CHECKER.md#xp-per-interaction)). With `baseXp` 10: a typed exact answer earns 15, a typed accent error
or typo 8, a choice 10, a true/false answer or a pair 5, a diagnosis or wrong answer 0.

**First attempts.** Only an item's first answer in the round returns an `AnswerRecord` (`{ itemKey, outcome, xp,
rules: item.rules, brokenRules }`) for the progress store; a later answer to the same item earns XP in the round
(`summary`) but returns no record, so it changes no box and adds nothing to the stored XP.

**Repetition.** A first answer that counts as a mistake (`OUTCOME_POLICY[kind].countsAsMistake`) on a single step
inserts the same step again 3 steps later (at the end when fewer steps follow), once per item. In a match step a
wrong pair is not repeated later: the step stays open until every pair is connected, so the student corrects it
right away.

**Retyping.** When the outcome's policy asks for it (accent errors and typos), the round goes to `retype`.
`retype(round, text)` accepts only an exact answer or an accepted alternative and then moves to `feedback`;
anything else leaves the round in `retype`. Retyping earns no XP.

## Phases

```mermaid
stateDiagram-v2
  [*] --> ask: buildRound (steps)
  [*] --> done: buildRound (no steps)
  ask --> ask: wrong or correct pair, pairs left
  ask --> retype: answer (accent, typo)
  ask --> feedback: answer (other kinds, last pair)
  retype --> retype: retype not accepted
  retype --> feedback: retype accepted
  feedback --> ask: next (steps left)
  feedback --> done: next (last step)
  done --> [*]
```

## Summary

`summary(round)` returns `correct` (first answers that are `exact` or `alternative`), `total` (items answered),
`xp` (every answer, repeats included) and `weakRules` (rules broken in the round, in the order they were first
broken).

TODO: the summary's `xp` counts repeated answers, the stored XP (`AnswerRecord.xp`) only first answers, so the
round summary can show more XP than the totals grow by. Decide which one is right.

## Feedback model

`buildFeedback(item, outcome, rules)` turns one answer into what the feedback screen shows. `rules` are the
proefwerk's rule cards by id.

| Field | Content |
|---|---|
| `verdict` | `goed` (exact, alternative), `bijna` (accent, typo), `fout` (diagnosis, wrong). |
| `given` | The typed answer as the checker normalised it, the chosen option or the chosen right side. |
| `correct` | The accepted answer it was compared with as written in the content: the matched alternative, the right side of a pair, otherwise the expected answer. |
| `highlight` | `given` and `correct` as spans `{ text, mark }` that join to the full text. Nothing is marked for `goed`. For an accent error the characters with the wrong accent are marked (from the checker's `accents`); for everything else the words that the two texts do not share, compared normalised, with an elided word (*j'*, *m'*) a word of its own. |
| `explanation` | Dutch sentences: the outcome's hint (*Vergeet het lidwoord niet*); the summary of each broken rule's card; for `person-form` the person whose form the student used (*Dit is de vorm van tu.*, from the candidate's or distractor's `facts.person`); for a distractor with a gloss its meaning (*un bonnet = een muts.*); the item's own `why`. |
| `steps` | "Zo kom je eraan": the item's derivation steps whose rule has a card, `{ ruleId, title, from, to }`. |
| `cards` | Rule cards for "Meer uitleg": the broken rules first, then the other rules the item practises that have a card. |
| `note` | Accent error: *Op het proefwerk telt dit als fout. Let goed op de accenten!* Typo: *Op het proefwerk telt dit als fout. Let goed op de spelling!* |

A broken rule without a rule card throws: content validation guarantees a card for every rule an exercise can
diagnose (decision D7), so a missing one is a bug.

## Round screen

`src/ui/RoundScreen.svelte` plays one round of the route `#/p/<schoolyear>/<id>/oefen/<exerciseId>?onderwerp=<topicId>`.
App keys it per exercise and topic, so a new route starts a new round. The glue between the reducer and the screen
is pure and lives in `src/ui/round-view.ts`; `tests/ui-round-smoke.test.ts` plays whole rounds of every exercise on
the real content through it.

1. **Start.** `startRound` selects the seeds (`selectSeeds` with `n` = the exercise's `itemsPerRound`, today's local
   day, an rng seeded from the clock, the route's topic as filter) from the progress that `loadPrepared` opened, and
   builds the round. A round without steps (no seed fits the topic) shows a Dutch message with *Terug*.
2. **Ask.** The header shows the exercise, a progress bar (step x of n; n grows when a mistake comes back) and
   *Stoppen*, which asks for confirmation inline and goes back to the proefwerk home. `stepView` turns the current
   step into what PromptView and ChoiceInteraction, TypeInteraction or MatchInteraction show.
3. **Answer.** `playAnswer` calls `answer` with the exercise's `baseXp` and builds the feedback with the
   proefwerk's rule cards. The screen shows the earned XP briefly and FeedbackPanel; an accent error or typo asks to
   retype the answer first (`playRetype`). A match step is judged pair by pair and ends with the pairs right the
   first time.
4. **Verder.** `playNext` goes to the next step. After the last one the round is `done`: the screen calls
   `recordRoundEnd` and shows RoundSummary, with *Nog een ronde* (a new round) and *Terug naar het overzicht*.

**Where progress is saved.** Every record `answer` returns goes to `progress.store.recordAnswer` the moment the
answer is judged, so an answer counts even when the student stops halfway or closes the tab. Only a finished round
adds a play (`recordRoundEnd`); stopping saves no play.
