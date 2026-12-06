<script lang="ts">
  import MixedText from '../MixedText.svelte'
  import type { Rule } from '../../core/content/schema.ts'
  import type { NewBadge, RoundDaily, WardrobeItem } from '../../core/progress/index.ts'
  import type { RoundSummary } from '../../core/session/index.ts'
  import { dailyGoalMessage, questMessage, scoreMessage, unlockMessage, weakRuleTitles } from './messages.ts'

  let {
    summary,
    daily,
    questReward,
    badges,
    unlocked,
    rules,
    onagain,
    onhome,
  }: {
    summary: RoundSummary
    /** What the round did to the daily goal; null when unknown. */
    daily: RoundDaily | null
    /** The XP reward when this round completed today's quest, null otherwise. */
    questReward: number | null
    /** Badge levels this round reached. */
    badges: readonly NewBadge[]
    /** What this round unlocked for Coco. */
    unlocked: readonly WardrobeItem[]
    rules: ReadonlyMap<string, Rule>
    onagain: () => void
    onhome: () => void
  } = $props()

  const message = $derived(scoreMessage(summary.correct, summary.total))
  const goalLine = $derived(daily === null ? null : dailyGoalMessage(daily))
  const weak = $derived(weakRuleTitles(summary.weakRules, rules))
  const titleId = $props.id()
</script>

<section class="card summary" aria-labelledby={titleId}>
  <h1 id={titleId}>{message.title}</h1>
  <p>{message.text}</p>
  {#if goalLine !== null}
    <p class="goal"><span aria-hidden="true">🔥</span> {goalLine}</p>
  {/if}
  {#if questReward !== null}
    <p class="quest"><span aria-hidden="true">🎁</span> {questMessage(questReward)}</p>
  {/if}
  {#if badges.length > 0}
    <div class="badges">
      <h2>Nieuw behaald!</h2>
      <ul>
        {#each badges as badge (badge.key)}
          <li><span class="badge-icon" aria-hidden="true">{badge.icon}</span> {badge.title}</li>
        {/each}
      </ul>
    </div>
  {/if}
  {#if unlocked.length > 0}
    <p class="unlocked"><span aria-hidden="true">✨</span> {unlockMessage(unlocked)}</p>
  {/if}

  <dl class="figures">
    <div>
      <dt>In één keer goed</dt>
      <dd><span class="score">{summary.correct} van de {summary.total}</span></dd>
    </div>
    <div>
      <dt>Verdiend</dt>
      <dd>
        +{summary.xp} XP
        {#if summary.bonus > 0}<span class="bonus">(waarvan {summary.bonus} XP bonus)</span>{/if}
      </dd>
    </div>
    {#if summary.spent > 0}
      <div>
        <dt>Aan tips besteed</dt>
        <dd>−{summary.spent} XP</dd>
      </div>
    {/if}
  </dl>

  {#if weak.length > 0}
    <h2>Hier kun je nog op oefenen:</h2>
    <ul class="weak">
      {#each weak as title, i (i)}
        <li><MixedText text={title} /></li>
      {/each}
    </ul>
  {/if}

  <div class="actions">
    <button type="button" class="button" onclick={onagain}>Nog een ronde</button>
    <button type="button" class="button button-secondary" onclick={onhome}>Terug naar het overzicht</button>
  </div>
</section>

<style>
  .bonus {
    display: block;
    font-size: 0.875rem;
    color: var(--color-muted);
    font-weight: 400;
  }

  .goal {
    padding: 0.5rem 0.75rem;
    border-radius: 0.5rem;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
    font-weight: 700;
  }

  .quest {
    padding: 0.5rem 0.75rem;
    border-radius: 0.5rem;
    background: var(--color-success-bg);
    color: var(--color-success-text);
    font-weight: 700;
  }

  .unlocked {
    padding: 0.5rem 0.75rem;
    border-radius: 0.5rem;
    background: var(--color-accent-bg);
    color: var(--color-accent-text);
    font-weight: 700;
  }

  .badges {
    margin-bottom: 1rem;
    padding: 0.5rem 0.75rem;
    border-radius: 0.5rem;
    background: var(--color-success-bg);
    color: var(--color-success-text);
  }

  .badges h2 {
    margin: 0 0 0.25rem;
    font-size: 1rem;
  }

  .badges ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.25rem;
    font-weight: 700;
  }

  .badge-icon {
    font-size: 1.25rem;
  }

  .figures {
    display: grid;
    /* Two columns where a score of two-digit numbers fits on one line, one column on a narrow phone. */
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
    gap: 0.75rem;
    margin: 0 0 1rem;
  }

  .figures div {
    padding: 0.75rem;
    border-radius: 0.5rem;
    background: var(--color-bg);
  }

  dt {
    font-size: 0.875rem;
    color: var(--color-muted);
  }

  .score {
    white-space: nowrap;
  }
  dd {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 700;
  }

  .weak {
    margin: 0 0 1rem;
    padding-left: 1.25rem;
    display: grid;
    gap: 0.25rem;
  }

  .actions {
    display: grid;
    gap: 0.75rem;
  }
</style>
