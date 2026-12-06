<script lang="ts">
  import { tapLeft, tapRight, type MatchPair, type MatchSelection } from './match.ts'

  /**
   * Two columns to connect by tapping a left and a right side, in either order. Each made pair goes to `onpair`;
   * the parent judges it (round reducer) and reports back through `matched` and `lastResult`. `lastResult.id`
   * changes per judged pair, so the same wrong pair twice shakes twice.
   */
  let {
    left,
    right,
    matched,
    lastResult,
    disabled = false,
    leftLang,
    rightLang,
    onpair,
  }: {
    /** Left sides in item order. */
    left: readonly string[]
    /** Right sides, shuffled. */
    right: readonly string[]
    /** Pairs judged correct so far. */
    matched: readonly MatchPair[]
    lastResult?: MatchPair & { ok: boolean; id: number }
    disabled?: boolean
    /** Set to `fr` for a French column, for screen readers. */
    leftLang?: 'fr'
    rightLang?: 'fr'
    onpair: (leftIndex: number, right: string) => void
  } = $props()

  let selection: MatchSelection = $state(null)
  let shaking: MatchPair | null = $state(null)
  let announcement = $state('')

  const matchedLeft = $derived(new Set(matched.map((pair) => pair.leftIndex)))
  const matchedRight = $derived(new Set(matched.map((pair) => pair.right)))

  $effect(() => {
    const result = lastResult
    if (result === undefined) return
    announcement = result.ok ? 'Goed, dat paar klopt!' : 'Dat paar hoort niet bij elkaar. Probeer het nog eens.'
    if (result.ok) return
    shaking = { leftIndex: result.leftIndex, right: result.right }
    const timer = setTimeout(() => (shaking = null), 600)
    return () => clearTimeout(timer)
  })

  function apply(step: { selection: MatchSelection; pair?: MatchPair }): void {
    selection = step.selection
    if (step.pair !== undefined) onpair(step.pair.leftIndex, step.pair.right)
  }
</script>

<div class="match">
  <ul class="column" aria-label="Linkerkolom">
    {#each left as text, index (index)}
      {@const done = matchedLeft.has(index)}
      <li>
        <button
          type="button"
          class="tile"
          class:selected={selection?.side === 'left' && selection.leftIndex === index}
          class:done
          class:shake={shaking?.leftIndex === index}
          aria-pressed={selection?.side === 'left' && selection.leftIndex === index}
          disabled={disabled || done}
          onclick={() => apply(tapLeft(selection, index))}
        >
          <span lang={leftLang}>{text}</span>
          {#if done}<span class="mark" aria-hidden="true">✓</span><span class="visually-hidden">(goed)</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
  <ul class="column" aria-label="Rechterkolom">
    {#each right as text (text)}
      {@const done = matchedRight.has(text)}
      <li>
        <button
          type="button"
          class="tile"
          class:selected={selection?.side === 'right' && selection.right === text}
          class:done
          class:shake={shaking?.right === text}
          aria-pressed={selection?.side === 'right' && selection.right === text}
          disabled={disabled || done}
          onclick={() => apply(tapRight(selection, text))}
        >
          <span lang={rightLang}>{text}</span>
          {#if done}<span class="mark" aria-hidden="true">✓</span><span class="visually-hidden">(goed)</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
</div>
<p class="visually-hidden" aria-live="polite">{announcement}</p>

<style>
  .match {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }

  .column {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.625rem;
    align-content: start;
  }

  .tile {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.375rem;
    width: 100%;
    min-height: 3.25rem;
    padding: 0.5rem 0.75rem;
    border: 2px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    color: var(--color-text);
    font-size: 1.0625rem;
    cursor: pointer;
    box-shadow: var(--shadow);
    overflow-wrap: anywhere;
  }

  .tile:hover:not(:disabled) {
    border-color: var(--color-primary);
  }

  .tile.selected {
    border-color: var(--color-primary);
    background: var(--color-primary);
    color: var(--color-on-primary);
  }

  .tile.done {
    border-color: transparent;
    background: var(--color-success-bg);
    color: var(--color-success-text);
    box-shadow: none;
    cursor: default;
  }

  .tile.shake {
    border-color: var(--color-danger-text);
    background: var(--color-danger-bg);
    color: var(--color-danger-text);
    animation: shake 0.4s ease-in-out;
  }

  .mark {
    font-weight: 700;
  }

  @keyframes shake {
    0%,
    100% {
      transform: translateX(0);
    }
    20%,
    60% {
      transform: translateX(-6px);
    }
    40%,
    80% {
      transform: translateX(6px);
    }
  }

  /* Without motion the red border and background alone show the wrong pair. */
  @media (prefers-reduced-motion: reduce) {
    .tile.shake {
      animation: none;
    }
  }
</style>
