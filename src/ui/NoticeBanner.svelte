<script lang="ts">
  import { banners } from './notices.ts'
  import { progress } from './state/progress.svelte.ts'

  const shown = $derived(banners(progress.notices))
</script>

<!-- The region stays in the page, so screen readers announce notices that arrive later. -->
<div class="notices" role="status" aria-live="polite">
  {#each shown as banner (banner.kind)}
    <div class="notice">
      <p><span aria-hidden="true">⚠️ </span>{banner.text}</p>
      <button type="button" class="close" onclick={() => progress.dismiss(banner.ids)}>Sluiten</button>
    </div>
  {/each}
</div>

<style>
  .notice {
    margin-bottom: 0.75rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    padding: 0.75rem 1rem;
    border: 1px solid var(--color-accent-text);
    border-radius: var(--radius);
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
  }

  p {
    flex: 1 1 16rem;
    margin: 0;
  }

  .close {
    min-height: 2.75rem;
    padding: 0.5rem 1rem;
    border: 1px solid currentColor;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font-weight: 600;
    cursor: pointer;
  }
</style>
