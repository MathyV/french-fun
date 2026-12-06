<script lang="ts">
  import MixedText from '../MixedText.svelte'
  import type { HintExplanation } from '../../core/feedback/index.ts'
  import type { HintOffer, SingleInteraction } from '../../core/session/index.ts'
  import { hintButtonLabel, hintEffect, NOT_ENOUGH_XP } from './hints.ts'

  /**
   * The tips of a question: what the bought tips show (the start of the answer first, then the explanation) and the
   * button that buys the next one with its cost. It sits below the answer field, so a tip never pushes the field off
   * the screen.
   */
  let {
    offer,
    explanation,
    masked,
    interaction,
    disabled = false,
    onbuy,
  }: {
    /** The next tip to buy, null when the step offers no further tip. */
    offer: HintOffer | null
    /** The first tip, once bought. */
    explanation: HintExplanation | null
    /** The second tip of a typed answer, once bought. */
    masked: string | null
    interaction: SingleInteraction
    disabled?: boolean
    onbuy: () => void
  } = $props()

  const reasonId = $props.id()
</script>

{#if explanation !== null || offer !== null}
  <section class="hints" aria-label="Tips" aria-live="polite">
    {#if masked !== null}
      <p class="masked">
        <span class="label">Zo begint het antwoord:</span>
        <span class="letters" lang="fr">{masked}</span>
        <span class="visually-hidden">Elk liggend streepje is een letter die je zelf invult.</span>
      </p>
    {/if}
    {#if explanation !== null}
      <div class="tip">
        <h2><span aria-hidden="true">💡</span> Tip</h2>
        {#each explanation.cards as card (card.ruleId)}
          <div>
            <h3><MixedText text={card.title} /></h3>
            <p><MixedText text={card.summary} /></p>
            {#if card.examples.length > 0}
              <ul>
                {#each card.examples as example, i (i)}
                  <li><span class="fr" lang="fr">{example.fr}</span> <span class="muted"><MixedText text={example.nl} /></span></li>
                {/each}
              </ul>
            {/if}
          </div>
        {/each}
        {#each explanation.general as line, i (i)}
          <p><MixedText text={line} /></p>
        {/each}
      </div>
    {/if}
    {#if offer !== null}
      <div class="buy">
        <button
          type="button"
          class="button button-secondary"
          disabled={disabled || !offer.affordable}
          aria-describedby={reasonId}
          onclick={onbuy}
        >
          {hintButtonLabel(offer)}
        </button>
        <p id={reasonId} class="reason">{offer.affordable ? hintEffect(offer.level, interaction) : NOT_ENOUGH_XP}</p>
      </div>
    {/if}
  </section>
{/if}

<style>
  .hints {
    display: grid;
    gap: 0.75rem;
    margin-top: 1rem;
  }

  .tip {
    padding: 0.75rem 1rem;
    border-left: 4px solid var(--color-primary);
    border-radius: var(--radius);
    background: var(--color-bg);
  }

  h2 {
    margin: 0 0 0.25rem;
    font-size: 1rem;
  }

  h3 {
    margin: 0.5rem 0 0.125rem;
    font-size: 1rem;
  }

  p {
    margin: 0;
  }

  ul {
    margin: 0.25rem 0 0;
    padding-left: 1.25rem;
  }

  .fr {
    font-weight: 600;
  }

  .masked {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.5rem;
  }

  .label {
    color: var(--color-muted);
  }

  .letters {
    font-family: ui-monospace, monospace;
    font-size: 1.25rem;
    letter-spacing: 0.2em;
    white-space: pre-wrap;
  }

  .buy {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.75rem;
  }

  .buy .button {
    min-height: 2.75rem;
  }

  .buy .button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .reason {
    flex: 1 1 12rem;
    font-size: 0.875rem;
    color: var(--color-muted);
  }
</style>
