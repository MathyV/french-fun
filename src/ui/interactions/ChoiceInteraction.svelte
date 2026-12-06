<script lang="ts">
  import { choiceArrowIndex, choiceKeyAction, choiceLayout, isTypingTarget, optionState } from './choice.ts'

  /**
   * Two to four options as a radio group: a tap or key 1 to 4 only selects, and "Controleer" (or Enter) submits the
   * selected option. After answering, the parent passes `selected` (the chosen index) and `correctIndex` to colour
   * the options, and sets `disabled`.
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
  const answered = $derived(selected !== undefined || correctIndex !== undefined)

  /** The option picked but not yet submitted. */
  let pending: number | undefined = $state()
  let group: HTMLUListElement | undefined = $state()

  function pick(index: number, focus = false): void {
    if (disabled) return
    pending = index
    if (focus) group?.querySelectorAll<HTMLElement>('[role="radio"]')[index]?.focus()
  }

  function submit(): void {
    if (disabled || pending === undefined) return
    onanswer(pending)
  }

  /** Arrow keys move the selection within the group, as in any radio group. */
  function onarrow(event: KeyboardEvent): void {
    if (disabled || event.ctrlKey || event.metaKey || event.altKey) return
    const index = choiceArrowIndex(event.key, options.length, pending)
    if (index === null) return
    event.preventDefault()
    pick(index, true)
  }

  function onkeydown(event: KeyboardEvent): void {
    if (disabled || event.defaultPrevented) return
    const target = event.target instanceof HTMLElement ? event.target : null
    if (isTypingTarget(target?.tagName, target?.isContentEditable ?? false)) return
    const action = choiceKeyAction(event, options.length, pending)
    if (action === null) return
    event.preventDefault()
    if (action.kind === 'select') pick(action.index)
    else submit()
  }
</script>

<svelte:window {onkeydown} />

<ul class="options {layout}" role="radiogroup" aria-label="Kies een antwoord" bind:this={group} onkeydown={onarrow}>
  {#each options as option, index (index)}
    {@const state = optionState(index, selected, correctIndex, pending)}
    {@const checked = answered ? index === selected : index === pending}
    <li role="presentation">
      <button
        type="button"
        role="radio"
        class="option {state}"
        aria-checked={checked}
        tabindex={checked || (pending === undefined && selected === undefined && index === 0) ? 0 : -1}
        {disabled}
        aria-keyshortcuts={String(index + 1)}
        onclick={() => pick(index)}
      >
        <span class="key" aria-hidden="true">{index + 1}</span>
        <span class="text" lang={option.lang}>{option.text}</span>
        {#if state === 'picked'}
          <span class="mark" aria-hidden="true">✓</span>
        {:else if state === 'correct'}
          <span class="mark" aria-hidden="true">✓</span><span class="visually-hidden">(goed)</span>
        {:else if state === 'wrong'}
          <span class="mark" aria-hidden="true">✗</span><span class="visually-hidden">(jouw keuze)</span>
        {/if}
      </button>
    </li>
  {/each}
</ul>

{#if !answered}
  <button type="button" class="button submit" disabled={disabled || pending === undefined} onclick={submit}>
    Controleer
  </button>
{/if}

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

  .option.picked {
    border-color: var(--color-primary);
    box-shadow: inset 0 0 0 1px var(--color-primary), var(--shadow);
    font-weight: 600;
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

  .submit {
    width: 100%;
    margin-top: 1rem;
  }

  .submit:disabled {
    opacity: 0.5;
    cursor: default;
  }

  /* On a phone the main action stays in reach at the bottom of the screen. */
  @media (max-width: 40rem) {
    .submit {
      position: sticky;
      bottom: 0.75rem;
      box-shadow: var(--shadow);
    }
  }

  /* Number keys are a keyboard aid; on touch screens the hint is clutter. */
  @media (pointer: coarse) {
    .key {
      display: none;
    }
  }
</style>
