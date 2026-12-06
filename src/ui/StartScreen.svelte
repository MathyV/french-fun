<script lang="ts">
  import type { LoadedEntry } from '../core/content/loader.ts'
  import { href } from './route.ts'

  let { entries }: { entries: readonly LoadedEntry[] } = $props()

  const current = $derived(entries.find((entry) => entry.current))
  const older = $derived(entries.filter((entry) => !entry.current))
</script>

{#snippet entryLink(entry: LoadedEntry, isCurrent: boolean)}
  <a class="card entry" class:current={isCurrent} href={href({ name: 'proefwerk', schoolyear: entry.schoolyear, id: entry.id })}>
    <span class="title">{entry.title}</span>
    {#if entry.preview}<span class="badge">Voorbeeld</span>{/if}
    <span class="muted year">Schooljaar {entry.schoolyear}</span>
  </a>
{/snippet}

<h1>Kies een proefwerk</h1>

{#if entries.length === 0}
  <p class="muted">Er staan nog geen proefwerken klaar.</p>
{/if}

{#if current !== undefined}
  <section aria-labelledby="current-heading">
    <h2 id="current-heading" class="label">Nu aan de beurt</h2>
    {@render entryLink(current, true)}
  </section>
{/if}

{#if older.length > 0}
  <section aria-labelledby="older-heading">
    <h2 id="older-heading" class="label">Vorige proefwerken</h2>
    <ul>
      {#each older as entry (`${entry.schoolyear}/${entry.id}`)}
        <li>{@render entryLink(entry, false)}</li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  section {
    margin-top: 1.5rem;
  }

  .label {
    font-size: 1rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--color-muted);
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.75rem;
  }

  .entry {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.5rem;
    min-height: 2.75rem;
    color: inherit;
    text-decoration: none;
  }

  .entry:hover {
    border-color: var(--color-primary);
  }

  .title {
    font-weight: 600;
  }

  .year {
    flex-basis: 100%;
    font-size: 0.9375rem;
  }

  .current {
    border-width: 2px;
    border-color: var(--color-primary);
    padding: 1.25rem;
  }

  .current .title {
    font-size: 1.375rem;
  }
</style>
