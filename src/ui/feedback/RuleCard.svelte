<script lang="ts">
  import type { Rule } from '../../core/content/schema.ts'

  let { rule }: { rule: Rule } = $props()

  const headingId = $props.id()
</script>

<article class="rule" aria-labelledby={headingId}>
  <h3 id={headingId}>{rule.title}</h3>
  <p>{rule.summary}</p>

  <h4>Voorbeelden</h4>
  <ul class="examples">
    {#each rule.examples as example, i (i)}
      <li><span class="fr" lang="fr">{example.fr}</span> <span class="muted">{example.nl}</span></li>
    {/each}
  </ul>

  {#if rule.exceptions !== undefined && rule.exceptions.length > 0}
    <h4>Uitzonderingen</h4>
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

  h3 {
    font-size: 1.125rem;
  }

  h4 {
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
