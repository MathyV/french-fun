<script lang="ts">
  import { tick } from 'svelte'
  import type { PairResult } from '../round-view.ts'
  import {
    drop,
    emptyBoard,
    firstEmptySlot,
    isComplete,
    isDrag,
    pairsOf,
    slotOf,
    takeBack,
    tapCard,
    tapSlot,
    targetAt,
    type Board,
    type DropTarget,
    type MatchPair,
  } from './match.ts'

  /**
   * The student builds every pair first: a card (right side) goes into a slot (left side) by dragging it with a
   * finger or the mouse, by tapping the card and then the slot, or with the keyboard (Enter or Space on a card, then
   * on a slot). A placed card can be moved again or taken back. Nothing is judged until "Controleer" sends all pairs
   * to `oncheck`; the parent then passes each pair's result in `results`, by slot.
   */
  let {
    left,
    right,
    results = null,
    disabled = false,
    leftLang,
    rightLang,
    oncheck,
  }: {
    /** Left sides in item order: the slots. */
    left: readonly string[]
    /** Right sides, shuffled: the cards. */
    right: readonly string[]
    /** Each slot's result once the pairs are checked, null before. */
    results?: readonly PairResult[] | null
    disabled?: boolean
    /** Set to `fr` for a French column, for screen readers. */
    leftLang?: 'fr'
    rightLang?: 'fr'
    oncheck: (pairs: MatchPair[]) => void
  } = $props()

  interface Drag {
    card: number
    pointerId: number
    startX: number
    startY: number
    dx: number
    dy: number
    moving: boolean
    over: DropTarget | null
  }

  // The number of slots never changes within a step: the parent keys this component per step.
  // svelte-ignore state_referenced_locally
  let board: Board = $state.raw(emptyBoard(left.length))
  let drag: Drag | null = $state.raw(null)
  let announcement = $state('')
  let root: HTMLElement | undefined = $state()
  let pool: HTMLElement | undefined = $state()
  const slotElements: HTMLElement[] = $state([])
  /** The click that follows a drag's pointerup is not a tap. */
  let dragJustEnded = false

  const locked = $derived(disabled || results !== null)
  const complete = $derived(isComplete(board))
  const selectedSlot = $derived(board.selected === null ? null : slotOf(board, board.selected))

  function set(next: Board, card: number): void {
    board = next
    const slot = slotOf(next, card)
    if (next.selected === card) announcement = `${right[card]} gekozen. Kies nu het woord waar het bij hoort.`
    else if (slot !== null) announcement = `${right[card]} staat nu bij ${left[slot]}.`
    else announcement = `${right[card]} ligt weer bij de kaarten.`
  }

  async function focus(selector: string): Promise<void> {
    await tick()
    root?.querySelector<HTMLElement>(selector)?.focus()
  }

  /** After a keyboard action, focus goes where the next keyboard step happens. */
  function focusNext(keyboard: boolean): void {
    if (!keyboard) return
    if (board.selected !== null) {
      const slot = firstEmptySlot(board)
      void focus(slot === null ? `[data-card="${board.selected}"]` : `[data-slot="${slot}"]`)
    } else {
      void focus(complete ? '.check' : '.pool [data-card]')
    }
  }

  function oncard(event: MouseEvent, card: number): void {
    const keyboard = event.detail === 0
    if (dragJustEnded && !keyboard) {
      dragJustEnded = false
      return
    }
    if (locked) return
    const held = board.selected
    const next = tapCard(board, card)
    if (held !== null && held !== card && next.selected === null) {
      // The held card went into the tapped card's slot.
      set(next, held)
    } else if (next.selected === card) {
      set(next, card)
    } else {
      board = next
      announcement = ''
    }
    focusNext(keyboard)
  }

  function onslot(event: MouseEvent, slot: number): void {
    const card = board.selected
    if (locked || card === null) return
    set(tapSlot(board, slot), card)
    focusNext(event.detail === 0)
  }

  function onputback(event: MouseEvent): void {
    const card = board.selected
    if (locked || card === null) return
    set(takeBack(board, card), card)
    if (event.detail === 0) void focus(`[data-card="${card}"]`)
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && board.selected !== null) {
      board = { ...board, selected: null }
      announcement = ''
    }
  }

  function dropTargets(): { target: DropTarget; rect: DOMRect }[] {
    const targets: { target: DropTarget; rect: DOMRect }[] = slotElements.map((element, index) => ({
      target: { kind: 'slot', index },
      rect: element.getBoundingClientRect(),
    }))
    if (pool !== undefined) targets.push({ target: { kind: 'pool' }, rect: pool.getBoundingClientRect() })
    return targets
  }

  function onpointerdown(event: PointerEvent, card: number): void {
    dragJustEnded = false
    if (locked || !event.isPrimary || event.button !== 0) return
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    drag = { card, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, dx: 0, dy: 0, moving: false, over: null }
  }

  function onpointermove(event: PointerEvent): void {
    if (drag === null || event.pointerId !== drag.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moving && !isDrag(dx, dy)) return
    drag = { ...drag, dx, dy, moving: true, over: targetAt(dropTargets(), event.clientX, event.clientY) }
  }

  function onpointerup(event: PointerEvent): void {
    if (drag === null || event.pointerId !== drag.pointerId) return
    const { card, moving } = drag
    drag = null
    if (!moving) return
    dragJustEnded = true
    const target = targetAt(dropTargets(), event.clientX, event.clientY)
    const next = drop(board, card, target)
    if (target === null) board = next
    else set(next, card)
  }

  function onpointercancel(event: PointerEvent): void {
    if (drag !== null && event.pointerId === drag.pointerId) drag = null
  }

  function check(): void {
    if (locked || !complete) return
    oncheck(pairsOf(board, right))
  }
</script>

{#snippet cardButton(card: number)}
  {@const dragged = drag?.card === card && drag.moving ? drag : null}
  <button
    type="button"
    class="tile card"
    class:selected={board.selected === card}
    class:dragging={dragged !== null}
    style:transform={dragged === null ? undefined : `translate(${dragged.dx}px, ${dragged.dy}px)`}
    data-card={card}
    aria-pressed={board.selected === card}
    disabled={locked}
    onclick={(event) => oncard(event, card)}
    onpointerdown={(event) => onpointerdown(event, card)}
    {onpointermove}
    {onpointerup}
    {onpointercancel}
    onlostpointercapture={onpointercancel}
  >
    <span lang={rightLang}>{right[card]}</span>
  </button>
{/snippet}

<!-- Escape drops the selection; every control inside is a button, so the keyboard handler only adds a shortcut. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="match" bind:this={root} {onkeydown}>
  <ol class="slots" aria-label="Woorden">
    {#each left as text, slot (slot)}
      {@const card = board.slots[slot]}
      {@const result = results?.[slot]}
      <li
        class="slot"
        class:over={drag?.over?.kind === 'slot' && drag.over.index === slot}
        class:ok={result?.ok === true}
        class:wrong={result?.ok === false}
        bind:this={slotElements[slot]}
      >
        <span class="word" lang={leftLang}>{text}</span>
        {#if result !== undefined}
          <span class="tile placed" lang={rightLang}>{result.given}</span>
          {#if result.ok}
            <span class="verdict"><span aria-hidden="true">✔</span> Goed</span>
          {:else}
            <span class="verdict">
              <span aria-hidden="true">✘</span> Hier hoort: <span class="correct" lang={rightLang}>{result.correct}</span>
            </span>
          {/if}
        {:else if card === null}
          <button
            type="button"
            class="tile drop"
            class:ready={board.selected !== null}
            data-slot={slot}
            disabled={locked}
            aria-label={board.selected === null ? `Lege plek bij ${text}` : `Zet ${right[board.selected]} bij ${text}`}
            onclick={(event) => onslot(event, slot)}
          ></button>
        {:else}
          {@render cardButton(card)}
        {/if}
      </li>
    {/each}
  </ol>
  <ul class="pool" class:over={drag?.over?.kind === 'pool'} aria-label="Kaarten" bind:this={pool}>
    {#each right as _, card (card)}
      <li>
        {#if results === null && slotOf(board, card) === null}
          {@render cardButton(card)}
        {:else}
          <span class="tile spot" aria-hidden="true"></span>
        {/if}
      </li>
    {/each}
  </ul>
</div>

{#if results === null}
  <div class="actions">
    {#if selectedSlot !== null}
      <button type="button" class="button button-secondary" disabled={locked} onclick={onputback}>Terugleggen</button>
    {/if}
    <button type="button" class="button check" disabled={locked || !complete} onclick={check}>Controleer</button>
  </div>
{/if}
<p class="visually-hidden" aria-live="polite">{announcement}</p>

<style>
  .match {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }

  .slots,
  .pool {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.625rem;
    align-content: start;
  }

  .pool {
    padding: 0.375rem;
    border-radius: var(--radius);
  }

  .pool.over {
    background: var(--color-bg);
    outline: 2px dashed var(--color-primary);
  }

  .slot {
    display: grid;
    gap: 0.375rem;
    padding: 0.375rem;
    border: 2px solid var(--color-control-border);
    border-radius: var(--radius);
    background: var(--color-bg);
  }

  .slot.over {
    border-color: var(--color-primary);
  }

  .slot.ok {
    border-color: var(--color-success-text);
    background: var(--color-success-bg);
  }

  .slot.wrong {
    border-color: var(--color-danger-text);
    background: var(--color-danger-bg);
  }

  .word {
    font-weight: 600;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .tile {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: 3rem;
    padding: 0.5rem 0.75rem;
    border: 2px solid var(--color-control-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    color: var(--color-text);
    font-size: 1.0625rem;
    overflow-wrap: anywhere;
  }

  .card {
    position: relative;
    cursor: grab;
    box-shadow: var(--shadow);
    /* The card follows the finger; the page still scrolls from everywhere else. */
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }

  .card:hover:not(:disabled) {
    border-color: var(--color-primary);
  }

  .card.selected {
    border-color: var(--color-primary);
    background: var(--color-primary);
    color: var(--color-on-primary);
  }

  .card.dragging {
    z-index: 1;
    cursor: grabbing;
    border-color: var(--color-primary);
    box-shadow: 0 6px 18px rgb(29 34 51 / 22%);
  }

  .card:disabled {
    cursor: default;
  }

  .drop {
    border-style: dashed;
    background: transparent;
    cursor: pointer;
  }

  .drop.ready {
    border-color: var(--color-primary);
  }

  .spot {
    border-style: dashed;
    background: transparent;
  }

  .placed {
    font-weight: 600;
  }

  .slot.wrong .placed {
    text-decoration: line-through;
  }

  .verdict {
    text-align: center;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .slot.ok .verdict {
    color: var(--color-success-text);
  }

  .slot.wrong .verdict {
    color: var(--color-danger-text);
  }

  .correct {
    font-weight: 700;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.75rem;
    margin-top: 1rem;
  }

  .check:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  @media (prefers-reduced-motion: no-preference) {
    .card:not(.dragging) {
      transition:
        transform 0.15s ease,
        background-color 0.15s ease;
    }
  }
</style>
