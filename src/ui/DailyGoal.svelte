<script lang="ts">
  import type { DailyStatus } from '../core/progress/index.ts'
  import { dailyGoalText, streakText } from './home.ts'

  /** Today's XP goal as a small ring and the daily streak, as a pill next to the total XP. */
  let { status }: { status: DailyStatus } = $props()

  // The ring's circle has a circumference of 100, so the dash length is the percentage.
  const RADIUS = 100 / (2 * Math.PI)
  const share = $derived(Math.min(status.xp / status.goal, 1))
</script>

<span class="daily" class:reached={status.reached}>
  <span class="goal" title={dailyGoalText(status)}>
    <svg class="ring" viewBox="0 0 36 36" aria-hidden="true">
      <circle class="ring-track" cx="18" cy="18" r={RADIUS} />
      <!-- Without XP there is no fill, as a round line cap would still draw a dot. -->
      {#if share > 0}
        <circle class="ring-fill" cx="18" cy="18" r={RADIUS} stroke-dasharray="{share * 100} 100" />
      {/if}
    </svg>
    <!-- A reached goal also shows a check mark, not a colour alone. -->
    {#if status.reached}<span class="check" aria-hidden="true">✓</span>{/if}
    <span class="visually-hidden">{dailyGoalText(status)}.</span>
  </span>
  <span class="streak" title={streakText(status.streak)}>
    <span aria-hidden="true">🔥 {status.streak}</span>
    <span class="visually-hidden">{streakText(status.streak)}.</span>
  </span>
</span>

<style>
  .daily {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.25rem 0.625rem 0.25rem 0.375rem;
    border-radius: 999px;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
    font-weight: 700;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .goal {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
  }

  .ring {
    grid-area: 1 / 1;
    width: 100%;
    height: 100%;
    transform: rotate(-90deg);
  }

  .ring-track,
  .ring-fill {
    fill: none;
    stroke-width: 4;
  }

  .ring-track {
    stroke: var(--color-surface);
  }

  .ring-fill {
    stroke: var(--color-primary);
    stroke-linecap: round;
    transition: stroke-dasharray 0.3s ease;
  }

  .reached .ring-fill {
    stroke: var(--color-success-text);
  }

  .check {
    grid-area: 1 / 1;
    font-size: 0.875rem;
    line-height: 1;
    color: var(--color-success-text);
  }

  @media (prefers-reduced-motion: reduce) {
    .ring-fill {
      transition: none;
    }
  }
</style>
