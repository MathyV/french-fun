<script lang="ts">
  import type { Feedback } from '../../core/feedback/index.ts'
  import AnswerDiff from './AnswerDiff.svelte'
  import { VERDICT_ICONS, verdictPhrase } from './messages.ts'
  import RuleCard from './RuleCard.svelte'

  let {
    feedback,
    phraseIndex,
    retype,
    retypeRejected = false,
    onretype,
    oncontinue,
  }: {
    feedback: Feedback
    /** Which encouraging phrase to show; the caller varies it, for example with the step index. */
    phraseIndex: number
    /** The student must type the correct answer before going on. */
    retype: boolean
    /** The last retyped answer was not accepted. */
    retypeRejected?: boolean
    onretype: (text: string) => void
    oncontinue: () => void
  } = $props()

  const phrase = $derived(verdictPhrase(feedback.verdict, phraseIndex))
  const cardsId = $props.id()

  let showCards = $state(false)
  let retyped = $state('')

  function submitRetype(event: SubmitEvent) {
    event.preventDefault()
    if (retyped.trim() !== '') onretype(retyped)
  }
</script>

<section class="card feedback {feedback.verdict}" aria-labelledby="{cardsId}-verdict">
  <p class="verdict" id="{cardsId}-verdict" aria-live="polite">
    <span class="icon" aria-hidden="true">{VERDICT_ICONS[feedback.verdict]}</span>
    {phrase}
  </p>

  <AnswerDiff given={feedback.highlight.given} correct={feedback.highlight.correct} />

  {#if feedback.note !== undefined}
    <p class="note">{feedback.note}</p>
  {/if}

  {#if feedback.explanation.length > 0}
    <div class="explanation">
      {#each feedback.explanation as line, i (i)}
        <p>{line}</p>
      {/each}
    </div>
  {/if}

  {#if feedback.steps.length > 0}
    <details class="steps">
      <summary>Zo kom je eraan</summary>
      <ol>
        {#each feedback.steps as step, i (i)}
          <li>
            <span class="step-title">{step.title}</span>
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
        <RuleCard {rule} />
      {/each}
    </div>
  {/if}

  {#if retype}
    <form class="retype" onsubmit={submitRetype}>
      <label for="{cardsId}-retype">Typ het juiste antwoord over om verder te gaan.</label>
      <div class="retype-row">
        <input
          id="{cardsId}-retype"
          type="text"
          lang="fr"
          autocomplete="off"
          autocorrect="off"
          autocapitalize="off"
          spellcheck="false"
          enterkeyhint="done"
          aria-invalid={retypeRejected}
          aria-describedby={retypeRejected ? `${cardsId}-rejected` : undefined}
          bind:value={retyped}
        />
        <button type="submit" class="button">Controleer</button>
      </div>
      {#if retypeRejected}
        <p class="rejected" id="{cardsId}-rejected" role="alert">Nog niet helemaal. Kijk goed naar het juiste antwoord hierboven.</p>
      {/if}
    </form>
  {/if}

  <button type="button" class="button continue" disabled={retype} onclick={oncontinue}>Verder</button>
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

  .steps summary {
    min-height: 2.75rem;
    display: flex;
    align-items: center;
    font-weight: 600;
    cursor: pointer;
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

  .retype {
    margin-top: 1rem;
  }

  .retype label {
    display: block;
    margin-bottom: 0.25rem;
    font-weight: 600;
  }

  .retype-row {
    display: flex;
    gap: 0.5rem;
  }

  .retype input {
    flex: 1;
    min-width: 0;
    min-height: 2.75rem;
    padding: 0.5rem 0.75rem;
    border: 2px solid var(--color-border);
    border-radius: 0.5rem;
    font-size: max(1rem, 16px);
  }

  .retype input[aria-invalid='true'] {
    border-color: var(--color-danger-text);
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

  .continue:disabled {
    opacity: 0.5;
    cursor: not-allowed;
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
