<script lang="ts">
  import MixedText from './MixedText.svelte'
  import { onDestroy, untrack } from 'svelte'
  import { mulberry32 } from '../core/generators/index.ts'
  import { localDay, newBadges, newUnlocks, QUEST_REWARD_XP, roundDaily, roundQuest } from '../core/progress/index.ts'
  import type { AnswerRecord, GlobalProgress } from '../core/progress/index.ts'
  import { comboMultiplier, hintOffer, summary } from '../core/session/index.ts'
  import type { Response } from '../core/session/index.ts'
  import { createRoundSounds } from './audio/round-sounds.ts'
  import { comboLabel, discoveryLabel, multiplierText } from './bonus.ts'
  import { matchVerdict } from './feedback/messages.ts'
  import { speaker } from './audio/speaker.svelte.ts'
  import { canListen } from './audio/speech.ts'
  import ErrorScreen from './ErrorScreen.svelte'
  import FeedbackPanel from './feedback/FeedbackPanel.svelte'
  import HintPanel from './feedback/HintPanel.svelte'
  import RoundSummary from './feedback/RoundSummary.svelte'
  import SortFeedback from './feedback/SortFeedback.svelte'
  import ChatThread from './interactions/ChatThread.svelte'
  import ChoiceInteraction from './interactions/ChoiceInteraction.svelte'
  import ListenInteraction from './interactions/ListenInteraction.svelte'
  import MatchInteraction from './interactions/MatchInteraction.svelte'
  import PromptView from './interactions/PromptView.svelte'
  import SortInteraction from './interactions/SortInteraction.svelte'
  import TilesInteraction from './interactions/TilesInteraction.svelte'
  import TypeInteraction from './interactions/TypeInteraction.svelte'
  import {
    chatAnswer,
    matchResponse,
    matchScore,
    playAnswer,
    listenText,
    playHint,
    playedExerciseId,
    playListening,
    playNext,
    playRetype,
    questContext,
    roundProgress,
    roundEnd,
    rulesById,
    sortResponse,
    sortRuleCards,
    sortScore,
    startPlay,
    startSourceRound,
    stepBaseXp,
    stepAnnouncement,
    stepCombo,
    stepView,
    stepXp,
    type Play,
    type RoundSource,
  } from './round-view.ts'
  import type { MatchPair } from './interactions/match.ts'
  import type { SortPlacement } from './interactions/sort.ts'
  import Mascot from './mascot/Mascot.svelte'
  import { IDLE, onAnswer, onRoundEnd } from './mascot/mascot.ts'
  import type { RoundExtras } from './mascot/mascot.ts'
  import { pickPhrase } from './state/mascot.ts'
  import type { LoadedProefwerk } from './state/content.ts'
  import { progress } from './state/progress.svelte.ts'
  import XpTotal from './XpTotal.svelte'

  /**
   * One round of an exercise or of one rule, from the first question to the summary. Every answer's progress is
   * saved as soon as it is judged; a finished round of an exercise also counts as its play. The parent keys this
   * screen per source, so a new route starts a new round.
   */
  let { loaded, source, onBack }: { loaded: LoadedProefwerk; source: RoundSource; onBack: () => void } = $props()

  /** A bug in the content or the code: the round cannot go on. */
  let failure = $state<{ error: unknown } | null>(null)
  let play = $state.raw<Play | null>(null)
  /** The global progress when the round started: the summary compares it with the end to see the goal reached. */
  let startGlobal = $state.raw<GlobalProgress>(progress.global)
  let confirmingStop = $state(false)
  let stayButton: HTMLButtonElement | undefined = $state()
  let sounds = createRoundSounds()
  let mascot = $state.raw(IDLE)

  const rules = $derived(rulesById(loaded.content.rules))
  /** A French voice can read the items and sound is on: typed steps can be listen steps. */
  const listening = $derived(canListen(speaker.available, progress.global.settings))
  const round = $derived(play?.round)
  const view = $derived(play !== null && play.round.phase !== 'done' ? stepView(play) : null)
  const bar = $derived(round === undefined ? null : roundProgress(round))
  const announcement = $derived(play === null ? '' : stepAnnouncement(play))
  /** The combo the streak so far stands for; the next correct step earns at least this. */
  const combo = $derived(round === undefined ? 1 : comboMultiplier(round.streak))
  /** What the finished round did to the daily goal and streak; also the signal for the mascot's proud mood. */
  const daily = $derived(round?.phase === 'done' ? roundDaily(startGlobal, progress.global, localDay(new Date())) : null)
  /** The badge levels the finished round reached, for the summary; non-empty is the signal for the mascot's celebrating mood. */
  const earnedBadges = $derived(
    round?.phase === 'done' ? newBadges(startGlobal.badges.earned, progress.global.badges.earned, loaded.pwKey) : [],
  )
  /** What the finished round unlocked for Coco, for the summary; non-empty also makes the mascot celebrate. */
  const unlocked = $derived(round?.phase === 'done' ? newUnlocks(startGlobal, progress.global) : [])
  /** The finished round completed today's quest: the summary announces its reward. */
  const questDone = $derived(
    round?.phase === 'done' && roundQuest(startGlobal.quest, progress.global.quest, localDay(new Date())),
  )
  const offer = $derived(
    play === null || play.round.phase !== 'ask'
      ? null
      : hintOffer(play.round, stepBaseXp(play, loaded.exercises), progress.global.totalXp),
  )

  function guarded(action: () => void): void {
    try {
      action()
    } catch (error) {
      failure = { error }
    }
  }

  function newRound(): void {
    guarded(() => {
      const now = new Date()
      startGlobal = progress.global
      play = startPlay(
        startSourceRound(source, loaded.exercises, {
          progress: progress.proefwerk(loaded.pwKey),
          today: localDay(now),
          rng: mulberry32(now.getTime()),
          onlyTyping: progress.global.settings.onlyTyping,
          canListen: listening,
        }),
      )
      sounds = createRoundSounds()
      speaker.cancel()
      confirmingStop = false
      mascot = IDLE
      readListenStep(play)
    })
  }

  /**
   * Reads the French of a listen step that has just appeared, once. Called from the click that showed it: Safari on
   * iOS and Chrome start speech only from a user gesture.
   */
  function readListenStep(shown: Play): void {
    const french = listenText(shown)
    if (french !== null) speaker.speak(french)
  }

  // A voice that turns up late, or the sound switched off or on, changes the listen steps not answered yet.
  $effect(() => {
    const can = listening
    untrack(() => {
      if (play !== null) play = playListening(play, can)
    })
  })

  newRound()

  /** Saves the records of the step just answered in `answered`; the step's exercise counts for the daily quest. */
  function save(answered: Play, records: readonly AnswerRecord[]): void {
    const context = questContext(answered, loaded.exercises, loaded.content.rules)
    for (const record of records) progress.store.recordAnswer(loaded.pwKey, record, context)
  }

  function respond(response: Response): void {
    guarded(() => {
      if (play === null) return
      const result = playAnswer(play, response, stepBaseXp(play, loaded.exercises), rules)
      play = result.play
      save(result.play, result.records)
      sounds.answered(play.round.outcomes.slice(play.stepStart), play.round.streak)
      const answered = stepView(play)
      if (answered.kind === 'single') speaker.afterAnswer(answered.french)
      mascot = onAnswer(play, pickPhrase)
    })
  }

  function onhint(): void {
    guarded(() => {
      if (play === null) return
      const bought = playHint(play, stepBaseXp(play, loaded.exercises), rules)
      play = bought.play
      progress.store.spendXp(loaded.pwKey, bought.cost)
    })
  }

  function onretype(text: string): void {
    guarded(() => {
      if (play !== null) play = playRetype(play, text)
    })
  }

  function oncontinue(): void {
    guarded(() => {
      if (play === null) return
      speaker.cancel()
      play = playNext(play)
      readListenStep(play)
      if (play.round.phase === 'done') {
        progress.store.recordRoundEnd(
          loaded.pwKey,
          playedExerciseId(source),
          roundEnd(play.round, source.kind, loaded.exercises, loaded.content.rules),
        )
        const extras: RoundExtras = {
          newUnlock: newUnlocks(startGlobal, progress.global).length > 0,
          newBadge: newBadges(startGlobal.badges.earned, progress.global.badges.earned, loaded.pwKey).length > 0,
          goalReached: roundDaily(startGlobal, progress.global, localDay(new Date())).goalReachedThisRound,
          questDone: roundQuest(startGlobal.quest, progress.global.quest, localDay(new Date())),
        }
        sounds.ended(summary(play.round), extras)
        mascot = onRoundEnd(summary(play.round), pickPhrase, extras)
      } else {
        mascot = IDLE
      }
    })
  }

  function oncheck(pairs: MatchPair[]): void {
    guarded(() => {
      if (play !== null) respond(matchResponse(play, pairs))
    })
  }

  function onsort(placements: SortPlacement[]): void {
    guarded(() => {
      if (play !== null) respond(sortResponse(play, placements))
    })
  }

  onDestroy(() => speaker.cancel())

  $effect(() => {
    if (confirmingStop) stayButton?.focus()
  })
</script>

{#snippet heading()}
  <h1 class="title">
    {#if source.kind === 'exercise'}
      <span aria-hidden="true">{source.exercise.icon}</span>
      {source.exercise.title}
      {#if source.topic !== null}<span class="topic">{source.topic.label}</span>{/if}
    {:else if source.kind === 'rule'}
      <span aria-hidden="true">🎯</span>
      Oefen dit
      <span class="topic"><MixedText text={source.rule.title} /></span>
    {:else}
      <span aria-hidden="true">🎲</span>
      Mix
      {#if source.topic !== null}<span class="topic">{source.topic.label}</span>{/if}
    {/if}
  </h1>
{/snippet}

{#if failure !== null}
  <ErrorScreen error={failure.error} />
{:else if play !== null && round !== undefined && bar !== null}
  {#if round.steps.length === 0}
    {@render heading()}
    <div class="card">
      {#if source.kind === 'exercise'}
        <p>Voor dit onderwerp staan er in deze oefening nog geen vragen klaar. Kies een ander onderwerp of een andere oefening.</p>
      {:else if source.kind === 'rule'}
        <p>Voor deze regel staan er nog geen vragen klaar. Kies een oefening op het overzicht.</p>
      {:else}
        <p>Voor dit onderwerp staan er nog geen vragen klaar. Kies een ander onderwerp op het overzicht.</p>
      {/if}
      <button type="button" class="button" onclick={onBack}>Terug</button>
    </div>
  {:else if round.phase === 'done'}
    <div class="mascot-row"><Mascot mood={mascot.mood} phrase={mascot.phrase} outfit={progress.global.coco} scene named /></div>
    <RoundSummary
      summary={summary(round)}
      {daily}
      questReward={questDone ? QUEST_REWARD_XP : null}
      badges={earnedBadges}
      {unlocked}
      {rules}
      onagain={newRound}
      onhome={onBack}
    />
  {:else if view !== null}
    <div class="top">
      <div class="head-row">
        {@render heading()}
        <div class="pills">
          <XpTotal xp={progress.global.totalXp} />
          {#if round.discovery > 1}
            <span class="pill discovery" title={discoveryLabel(round.discovery)}>
              <span aria-hidden="true">🧭 {multiplierText(round.discovery)}</span>
              <span class="visually-hidden">{discoveryLabel(round.discovery)}</span>
            </span>
          {/if}
        </div>
      </div>
      <div class="bar-row">
        <div
          class="progress"
          role="progressbar"
          aria-label="Voortgang van de ronde"
          aria-valuemin={0}
          aria-valuemax={bar.total}
          aria-valuenow={bar.done}
          aria-valuetext="Vraag {bar.current} van {bar.total}"
        >
          <div class="fill" style:width="{(bar.done / bar.total) * 100}%"></div>
        </div>
        <span class="count" aria-hidden="true">{bar.current}/{bar.total}</span>
        {#if combo > 1}
          <span class="pill combo" title={comboLabel(combo)}>
            <span aria-hidden="true">🔥 {multiplierText(combo)}</span>
            <span class="visually-hidden">{comboLabel(combo)}</span>
          </span>
        {/if}
        {#if !confirmingStop}
          <button type="button" class="stop" onclick={() => (confirmingStop = true)}>Stoppen</button>
        {/if}
      </div>
      {#if confirmingStop}
        <div class="card confirm" role="group" aria-label="Stoppen met deze ronde">
          <p>Wil je stoppen? Wat je al hebt beantwoord, is bewaard.</p>
          <div class="confirm-actions">
            <button type="button" class="button button-secondary" onclick={onBack}>Ja, stoppen</button>
            <button type="button" class="button" bind:this={stayButton} onclick={() => (confirmingStop = false)}>
              Verder oefenen
            </button>
          </div>
        </div>
      {/if}
    </div>

    {#key round.index}
      <section class="card question" aria-label="Vraag {bar.current} van {bar.total}">
        {#if view.kind === 'single'}
          {#if view.chat && view.prompt.kind === 'reply'}
            <ChatThread
              text={view.prompt.text}
              nl={view.prompt.nl}
              situation={view.prompt.situation}
              answer={chatAnswer(play)}
              reaction={view.answered ? mascot : null}
              outfit={progress.global.coco}
            />
          {:else}
            <PromptView prompt={view.prompt} fill={view.filled} typed={view.interaction === 'type'} />
          {/if}
          {#if view.interaction === 'type'}
            {#if !view.answered}
              <TypeInteraction prefix={view.answerPrefix} refocus={play.round.hints} onsubmit={(text) => respond({ kind: 'text', text })} />
            {/if}
          {:else if view.interaction === 'listen'}
            <ListenInteraction
              french={view.french}
              prefix={view.answerPrefix}
              answered={view.answered}
              refocus={play.round.hints}
              onsubmit={(text) => respond({ kind: 'text', text })}
            />
          {:else if view.interaction === 'tiles'}
            {#if !view.answered}
              <TilesInteraction tiles={view.tiles} disabled={confirmingStop} oncheck={(order) => respond({ kind: 'tiles', order })} />
            {/if}
          {:else}
            <ChoiceInteraction
              options={view.options}
              disabled={view.answered || confirmingStop}
              selected={view.selected}
              correctIndex={view.correctIndex}
              removed={view.removed}
              bubbles={view.chat}
              onanswer={(index) => respond({ kind: 'option', index })}
            />
          {/if}
          {#if !view.answered}
            <HintPanel
              {offer}
              explanation={play.explanation}
              masked={view.masked}
              interaction={view.interaction}
              disabled={confirmingStop}
              onbuy={onhint}
            />
          {/if}
        {:else if view.kind === 'sort'}
          <p class="instruction">Sleep elke kaart naar de juiste groep. Tikken kan ook: eerst de kaart, dan de groep.</p>
          <SortInteraction
            cards={view.cards}
            groups={view.groups}
            results={view.results}
            disabled={confirmingStop}
            cardLang={view.cardLang}
            oncheck={onsort}
          />
        {:else}
          <p class="instruction">
            Sleep elke Franse kaart naar het woord dat erbij hoort. Tikken kan ook: eerst de kaart, dan de plek.
          </p>
          <MatchInteraction
            left={view.left}
            right={view.right}
            results={view.results}
            disabled={confirmingStop}
            leftLang={view.leftLang}
            rightLang={view.rightLang}
            {oncheck}
          />
        {/if}
      </section>

      {#if view.kind !== 'single' || !view.chat}
        <div class="mascot-row"><Mascot mood={mascot.mood} phrase={mascot.phrase} outfit={progress.global.coco} /></div>
      {/if}

      {#if view.answered}
        {@const xp = stepXp(play)}
        {@const earnedCombo = stepCombo(play)}
        {#if xp > 0}
          <p class="xp">
            +{xp} XP
            {#if earnedCombo > 1}<span class="xp-bonus" title={comboLabel(earnedCombo)}>🔥 {multiplierText(earnedCombo)}</span>{/if}
            {#if round.discovery > 1}
              <span class="xp-bonus" title={discoveryLabel(round.discovery)}>🧭 {multiplierText(round.discovery)}</span>
            {/if}
          </p>
        {/if}
        {#if play.feedback !== null && view.kind === 'single'}
          <FeedbackPanel
            feedback={play.feedback}
            interaction={view.interaction}
            promptKind={view.prompt.kind}
            phraseIndex={round.index}
            retype={round.phase === 'retype'}
            retypeRejected={play.retypeRejected}
            answerPrefix={view.answerPrefix}
            french={view.french}
            {onretype}
            {oncontinue}
          />
        {:else if view.kind === 'match'}
          {@const score = matchScore(play)}
          <section class="card match-done">
            {#if score.correct === score.pairs}
              <p class="verdict"><span aria-hidden="true">✔</span> {matchVerdict(score.correct, score.pairs)}</p>
            {:else}
              <p class="verdict partial">{matchVerdict(score.correct, score.pairs)}</p>
              <p>De andere woorden komen straks nog eens terug.</p>
            {/if}
            <button type="button" class="button continue" onclick={oncontinue}>Verder</button>
          </section>
        {:else if view.kind === 'sort'}
          {@const score = sortScore(play)}
          <SortFeedback correct={score.correct} total={score.cards} cards={sortRuleCards(play, rules)} {oncontinue} />
        {/if}
      {/if}
    {/key}
  {/if}
  <!-- Present from the first step on, so screen readers announce each verdict as it is written in. -->
  <p class="visually-hidden announcer" aria-live="polite">{announcement}</p>
{/if}

<style>
  .title {
    font-size: 1.25rem;
    margin-bottom: 0.5rem;
  }

  .topic {
    display: block;
    font-size: 1rem;
    font-weight: 400;
    color: var(--color-muted);
  }

  .top {
    margin-bottom: 1rem;
  }

  .head-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .pills {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.375rem;
  }

  .pill {
    padding: 0.25rem 0.625rem;
    border-radius: 999px;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
    font-weight: 700;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .combo {
    font-size: 0.875rem;
  }

  .xp-bonus {
    margin-left: 0.25rem;
    font-size: 0.875rem;
  }

  .bar-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .progress {
    flex: 1;
    height: 0.75rem;
    border-radius: 999px;
    background: var(--color-border);
    overflow: hidden;
  }

  .fill {
    height: 100%;
    border-radius: 999px;
    background: var(--color-primary);
    transition: width 0.3s ease;
  }

  .count {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--color-muted);
    font-variant-numeric: tabular-nums;
  }

  .stop {
    min-height: 2.75rem;
    padding: 0.25rem 0.75rem;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: var(--color-surface);
    color: var(--color-text);
    font-weight: 600;
    cursor: pointer;
  }

  .stop:hover {
    border-color: var(--color-primary);
  }

  .confirm {
    margin-top: 0.75rem;
  }

  .confirm-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  .question {
    margin-bottom: 1rem;
  }

  .mascot-row {
    margin-bottom: 0.75rem;
  }

  .instruction {
    color: var(--color-muted);
  }

  .xp {
    width: fit-content;
    margin: 0 0 0.75rem auto;
    padding: 0.125rem 0.75rem;
    border-radius: 999px;
    background: var(--color-success-bg);
    color: var(--color-success-text);
    font-weight: 700;
    animation: xp-flash 2.5s ease-out forwards;
  }

  @keyframes xp-flash {
    0% {
      opacity: 0;
      transform: translateY(0.5rem);
    }
    15%,
    70% {
      opacity: 1;
      transform: translateY(0);
    }
    100% {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .xp {
      animation: none;
    }
  }

  .verdict {
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--color-success-text);
  }

  .verdict.partial {
    color: var(--color-text);
  }

  .continue {
    display: flex;
    width: 100%;
  }

  /* On a phone the main action stays in reach at the bottom of the screen. */
  @media (max-width: 40rem) {
    .continue {
      position: sticky;
      bottom: 0.75rem;
      box-shadow: var(--shadow);
    }
  }
</style>
