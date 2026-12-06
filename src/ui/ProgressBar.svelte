<script lang="ts">
  import type { Progress } from '../core/progress/index.ts'
  import { percentText } from './home.ts'

  let { progress, small = false }: { progress: Progress; small?: boolean } = $props()
</script>

<!-- The percentage carries the meaning; the bar repeats it visually. -->
<span class="progress" class:small>
  <span class="track" aria-hidden="true"><span class="fill" style:width="{progress.share * 100}%"></span></span>
  <span class="text">{percentText(progress)}</span>
</span>

<style>
  .progress {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }

  .track {
    flex: 1 1 0;
    min-width: 0;
    display: block;
    height: 0.625rem;
    border-radius: 999px;
    background: var(--color-border);
    overflow: hidden;
  }

  .fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--color-primary);
    transition: width 0.3s ease;
  }

  .text {
    flex: none;
    min-width: 2.75rem;
    text-align: right;
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--color-muted);
    font-variant-numeric: tabular-nums;
  }

  .small .track {
    height: 0.375rem;
  }

  .small .text {
    min-width: 2.5rem;
    font-size: 0.875rem;
  }

  @media (prefers-reduced-motion: reduce) {
    .fill {
      transition: none;
    }
  }
</style>
