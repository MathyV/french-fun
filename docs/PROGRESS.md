# Progress storage

Progress lives in the browser's `localStorage`, one profile per device (see [PLAN.md](PLAN.md), section 7
"Storage"). The code is in `src/core/progress/`: plain TypeScript without DOM types, so it runs in Node and in the
tests.

| File | Does |
|---|---|
| `storage.ts` | `KeyValueStorage`, `VersionedDoc`, `loadDoc`, `saveDoc`, `StorageNotice` |
| `schema.ts` | Keys, current versions, Valibot schemas and migrations of the stored documents |
| `store.ts` | `createProgressStore`: loads on first use, records answers and rounds, saves, reports notices |
| `day.ts` | Local calendar days (`localDay`, `addDays`, `daysBetween`) |
| `daily.ts` | Daily XP goal and streak: `DAILY_GOAL_XP`, `addDailyXp`, `dailyStatus`, `roundDaily` |
| `badges.ts` | Badges: `BADGES`, `badgeAnswer`, `badgeRoundEnd`, `badgeViews`, `newBadges` |
| `coco.ts` | Coco's wardrobe and shop: `ACCESSORIES`, `COLOURS`, `DANCES`, `BACKGROUNDS`, `TITLES`, `isUnlocked`, `newUnlocks`, `earnedUnlocks`, `markSeen`, `buy`, `changeOutfit`, `tryOn`, `wardrobeSections` |
| `quest.ts` | Daily quest: `QUESTS`, `chooseQuest`, `todayQuest`, `questAnswer`, `questRoundEnd`, `questView`, `roundQuest` |
| `leitner.ts` | Spaced repetition: `leitnerUpdate`, `LEITNER_INTERVALS`, `dueDay`, `isDue`, `progressOf`, `masteryOf` |

## Keys and documents

Every value is stored as JSON `{ "version": n, "data": ... }`.

| Key | Document | Current version |
|---|---|---|
| `french-fun/global` | Global progress, shared by all proefwerken | 8 |
| `french-fun/progress/<schoolyear>/<id>` | Progress of one proefwerk, e.g. `french-fun/progress/2026-2027/proefwerk-1` | 2 |
| `french-fun/backup/<key>` | The one backup slot of `<key>`: `{ "savedAt": ISO time, "raw": the unreadable value as it was }` | none |

A day is a local calendar day `YYYY-MM-DD`. XP is a non-negative number; a round awards whole numbers (see [SESSION.md](SESSION.md#answering)).

### Global, version 10

```ts
{
  totalXp: number
  bestXp: number                                                          // empty: 0
  settings: { muted: boolean; autoSpeak: boolean; onlyTyping: boolean }   // empty: false, true, false
  daily: { day: Day; xp: number } | null                                  // empty: null
  streak: { current: number; best: number; last: Day | null }             // empty: 0, 0, null
  badges: {
    earned: Record<BadgeKey, { level: number; day: Day }>                 // empty: {}
    run: { current: number; best: number }                                // empty: 0, 0
    corrected: number                                                     // empty: 0
    rounds: number                                                        // empty: 0
    perfectRounds: number                                                 // empty: 0
    roundEnds: number[]                                                   // empty: [], at most 5
  }
  quest: {                                                                // empty: null
    day: Day
    id: QuestId
    target: { pwKey: string; exerciseId: ExerciseId } | null
    count: number
    run: number
    played: string[]
    done: boolean
  } | null
  coco: {
    head: HeadId | null                                                   // empty: null
    eyes: EyesId | null                                                   // empty: null
    neck: NeckId | null                                                   // empty: null
    colour: ColourId                                                      // empty: "klassiek"
    dance: DanceId                                                        // empty: "dansje"
    background: BackgroundId | null                                       // empty: null
    title: TitleId | null                                                 // empty: null
  }
  bought: ShopId[]                                                        // empty: [], each id once
  seenUnlocks: WardrobeId[]                                               // empty: [], each id once
}
```

`bestXp` is the highest `totalXp` ever reached: tips and buying in the shop lower `totalXp` (see
[Recording answers](#recording-answers) and [Coco's wardrobe](#cocos-wardrobe)), never `bestXp`, so the XP unlocks
of Coco's wardrobe stay unlocked. The schema requires `bestXp >= totalXp`. `coco` is what Coco wears and the title it
carries, `bought` the shop items bought, in the order they were bought (see [Coco's wardrobe](#cocos-wardrobe)); the
ids are those of `coco.ts`, so an unknown id, or an id in `bought` that the shop does not sell, fails the schema.
`seenUnlocks` holds the items earned with XP or a badge that the student has tapped in the wardrobe since they were
unlocked, so they no longer show as new; any wardrobe id is valid, each once. The migration from version 9 fills it
with every item already earned with XP or a badge (`earnedUnlocks`), so nothing unlocked before shows as new.

`onlyTyping` is the switch *Alleen typen* (see [SESSION.md](SESSION.md#alleen-typen)), `muted` the mute button and
`autoSpeak` the switch *Antwoord automatisch voorlezen* (see [PLAN.md](PLAN.md#motivation-first-avatar--audio)). `daily` is the XP earned
over all proefwerken on `day`, the day of the last recorded answer. `streak.current` counts the consecutive days on
which the daily goal was reached, the last of them `streak.last`; `best` is the longest streak so far. The schema
requires `best >= current`, and `last` to be null exactly when `current` is 0 (see
[Daily goal and streak](#daily-goal-and-streak)).

`badges` holds what the badges need (see [Badges](#badges)): `earned` the highest level each badge reached and the
day it was reached, by badge key (the schema requires a key of a badge in `BADGES` and a level from 1 to the number
of levels it has); `run` the correct answers in a row now and the longest run (the schema requires
`best >= current`); `corrected` the mistakes answered correctly when the item came back later in the round; `rounds`
the finished rounds and `perfectRounds` those with every first answer right (the schema requires `rounds` to be at
least `perfectRounds` and the number of kept round ends); `roundEnds` the end times (milliseconds since the epoch) of
the last `ROUNDS_IN_HOUR` (5) finished rounds, oldest first.

`quest` is the daily quest of `day` and what was counted toward it that day (see [Daily quest](#daily-quest)):
`id` the quest, `target` the exercise of the quest "herhalen" (null for the others), `count` the progress toward its
goal (at most the goal), `run` the correct answers in a row that day (for "op-rij"), `played` the exercises finished
that day as `<pwKey>#<exerciseId>` (for "oefeningen") and `done` that the goal was reached and the reward paid.

Migration from version 1: adds `onlyTyping: false`. Migration from version 2: adds `daily: null` and an empty
streak; earlier days are not counted, as version 2 kept no XP per day. Migration from version 3: adds empty
`badges`. Runs, corrected mistakes and round times before it are not known; the badges that depend on XP, the
daily streak or the stored proefwerk progress are earned at the next finished round. Migration from version 4: adds
`quest: null`; the day's quest is chosen at the next answer. Migration from version 5: adds `bestXp`, the larger of
`totalXp` and the highest XP badge earned (`xp-1000`, `xp-500`, `xp-100`: the total reached at least that before tips
lowered it; `bestXpFloor`), and `coco` with no accessories, the colour *Klassiek* and the dance *Dansje*. Migration
from version 6 (`levelsFromLegacy`): every badge earned once becomes the level it stands for, with its day
(`eerste-ronde` *Rondes* brons, `foutloze-ronde` *Foutloze rondes* brons, `tien-op-rij` and `vijfentwintig-op-rij`
*Juist op rij* brons and zilver, `zeven-dagen` *Dagen op rij* zilver, `foutenjager` brons, `xp-100`, `xp-500` and
`xp-1000` *XP* brons, zilver and goud, `proefwerk-pro:<pwKey>` brons of the same proefwerk, `vijf-per-uur` and
`alles-geprobeerd` as they are); an unknown badge fails the migration. `rounds` starts at the number of kept round
ends, at least 1 with *Eerste ronde* or *Foutloze ronde*, and `perfectRounds` at 1 with *Foutloze ronde*, else 0.
A global badge whose stored stats (`bestXp`, `streak.best`, `run.best`, `corrected`, `rounds`) reach a higher level
than its old badges gets that level on the latest day the document knows (the latest earned day or `daily.day`);
without any such day it is raised at the next finished round. *Proefwerk-pro* needs the proefwerk's progress, so its
higher levels also come at the next finished round of that proefwerk. Migration from version 7: adds
`background: null` to `coco`, Coco without a background.

### Proefwerk, version 2

```ts
{
  xp: number
  items: Record<ItemKey, { box: 1..5; due: Day; last: Day; seen: number; wrong: number }>
  rules: Record<RuleId, { box: 1..5; due: Day; last: Day; wrong: number; right: number }>
  exercises: Record<ExerciseId, { plays: number; last: Day; typed: boolean[] }>
}
```

Item keys are the generator keys (`vocab:echarpe:nl-fr`). Rule and exercise ids are content ids (kebab-case).

An exercise's `plays` counts its finished rounds (a rule round of "Mijn fouten" or a mix round counts for no exercise) and `last` is the last day it was practised (a finished round or a
first typed answer). `typed` holds the results of its last first typed answers, at most `TYPED_HISTORY_LENGTH`
(10), oldest first, `true` for `exact` or `alternative`: the history that adapts how often the exercise asks to
type (see [SESSION.md](SESSION.md#typing-tiles-or-choosing)). Migration from version 1: adds `typed: []` to every
exercise.

## Loading and failures

Storage failures are never silent. Each one becomes a `StorageNotice` that the UI shows in Dutch.

```mermaid
flowchart TD
  A[getItem key] -->|throws| U[unavailable: in memory only]
  A -->|null| E[empty document, no notice]
  A -->|text| P{JSON with version and data?}
  P -->|not JSON| B[reason unparsable]
  P -->|no envelope| B2[reason invalid]
  P -->|yes| V{version}
  V -->|newer than the app| B3[reason newer-version]
  V -->|older or current| M[migrate step by step]
  M -->|a migration throws| B4[reason migration-failed]
  M --> S{schema}
  S -->|fails| B5[reason invalid]
  S -->|passes| OK[loaded]
  B & B2 & B3 & B4 & B5 --> L{longer than 256 KiB characters?}
  L -->|yes| T[reset notice too-large, no backup, start empty]
  L -->|no| W{slot already holds this raw text?}
  W -->|yes| R
  W -->|no, write slot| R[reset notice with backupKey, start empty]
  W -->|throws| F[backup-failed: start empty, key read-only]
```

| Notice | When | Afterwards |
|---|---|---|
| `reset` (with `reason` and `backupKey`) | The stored value could not be loaded | The raw text is under `backupKey` (a later bad value replaces it; the same value is not written again); the document starts empty and the next save replaces the original |
| `reset` with reason `too-large` and `backupKey` null | The unreadable value is longer than `MAX_BACKUP_CHARS` (256 KiB characters) | No backup, so unreadable or foreign values cannot fill the quota. The document starts empty and the next save replaces the original. A readable document is never affected by the cap |
| `backup-failed` | As `reset`, but writing the backup threw | The document starts empty and the key is read-only for the session, so the original is never overwritten |
| `save-failed` | `setItem` threw (quota exceeded, storage blocked), or a save of a read-only key was skipped | The value stays in memory. Reported once per key until a save of that key succeeds again; a read-only key reports its skipped saves once |
| `unavailable` | No storage (`null`) or `getItem` threw (private mode, storage disabled) | Everything stays in memory for the session. Reported once |

One slot per key bounds the backups to the key count times the cap. A practised item takes about 100 characters, so a real document stays far below 100 KB and the cap leaves room for about 2600 items per key. Backups of earlier formats (`french-fun/backup/<key>/<ISO time>`) are not pruned: the storage interface cannot list keys, and no released version wrote them.

`ProgressStore.notices()` returns every notice of the session, including those raised while loading the global
document when the store was created, before any subscriber existed. `subscribe` reports new notices and every
change.

A value that fails its schema when saved, or that `recordAnswer` or `updateSettings` would produce, is a bug: it
throws and the stored and in-memory values stay as they were.

## Several tabs

The store does not poll. The UI passes the key of the browser `storage` event to `reload(key)`; `null` (the other
tab cleared the storage) re-reads every loaded key. A key the store has not loaded is ignored. A reload re-reads
the key as on first use, with the same notices, and emits `changed`.

## Recording answers

`createProgressStore(storage, clock, applyAnswer)` takes the spaced-repetition update as a pure function
`AnswerUpdate = (state: { items, rules }, record: AnswerRecord, today: Day) => { items, rules }`, implemented by
the Leitner rules in `leitner.ts`. The store adds `record.xp` to the proefwerk's `xp` and to the global
`totalXp` (raising `bestXp` along when the total passes it), appends `record.typed.correct` to the typing history of `record.typed.exerciseId` when the record has
`typed` (an item's first typed answer in a round; the exercise's entry is created with 0 plays when it has none),
updates the global daily XP and streak with `addDailyXp`, the badge counters with `badgeAnswer` and today's quest
with `questAnswer`, saves both documents and emits `changed`. `recordAnswer` takes a third argument, the
`QuestContext`: the exercise the answer was given in (in a rule or mix round, that of the step's item) and the
proefwerk's `QuestCatalogue` (every exercise as `ExerciseInfo`: id, family, whether it can ask to type; and the rule
cards "Mijn fouten" can offer "Oefen dit" for), which the quest needs to choose and count. `recordRoundEnd(pwKey,
exerciseId, end)` counts a play of the exercise, counts the round toward today's quest with `questRoundEnd`, and
awards badges with `badgeRoundEnd` (see [Badges](#badges)); `end` carries the same catalogue and the round's `kind`
(`exercise`, `rule` or `mix`). `exerciseId` is null for a rule or mix round
([SESSION.md](SESSION.md#rounds-over-several-exercises)), which counts no play but awards badges and counts for the
quest the same way. The answer or round end that completes the quest adds `QUEST_REWARD_XP` to the total XP, to the
proefwerk's XP and to today's XP for the daily goal (see [Daily quest](#daily-quest)); at a round end this happens
before the badges are awarded, so the reward counts for the XP badges. `spendXp(pwKey, amount)` pays for a tip (see
[SESSION.md](SESSION.md#tips)): it subtracts the whole number `amount` from the global `totalXp` and from the
proefwerk's `xp`, each at most down to 0, saves both documents and emits `changed`. It leaves today's XP for the
daily goal and `bestXp` as they are: the goal and the unlocks count XP earned. Tips change no stored shape. `clock` gives the current time: `today`
is its local day.

## Daily goal and streak

The pure functions of `daily.ts` keep the daily goal and the streak, global over all proefwerken. Days are local
calendar days (`day.ts`).

- **Goal.** `DAILY_GOAL_XP` is 60 XP in one day, about one good round. A round of 10 items with every answer right
  earns on the proefwerk-1 content 67 to 80 XP on a vocabulary exercise, 60 on the theory quiz with choices only, 112
  to 135 on prepositions and 131 to 163 on conjugation (the lower figure for new items, the higher for items in
  box 3, which are typed more often).
- **`addDailyXp(state, xp, today)`** adds an answer's XP to `daily`, starting from 0 when `daily.day` is not today.
  The answer that brings today's XP to the goal counts the day: `streak.current` grows by 1 when `streak.last` is
  yesterday and is 1 otherwise, `last` becomes today and `best` keeps the maximum. A day is counted once; a clock
  that went back to before `last` leaves the streak as it is.
- **`dailyStatus(state, today)`** is what the home shows: today's XP, the goal, whether it is reached, the streak
  and the best. The streak shows `current` while `last` is today or yesterday and 0 after a missed day, so it is not
  shown as lost before today is over. The stored `current` is replaced only by the next counted day.
- **`roundDaily(before, after, today)`** compares the global progress at the start of a round with its end:
  `goalReachedThisRound` is true when today's goal was not reached before and is now (also for a round across
  midnight), `streak` is the streak after the round and `newBest` says the round made it the longest ever. Reaching
  the goal is exactly what extends the streak, so `goalReachedThisRound` is also the signal that the streak grew.
  The round summary shows a line for it.

## Badges

`badges.ts` defines every badge in `BADGES`: an id, an emoji icon, a Dutch name of one to four words, a one-sentence
Dutch description, its `levels` and a pure `value(stats)` over `BadgeStats` that the levels compare. A counting badge
has five levels, named *brons*, *zilver*, *goud*, *platina* and *diamant* (`LEVEL_NAMES`), each reached when the
value meets its threshold; the other badges have one level, reached while their condition holds. The highest level
reached is kept with the day it was reached; nothing lowers it. A badge with scope `proefwerk` is reached separately
in every proefwerk: its key is `<id>:<pwKey>`, the key of any other badge is its id.

| Icon | Name | Description | Value | Levels |
|---|---|---|---|---|
| 🎉 | Rondes | Rondes helemaal uitgespeeld, over alle proefwerken samen. | `rounds` | 1, 10, 25, 50, 100 |
| ⭐ | Foutloze rondes | Rondes met elk antwoord in één keer juist. | `perfectRounds` | 1, 5, 10, 25, 50 |
| 🎯 | Juist op rij | Antwoorden na elkaar juist, ook over rondes heen. | `run.best` | 10, 25, 50, 100, 200 |
| ⏱️ | 5 rondes per uur | Vijf rondes uitgespeeld binnen één uur. | the last 5 round ends lie within 60 minutes | one level |
| 🧭 | Alles geprobeerd | Van elke oefening van een proefwerk minstens één ronde uitgespeeld. | every exercise of the proefwerk has a play | one level |
| 📅 | Dagen op rij | Dagen na elkaar je dagdoel gehaald. | `streak.best` | 3, 7, 14, 30, 60 |
| 🔍 | Foutenjager | Fouten die je later in de ronde alsnog juist beantwoordt. | `corrected` | 20, 50, 100, 250, 500 |
| ⚡ | XP | Alle XP die je in totaal verdiend hebt, ook als je er tips mee kocht. | `bestXp` (tips do not lower it) | 100, 500, 1000, 2500, 5000 |
| 🎓 | Proefwerk-pro | Hoe ver je zwakste onderwerp van dit proefwerk staat. | scope `proefwerk`: the lowest progress share over its topics | 25%, 50%, 70%, 85%, 100% |

- **Counters.** `badgeAnswer(badges, outcome, repeat)` runs with every recorded answer: an outcome that does not count
  as a mistake in `OUTCOME_POLICY` extends `run.current` (and `run.best`), any other ends it. A run goes on over
  rounds and proefwerken, and every pair of a match step and every card of a sort step is an answer. A correct `repeat` answer (the item came back
  after a mistake on its first answer) adds one to `corrected`.
- **Awarding.** `badgeRoundEnd(global, pwKey, proefwerk, end, now, today)` runs at the end of a finished round, after
  its play is counted: it adds one to `rounds` (and to `perfectRounds` for a perfect round), appends `now` to
  `roundEnds` (keeping the last 5) and raises on `today` every badge whose level under the new stats (`badgeStats`)
  is above the stored one. A jump over several levels stores the highest. `rounds` is at least the sum of the plays
  of the round's proefwerk, which counted finished exercise rounds before the counter existed. `end` (`RoundEnd`)
  comes from the round screen: `perfect`, and the exercises (`ExerciseInfo`) and seeds of the whole proefwerk. A
  level whose counter was reached in a round the student stopped is reached at the next finished round.
- **Alles geprobeerd** counts the exercises the proefwerk has when the round ends. A rule or mix round plays items of
  several exercises but counts as none of their plays, so it neither earns the badge nor stands in for an exercise;
  it can still complete the badge when the plays were already there. An exercise added later does not
  take the badge away; until it is earned, a new exercise has to be played too.
- **Proefwerk-pro** uses the progress share of the topic rings (`progressOf`), not the stricter mastery: proefwerk 1
  has about 2000 items, and brons (25% on every topic) means about one correct answer per item, some 200 rounds of
  10. Diamant (every ring at 100%) takes four correct answers per item, about 800 rounds. The share can fall when
  content is added; the level reached stays.
- **Showing.** `badgeViews(earned, stats, pwKey)` lists every badge (the global ones and the proefwerk badge of
  `pwKey`) with the level reached, its name, the day, and for a counting badge below diamant the next level: its
  name, its goal in Dutch (`goal`, e.g. *50 juist op rij*) and the value now and the threshold in short form (`format`:
  *37* and *50*, or *37%* and *50%*). The home builds `stats` with `badgeStats` from the global progress and its
  proefwerk. `newBadges(before, after, pwKey)` lists the badges whose level rose in between, each with its title and
  the level reached (`levelTitle`: *Juist op rij (zilver)*); the round summary compares the start of the round with
  its end, and a non-empty list makes Coco celebrate.

## Daily quest

`quest.ts` keeps the daily quest (*Dagopdracht*), global over all proefwerken. Each quest has an id, an emoji icon, a
goal and a Dutch task; `QUESTS` lists the eleven of them in the order the days go through them.

| Id | Icon | Task | Goal | Counts | Can be chosen when |
|---|---|---|---|---|---|
| `oefeningen` | 🧩 | Speel een ronde in 3 verschillende oefeningen | 3 | distinct exercises with a finished round today, over all proefwerken | the proefwerk has 3 exercises |
| `xp-woordenschat` | 📚 | Verdien 40 XP met woordenschat | 40 | XP of answers in exercises of family `woordenschat` | the proefwerk has such an exercise |
| `typen` | ⌨️ | Typ 10 antwoorden juist zonder tip | 10 | first typed answers that are exact or an alternative, without a tip (a tiles answer is not typed) | an exercise can ask to type |
| `foutloos` | ⭐ | Speel een ronde zonder fouten | 1 | a finished round (a rule or mix round too) with every first answer right | always |
| `xp-werkwoorden` | ✍️ | Verdien 50 XP met werkwoorden vervoegen | 50 | XP of answers in exercises of family `werkwoorden` | the proefwerk has such an exercise |
| `op-rij` | 🎯 | Geef 8 juiste antwoorden op rij | 8 | the longest run today of answers that are no mistake (`OUTCOME_POLICY`; every match pair is an answer) | always |
| `xp-spreken` | 💬 | Verdien 40 XP met spreekoefeningen | 40 | XP of answers in exercises of family `spreken` | the proefwerk has such an exercise |
| `fouten` | 🔧 | Oefen een regel uit "Mijn fouten" | 1 | a finished rule round (*Oefen dit*) | "Mijn fouten" lists a rule with items to practise |
| `rondes` | 🏁 | Speel 3 rondes uit | 3 | finished rounds, rule and mix rounds included | always |
| `herhalen` | 🔁 | Speel nog eens een ronde van "<exercise>" | 1 | a finished round of the target exercise | an exercise was practised `STALE_AFTER_DAYS` (7) days ago or longer |
| `xp-theorie` | 📘 | Verdien 30 XP met theorie | 30 | XP of answers in exercises of family `theorie` | the proefwerk has such an exercise |

- **Rule and mix rounds.** A rule or mix round plays the items of several exercises: each answer counts for the
  exercise of its item, so its XP goes to that exercise's family and it counts for `typen` and `op-rij` as any answer.
  The round itself is no round of an exercise: it counts for `rondes` and `foutloos`, not for `oefeningen` or
  `herhalen`; only a rule round counts for `fouten`. `RoundEnd.kind` (`exercise`, `rule` or `mix`) tells them apart,
  and `questRoundEnd` throws when it disagrees with the exercise id (set exactly for kind `exercise`). "Mijn fouten" is ranked with
  `rankMistakes` (see [Mijn fouten](#mijn-fouten)) over the rule cards that some exercise's items practise
  (`QuestCatalogue.ruleIds`), so `fouten` is chosen only when there is a rule to practise.
- **Families.** `exerciseFamily(generator)`: `vocab` is `woordenschat`, `conjugation` is `werkwoorden`, `phrases` is
  `spreken`, `theory` and `theory-auto` are `theorie`; the other generators have none.
- **Choice.** `questIndex(day)` is the number of days since 1970-01-01 modulo the number of quests, so consecutive
  days get consecutive quests and the same day always the same one, without stored randomness. `chooseQuest(day,
  options)` starts there and takes the first quest, in the order of `QUESTS`, that can be done in the proefwerk of
  `options` (its exercises and their stored progress); a proefwerk without exercises has no quest. The target of
  `herhalen` is the exercise of that proefwerk whose `last` day is the oldest. A never practised exercise is no
  target: the quest is about coming back.
- **Fixed for the day.** The first answer or round end of a day stores the chosen quest with `day`. From then on
  `todayQuest` returns the stored quest, so practising cannot change today's quest (playing the target of `herhalen`
  would make it impossible otherwise). Before that the home shows what `chooseQuest` gives for its proefwerk, with
  nothing counted. A stored quest of an earlier day is replaced, so only what happens today counts; a round across
  midnight counts its later answers toward the new day.
- **Counting.** `questAnswer(quest, answer, family)` runs with every recorded answer, `questRoundEnd(quest, pwKey,
  exerciseId, kind, perfect)` with every finished round. XP quests count the answer's XP as recorded, combo and
  discovery bonuses included. The count stops at the goal; a done quest no longer changes.
- **Reward.** `questCompleted(before, after)` is true for the change that reaches the goal; the store then adds
  `QUEST_REWARD_XP` (20). It is paid once per day, as `done` stays set.
- **Showing.** `questView(stored, today, options, titles)` is what the home shows: icon, task, count, goal, done and
  reward. The target of `herhalen` is named by its title in its own proefwerk; on the home of another proefwerk the
  task says to play a round in the other proefwerk. `roundQuest(before, after, today)` compares the start of a round
  with its end: the summary line and the mascot's proud cue.

## Coco's wardrobe

`coco.ts` holds the catalogue of what Coco can wear and do, the scenes it can stand in and the titles it can carry,
global over all proefwerken. Each item has an id, a name (Dutch; French for a title) and an unlock condition: the
highest total XP (`bestXp`) reaching a number, a level of a badge reached (a proefwerk badge in any proefwerk), free
for the colour and dance Coco starts with, or a price in the shop. What is unlocked by XP and badges is derived from
the global progress whenever it is needed and never stored; as `bestXp` never falls and badge levels are kept,
nothing is ever locked again. What was bought is stored in `bought` and stays bought.

| Item | Kind | Unlocked by |
|---|---|---|
| Baret | head | Achievement *Rondes (brons)* |
| Koptelefoon | head | Achievement *Juist op rij (brons)* |
| Bloem | head | Achievement *Alles geprobeerd* |
| Koksmuts | head | 800 XP |
| Feesthoedje | head | Achievement *5 rondes per uur* |
| Kroon | head | Achievement *Dagen op rij (zilver)* |
| Zonnebril | eyes | 200 XP |
| Bril | eyes | Achievement *Foutenjager (brons)* |
| Sjaal (blue-white-red) | neck | 50 XP |
| Strikje | neck | Achievement *Foutloze rondes (brons)* |
| Medaille | neck | 2500 XP |
| Klassiek | colour | free |
| Zonnig | colour | 300 XP |
| Munt | colour | 600 XP |
| Lavendel | colour | 1200 XP |
| Goud | colour | Achievement *Proefwerk-pro (brons)* |
| Dansje | dance | free |
| Pirouette | dance | 400 XP |
| Salto | dance | Achievement *Juist op rij (zilver)* |
| Kraaien | dance | 1500 XP |
| Weide | background | Achievement *Rondes (zilver)* |
| Strand | background | Achievement *Foutloze rondes (goud)* |
| Parijs | background | Achievement *Rondes (goud)* |
| Bergen | background | Achievement *Juist op rij (goud)* |
| Lavendelveld | background | Achievement *Foutenjager (goud)* |
| Sterrenhemel | background | Achievement *Dagen op rij (goud)* |
| Regenboog | background | Achievement *Foutloze rondes (platina)* |
| Vuurwerk | background | Achievement *Rondes (diamant)* |
| Bonnet | head | shop, 1600 XP |
| Hartjesbril | eyes | shop, 1600 XP |
| Flamingo | colour | shop, 2000 XP |
| Kepie | head | shop, 3000 XP |
| Monocle | eyes | shop, 3000 XP |
| Bakkerij | background | shop, 4000 XP |
| Cancan | dance | shop, 4000 XP |
| Piratenhoed | head | shop, 5000 XP |
| Nacht | colour | shop, 6000 XP |
| Breakdance | dance | shop, 7000 XP |
| Gouden ketting | neck | shop, 8000 XP |
| Mont-Saint-Michel | background | shop, 10000 XP |

The titles are all sold in the shop. Coco carries at most one, shown as *Coco, le Petit Génie*:

| Title | Meaning | Price |
|---|---|---|
| *le Petit Croissant* | de kleine croissant | 600 XP |
| *Monsieur Baguette* | meneer Stokbrood | 800 XP |
| *le Chef Fromage* | de kaaschef | 1000 XP |
| *le Capitaine Accent* | kapitein Accent | 1500 XP |
| *le Petit Génie* | het kleine genie | 2000 XP |
| *le Maître des Articles* | de meester van de lidwoorden | 2500 XP |
| *le Champion du Vocabulaire* | de kampioen woordenschat | 3000 XP |
| *le Roi des Verbes* | de koning van de werkwoorden | 4000 XP |
| *le Prince de Paris* | de prins van Parijs | 5000 XP |
| *le Professeur* | de leraar | 6000 XP |
| *la Star de la Classe* | de ster van de klas | 8000 XP |
| *l'Empereur du Français* | de keizer van het Frans | 12000 XP |

A round earns some 60 to 160 XP, so the first round unlocks the beret and the scarf, the first session usually the
sunglasses, the bow tie or the headphones too, and the XP items follow over the weeks up to 2500 XP; the crown
needs a streak of 7 days and *Goud* a proefwerk with every topic at 25%. The backgrounds are for the higher badge
levels: *Weide* comes after 10 rounds, the others with the gold level of a badge (25 rounds, 10 perfect rounds, 50
right in a row, 100 corrected mistakes, a 14-day streak) and later the platinum and diamond levels (25 perfect
rounds, 100 rounds). Coco starts without a background.

The shop items can only be bought: nothing else unlocks them. Together they cost some 110000 XP, so a student who
earns a few thousand XP a week saves for days for the cheapest and for weeks for the most expensive.

- **Conditions.** `isUnlocked(item, state)` evaluates an item's condition (a shop item: whether it is in
  `bought`); `unlockText(unlock)` is its short Dutch form for the wardrobe (*Bij 800 XP*, *Achievement: Dagen op rij
  (zilver)*, *Te koop: 1600 XP*).
- **Announcing.** `newUnlocks(before, after)` lists what a round opened between two states, in the order of the
  catalogue, without the shop items: the round summary compares the start of the round with its end, as for the
  badges.
- **Buying.** `buy(purse, id)` subtracts the item's price from `totalXp` and adds the id to `bought`; it throws for
  an item the shop does not sell, one already bought, or one `totalXp` cannot pay. The store's `buy(id)` applies it
  to the global document, saves it and emits `changed`. Buying never lowers `bestXp` or a proefwerk's `xp`: the shop
  is global.
- **Wearing.** `changeOutfit(outfit, change, state)` puts an accessory on its anchor (replacing the one there) or
  takes it off, chooses the colour or the dance, puts a background behind Coco or takes it away, or gives Coco a
  title or takes it away; it throws for a locked item or an accessory of another anchor. The store's
  `changeOutfit(change)` applies it to the global document, saves it and emits `changed`. `tryOn(outfit, change)`
  makes the same change without the unlock check: the outfit Coco shows while the student tries on a shop item.
- **Marking as seen.** An item earned with XP or a badge is new from its unlock until the student taps it in the
  wardrobe; a free item and a bought one never are. `markSeen(seen, id, state)` adds the id to `seenUnlocks`; it
  throws for an item not earned with XP or a badge or not unlocked. The store's `markSeen(id)` applies it to the
  global document, saves it and emits `changed`; an id already seen changes nothing. `earnedUnlocks(state)` lists the
  unlocked items earned with XP or a badge, for the migration to version 10.
- **Showing.** `wardrobeSections(global)` is what the panel *Coco aankleden* shows: the sections with every item,
  whether it is unlocked and chosen, its condition, for a shop item not bought yet its price and the XP `totalXp`
  still lacks (`forSale`), whether it is new (`isNew`: unlocked, earned with XP or a badge, not in `seenUnlocks`),
  and the change a tap makes. `titleOf(outfit)` is the title Coco carries.

## Spaced repetition

Items and rules each sit in one of five Leitner boxes. Box 1 holds what is new or was just missed; an item or rule
in a box is due again a fixed number of local days after it was last answered:

| Box | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Due after (days) | 0 | 1 | 2 | 4 | 7 |

An item or rule is due when `due <= today`. An item in box 4 or higher counts as mastered (see
[Progress and mastery](#progress-and-mastery)).

```mermaid
stateDiagram-v2
  direction LR
  [*] --> B2: correct
  [*] --> B1: mistake
  B1 --> B2: correct
  B2 --> B3: correct
  B3 --> B4: correct
  B4 --> B5: correct
  B5 --> B5: correct
  B2 --> B1: mistake
  B3 --> B1: mistake
  B4 --> B1: mistake
  B5 --> B1: mistake
```

### Updating after an answer

`leitnerUpdate` is the `AnswerUpdate` the store is created with. The round passes a record for every answer;
a record with `repeat: true` (a further answer to an item already answered in the round) adds its XP but
`leitnerUpdate` returns the state unchanged, so it changes no box or counter.

- **Item.** `exact` and `alternative` move it up one box (at most 5); every outcome that counts as a mistake in
  `OUTCOME_POLICY` (`accent`, `diagnosis`, `typo`, `wrong`) puts it in box 1. An unseen item starts in box 1, so a
  first correct answer puts it in box 2. `seen` counts every answer, `wrong` every mistake.
- **After the second tip** (`record.hints === 2`) a correct answer is not known yet: the item stays in its box (an
  unseen one in box 1), due again by that box's interval, `seen` + 1, `wrong` unchanged, and its rules are left as
  after a mistake that did not diagnose them. A correct answer after only the first tip counts as correct; a mistake
  after tips is a mistake.
- **Rules.** Each rule the item practises and each rule the checker diagnosed (`brokenRules`, also those of an
  `accent` answer) is looked at:
  - diagnosed: box 1, due today, `wrong` + 1;
  - correct answer: `right` + 1, and up one box unless the rule's `last` is today. `last` is the day the box last
    changed, so a rule moves up at most once per local day and a rule missed today stays in box 1 until tomorrow;
  - a mistake that did not diagnose the rule: unchanged, as it says nothing about the rule.

### Progress and mastery

Both count the distinct seed keys of the given seeds (of the topic, when given). Pass the seeds of every exercise of
the proefwerk; an item that two exercises share counts once.

- **Progress** is what every bar and ring of the UI shows, so each correct answer moves it.
  `progressOf(seeds, progress, topic?)` returns `{ practised, total, share }`: `share` is the average over the seeds
  of `boxProgress(box)`, `practised` the number of seeds with a stored item.

  | Box | unseen | 1 | 2 | 3 | 4 | 5 |
  |---|---|---|---|---|---|---|
  | `boxProgress` | 0 | 0 | 0.25 | 0.5 | 0.75 | 1 |

- **Mastery** is the stricter measure: `masteryOf(seeds, progress, topic?)` returns
  `{ mastered, total, share }`, with `mastered` the seeds in box `MASTERED_BOX` (4) or higher ("onder de knie").

### Choosing the seeds of a round

`selectSeeds({ seeds, progress, today, rng, n, filter })` in `src/core/session/select.ts` keeps the seeds that match
`filter.topic` and `filter.rule`, drops duplicate keys, and fills up to `n` slots in this order:

1. due seeds, lowest box first, then most overdue;
2. seen, not yet due seeds that train a weak rule (a rule in box 1 or 2 with `wrong > 0`), lowest box first, then
   answered longest ago, at most `round(n * 0.3)` of them;
3. unseen seeds, those training a weak rule first, at most `ceil(n / 2)` of them;
4. the other seen seeds, lowest box first, then answered longest ago, so free practice never runs dry;
5. the remaining unseen seeds, so a round on a mostly new pool is still full.

While unseen seeds are left, steps 1 and 2 leave `round(n * 0.3)` slots free for them (3 in a round of 10, fewer
when fewer unseen seeds are left). A rule stays weak until it has been answered right on two days, and one rule can
cover a large part of a pool, so without this share a student who makes mistakes would be asked the same few items
round after round and never reach the rest of the exercise. The mix round turns this share off
(`reserveUnseen: false`), as it puts due items first over all its exercises itself.

The cap in step 3 keeps new items to at most half a round while there is material to review; it never leaves a
round short. Ties within a tier are broken at random and the chosen seeds are shuffled, both with the injected
`rng`, so a selection is reproducible from the rng seed and the day.

## Mijn fouten

The proefwerk home lists the rules the student struggles with (`src/core/progress/mistakes.ts`).
`mistakeScore(rule, today)` rates one rule's progress:

```
score = wrong x (box 1: 1, box 2: 0.5) x 0.5 ^ (days since last / 7)
```

and is 0 for a rule with `wrong = 0`, in box 3 or higher (back on track), or whose `last` (the day its box last
changed, the day of the last mistake for box 1) is more than 28 days ago. `rankMistakes(rules, ruleIds, today)`
keeps the rules of `ruleIds` (the proefwerk's rule cards) with a score above 0, highest score first, then most
mistakes, then in the order of the cards, at most 5 (`MISTAKES_SHOWN`). A rule therefore leaves the list once two
correct days have moved it to box 3, or after four weeks without a change.

## Adding a migration

Change a stored shape only with a version bump. For a document at version `n`:

1. Leave `tests/fixtures/storage/<global|progress>-v<n>.json` as it is: it is what devices hold today.
2. Change the schema and set `version` to `n + 1` (`GLOBAL_DOC_VERSION` or `PROEFWERK_DOC_VERSION`).
3. Add `migrations[n]`: a function from version `n` data to version `n + 1` data. Validate its input with the old
   shape and throw when it does not match; a throwing migration leads to a `reset` with reason `migration-failed`.
   Keep every older migration: a device may still hold version 1.
4. Add `tests/fixtures/storage/<name>-v<n + 1>.json`. `tests/progress-fixtures.test.ts` loads every fixture from
   version 1 to the current one and expects no notice; `loadDoc` throws when a migration in the chain is missing.

A schema change that an existing fixture no longer matches fails that test, so a change without a version bump
cannot go unnoticed.
