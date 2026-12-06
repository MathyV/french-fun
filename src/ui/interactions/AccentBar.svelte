<script lang="ts">
  import { accentLetters } from './text-input.ts'

  /**
   * Buttons for the accented letters, with a one-shot shift for capitals. The buttons do not take focus from the
   * input, so the phone keyboard stays open; the parent inserts the letter at the caret.
   */
  let { disabled = false, oninsert }: { disabled?: boolean; oninsert: (char: string) => void } = $props()

  let shift = $state(false)
  const letters = $derived(accentLetters(shift))

  /** Keeps focus in the input: a pointer press on a bar button must not blur it. */
  function keepFocus(event: Event): void {
    event.preventDefault()
  }

  function insert(char: string): void {
    oninsert(char)
    shift = false
  }
</script>

<div class="accent-bar" role="group" aria-label="Letters met accenten">
  <button
    type="button"
    class="key shift"
    class:on={shift}
    aria-pressed={shift}
    aria-label="Hoofdletter"
    {disabled}
    onpointerdown={keepFocus}
    onmousedown={keepFocus}
    onclick={() => (shift = !shift)}
  >
    <span aria-hidden="true">⇧</span>
  </button>
  {#each letters as letter (letter)}
    <button
      type="button"
      class="key"
      lang="fr"
      {disabled}
      onpointerdown={keepFocus}
      onmousedown={keepFocus}
      onclick={() => insert(letter)}
    >
      {letter}
    </button>
  {/each}
</div>

<style>
  .accent-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin-top: 0.5rem;
  }

  .key {
    min-width: 2.75rem;
    min-height: 2.75rem;
    padding: 0 0.5rem;
    border: 1px solid var(--color-control-border);
    border-radius: 0.5rem;
    background: var(--color-surface);
    color: var(--color-text);
    font-size: 1.125rem;
    cursor: pointer;
    touch-action: manipulation;
  }

  .key:hover:not(:disabled) {
    border-color: var(--color-primary);
  }

  .key:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .shift.on {
    background: var(--color-primary);
    border-color: var(--color-primary);
    color: var(--color-on-primary);
  }
</style>
