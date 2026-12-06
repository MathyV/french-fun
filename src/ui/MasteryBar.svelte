<script lang="ts">
  import type { Mastery } from '../core/progress/index.ts'
  import { masteryText } from './home.ts'

  let { mastery, small = false }: { mastery: Mastery; small?: boolean } = $props()
</script>

<!-- The text carries the meaning; the bar repeats it visually. -->
<span class="mastery" class:small>
  <span class="track" aria-hidden="true"><span class="fill" style:width="{mastery.share * 100}%"></span></span>
  <span class="text">{masteryText(mastery)}</span>
</span>

<style>
  .mastery {
    display: grid;
    gap: 0.25rem;
  }

  .track {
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
  }

  .text {
    font-size: 0.9375rem;
    color: var(--color-muted);
  }

  .small .track {
    height: 0.375rem;
  }

  .small .text {
    font-size: 0.875rem;
  }
</style>
