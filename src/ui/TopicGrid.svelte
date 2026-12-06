<script lang="ts">
  import { percentText, selectionText, type TopicBox } from './home.ts'

  /**
   * One small square per topic: its icon inside a ring that fills with the topic's progress. The squares are the
   * topic filters; the label is the button's name and tooltip, and the selected topic is named once under the grid.
   */
  let {
    boxes,
    selected,
    proefwerkTitle,
    onSelect,
  }: {
    boxes: readonly TopicBox[]
    /** Named under the grid when no topic is selected. */
    proefwerkTitle: string
    /** The selected topic id, null for all topics. */
    selected: string | null
    /** Called with the tapped topic, or null when the selected topic is tapped again. */
    onSelect: (topicId: string | null) => void
  } = $props()

  // The ring's circle has a circumference of 100, so the dash length is the percentage.
  const RADIUS = 100 / (2 * Math.PI)
</script>

<ul>
  {#each boxes as { topic, icon, progress } (topic.id)}
    {@const pressed = selected === topic.id}
    <li>
      <button
        type="button"
        class="box"
        class:done={progress.share === 1}
        aria-pressed={pressed}
        title={topic.label}
        onclick={() => onSelect(pressed ? null : topic.id)}
      >
        <svg class="ring" viewBox="0 0 36 36" aria-hidden="true">
          <circle class="ring-track" cx="18" cy="18" r={RADIUS} />
          <!-- Without progress there is no fill, as a round line cap would still draw a dot. -->
          {#if progress.share > 0}
            <circle class="ring-fill" cx="18" cy="18" r={RADIUS} stroke-dasharray="{progress.share * 100} 100" />
          {/if}
        </svg>
        <span class="icon" aria-hidden="true">{icon}</span>
        <span class="visually-hidden">{topic.label} {percentText(progress)}</span>
      </button>
    </li>
  {/each}
</ul>
<p class="selection muted">{selectionText(boxes, selected, proefwerkTitle)}</p>

<style>
  ul {
    list-style: none;
    margin: 0;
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
    border: 1px solid var(--color-control-border);
    border-radius: 0.75rem;
    background: var(--color-surface);
    cursor: pointer;
  }

  .box:hover {
    border-color: var(--color-primary);
  }

  .box[aria-pressed='true'] {
    border: 2px solid var(--color-primary);
    background: var(--color-bg);
  }

  /* The selection is also shown with a mark, not with the border colour only. */
  .box[aria-pressed='true']::after {
    content: '\2713';
    position: absolute;
    top: -0.375rem;
    right: -0.375rem;
    display: grid;
    place-items: center;
    width: 1.125rem;
    height: 1.125rem;
    border-radius: 999px;
    background: var(--color-primary);
    color: var(--color-on-primary);
    font-size: 0.75rem;
    font-weight: 700;
    line-height: 1;
  }

  .ring {
    grid-area: 1 / 1;
    width: 85%;
    height: 85%;
    transform: rotate(-90deg);
  }

  .ring-track,
  .ring-fill {
    fill: none;
    stroke-width: 3;
  }

  .ring-track {
    stroke: var(--color-border);
  }

  .ring-fill {
    stroke: var(--color-primary);
    stroke-linecap: round;
    transition: stroke-dasharray 0.3s ease;
  }

  .done .ring-fill {
    stroke: var(--color-success-text);
  }

  .icon {
    grid-area: 1 / 1;
    font-size: 1.375rem;
    line-height: 1;
  }

  .selection {
    margin: 0.5rem 0 0;
    font-size: 0.9375rem;
  }

  @media (prefers-reduced-motion: reduce) {
    .ring-fill {
      transition: none;
    }
  }
</style>
