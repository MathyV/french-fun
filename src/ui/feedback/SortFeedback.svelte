<script lang="ts">
  import type { Rule } from '../../core/content/schema.ts'
  import { sortVerdict } from './messages.ts'
  import RuleCard from './RuleCard.svelte'

  /**
   * The verdict of a checked sort step: how many cards are in the right group and, when some are not, the rule cards
   * of the rules they broke behind "Meer uitleg". The cards themselves show their result in the sort board.
   */
  let {
    correct,
    total,
    cards,
    oncontinue,
  }: {
    correct: number
    total: number
    /** Rule cards of the wrong cards' rules. */
    cards: readonly Rule[]
    oncontinue: () => void
  } = $props()

  const cardsId = $props.id()
  let showCards = $state(false)
  let continueButton: HTMLButtonElement | undefined = $state()

  // Keyboard users go on with Enter; the scroll stays put so the board remains in view.
  $effect(() => {
    continueButton?.focus({ preventScroll: true })
  })
</script>

<section class="card sort-done">
  {#if correct === total}
    <p class="verdict"><span aria-hidden="true">✔</span> {sortVerdict(correct, total)}</p>
  {:else}
    <p class="verdict partial">{sortVerdict(correct, total)}</p>
    <p>De andere kaarten komen straks nog eens terug.</p>
    {#if cards.length > 0}
      <button type="button" class="button button-secondary" aria-expanded={showCards} aria-controls="{cardsId}-cards" onclick={() => (showCards = !showCards)}>
        {showCards ? 'Minder uitleg' : 'Meer uitleg'}
      </button>
      <div id="{cardsId}-cards" class="cards" hidden={!showCards}>
        {#each cards as rule (rule.id)}
          <RuleCard {rule} level={2} />
        {/each}
      </div>
    {/if}
  {/if}
  <button type="button" class="button continue" bind:this={continueButton} onclick={oncontinue}>Verder</button>
</section>

<style>
  .verdict {
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--color-success-text);
  }

  .verdict.partial {
    color: var(--color-text);
  }

  .cards {
    display: grid;
    gap: 0.75rem;
    margin-top: 0.75rem;
  }

  /* The display above would otherwise override the hidden attribute. */
  .cards[hidden] {
    display: none;
  }

  .continue {
    display: flex;
    width: 100%;
    margin-top: 1rem;
  }

  /* On a phone the main action stays in reach at the bottom of the screen. */
  @media (max-width: 40rem) {
    .continue {
      position: sticky;
      bottom: 0.75rem;
      box-shadow: var(--shadow);
    }
  }
</style>
