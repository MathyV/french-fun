<script lang="ts">
  import { speaker } from './audio/speaker.svelte.ts'
  import { progress } from './state/progress.svelte.ts'

  /** Switches the app's sounds and speech off and on; the choice is stored in the global progress. */
  const muted = $derived(progress.global.settings.muted)

  function toggle(): void {
    if (!muted) speaker.cancel()
    progress.store.updateSettings({ muted: !muted })
  }
</script>

<button
  type="button"
  class="mute"
  aria-pressed={muted}
  aria-label="Geluid uit"
  title={muted ? 'Geluid staat uit' : 'Geluid staat aan'}
  onclick={toggle}
>
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
    {#if muted}
      <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" />
    {:else}
      <path
        d="M16 9.5a3.5 3.5 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        fill="none"
      />
    {/if}
  </svg>
</button>

<style>
  .mute {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 2.75rem;
    min-height: 2.75rem;
    border: 1px solid var(--color-control-border);
    border-radius: 999px;
    background: var(--color-surface);
    color: var(--color-text);
    cursor: pointer;
  }

  .mute:hover {
    border-color: var(--color-primary);
  }

  .mute[aria-pressed='true'] {
    color: var(--color-muted);
  }
</style>
