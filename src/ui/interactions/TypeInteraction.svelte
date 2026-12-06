<script lang="ts">
  import AccentBar from './AccentBar.svelte'
  import { canSubmit, insertAt } from './text-input.ts'

  /**
   * A French text input with the accent bar and a submit button; Enter submits. Used to answer and to retype the
   * correct answer. A blank text is not submitted. The input takes focus when it is enabled. A `prefix` is shown as
   * fixed text in front of the input: the student types only the rest, and the input's description names it. A change
   * of `refocus` gives the input focus again, as after a bought tip, so it is back in view and keyboard users go on typing.
   */
  let {
    value = $bindable(''),
    disabled = false,
    placeholder = '',
    prefix,
    label = 'Jouw antwoord',
    submitLabel = 'Controleer',
    refocus = 0,
    onsubmit,
  }: {
    value?: string
    disabled?: boolean
    placeholder?: string
    /** French text the answer starts with, shown before the input and not typed by the student. */
    prefix?: string | undefined
    /** Accessible name of the input. */
    label?: string
    submitLabel?: string
    /** Any change takes the focus back to the input. */
    refocus?: number
    onsubmit: (text: string) => void
  } = $props()

  let input: HTMLInputElement | undefined = $state()
  const prefixId = $props.id()

  $effect(() => {
    void refocus
    if (!disabled) input?.focus()
  })

  function submit(event: SubmitEvent): void {
    event.preventDefault()
    if (disabled || !canSubmit(value)) return
    onsubmit(value)
  }

  function insert(char: string): void {
    if (input === undefined || disabled) return
    const { text, caret } = insertAt(value, input.selectionStart ?? value.length, input.selectionEnd ?? value.length, char)
    // Write the input directly so the caret can be placed now, before the binding updates it.
    input.value = text
    value = text
    input.focus()
    input.setSelectionRange(caret, caret)
  }
</script>

<form class="type" onsubmit={submit}>
  <div class="field">
    {#if prefix !== undefined}
      <span class="prefix" lang="fr" aria-hidden="true">{prefix}</span>
      <span id={prefixId} class="visually-hidden">Begint met <span lang="fr">{prefix}</span></span>
    {/if}
    <input
      bind:this={input}
      bind:value
      type="text"
      lang="fr"
      autocapitalize="off"
      autocomplete="off"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="done"
      aria-label={label}
      aria-describedby={prefix === undefined ? undefined : prefixId}
      {placeholder}
      {disabled}
    />
  </div>
  <AccentBar {disabled} oninsert={insert} />
  <button type="submit" class="button submit" disabled={disabled || !canSubmit(value)}>{submitLabel}</button>
</form>

<style>
  .field {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .prefix {
    flex: none;
    font-size: 1.25rem;
  }

  input {
    flex: 1;
    min-width: 0;
    width: 100%;
    min-height: 3rem;
    padding: 0.5rem 0.875rem;
    border: 2px solid var(--color-control-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    color: var(--color-text);
    font-size: 1.25rem;
  }

  input:focus-visible {
    border-color: var(--color-primary);
  }

  input:disabled {
    opacity: 0.7;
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
</style>
