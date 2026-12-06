<script lang="ts">
  /** The student's XP over all proefwerken, as a small pill. */
  let { xp }: { xp: number } = $props()
</script>

<span class="xp-total"><span aria-hidden="true">⚡</span> <span class="visually-hidden">Totaal:</span> {xp} XP</span>

<style>
  .xp-total {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.25rem 0.75rem;
    border-radius: 999px;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
    font-weight: 700;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
</style>
