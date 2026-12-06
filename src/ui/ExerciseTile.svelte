<script lang="ts">
  import type { Exercise } from '../core/content/schema.ts'
  import type { Progress } from '../core/progress/index.ts'
  import type { Multiplier } from '../core/session/index.ts'
  import { discoveryLabel, multiplierText } from './bonus.ts'
  import ProgressBar from './ProgressBar.svelte'

  let {
    exercise,
    progress,
    href,
    discovery = 1,
  }: { exercise: Exercise; progress: Progress; href: string; discovery?: Multiplier } = $props()
</script>

<a class="card tile" {href}>
  <span class="icon" aria-hidden="true">{exercise.icon}</span>
  <span class="title" lang="nl">{exercise.title}</span>
  {#if discovery > 1}
    <span class="discovery" title={discoveryLabel(discovery)}>
      <span aria-hidden="true">{multiplierText(discovery)}</span>
      <span class="visually-hidden">{discoveryLabel(discovery)}</span>
    </span>
  {/if}
  <ProgressBar {progress} small />
</a>

<style>
  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.375rem;
    min-width: 0;
    height: 100%;
    min-height: 2.75rem;
    color: inherit;
    text-decoration: none;
  }

  .tile:hover {
    border-color: var(--color-primary);
  }

  /* The discovery bonus sits in the top right corner, clear of the icon and the title. */
  .discovery {
    position: absolute;
    top: 0.5rem;
    right: 0.5rem;
    padding: 0.0625rem 0.5rem;
    border-radius: 999px;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
    font-size: 0.875rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .icon {
    font-size: 1.75rem;
    line-height: 1;
  }

  .title {
    font-weight: 600;
    min-width: 0;
    overflow-wrap: anywhere;
    hyphens: auto;
    /* Only long words are broken, so ordinary titles keep whole words. */
    hyphenate-limit-chars: 12 5 5;
  }

  .tile :global(.progress) {
    margin-top: auto;
    padding-top: 0.25rem;
  }
</style>
