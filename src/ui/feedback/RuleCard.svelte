<script lang="ts">
  import MixedText from '../MixedText.svelte'
  import type { Rule } from '../../core/content/schema.ts'

  /** `level` is the level of the card's heading, one below the heading it stands under; its parts take the next. */
  let { rule, level = 3 }: { rule: Rule; level?: 2 | 3 } = $props()

  const headingId = $props.id()
</script>

<article class="rule" aria-labelledby={headingId}>
  <svelte:element this={`h${level}`} id={headingId} class="title"><MixedText text={rule.title} /></svelte:element>
  <p><MixedText text={rule.summary} /></p>

  <svelte:element this={`h${level + 1}`} class="part">Voorbeelden</svelte:element>
  <ul class="examples">
    {#each rule.examples as example, i (i)}
      <li><span class="fr" lang="fr">{example.fr}</span> <span class="muted"><MixedText text={example.nl} /></span></li>
    {/each}
  </ul>

  {#if rule.exceptions !== undefined && rule.exceptions.length > 0}
    <svelte:element this={`h${level + 1}`} class="part">Uitzonderingen</svelte:element>
    <ul class="exceptions" lang="fr">
      {#each rule.exceptions as exception, i (i)}
        <li>{exception}</li>
      {/each}
    </ul>
  {/if}
</article>

<style>
  .rule {
    padding: 1rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  .title {
    font-size: 1.125rem;
  }

  .part {
    margin: 0.75rem 0 0.25rem;
    font-size: 1rem;
  }

  p {
    margin: 0;
  }

  ul {
    margin: 0;
    padding-left: 1.25rem;
    display: grid;
    gap: 0.25rem;
  }

  .fr {
    font-weight: 600;
  }

  .examples .muted::before {
    content: '(';
  }

  .examples .muted::after {
    content: ')';
  }
</style>
