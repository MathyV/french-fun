<script lang="ts">
  import MixedText from '../MixedText.svelte'
  import type { Feedback } from '../../core/feedback/index.ts'
  import type { Prompt } from '../../core/generators/index.ts'
  import type { SingleInteraction } from '../../core/session/index.ts'
  import TypeInteraction from '../interactions/TypeInteraction.svelte'
  import SpeakButton from '../SpeakButton.svelte'
  import AnswerDiff from './AnswerDiff.svelte'
  import { VERDICT_ICONS, verdictPhrase } from './messages.ts'
  import RuleCard from './RuleCard.svelte'
  import { feedbackSections } from './sections.ts'

  let {
    feedback,
    interaction,
    promptKind,
    phraseIndex,
    retype,
    retypeRejected = false,
    answerPrefix,
    french,
    onretype,
    oncontinue,
  }: {
    feedback: Feedback
    /** How the step was answered and what kind of prompt it had: together they decide which parts are shown. */
    interaction: SingleInteraction
    promptKind: Prompt['kind']
    /** Which encouraging phrase to show; the caller varies it, for example with the step index. */
    phraseIndex: number
    /** The student must type the correct answer before going on; "Verder" appears once it is accepted. */
    retype: boolean
    /** The last retyped answer was not accepted. The caller keys the panel per step, so the input starts empty. */
    retypeRejected?: boolean
    /** Fixed text in front of the retype input, as in front of the answer input. */
    answerPrefix?: string | undefined
    /** The correct French of the item (Item.french), read by the "Beluister" button; empty for nothing to read. */
    french: string
    onretype: (text: string) => void
    oncontinue: () => void
  } = $props()

  const phrase = $derived(verdictPhrase(feedback.verdict, phraseIndex))
  const sections = $derived(feedbackSections(feedback.verdict, interaction, promptKind))
  const cardsId = $props.id()

  let showCards = $state(false)
  let continueButton: HTMLButtonElement | undefined = $state()

  // Keyboard users go on with Enter; the scroll stays put so the verdict remains in view.
  $effect(() => {
    continueButton?.focus({ preventScroll: true })
  })
</script>

<section class="card feedback {feedback.verdict}" aria-labelledby="{cardsId}-verdict">
  <p class="verdict" id="{cardsId}-verdict">
    <span class="icon" aria-hidden="true">{VERDICT_ICONS[feedback.verdict]}</span>
    {phrase}
  </p>

  {#if sections.diff !== 'none'}
    <AnswerDiff given={feedback.highlight.given} correct={feedback.highlight.correct} />
  {/if}

  <SpeakButton text={french} />

  {#if sections.explanation}
    {#if feedback.note !== undefined}
      <p class="note">{feedback.note}</p>
    {/if}

    {#if feedback.explanation.length > 0}
      <div class="explanation">
        {#each feedback.explanation as line, i (i)}
          <p><MixedText text={line} /></p>
        {/each}
      </div>
    {/if}

    {#if feedback.steps.length > 0}
      <details class="steps">
        <summary><span class="marker" aria-hidden="true">▸</span>Zo kom je eraan</summary>
        <ol>
          {#each feedback.steps as step, i (i)}
            <li>
              <span class="step-title"><MixedText text={step.title} /></span>
              <span lang="fr"><span class="from">{step.from}</span> <span aria-hidden="true">→</span><span class="visually-hidden">wordt</span> <strong>{step.to}</strong></span>
            </li>
          {/each}
        </ol>
      </details>
    {/if}

    {#if feedback.cards.length > 0}
      <button type="button" class="button button-secondary" aria-expanded={showCards} aria-controls="{cardsId}-cards" onclick={() => (showCards = !showCards)}>
        {showCards ? 'Minder uitleg' : 'Meer uitleg'}
      </button>
      <div id="{cardsId}-cards" class="cards" hidden={!showCards}>
        {#each feedback.cards as rule (rule.id)}
          <RuleCard {rule} level={2} />
        {/each}
      </div>
    {/if}
  {/if}

  {#if retype}
    <div class="retype">
      <p class="retype-label">Typ het juiste antwoord over om verder te gaan.</p>
      <TypeInteraction label="Typ het juiste antwoord over" prefix={answerPrefix} onsubmit={onretype} />
      {#if retypeRejected}
        <p class="rejected" role="alert">Nog niet helemaal. Kijk goed naar het juiste antwoord hierboven.</p>
      {/if}
    </div>
  {:else}
    <button type="button" class="button continue" bind:this={continueButton} onclick={oncontinue}>Verder</button>
  {/if}
</section>

<style>
  .feedback {
    border-left-width: 0.375rem;
  }

  .goed {
    border-left-color: var(--color-success-text);
  }

  .bijna {
    border-left-color: var(--color-accent-text);
  }

  .fout {
    border-left-color: var(--color-danger-text);
  }

  .verdict {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 1.25rem;
    font-weight: 700;
  }

  .icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border-radius: 999px;
    flex: none;
  }

  .goed .verdict {
    color: var(--color-success-text);
  }

  .goed .icon {
    background: var(--color-success-bg);
  }

  .bijna .verdict {
    color: var(--color-accent-text);
  }

  .bijna .icon {
    background: var(--color-accent-bg);
  }

  .fout .verdict {
    color: var(--color-danger-text);
  }

  .fout .icon {
    background: var(--color-danger-bg);
  }

  .note {
    padding: 0.5rem 0.75rem;
    border-radius: 0.5rem;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
    font-weight: 600;
  }

  .explanation p {
    margin-bottom: 0.5rem;
  }

  .steps {
    margin: 0 0 1rem;
  }

  /* A disclosure that reads as one: the arrow points right while closed and down while open. */
  .steps summary {
    min-height: 2.75rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 600;
    color: var(--color-primary);
    cursor: pointer;
    list-style: none;
  }

  .steps summary::-webkit-details-marker {
    display: none;
  }

  .steps summary:hover {
    color: var(--color-primary-hover);
    text-decoration: underline;
  }

  .marker {
    display: inline-block;
    transition: transform 0.15s ease;
  }

  .steps[open] .marker {
    transform: rotate(90deg);
  }

  @media (prefers-reduced-motion: reduce) {
    .marker {
      transition: none;
    }
  }

  .steps ol {
    margin: 0;
    padding-left: 1.5rem;
    display: grid;
    gap: 0.5rem;
  }

  .step-title {
    display: block;
    font-size: 0.875rem;
    color: var(--color-muted);
  }

  .cards {
    display: grid;
    gap: 0.75rem;
    margin-top: 0.75rem;
  }

  /* The display above would otherwise override the hidden attribute. */
  .cards[hidden] {
    display: none;
  }

  .retype {
    margin-top: 1rem;
  }

  .retype-label {
    margin-bottom: 0.25rem;
    font-weight: 600;
  }

  .rejected {
    margin: 0.5rem 0 0;
    color: var(--color-danger-text);
  }

  .continue {
    display: flex;
    width: 100%;
    margin-top: 1rem;
  }

  /* On a phone the explanation can be long: the main action stays in reach at the bottom of the screen. */
  @media (max-width: 40rem) {
    .continue {
      position: sticky;
      bottom: 0.75rem;
      box-shadow: var(--shadow);
    }
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
