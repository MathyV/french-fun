<script lang="ts">
  import { tick } from 'svelte'
  import { joinTiles } from '../../core/generators/index.ts'
  import { moveTile, placedKeyAction, placeTile, removeAt } from './tiles.ts'

  /**
   * Builds a French sentence from word tiles: a tap puts a tile at the end of the row, a tap on a placed tile puts
   * it back; on a placed tile the arrow keys move it and Delete puts it back. "Controleer" submits the row as the
   * indices of its tiles. A used tile leaves an empty place in the bank, so the other tiles do not jump.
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

  let row: number[] = $state([])
  let line: HTMLOListElement | undefined = $state()
  const helpId = $props.id()

  const sentence = $derived(row.length === 0 ? '' : joinTiles(row.map((tile) => tiles[tile])))

  function place(tile: number): void {
    if (!disabled) row = placeTile(row, tile)
  }

  function remove(position: number): void {
    if (!disabled) row = removeAt(row, position)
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

  function submit(): void {
    if (!disabled && row.length > 0) oncheck([...row])
  }
</script>

<div class="tiles">
  <p class="instruction" id={helpId}>
    Tik de woorden in de juiste volgorde. Tik op een woord in je zin om het terug te leggen.
  </p>
  <ol class="line" class:empty={row.length === 0} aria-label="Jouw zin" aria-describedby={helpId} bind:this={line}>
    {#each row as tile, position (tile)}
      <li>
        <button
          type="button"
          class="tile placed"
          lang="fr"
          aria-label="{tiles[tile]}, woord {position + 1}: terugleggen"
          {disabled}
          onclick={() => remove(position)}
          onkeydown={(event) => onplacedkey(event, position)}
        >
          {tiles[tile]}
        </button>
      </li>
    {/each}
  </ol>
  <p class="visually-hidden" aria-live="polite">
    {#if sentence !== ''}Jouw zin: <span lang="fr">{sentence}</span>{/if}
  </p>

  <ul class="bank" aria-label="Woorden">
    {#each tiles as text, tile (tile)}
      <li>
        {#if row.includes(tile)}
          <span class="tile used" aria-hidden="true">{text}</span>
        {:else}
          <button type="button" class="tile" lang="fr" {disabled} onclick={() => place(tile)}>{text}</button>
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

  .line {
    min-height: 3.75rem;
    padding: 0.5rem 0;
    border-bottom: 2px solid var(--color-border);
    margin-bottom: 1rem;
    align-content: flex-start;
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

  /* On a phone the main action stays in reach at the bottom of the screen. */
  @media (max-width: 40rem) {
    .submit {
      position: sticky;
      bottom: 0.75rem;
      box-shadow: var(--shadow);
    }
  }
</style>
