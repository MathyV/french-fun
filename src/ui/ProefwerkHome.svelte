<script lang="ts">
  import type { LoadedEntry } from '../core/content/loader.ts'
  import ExerciseTile from './ExerciseTile.svelte'
  import { overallMastery, tiles, topicRows } from './home.ts'
  import { href } from './route.ts'
  import type { LoadedProefwerk } from './state/content.ts'
  import { progress } from './state/progress.svelte.ts'
  import TopicList from './TopicList.svelte'

  let { entry, loaded }: { entry: LoadedEntry; loaded: LoadedProefwerk } = $props()

  /** The topic the tiles are filtered on, null for all topics. */
  let selected: string | null = $state(null)

  const stored = $derived(progress.proefwerk(loaded.pwKey))
  const rows = $derived(topicRows(loaded.content.meta.topics, loaded.exercises, stored))
  const overall = $derived(overallMastery(loaded.exercises, stored))
  const shown = $derived(tiles(loaded.exercises, selected, stored))

  function roundHref(exerciseId: string): string {
    return href({ name: 'round', schoolyear: entry.schoolyear, id: entry.id, exerciseId, topicId: selected })
  }
</script>

<a class="back" href={href({ name: 'start' })}>Alle proefwerken</a>

<h1>
  {loaded.content.meta.title}
  {#if entry.preview}<span class="badge">Voorbeeld</span>{/if}
</h1>
<p class="muted">Schooljaar {entry.schoolyear}</p>

{#if loaded.exercises.length === 0}
  <p class="card">Hier komen binnenkort oefeningen.</p>
  <section aria-labelledby="topics-heading">
    <h2 id="topics-heading">Wat moet je kunnen?</h2>
    <ul class="plain">
      {#each loaded.content.meta.topics as topic (topic.id)}
        <li>{topic.label}</li>
      {/each}
    </ul>
  </section>
{:else}
  <section aria-labelledby="topics-heading">
    <h2 id="topics-heading">Wat moet je kunnen?</h2>
    <TopicList {rows} {overall} {selected} onSelect={(topicId) => (selected = topicId)} />
  </section>

  <section aria-labelledby="exercises-heading">
    <h2 id="exercises-heading">Oefeningen</h2>
    {#if shown.length === 0}
      <p class="muted">Voor dit onderwerp zijn er nog geen oefeningen. Kies een ander onderwerp.</p>
    {:else}
      <ul class="tiles">
        {#each shown as tile (tile.exercise.id)}
          <li><ExerciseTile exercise={tile.exercise} mastery={tile.mastery} href={roundHref(tile.exercise.id)} /></li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .back {
    display: inline-block;
    margin-bottom: 0.75rem;
    padding: 0.5rem 0;
  }

  .back::before {
    content: '\2190\00a0';
  }

  section {
    margin-top: 1.5rem;
  }

  .plain {
    margin: 0;
    padding-left: 1.25rem;
    display: grid;
    gap: 0.5rem;
  }

  .tiles {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
    gap: 0.75rem;
  }
</style>
