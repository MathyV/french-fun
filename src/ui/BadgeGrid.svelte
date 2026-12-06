<script lang="ts">
  import type { BadgeView } from '../core/progress/index.ts'
  import { badgeLabel, badgeText } from './home.ts'

  /**
   * One small square per badge: earned ones in colour, locked ones dimmed with a lock. Tapping a square shows its
   * name and description under the grid; tapping it again hides them.
   */
  let { badges }: { badges: readonly BadgeView[] } = $props()

  let shown: string | null = $state(null)
  const shownBadge = $derived(badges.find((badge) => badge.key === shown) ?? null)
  const textId = $props.id()
</script>

<ul aria-label="Onderscheidingen">
  {#each badges as badge (badge.key)}
    {@const open = shown === badge.key}
    {@const locked = badge.earnedOn === null}
    <li>
      <button
        type="button"
        class="box"
        class:locked
        aria-expanded={open}
        aria-controls={textId}
        title={badge.name}
        onclick={() => (shown = open ? null : badge.key)}
      >
        <span class="icon" aria-hidden="true">{badge.icon}</span>
        {#if locked}<span class="lock" aria-hidden="true">🔒</span>{/if}
        <span class="visually-hidden">{badgeLabel(badge)}</span>
      </button>
    </li>
  {/each}
</ul>
<p id={textId} class="text muted" aria-live="polite">{shownBadge === null ? '' : badgeText(shownBadge)}</p>

<style>
  ul {
    list-style: none;
    margin: 0.75rem 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(3.5rem, 1fr));
    gap: 0.5rem;
  }

  .box {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    aspect-ratio: 1;
    min-height: 3.5rem;
    max-height: 4rem;
    max-width: 4rem;
    margin: 0 auto;
    padding: 0;
    border: 2px solid var(--color-success-text);
    border-radius: 0.75rem;
    background: var(--color-success-bg);
    cursor: pointer;
  }

  .box:hover {
    border-color: var(--color-primary);
  }

  .box.locked {
    border: 1px dashed var(--color-border);
    background: var(--color-surface);
  }

  .box[aria-expanded='true'] {
    border: 2px solid var(--color-primary);
  }

  .icon {
    font-size: 1.5rem;
    line-height: 1;
  }

  .locked .icon {
    filter: grayscale(1);
    opacity: 0.45;
  }

  /* The lock marks a badge not earned yet, so the state is not shown by colour alone. */
  .lock {
    position: absolute;
    right: 0.125rem;
    bottom: 0.125rem;
    font-size: 0.75rem;
    line-height: 1;
  }

  .text {
    min-height: 1.5rem;
    margin: 0.5rem 0 0;
    font-size: 0.9375rem;
  }
</style>
