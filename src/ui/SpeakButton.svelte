<script lang="ts">
  import { speaker } from './audio/speaker.svelte.ts'
  import { canSpeak } from './audio/speech.ts'
  import { progress } from './state/progress.svelte.ts'

  /** Reads `text` in French. Hidden without a French voice and while the sound is off. */
  let { text }: { text: string } = $props()

  const shown = $derived(canSpeak(text, speaker.available, progress.global.settings))
</script>

{#if shown}
  <button type="button" class="button button-secondary speak" onclick={() => speaker.speak(text)}>
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      <path
        d="M16 9.5a3.5 3.5 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        fill="none"
      />
    </svg>
    Beluister
  </button>
{/if}

<style>
  .speak {
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }
</style>
