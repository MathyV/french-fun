<script lang="ts">
  import { choiceKeyIndex, choiceLayout, isTypingTarget, optionState } from './choice.ts'

  /**
   * Two to four options as large buttons; a tap or key 1 to 4 answers at once. After answering, the parent passes
   * `selected` (the chosen index) and `correctIndex` to colour the options, and sets `disabled`.
   */
  let {
    options,
    disabled = false,
    selected,
    correctIndex,
    onanswer,
  }: {
    /** `lang` marks French option text for screen readers; Dutch options such as waar / niet waar leave it out. */
    options: readonly { text: string; lang?: 'fr' }[]
    disabled?: boolean
    selected?: number
    correctIndex?: number
    onanswer: (index: number) => void
  } = $props()

  const layout = $derived(choiceLayout(options))

  function onkeydown(event: KeyboardEvent): void {
    if (disabled || event.defaultPrevented) return
    const target = event.target instanceof HTMLElement ? event.target : null
    if (isTypingTarget(target?.tagName, target?.isContentEditable ?? false)) return
    const index = choiceKeyIndex(event, options.length)
    if (index === null) return
    event.preventDefault()
    onanswer(index)
  }
</script>

<svelte:window {onkeydown} />

<ul class="options {layout}">
  {#each options as option, index (index)}
    {@const state = optionState(index, selected, correctIndex)}
    <li>
      <button
        type="button"
        class="option {state}"
        {disabled}
        aria-keyshortcuts={String(index + 1)}
        onclick={() => onanswer(index)}
      >
        <span class="key" aria-hidden="true">{index + 1}</span>
        <span class="text" lang={option.lang}>{option.text}</span>
        {#if state === 'correct'}
          <span class="mark" aria-hidden="true">✓</span><span class="visually-hidden">(goed)</span>
        {:else if state === 'wrong'}
          <span class="mark" aria-hidden="true">✗</span><span class="visually-hidden">(jouw keuze)</span>
        {/if}
      </button>
    </li>
  {/each}
</ul>

<style>
  .options {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.75rem;
  }

  .options.row {
    grid-template-columns: 1fr 1fr;
  }

  .option {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    width: 100%;
    min-height: 3.5rem;
    padding: 0.75rem 1rem;
    border: 2px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    color: var(--color-text);
    font-size: 1.125rem;
    text-align: left;
    cursor: pointer;
    box-shadow: var(--shadow);
  }

  .option:hover:not(:disabled) {
    border-color: var(--color-primary);
  }

  .option:disabled {
    cursor: default;
  }

  .key {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    border: 1px solid var(--color-border);
    border-radius: 0.375rem;
    color: var(--color-muted);
    font-size: 0.875rem;
  }

  .text {
    flex: 1;
  }

  .mark {
    flex: none;
    font-weight: 700;
  }

  .option.correct {
    border-color: var(--color-success-text);
    background: var(--color-success-bg);
    color: var(--color-success-text);
  }

  .option.wrong {
    border-color: var(--color-danger-text);
    background: var(--color-danger-bg);
    color: var(--color-danger-text);
  }

  .option.other {
    opacity: 0.6;
  }

  /* Number keys are a keyboard aid; on touch screens the hint is clutter. */
  @media (pointer: coarse) {
    .key {
      display: none;
    }
  }
</style>
