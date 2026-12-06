<script lang="ts">
  import type { Mastery } from '../core/progress/index.ts'
  import type { TopicRow } from './home.ts'
  import MasteryBar from './MasteryBar.svelte'

  let {
    rows,
    overall,
    selected,
    onSelect,
  }: {
    rows: readonly TopicRow[]
    /** Mastery over all topics, for "Alle onderwerpen". */
    overall: Mastery
    /** The selected topic id, null for all topics. */
    selected: string | null
    onSelect: (topicId: string | null) => void
  } = $props()
</script>

{#snippet row(label: string, mastery: Mastery, topicId: string | null)}
  <li>
    <button type="button" class="row" aria-pressed={selected === topicId} onclick={() => onSelect(topicId)}>
      <span class="label">{label}</span>
      <MasteryBar {mastery} />
    </button>
  </li>
{/snippet}

<ul>
  {@render row('Alle onderwerpen', overall, null)}
  {#each rows as { topic, mastery } (topic.id)}
    {@render row(topic.label, mastery, topic.id)}
  {/each}
</ul>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }

  .row {
    display: grid;
    gap: 0.25rem;
    width: 100%;
    min-height: 2.75rem;
    padding: 0.625rem 0.75rem;
    border: 1px solid var(--color-border);
    border-radius: 0.625rem;
    background: var(--color-surface);
    color: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:hover {
    border-color: var(--color-primary);
  }

  .row[aria-pressed='true'] {
    border: 2px solid var(--color-primary);
    padding: calc(0.625rem - 1px) calc(0.75rem - 1px);
  }

  /* The selection is also shown with a mark, not with the border colour only. */
  .row[aria-pressed='true'] .label::before {
    content: '\2713\00a0';
    color: var(--color-primary);
  }

  .label {
    font-weight: 600;
  }
</style>
