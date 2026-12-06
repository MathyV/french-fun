<script lang="ts">
  import type { QuestView } from '../core/progress/index.ts'
  import { questLabel, questProgressText } from './home.ts'

  /** Today's quest as one compact line: its icon, the task and the progress, or a check mark once it is done. */
  let { quest }: { quest: QuestView } = $props()
</script>

<p class="daily-quest" class:done={quest.done}>
  <span class="icon" aria-hidden="true">{quest.icon}</span>
  <span class="text" aria-hidden="true"><span class="label">Dagopdracht</span> {quest.text}</span>
  <!-- Done shows a check mark and the word, not a colour alone. -->
  <span class="count" aria-hidden="true">{quest.done ? '✓ ' : ''}{questProgressText(quest)}</span>
  <span class="visually-hidden">{questLabel(quest)}</span>
</p>

<style>
  .daily-quest {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0.5rem 0 0;
    padding: 0.375rem 0.75rem;
    border-radius: 0.625rem;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
  }

  .icon {
    font-size: 1.25rem;
  }

  .text {
    flex: 1;
    min-width: 0;
  }

  .label {
    display: block;
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .count {
    font-weight: 700;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .done {
    background: var(--color-success-bg);
    color: var(--color-success-text);
  }
</style>
