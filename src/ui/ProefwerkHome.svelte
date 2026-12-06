<script lang="ts">
  import type { LoadedEntry } from '../core/content/loader.ts'
  import type { ProefwerkContent } from '../core/content/schema.ts'
  import { href } from './route.ts'

  let { entry, content }: { entry: LoadedEntry; content: ProefwerkContent } = $props()
</script>

<a class="back" href={href({ name: 'start' })}>Alle proefwerken</a>

<h1>
  {content.meta.title}
  {#if entry.preview}<span class="badge">Voorbeeld</span>{/if}
</h1>
<p class="muted">Schooljaar {entry.schoolyear}</p>

<section class="card" aria-labelledby="topics-heading">
  <h2 id="topics-heading">Wat moet je kunnen?</h2>
  <ul>
    {#each content.meta.topics as topic (topic.id)}
      <li>{topic.label}</li>
    {/each}
  </ul>
</section>

<style>
  .back {
    display: inline-block;
    margin-bottom: 0.75rem;
    padding: 0.5rem 0;
  }

  .back::before {
    content: '\2190\00a0';
  }

  ul {
    margin: 0;
    padding-left: 1.25rem;
    display: grid;
    gap: 0.5rem;
  }
</style>
