<script lang="ts">
  import { ContentError, formatIssue } from '../core/content/issues.ts'

  let { error }: { error: unknown } = $props()

  const isContentError = $derived(error instanceof ContentError)

  /** Technical details for the developer; students only see the Dutch explanation. */
  const details = $derived.by(() => {
    if (error instanceof ContentError) return error.issues.map(formatIssue)
    const lines: string[] = []
    for (let current: unknown = error; current !== undefined; current = current instanceof Error ? current.cause : undefined) {
      lines.push(current instanceof Error ? `${current.name}: ${current.message}` : String(current))
    }
    return lines
  })
</script>

<div class="card error" role="alert">
  {#if isContentError}
    <h1>Er is iets mis met de lesstof</h1>
    <p>Dit ligt niet aan jou. Probeer het later nog eens.</p>
  {:else}
    <h1>Het laden is mislukt</h1>
    <p>Controleer je internetverbinding en probeer het opnieuw.</p>
  {/if}
  <button type="button" class="button" onclick={() => window.location.reload()}>Opnieuw laden</button>

  {#if import.meta.env.DEV}
    <ul class="details">
      {#each details as line, i (i)}
        <li>{line}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .error {
    border-color: var(--color-danger-text);
  }

  h1 {
    color: var(--color-danger-text);
  }

  .details {
    margin: 1rem 0 0;
    padding: 0.75rem 0.75rem 0.75rem 1.75rem;
    background: var(--color-danger-bg);
    border-radius: 0.5rem;
    font-family: ui-monospace, monospace;
    font-size: 0.875rem;
    overflow-wrap: anywhere;
  }
</style>
