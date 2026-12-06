<script lang="ts">
  import type { BadgeView } from '../core/progress/index.ts'
  import { badgeLabel, badgeProgress, badgeText } from './home.ts'

  /**
   * One small square per badge: reached ones in colour, locked ones dimmed with a lock. A counting badge shows its
   * level as filled dots and its progress toward the next level ("37/50"); its border takes the colour of the level.
   * Tapping a square shows its name, level and description under the grid; tapping it again hides them.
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
    {@const progress = badgeProgress(badge)}
    <li>
      <button
        type="button"
        class="box level-{badge.levelCount > 1 ? badge.level : 0}"
        class:locked
        aria-expanded={open}
        aria-controls={textId}
        title={badge.name}
        onclick={() => (shown = open ? null : badge.key)}
      >
        <span class="icon" aria-hidden="true">{badge.icon}</span>
        {#if badge.levelCount > 1}
          <span class="pips" aria-hidden="true">
            {#each { length: badge.levelCount }, index (index)}
              <span class="pip" class:filled={index < badge.level}></span>
            {/each}
          </span>
          <span class="progress" aria-hidden="true">{progress ?? 'max'}</span>
        {/if}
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
    grid-template-columns: repeat(auto-fill, minmax(4rem, 1fr));
    gap: 0.5rem;
  }

  .box {
    /* The colour of the level reached: the border, the filled dots and the background tint. */
    --level: var(--color-success-text);
    --level-bg: var(--color-success-bg);
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.25rem;
    width: 100%;
    aspect-ratio: 1;
    min-height: 4rem;
    max-height: 4.5rem;
    max-width: 4.5rem;
    margin: 0 auto;
    padding: 0.375rem 0.25rem 0.25rem;
    border: 2px solid var(--level);
    border-radius: 0.75rem;
    background: var(--level-bg);
    color: var(--color-text);
    cursor: pointer;
  }

  /* Brons to diamant. Each border has at least 3:1 contrast against the page; the dots and the label say the same. */
  .level-1 {
    --level: #9a5b2a;
    --level-bg: #f8e9dc;
  }

  .level-2 {
    --level: #687082;
    --level-bg: #eef0f4;
  }

  .level-3 {
    --level: #8a6a00;
    --level-bg: #fff0c4;
  }

  .level-4 {
    --level: #2f7480;
    --level-bg: #e0f2f4;
  }

  .level-5 {
    --level: #5b3fc4;
    --level-bg: #ece7fd;
  }

  .box:hover {
    border-color: var(--color-primary);
  }

  .box.locked {
    --level: var(--color-control-border);
    border: 1px dashed var(--color-border);
    background: var(--color-surface);
  }

  .box[aria-expanded='true'] {
    border: 2px solid var(--color-primary);
  }

  .icon {
    font-size: 1.25rem;
    line-height: 1.25;
  }

  .locked .icon {
    filter: grayscale(1);
    opacity: 0.45;
  }

  .pips {
    display: flex;
    gap: 0.1875rem;
  }

  .pip {
    width: 0.375rem;
    height: 0.375rem;
    border: 1px solid var(--level);
    border-radius: 50%;
  }

  .pip.filled {
    background: var(--level);
  }

  .progress {
    font-size: 0.6875rem;
    font-weight: 600;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* The lock marks a badge not earned yet, so the state is not shown by colour alone. */
  .lock {
    position: absolute;
    right: 0.25rem;
    top: 0.25rem;
    font-size: 0.625rem;
    line-height: 1;
  }

  .text {
    min-height: 1.5rem;
    margin: 0.5rem 0 0;
    font-size: 0.9375rem;
  }
</style>
