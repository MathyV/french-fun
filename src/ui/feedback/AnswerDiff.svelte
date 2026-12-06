<script lang="ts">
  import type { Span } from '../../core/feedback/index.ts'

  /** `showCorrect` is off where the correct answer is already visible, for example in the gap of a gap prompt. */
  let {
    given,
    correct,
    showCorrect = true,
  }: { given: readonly Span[]; correct: readonly Span[]; showCorrect?: boolean } = $props()
</script>

{#snippet line(label: string, spans: readonly Span[], kind: 'given' | 'correct')}
  <div class="line {kind}">
    <dt>{label}</dt>
    <dd lang="fr">
      {#if spans.length === 0}
        <span class="muted" lang="nl">(niets ingevuld)</span>
      {:else}
        {#each spans as span, i (i)}{#if span.mark}<mark>{span.text}</mark>{:else}{span.text}{/if}{/each}
      {/if}
    </dd>
  </div>
{/snippet}

<dl class="diff">
  {@render line('Jouw antwoord', given, 'given')}
  {#if showCorrect}
    {@render line('Juist', correct, 'correct')}
  {/if}
</dl>

<style>
  .diff {
    display: grid;
    gap: 0.5rem;
    margin: 0 0 1rem;
  }

  dt {
    font-size: 0.875rem;
    color: var(--color-muted);
  }

  dd {
    margin: 0;
    font-size: 1.25rem;
    overflow-wrap: anywhere;
  }

  .correct dd {
    font-weight: 600;
  }

  /* Marked parts stand out by weight and underline as well as by colour. */
  mark {
    font-weight: 700;
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
    border-radius: 0.25rem;
    padding: 0 0.125rem;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
  }
</style>
