<script lang="ts">
  import type { Rule } from '../../core/content/schema.ts'
  import type { RoundSummary } from '../../core/session/index.ts'
  import { scoreMessage, weakRuleTitles } from './messages.ts'

  let {
    summary,
    rules,
    onagain,
    onhome,
  }: {
    summary: RoundSummary
    rules: ReadonlyMap<string, Rule>
    onagain: () => void
    onhome: () => void
  } = $props()

  const message = $derived(scoreMessage(summary.correct, summary.total))
  const weak = $derived(weakRuleTitles(summary.weakRules, rules))
  const titleId = $props.id()
</script>

<section class="card summary" aria-labelledby={titleId}>
  <h1 id={titleId}>{message.title}</h1>
  <p>{message.text}</p>

  <dl class="figures">
    <div>
      <dt>In één keer goed</dt>
      <dd><span class="score">{summary.correct} van de {summary.total}</span></dd>
    </div>
    <div>
      <dt>Verdiend</dt>
      <dd>+{summary.xp} XP</dd>
    </div>
  </dl>

  {#if weak.length > 0}
    <h2>Hier kun je nog op oefenen:</h2>
    <ul class="weak">
      {#each weak as title, i (i)}
        <li>{title}</li>
      {/each}
    </ul>
  {/if}

  <div class="actions">
    <button type="button" class="button" onclick={onagain}>Nog een ronde</button>
    <button type="button" class="button button-secondary" onclick={onhome}>Terug naar het overzicht</button>
  </div>
</section>

<style>
  .figures {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
    margin: 0 0 1rem;
  }

  .figures div {
    padding: 0.75rem;
    border-radius: 0.5rem;
    background: var(--color-bg);
  }

  dt {
    font-size: 0.875rem;
    color: var(--color-muted);
  }

  .score {
    white-space: nowrap;
  }
  dd {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 700;
  }

  .weak {
    margin: 0 0 1rem;
    padding-left: 1.25rem;
    display: grid;
    gap: 0.25rem;
  }

  .actions {
    display: grid;
    gap: 0.75rem;
  }
</style>
