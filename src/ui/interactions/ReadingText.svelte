<script lang="ts">
  import type { ReadingPassage } from '../../core/generators/index.ts'

  /** The French text of a reading question, in a panel that scrolls on its own so the question stays in view. */
  let { passage }: { passage: ReadingPassage } = $props()

  let panel: HTMLElement | undefined = $state()
  /** Part of the text is below the visible part of the panel. */
  let more = $state(false)

  function measure(): void {
    if (panel !== undefined) more = panel.scrollHeight - panel.scrollTop - panel.clientHeight > 4
  }

  $effect(() => {
    if (panel === undefined) return
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(panel)
    for (const child of panel.children) observer.observe(child)
    return () => observer.disconnect()
  })
</script>

<div class="frame">
  <!-- Focusable so the panel can be scrolled with the keyboard. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <section class="reading kind-{passage.kind}" aria-label="Tekst" tabindex="0" bind:this={panel} onscroll={measure}>
    <div lang="fr">
      <h2 class="title">{passage.title}</h2>
      {#if passage.intro !== undefined}
        <p class="intro">{passage.intro}</p>
      {/if}
      <div class="sections">
        {#each passage.sections as section, i (i)}
          <div class="section">
            {#if section.heading !== undefined}
              <h3>{section.heading}</h3>
            {/if}
            {#if section.fields !== undefined}
              <dl>
                {#each section.fields as field, j (j)}
                  <div class="field">
                    <dt>{field.label}</dt>
                    <dd>{field.value}</dd>
                  </div>
                {/each}
              </dl>
            {/if}
            {#each section.paragraphs ?? [] as paragraph, j (j)}
              <p>{paragraph}</p>
            {/each}
          </div>
        {/each}
      </div>
    </div>
  </section>
  {#if more}
    <p class="more" aria-hidden="true">Scrol voor meer tekst ↓</p>
  {/if}
</div>

<style>
  .frame {
    position: relative;
    margin-bottom: 1rem;
  }

  .more {
    position: absolute;
    inset: auto 1px 1px;
    margin: 0;
    padding: 1.5rem 0 0.375rem;
    border-radius: 0 0 var(--radius) var(--radius);
    background: linear-gradient(transparent, var(--color-bg) 60%);
    color: var(--color-muted);
    font-size: 0.875rem;
    text-align: center;
    pointer-events: none;
  }

  .reading {
    max-height: min(24rem, 45dvh);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0.875rem 1rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-bg);
    line-height: 1.45;
  }

  .title {
    margin: 0 0 0.25rem;
    font-size: 1.25rem;
  }

  .intro {
    margin: 0 0 0.75rem;
    font-style: italic;
  }

  .sections {
    display: grid;
    gap: 0.75rem;
  }

  .section {
    min-width: 0;
  }

  h3 {
    margin: 0 0 0.375rem;
    font-size: 1.0625rem;
  }

  dl {
    margin: 0;
  }

  .field {
    margin-bottom: 0.25rem;
  }

  dt {
    display: inline;
    font-weight: 600;
  }

  dt::after {
    content: ' : ';
  }

  dd {
    display: inline;
    margin: 0;
  }

  p {
    margin: 0 0 0.5rem;
  }

  p:last-child {
    margin-bottom: 0;
  }

  /* A set of ads: cards side by side where there is room, one under the other on a phone. */
  .kind-ads .sections {
    grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  }

  .kind-ads .section {
    padding: 0.75rem;
    border: 2px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  .kind-ads h3 {
    color: var(--color-primary);
  }

  /* A poster: a centred title and slogan above the facts and the synopsis. */
  .kind-poster .title {
    text-align: center;
    font-size: 1.5rem;
    letter-spacing: 0.02em;
    text-transform: uppercase;
  }

  .kind-poster .intro {
    text-align: center;
  }

  .kind-poster .section {
    padding: 0.75rem;
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  /* A message: a card or letter with its paragraphs. */
  .kind-message .sections {
    padding: 0.75rem;
    border-left: 4px solid var(--color-accent-text);
    border-radius: var(--radius);
    background: var(--color-accent-bg);
    color: var(--color-text);
  }

  /* An infographic: every fact a tile with the value in large print. */
  .kind-infographic dl {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
    gap: 0.5rem;
  }

  .kind-infographic .field {
    display: flex;
    flex-direction: column-reverse;
    margin: 0;
    padding: 0.5rem;
    border-radius: var(--radius);
    background: var(--color-surface);
    text-align: center;
  }

  .kind-infographic dt {
    font-weight: 400;
    font-size: 0.875rem;
    color: var(--color-muted);
  }

  .kind-infographic dt::after {
    content: none;
  }

  .kind-infographic dd {
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--color-primary);
  }

  /* A filled-in questionnaire: each question with the answer written under it. */
  .kind-questionnaire .field {
    margin-bottom: 0.5rem;
  }

  .kind-questionnaire dt,
  .kind-questionnaire dd {
    display: block;
  }

  .kind-questionnaire dt::after {
    content: none;
  }

  .kind-questionnaire dd {
    padding-left: 0.75rem;
    border-left: 3px solid var(--color-primary);
    font-style: italic;
  }
</style>
