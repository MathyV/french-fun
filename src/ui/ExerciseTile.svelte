<script lang="ts">
  import type { Exercise } from '../core/content/schema.ts'
  import type { Mastery } from '../core/progress/index.ts'
  import MasteryBar from './MasteryBar.svelte'

  let { exercise, mastery, href }: { exercise: Exercise; mastery: Mastery; href: string } = $props()
</script>

<a class="card tile" {href}>
  <span class="icon" aria-hidden="true">{exercise.icon}</span>
  <span class="title">{exercise.title}</span>
  <MasteryBar {mastery} small />
</a>

<style>
  .tile {
    display: grid;
    align-content: start;
    gap: 0.375rem;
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
  }
</style>
