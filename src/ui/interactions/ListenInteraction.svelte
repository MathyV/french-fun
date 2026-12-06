<script lang="ts">
  import { speaker } from '../audio/speaker.svelte.ts'
  import { SLOW_RATE } from '../audio/speech.ts'
  import TypeInteraction from './TypeInteraction.svelte'

  /**
   * A listen step: a French voice reads `french`, again with "Speel af" or slower with "Langzamer", and the student
   * types what they hear in the French text input with the accent bar. Once answered, the written French is shown.
   */
  let {
    french,
    prefix,
    answered,
    refocus = 0,
    onsubmit,
  }: {
    /** The French that is read, which is also the answer (Item.french). */
    french: string
    /** French text the answer starts with, shown before the input (Item.answerPrefix). */
    prefix: string | undefined
    answered: boolean
    /** Any change takes the focus back to the input (TypeInteraction). */
    refocus?: number
    onsubmit: (text: string) => void
  } = $props()
</script>

{#if answered}
  <p class="written">
    <span class="label">Zo schrijf je het:</span>
    <span class="french" lang="fr">{french}</span>
  </p>
{:else}
  <p class="instruction">Luister en typ in het Frans wat je hoort.</p>
  <div class="play">
    <button type="button" class="button button-secondary" onclick={() => speaker.speak(french)}>
      <span aria-hidden="true">🔊</span> Speel af
    </button>
    <button type="button" class="button button-secondary" onclick={() => speaker.speak(french, SLOW_RATE)}>
      <span aria-hidden="true">🐢</span> Langzamer
    </button>
  </div>
  <TypeInteraction {prefix} {refocus} {onsubmit} />
{/if}

<style>
  .instruction {
    color: var(--color-muted);
  }

  .play {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-bottom: 1rem;
  }

  .play .button {
    gap: 0.5rem;
  }

  .label {
    display: block;
    color: var(--color-muted);
  }

  .french {
    font-size: 1.5rem;
    font-weight: 600;
  }
</style>
