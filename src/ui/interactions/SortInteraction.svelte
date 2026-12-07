<script lang="ts">
  import MixedText from '../MixedText.svelte'
  import { plainText } from '../../core/content/mixed-text.ts'
  import { tick } from 'svelte'
  import type { SortGroup } from '../../core/generators/index.ts'
  import type { SortResult } from '../round-view.ts'
  import { isDrag, targetAt } from './match.ts'
  import {
    cardsIn,
    dropCard,
    emptySortBoard,
    placementsOf,
    poolCards,
    sortComplete,
    takeBackCard,
    tapGroup,
    tapSortCard,
    type SortBoard,
    type SortPlacement,
    type SortTarget,
  } from './sort.ts'

  /**
   * The student puts every card into a group first: by dragging it with a finger or the mouse, by tapping the card
   * and then the group, or with the keyboard (Enter or Space on a card, then on a group). A placed card can be moved
   * again or taken back. Nothing is judged until "Controleer" sends all placements to `oncheck`; the parent then
   * passes each card's result in `results`, by card.
   */
  let {
    cards,
    groups,
    results = null,
    disabled = false,
    cardLang,
    oncheck,
  }: {
    cards: readonly string[]
    groups: readonly SortGroup[]
    /** Each card's result once the cards are checked, null before. */
    results?: readonly SortResult[] | null
    disabled?: boolean
    /** Set to `fr` for French cards, for screen readers. */
    cardLang?: 'fr'
    oncheck: (placements: SortPlacement[]) => void
  } = $props()

  interface Drag {
    card: number
    pointerId: number
    startX: number
    startY: number
    dx: number
    dy: number
    moving: boolean
    over: SortTarget | null
  }

  // The number of cards never changes within a step: the parent keys this component per step.
  // svelte-ignore state_referenced_locally
  let board: SortBoard = $state.raw(emptySortBoard(cards.length))
  let drag: Drag | null = $state.raw(null)
  let announcement = $state('')
  let root: HTMLElement | undefined = $state()
  let pool: HTMLElement | undefined = $state()
  const groupElements: HTMLElement[] = $state([])
  /** The click that follows a drag's pointerup is not a tap. */
  let dragJustEnded = false

  const locked = $derived(disabled || results !== null)
  const complete = $derived(sortComplete(board))
  const unplaced = $derived(poolCards(board))
  const selectedPlaced = $derived(board.selected !== null && board.placed[board.selected] !== null)

  /** Where each card is shown: by the student's placement, or after checking by the group the student chose. */
  function groupCards(group: number): number[] {
    if (results === null) return cardsIn(board, group)
    const id = groups[group]?.id
    return results.flatMap((result, card) => (result.group === id ? [card] : []))
  }

  function set(next: SortBoard, card: number): void {
    board = next
    const at = next.placed[card]
    if (next.selected === card) announcement = `${cards[card]} gekozen. Kies nu de groep waar het bij hoort.`
    else if (at !== null && at !== undefined) announcement = `${cards[card]} ligt nu bij ${plainText(groups[at]?.label ?? '')}.`
    else announcement = `${cards[card]} ligt weer bij de kaarten.`
  }

  async function focus(selector: string): Promise<void> {
    await tick()
    root?.querySelector<HTMLElement>(selector)?.focus()
  }

  /** After a keyboard action, focus goes where the next keyboard step happens. */
  function focusNext(keyboard: boolean): void {
    if (!keyboard) return
    if (board.selected !== null) void focus('[data-group="0"]')
    else void focus(complete ? '.check' : '.pool [data-card]')
  }

  function oncard(event: MouseEvent, card: number): void {
    const keyboard = event.detail === 0
    if (dragJustEnded && !keyboard) {
      dragJustEnded = false
      return
    }
    if (locked) return
    const next = tapSortCard(board, card)
    if (next.selected === card) set(next, card)
    else {
      board = next
      announcement = ''
    }
    focusNext(keyboard)
  }

  function ongroup(event: MouseEvent, group: number): void {
    const card = board.selected
    if (locked || card === null) return
    set(tapGroup(board, group), card)
    focusNext(event.detail === 0)
  }

  function onputback(event: MouseEvent): void {
    const card = board.selected
    if (locked || card === null) return
    set(takeBackCard(board, card), card)
    if (event.detail === 0) void focus(`[data-card="${card}"]`)
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && board.selected !== null) {
      board = { ...board, selected: null }
      announcement = ''
    }
  }

  function dropTargets(): { target: SortTarget; rect: DOMRect }[] {
    const targets: { target: SortTarget; rect: DOMRect }[] = groupElements.map((element, index) => ({
      target: { kind: 'group', index },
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
    const next = dropCard(board, card, target)
    if (target === null) board = next
    else set(next, card)
  }

  function onpointercancel(event: PointerEvent): void {
    if (drag !== null && event.pointerId === drag.pointerId) drag = null
  }

  function check(): void {
    if (locked || !complete) return
    oncheck(
      placementsOf(
        board,
        groups.map((group) => group.id),
      ),
    )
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
    <span lang={cardLang}>{cards[card]}</span>
  </button>
{/snippet}

<!-- Escape drops the selection; every control inside is a button, so the keyboard handler only adds a shortcut. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="sort" bind:this={root} {onkeydown}>
  {#if results === null}
    <ul class="pool" class:over={drag?.over?.kind === 'pool'} aria-label="Kaarten" bind:this={pool}>
      {#each unplaced as card (card)}
        <li>{@render cardButton(card)}</li>
      {:else}
        <li class="empty">Alle kaarten liggen in een groep.</li>
      {/each}
    </ul>
  {/if}
  <div class="groups" class:many={groups.length > 2}>
    {#each groups as group, index (group.id)}
      <section
        class="group"
        class:over={drag?.over?.kind === 'group' && drag.over.index === index}
        aria-label={plainText(group.label)}
        bind:this={groupElements[index]}
      >
        <button
          type="button"
          class="group-label"
          class:ready={board.selected !== null && !locked}
          data-group={index}
          disabled={locked}
          aria-label={board.selected === null || locked ? plainText(group.label) : `Leg ${cards[board.selected]} bij ${plainText(group.label)}`}
          onclick={(event) => ongroup(event, index)}
        >
          <MixedText text={group.label} />
        </button>
        <ul class="placed">
          {#each groupCards(index) as card (card)}
            {@const result = results?.[card]}
            {#if result === undefined}
              <li>{@render cardButton(card)}</li>
            {:else}
              <li class="result" class:ok={result.ok} class:wrong={!result.ok}>
                <span class="text" lang={cardLang}>{cards[card]}</span>
                {#if result.ok}
                  <span class="verdict"><span aria-hidden="true">✔</span> Goed</span>
                {:else}
                  <span class="verdict"><span aria-hidden="true">✘</span> Hoort bij: <strong><MixedText text={result.correct} /></strong></span>
                  {#if result.why !== undefined}
                    <span class="why"><MixedText text={result.why} /></span>
                  {/if}
                {/if}
              </li>
            {/if}
          {/each}
        </ul>
      </section>
    {/each}
  </div>
</div>

{#if results === null}
  <div class="actions">
    {#if selectedPlaced}
      <button type="button" class="button button-secondary" disabled={locked} onclick={onputback}>Terugleggen</button>
    {/if}
    <button type="button" class="button check" disabled={locked || !complete} onclick={check}>Controleer</button>
  </div>
{/if}
<p class="visually-hidden" aria-live="polite">{announcement}</p>

<style>
  .sort {
    display: grid;
    gap: 0.75rem;
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .pool {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    min-height: 3.75rem;
    padding: 0.375rem;
    border-radius: var(--radius);
  }

  .pool.over {
    background: var(--color-bg);
    outline: 2px dashed var(--color-primary);
  }

  .empty {
    align-self: center;
    color: var(--color-muted);
  }

  .groups {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }

  /* Three or four groups: two columns still, each at least wide enough for a card. */
  .groups.many {
    grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
  }

  .group {
    display: grid;
    align-content: start;
    gap: 0.5rem;
    min-height: 8rem;
    padding: 0.375rem;
    border: 2px dashed var(--color-control-border);
    border-radius: var(--radius);
    background: var(--color-bg);
  }

  .group.over {
    border-color: var(--color-primary);
    border-style: solid;
  }

  .group-label {
    min-height: 2.75rem;
    padding: 0.25rem 0.5rem;
    border: 2px solid transparent;
    border-radius: var(--radius);
    background: transparent;
    color: var(--color-text);
    font-size: 1.0625rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .group-label.ready {
    border-color: var(--color-primary);
    background: var(--color-surface);
    cursor: pointer;
  }

  .group-label:disabled {
    cursor: default;
  }

  .placed {
    display: grid;
    gap: 0.5rem;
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

  .pool .tile {
    width: auto;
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

  .result {
    display: grid;
    gap: 0.125rem;
    padding: 0.375rem 0.5rem;
    border: 2px solid;
    border-radius: var(--radius);
    text-align: center;
    overflow-wrap: anywhere;
  }

  .result.ok {
    border-color: var(--color-success-text);
    background: var(--color-success-bg);
  }

  .result.wrong {
    border-color: var(--color-danger-text);
    background: var(--color-danger-bg);
  }

  .result .text {
    font-weight: 600;
  }

  .result.wrong .text {
    text-decoration: line-through;
  }

  .verdict {
    font-weight: 600;
  }

  .result.ok .verdict {
    color: var(--color-success-text);
  }

  .result.wrong .verdict {
    color: var(--color-danger-text);
  }

  .why {
    font-size: 0.875rem;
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
