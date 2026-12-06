<script lang="ts">
  import MixedText from './MixedText.svelte'
  import RuleCard from './feedback/RuleCard.svelte'
  import { mistakeText, type MistakeRow } from './home.ts'

  /**
   * The rows of "Mijn fouten": tapping a rule's title opens its rule card under the row, tapping it again closes it;
   * "Oefen dit" links to a round of that rule (`practiseHref`), offered when items practise it.
   */
  let { rows, practiseHref }: { rows: readonly MistakeRow[]; practiseHref: (ruleId: string) => string } = $props()

  let open: string | null = $state(null)
  const baseId = $props.id()
</script>

<ul class="rows">
  {#each rows as row (row.rule.id)}
    {@const expanded = open === row.rule.id}
    {@const indicator = mistakeText(row.wrong)}
    <li class="card row">
      <div class="line">
        <button
          type="button"
          class="title"
          aria-expanded={expanded}
          aria-controls="{baseId}-{row.rule.id}"
          onclick={() => (open = expanded ? null : row.rule.id)}
        >
          <MixedText text={row.rule.title} />
        </button>
        <span class="count"><span aria-hidden="true">{indicator.shown}</span><span class="visually-hidden">{indicator.label}</span></span>
        {#if row.items > 0}
          <a class="button practise" href={practiseHref(row.rule.id)}>Oefen dit</a>
        {/if}
      </div>
      <div id="{baseId}-{row.rule.id}">
        {#if expanded}<div class="rule"><RuleCard rule={row.rule} /></div>{/if}
      </div>
    </li>
  {/each}
</ul>

<style>
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }

  .row {
    padding: 0.5rem 0.75rem;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .title {
    flex: 1 1 12rem;
    min-height: 2.75rem;
    padding: 0.25rem 0;
    border: none;
    background: none;
    color: var(--color-primary);
    font: inherit;
    font-weight: 600;
    text-align: left;
    text-decoration: underline;
    text-underline-offset: 0.2em;
    cursor: pointer;
  }

  /* The open state is also shown by the arrow, not by the card alone. */
  .title::after {
    content: '\00a0\25B8';
  }

  .title[aria-expanded='true']::after {
    content: '\00a0\25BE';
  }

  .count {
    padding: 0.125rem 0.5rem;
    border-radius: 999px;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
    font-size: 0.875rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .practise {
    padding: 0.5rem 1rem;
  }

  .rule {
    margin-top: 0.5rem;
  }
</style>
