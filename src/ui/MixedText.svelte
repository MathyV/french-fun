<script lang="ts">
  import { textParts } from '../core/content/mixed-text.ts'

  /** A Dutch text whose French words, marked with asterisks, show in italics and are read out as French. */
  let { text }: { text: string } = $props()

  const parts = $derived(textParts(text))
</script>

{#each parts as part, i (i)}{#if part.fr}<i lang="fr">{part.text}</i>{:else}{part.text}{/if}{/each}
