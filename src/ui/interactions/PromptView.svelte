<script lang="ts">
  import MixedText from '../MixedText.svelte'
  import type { Span } from '../../core/feedback/index.ts'
  import type { Prompt } from '../../core/generators/index.ts'
  import { promptText } from './prompt-text.ts'
  import type { GapFill } from './prompt-text.ts'
  import ReadingText from './ReadingText.svelte'

  /**
   * `fill` fills the gap of a gap prompt after answering; leave it out while the question is open. `typed` tells
   * that the answer is typed.
   */
  let { prompt, fill = null, typed = false }: { prompt: Prompt; fill?: GapFill | null; typed?: boolean } = $props()

  const text = $derived(promptText(prompt, fill, typed))
</script>

{#snippet spans(list: readonly Span[])}{#each list as span, i (i)}{#if span.mark}<mark>{span.text}</mark
    >{:else}{span.text}{/if}{/each}{/snippet}

<div class="prompt">
  {#if text.kind === 'translate'}
    <p class="instruction">{text.instruction}</p>
    <p class="main">
      <span lang={text.lang}>{text.text}</span>
      {#if text.cue !== null}<span class="cue">({text.cue})</span>{/if}
    </p>
  {:else if text.kind === 'conjugate'}
    <p class="instruction">
      {text.instruction} <strong lang="fr">{text.verb}</strong> ({text.verbNl})
    </p>
    <dl class="facts">
      <div>
        <dt>Tijd</dt>
        <dd lang="fr">{text.tense}</dd>
      </div>
      <div>
        <dt>Onderwerp</dt>
        <dd class="main"><span lang="fr">{text.subject}</span></dd>
      </div>
    </dl>
    {#if text.negation !== null}
      <p class="negation">{text.negation}</p>
    {/if}
    <p class="muted answer-form">{text.answerForm}</p>
  {:else if text.kind === 'gap'}
    <p class="instruction">{text.instruction}</p>
    <p class="main" lang="fr">
      {text.parts.before}{#if text.parts.fill === null}<span class="blank"
          ><span class="visually-hidden">(open plek)</span></span
        >{:else if text.parts.fill.kind === 'right'}<span class="filled right"
          ><span class="visually-hidden" lang="nl">{'jouw antwoord, juist: '}</span>{text.parts.fill.text}<span
            class="check"
            aria-hidden="true">✓</span
          ></span
        >{:else}<del class="given"
          ><span class="visually-hidden" lang="nl">{'jouw antwoord: '}</span>{@render spans(text.parts.fill.given)}</del
        > <ins class="correct"
          ><span class="visually-hidden" lang="nl">{', juist: '}</span>{@render spans(text.parts.fill.correct)}</ins
        >{/if}{text.parts.after}
    </p>
    {#if text.nl !== null}
      <p class="muted nl">{text.nl}</p>
    {/if}
  {:else if text.kind === 'reply'}
    <p class="muted situation">{text.situation}</p>
    <p class="instruction">{text.instruction}</p>
    <p class="main" lang="fr">{text.text}</p>
    <p class="muted nl">{text.nl}</p>
  {:else if text.kind === 'reading'}
    <p class="instruction">{text.instruction}</p>
    <ReadingText passage={text.passage} />
    <p class="main question"><MixedText text={text.question} /></p>
  {:else}
    <p class="main question"><MixedText text={text.text} /></p>
  {/if}
</div>

<style>
  .prompt {
    margin-bottom: 1.25rem;
  }

  .instruction {
    margin-bottom: 0.25rem;
    color: var(--color-muted);
  }

  .main {
    font-size: 1.5rem;
    font-weight: 600;
    line-height: 1.35;
    margin-bottom: 0.5rem;
  }

  .question {
    font-size: 1.25rem;
  }

  .cue {
    font-weight: 400;
    color: var(--color-muted);
    font-size: 1.125rem;
  }

  .facts {
    margin: 0 0 0.5rem;
  }

  .facts div {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
  }

  dt {
    color: var(--color-muted);
    min-width: 6rem;
  }

  dt::after {
    content: ':';
  }

  dd {
    margin: 0;
  }

  .facts .main {
    margin: 0;
  }

  .negation {
    display: inline-block;
    padding: 0.125rem 0.625rem;
    border-radius: 999px;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
    font-weight: 600;
  }

  .blank {
    display: inline-block;
    min-width: 3.5em;
    height: 1em;
    border-bottom: 3px dashed var(--color-primary);
    vertical-align: baseline;
  }

  .filled {
    border-bottom: 3px solid var(--color-success-text);
  }

  .check {
    margin-left: 0.125em;
    font-size: 0.75em;
    color: var(--color-success-text);
  }

  /* The student's wrong answer: struck through and dimmed, so the line and the order tell it apart, not the colour. */
  .given {
    color: var(--color-danger-text);
    font-weight: 400;
    text-decoration: line-through;
    text-decoration-thickness: 2px;
  }

  .correct {
    background: var(--color-success-bg);
    color: var(--color-success-text);
    border-radius: 0.25rem;
    padding: 0 0.125em;
    text-decoration: none;
  }

  /* The parts that differ, as in the feedback comparison: by weight and underline as well as by colour. */
  mark {
    background: none;
    color: inherit;
    font-weight: 800;
  }

  .correct mark {
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
  }

  .nl {
    margin-bottom: 0;
  }

  .situation {
    margin-bottom: 0.25rem;
    font-size: 0.875rem;
  }
</style>
