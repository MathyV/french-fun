<script lang="ts">
  import type { Exercise, Topic } from '../core/content/schema.ts'

  let { exercise, topic, onBack }: { exercise: Exercise; topic: Topic | null; onBack: () => void } = $props()
</script>

<h1><span aria-hidden="true">{exercise.icon}</span> {exercise.title}</h1>
{#if topic !== null}
  <p class="muted">{topic.label}</p>
{/if}

<div class="card">
  <p>Deze oefening is nog in de maak. Kom snel terug!</p>
  <button type="button" class="button" onclick={onBack}>Terug</button>
</div>
