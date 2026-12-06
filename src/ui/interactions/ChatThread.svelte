<script lang="ts">
  import type { Verdict } from '../../core/feedback/index.ts'
  import type { CocoOutfit } from '../../core/progress/index.ts'
  import Mascot from '../mascot/Mascot.svelte'
  import type { MascotView } from '../mascot/mascot.ts'

  /**
   * The conversation of a chat step: Coco asks the French question, with its Dutch meaning behind "Wat betekent
   * dit?". Once the step is answered, the student's answer follows as their bubble and Coco reacts with `reaction`.
   * The conversation is a list, each message with its speaker for screen readers. Coco is drawn next to its latest
   * message only, so the thread stays short on a phone.
   */
  let {
    text,
    nl,
    situation,
    answer = null,
    reaction = null,
    outfit,
  }: {
    /** Coco's question, in French. */
    text: string
    /** Its Dutch meaning. */
    nl: string
    /** The situation of the conversation, in Dutch. */
    situation: string
    /** The student's answer and its verdict once the step is answered, null before. */
    answer?: { text: string; verdict: Verdict } | null
    /** Coco's reaction to the answer, null before. */
    reaction?: MascotView | null
    outfit: CocoOutfit
  } = $props()

  let showMeaning = $state(false)
  const meaningId = $props.id()
</script>

<div class="chat">
  <p class="situation">{situation}</p>
  <p class="instruction">Coco vraagt je iets. Wat antwoord je?</p>
  <ol class="thread" aria-label="Gesprek met Coco">
    <li class="message coco">
      <span class="avatar">
        {#if reaction === null}<Mascot mood="idle" {outfit} />{/if}
      </span>
      <div class="bubble">
        <span class="visually-hidden">Coco:</span>
        <span class="said" lang="fr">{text}</span>
        <button
          type="button"
          class="meaning-toggle"
          aria-expanded={showMeaning}
          aria-controls={meaningId}
          onclick={() => (showMeaning = !showMeaning)}
        >
          Wat betekent dit?
        </button>
        <span class="meaning" id={meaningId} hidden={!showMeaning}>{nl}</span>
      </div>
    </li>
    {#if answer !== null}
      <li class="message student {answer.verdict}">
        <div class="bubble">
          <span class="visually-hidden">Jij:</span>
          <span class="said" lang="fr">{answer.text}</span>
          <span class="mark" aria-hidden="true">{answer.verdict === 'fout' ? '✗' : '✓'}</span>
        </div>
      </li>
    {/if}
    {#if reaction !== null && reaction.phrase !== null}
      <li class="message coco">
        <span class="avatar"><Mascot mood={reaction.mood} {outfit} /></span>
        <div class="bubble">
          <span class="visually-hidden">Coco:</span>
          <span class="said">{reaction.phrase}</span>
        </div>
      </li>
    {/if}
  </ol>
</div>

<style>
  .chat {
    margin-bottom: 1rem;
  }

  .situation {
    margin-bottom: 0.25rem;
    font-size: 0.875rem;
    color: var(--color-muted);
  }

  .instruction {
    margin-bottom: 0.5rem;
    color: var(--color-muted);
  }

  .thread {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .message {
    display: flex;
    align-items: flex-end;
    gap: 0.375rem;
    min-width: 0;
  }

  .student {
    justify-content: flex-end;
  }

  /* Coco's avatar is smaller than the mascot elsewhere, so the question and the answers fit a phone screen. */
  .avatar {
    flex: none;
    width: 2.5rem;
  }

  .avatar :global(.coco) {
    width: 2.5rem;
    height: 2.5rem;
  }

  .bubble {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.25rem;
    max-width: 85%;
    min-width: 0;
    padding: 0.5rem 0.875rem;
    border: 2px solid var(--color-border);
    overflow-wrap: anywhere;
  }

  .coco .bubble {
    border-radius: 1.25rem 1.25rem 1.25rem 0.375rem;
    background: var(--color-accent-bg);
    border-color: var(--color-accent-bg);
    color: var(--color-accent-text);
  }

  .coco .said[lang='fr'] {
    font-size: 1.25rem;
    font-weight: 600;
  }

  .student .bubble {
    flex-direction: row;
    align-items: baseline;
    gap: 0.5rem;
    border-radius: 1.25rem 1.25rem 0.375rem 1.25rem;
    background: var(--color-surface);
    font-size: 1.125rem;
    font-weight: 600;
  }

  .student.goed .bubble {
    border-color: var(--color-success-text);
    background: var(--color-success-bg);
    color: var(--color-success-text);
  }

  .student.fout .bubble {
    border-color: var(--color-danger-text);
    background: var(--color-danger-bg);
    color: var(--color-danger-text);
  }

  .mark {
    font-weight: 700;
  }

  .meaning-toggle {
    min-height: 2.75rem;
    padding: 0 0.25rem;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 0.875rem;
    text-decoration: underline;
    cursor: pointer;
  }

  .meaning {
    font-size: 0.9375rem;
  }
</style>
