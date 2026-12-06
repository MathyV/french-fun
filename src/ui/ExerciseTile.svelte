<script lang="ts">
  import type { Exercise } from '../core/content/schema.ts'
  import type { Progress } from '../core/progress/index.ts'
  import ProgressBar from './ProgressBar.svelte'

  let { exercise, progress, href }: { exercise: Exercise; progress: Progress; href: string } = $props()
</script>

<a class="card tile" {href}>
  <span class="icon" aria-hidden="true">{exercise.icon}</span>
  <span class="title" lang="nl">{exercise.title}</span>
  <ProgressBar {progress} small />
</a>

<style>
  .tile {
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
