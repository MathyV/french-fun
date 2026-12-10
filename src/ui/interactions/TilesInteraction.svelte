<script lang="ts">
  import { tick } from 'svelte'
  import { joinTiles } from '../../core/generators/index.ts'
  import { isDrag } from './match.ts'
  import {
    insertionPoint,
    insertTile,
    isNear,
    moveTile,
    placedKeyAction,
    placeTile,
    removeAt,
    ROW_MARGIN,
    type InsertionPoint,
  } from './tiles.ts'

  /**
   * Builds a French sentence from word tiles. A tap puts a tile at the end of the row, a tap on a placed tile puts it
   * back. With a finger, pen or mouse a tile is dragged to any place in the row (a caret shows where it lands), a
   * placed tile is moved within the row, or dragged out of it to put it back; a press that moves less than the drag
   * threshold stays a tap. On a placed tile the arrow keys move it and Delete puts it back. "Controleer" submits the
   * row as the indices of its tiles. A used tile leaves an empty place in the bank, so the other tiles do not jump.
   */
  let {
    tiles,
    disabled = false,
    oncheck,
  }: {
    /** The shuffled tiles: the answer's words and the wrong tiles. */
    tiles: readonly string[]
    disabled?: boolean
    oncheck: (order: number[]) => void
  } = $props()

  interface Drag {
    tile: number
    /** The tile was picked up from the row rather than from the bank. */
    fromRow: boolean
    pointerId: number
    startX: number
    startY: number
    dx: number
    dy: number
    moving: boolean
    /** Where the tile lands when dropped now; null outside the row. */
    over: InsertionPoint | null
  }

  let row: number[] = $state([])
  let drag: Drag | null = $state.raw(null)
  let line: HTMLOListElement | undefined = $state()
  let build: HTMLDivElement | undefined = $state()
  const helpId = $props.id()
  /** The click that follows a drag's pointerup is not a tap. */
  let dragJustEnded = false

  const sentence = $derived(row.length === 0 ? '' : joinTiles(row.map((tile) => tiles[tile])))

  /** The caret where the dragged tile lands, relative to the row's container. */
  const caret = $derived.by(() => {
    const at = drag?.over?.caret
    if (at === undefined || at === null || build === undefined) return null
    const origin = build.getBoundingClientRect()
    return { left: at.x - origin.left, top: at.top - origin.top, height: at.bottom - at.top }
  })

  /** The click is the end of a drag, not a tap. A keyboard click (detail 0) always counts. */
  function endsDrag(event: MouseEvent): boolean {
    if (!dragJustEnded || event.detail === 0) return false
    dragJustEnded = false
    return true
  }

  function remove(position: number): void {
    if (!disabled) row = removeAt(row, position)
  }

  function onbankclick(event: MouseEvent, tile: number): void {
    if (!endsDrag(event) && !disabled) row = placeTile(row, tile)
  }

  function onplacedclick(event: MouseEvent, position: number): void {
    if (!endsDrag(event)) remove(position)
  }

  function focusPlaced(position: number): void {
    // Wait for the row to render the moved tile before focusing it.
    void tick().then(() => line?.querySelectorAll<HTMLElement>('button')[position]?.focus())
  }

  function onplacedkey(event: KeyboardEvent, position: number): void {
    if (disabled) return
    const action = placedKeyAction(event)
    if (action === null) return
    event.preventDefault()
    if (action.kind === 'remove') {
      remove(position)
      focusPlaced(Math.min(position, row.length - 1))
      return
    }
    const to = Math.max(0, Math.min(row.length - 1, position + action.by))
    row = moveTile(row, position, to)
    focusPlaced(to)
  }

  /** Where `tile` lands when dropped at (x, y): among the other placed tiles, or null outside the row. */
  function landing(tile: number, x: number, y: number): InsertionPoint | null {
    if (line === undefined || !isNear(line.getBoundingClientRect(), x, y, ROW_MARGIN)) return null
    const others = [...line.querySelectorAll<HTMLElement>('[data-tile]')].filter((element) => element.dataset.tile !== String(tile))
    return insertionPoint(
      others.map((element) => element.getBoundingClientRect()),
      x,
      y,
    )
  }

  function onpointerdown(event: PointerEvent, tile: number, fromRow: boolean): void {
    dragJustEnded = false
    if (disabled || !event.isPrimary || event.button !== 0) return
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    drag = { tile, fromRow, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, dx: 0, dy: 0, moving: false, over: null }
  }

  function onpointermove(event: PointerEvent): void {
    if (drag === null || event.pointerId !== drag.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moving && !isDrag(dx, dy)) return
    drag = { ...drag, dx, dy, moving: true, over: landing(drag.tile, event.clientX, event.clientY) }
  }

  function onpointerup(event: PointerEvent): void {
    if (drag === null || event.pointerId !== drag.pointerId) return
    const { tile, fromRow, moving } = drag
    drag = null
    if (!moving) return
    dragJustEnded = true
    if (disabled) return
    const over = landing(tile, event.clientX, event.clientY)
    if (over !== null) row = insertTile(row, tile, over.index)
    else if (fromRow) row = row.filter((placed) => placed !== tile)
  }

  /** An aborted drag (pointercancel, or the capture lost) changes nothing. */
  function onpointercancel(event: PointerEvent): void {
    if (drag !== null && event.pointerId === drag.pointerId) drag = null
  }

  function submit(): void {
    if (!disabled && row.length > 0) oncheck([...row])
  }
</script>

{#snippet tileButton(tile: number, position: number | null)}
  {@const dragged = drag?.tile === tile && drag.moving ? drag : null}
  <button
    type="button"
    class="tile"
    class:placed={position !== null}
    class:dragging={dragged !== null}
    style:transform={dragged === null ? undefined : `translate(${dragged.dx}px, ${dragged.dy}px)`}
    data-tile={position === null ? undefined : tile}
    lang="fr"
    aria-label={position === null ? undefined : `${tiles[tile]}, woord ${position + 1}: terugleggen`}
    {disabled}
    onclick={(event) => (position === null ? onbankclick(event, tile) : onplacedclick(event, position))}
    onkeydown={(event) => {
      if (position !== null) onplacedkey(event, position)
    }}
    onpointerdown={(event) => onpointerdown(event, tile, position !== null)}
    {onpointermove}
    {onpointerup}
    {onpointercancel}
    onlostpointercapture={onpointercancel}
  >
    {tiles[tile]}
  </button>
{/snippet}

<div class="tiles">
  <p class="instruction" id={helpId}>
    Tik de woorden in de juiste volgorde, of sleep een woord naar de juiste plaats. Tik op een woord in je zin om het
    terug te leggen.
  </p>
  <div class="build" bind:this={build}>
    <ol class="line" class:over={drag !== null && drag.over !== null} aria-label="Jouw zin" aria-describedby={helpId} bind:this={line}>
      {#each row as tile, position (tile)}
        <li>{@render tileButton(tile, position)}</li>
      {/each}
    </ol>
    {#if caret !== null}
      <span class="caret" aria-hidden="true" style:left="{caret.left}px" style:top="{caret.top}px" style:height="{caret.height}px"></span>
    {/if}
  </div>
  <p class="visually-hidden" aria-live="polite">
    {#if sentence !== ''}Jouw zin: <span lang="fr">{sentence}</span>{/if}
  </p>

  <ul class="bank" aria-label="Woorden">
    {#each tiles as text, tile (tile)}
      <li>
        {#if row.includes(tile)}
          <span class="tile used" aria-hidden="true">{text}</span>
        {:else}
          {@render tileButton(tile, null)}
        {/if}
      </li>
    {/each}
  </ul>

  <button type="button" class="button submit" disabled={disabled || row.length === 0} onclick={submit}>Controleer</button>
</div>

<style>
  .instruction {
    color: var(--color-muted);
  }

  .line,
  .bank {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .build {
    position: relative;
  }

  .line {
    min-height: 3.75rem;
    padding: 0.5rem 0;
    border-bottom: 2px solid var(--color-border);
    margin-bottom: 1rem;
    align-content: flex-start;
  }

  .line.over {
    border-bottom-color: var(--color-primary);
  }

  /* Where a dragged tile lands, between two tiles or before or after a line's tiles. */
  .caret {
    position: absolute;
    width: 3px;
    margin-left: -1.5px;
    border-radius: 2px;
    background: var(--color-primary);
    pointer-events: none;
  }

  .tile {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    min-width: 2.75rem;
    justify-content: center;
    padding: 0.25rem 0.875rem;
    border: 2px solid var(--color-control-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    color: var(--color-text);
    font-size: 1.125rem;
    box-shadow: var(--shadow);
    cursor: pointer;
    /* A tile follows the finger; the page still scrolls from everywhere else. */
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }

  .tile:hover:not(:disabled) {
    border-color: var(--color-primary);
  }

  .tile:disabled {
    cursor: default;
  }

  .tile.placed {
    border-color: var(--color-primary);
    font-weight: 600;
  }

  .tile.dragging {
    position: relative;
    z-index: 1;
    cursor: grabbing;
    border-color: var(--color-primary);
    box-shadow: 0 6px 18px rgb(29 34 51 / 22%);
  }

  /* The place of a tile in the row keeps its size, so the bank does not reflow. */
  .tile.used {
    visibility: hidden;
  }

  .bank li:has(.used) {
    border-radius: var(--radius);
    background: var(--color-border);
  }

  .submit {
    width: 100%;
    margin-top: 1rem;
  }

  .submit:disabled {
    opacity: 0.5;
    cursor: default;
  }

  @media (prefers-reduced-motion: no-preference) {
    .caret {
      transition:
        left 80ms ease-out,
        top 80ms ease-out;
    }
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
