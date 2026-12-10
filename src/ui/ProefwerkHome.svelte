<script lang="ts">
  import { untrack } from 'svelte'
  import type { LoadedEntry } from '../core/content/loader.ts'
  import { mulberry32 } from '../core/generators/index.ts'
  import { dailyStatus, localDay, questOptions, questView, tryOn, wardrobeSections } from '../core/progress/index.ts'
  import type { OutfitChange, WardrobeView } from '../core/progress/index.ts'
  import { playApplause } from './audio/player.ts'
  import { applausePlan } from './audio/sounds.ts'
  import { MIX_ROUND_SIZE } from '../core/session/index.ts'
  import { speaker } from './audio/speaker.svelte.ts'
  import BadgeGrid from './BadgeGrid.svelte'
  import DailyGoal from './DailyGoal.svelte'
  import { discoveryOf, exerciseDiscovery } from './bonus.ts'
  import DailyQuest from './DailyQuest.svelte'
  import ExerciseTile from './ExerciseTile.svelte'
  import { homeBadges, mistakeRows, overallProgress, tiles, topicBoxes } from './home.ts'
  import MistakeList from './MistakeList.svelte'
  import ProgressBar from './ProgressBar.svelte'
  import Mascot from './mascot/Mascot.svelte'
  import { homeCue, react } from './mascot/mascot.ts'
  import type { MascotView } from './mascot/mascot.ts'
  import Wardrobe from './mascot/Wardrobe.svelte'
  import { href } from './route.ts'
  import { questCatalogue } from './round-view.ts'
  import { pickPhrase } from './state/mascot.ts'
  import type { LoadedProefwerk } from './state/content.ts'
  import { progress } from './state/progress.svelte.ts'
  import TopicGrid from './TopicGrid.svelte'
  import XpTotal from './XpTotal.svelte'

  let { entry, loaded }: { entry: LoadedEntry; loaded: LoadedProefwerk } = $props()

  /** The topic the tiles are filtered on, null for all topics. */
  let selected: string | null = $state(null)

  const stored = $derived(progress.proefwerk(loaded.pwKey))
  const boxes = $derived(topicBoxes(loaded.content.meta.topics, loaded.exercises, stored))
  const overall = $derived(overallProgress(loaded.exercises, stored))
  const shown = $derived(tiles(loaded.exercises, selected, stored))
  const daily = $derived(dailyStatus(progress.global, localDay(new Date())))
  const discovery = $derived(exerciseDiscovery(loaded.exercises, stored, localDay(new Date())))
  const quest = $derived(
    questView(
      progress.global.quest,
      localDay(new Date()),
      questOptions(loaded.pwKey, questCatalogue(loaded.exercises, loaded.content.rules), stored),
      new Map(loaded.exercises.map(({ exercise }) => [exercise.id, exercise.title])),
    ),
  )
  const badges = $derived(homeBadges(progress.global, stored, loaded.exercises, loaded.pwKey))
  const mistakes = $derived(mistakeRows(loaded.content.rules, loaded.exercises, stored, localDay(new Date())))
  /** Coco greets once per proefwerk shown: later progress changes (another tab) do not make it change its words. */
  const greeting = $derived.by(() => {
    const pwKey = loaded.pwKey
    return untrack(() => react(homeCue(progress.proefwerk(pwKey), localDay(new Date())), pickPhrase))
  })

  /** The wardrobe is open; Coco above it is the live preview and says what it thinks of its outfit. */
  let dressing = $state(false)
  let dressed: MascotView | null = $state.raw(null)
  /** Restarts Coco's animation when the same mood comes again, so a chosen dance plays every time. */
  let dressedCount = $state(0)
  let greetingRow: HTMLDivElement | undefined = $state()
  const wardrobeId = $props.id()
  const wardrobe = $derived(wardrobeSections(progress.global))
  /** The shop item Coco tries on in the wardrobe, not bought yet. */
  let trying = $state.raw<WardrobeView | null>(null)
  /** What Coco shows: its outfit, with the item it tries on. */
  const outfit = $derived(trying === null ? progress.global.coco : tryOn(progress.global.coco, trying.change))

  function toggleWardrobe(): void {
    dressing = !dressing
    trying = null
    dressed = dressing ? react('wardrobe', pickPhrase) : null
  }

  function closeWardrobe(): void {
    dressing = false
    trying = null
    dressed = null
    greetingRow?.querySelector('button')?.focus()
  }

  /** Coco's reaction to a change of what it shows: a dance is danced at once. */
  function show(change: OutfitChange, cue: 'dressed' | 'tryOn' | 'saving'): void {
    dressed = change.kind === 'dance' ? { mood: 'celebrating', phrase: pickPhrase(cue) } : react(cue, pickPhrase)
    dressedCount++
  }

  function dress(change: OutfitChange): void {
    trying = null
    progress.store.changeOutfit(change)
    show(change, 'dressed')
  }

  function tryItem(item: WardrobeView): void {
    trying = item
    show(item.change, item.forSale !== null && item.forSale.missing > 0 ? 'saving' : 'tryOn')
  }

  function cancelTry(): void {
    trying = null
    dressed = react('wardrobe', pickPhrase)
    dressedCount++
  }

  /** Buys the item Coco tries on, puts it on, and celebrates with the applause of a perfect round. */
  function buyItem(item: WardrobeView): void {
    progress.store.buy(item.thing.id)
    progress.store.changeOutfit(item.change)
    trying = null
    dressed = react('bought', pickPhrase)
    dressedCount++
    if (!progress.global.settings.muted) playApplause(applausePlan({ correct: 1, total: 1 }, 1, mulberry32(Date.now())))
  }

  function setOnlyTyping(event: Event & { currentTarget: HTMLInputElement }): void {
    progress.store.updateSettings({ onlyTyping: event.currentTarget.checked })
  }

  function setAutoSpeak(event: Event & { currentTarget: HTMLInputElement }): void {
    progress.store.updateSettings({ autoSpeak: event.currentTarget.checked })
  }

  function roundHref(exerciseId: string): string {
    return href({ name: 'round', schoolyear: entry.schoolyear, id: entry.id, exerciseId, topicId: selected })
  }

  function mixHref(): string {
    return href({ name: 'mix-round', schoolyear: entry.schoolyear, id: entry.id, topicId: selected })
  }

  function ruleHref(ruleId: string): string {
    return href({ name: 'rule-round', schoolyear: entry.schoolyear, id: entry.id, ruleId })
  }
</script>

<a class="back" href={href({ name: 'start' })}>Alle proefwerken</a>

<h1>
  {loaded.content.meta.title}
  {#if entry.preview}<span class="badge">Voorbeeld</span>{/if}
</h1>
<p class="muted">Schooljaar {entry.schoolyear}</p>
<div class="greeting" bind:this={greetingRow}>
  {#key dressedCount}
    <Mascot
      mood={(dressed ?? greeting).mood}
      phrase={(dressed ?? greeting).phrase}
      size={dressing ? 'huge' : 'large'}
      {outfit}
      scene
      named
      action={{ label: 'Aankleden', expanded: dressing, controls: wardrobeId, onclick: toggleWardrobe }}
    />
  {/key}
</div>
{#if dressing}
  <Wardrobe
    id={wardrobeId}
    sections={wardrobe}
    {trying}
    onchange={dress}
    onseen={(id) => progress.store.markSeen(id)}
    ontry={tryItem}
    onbuy={buyItem}
    oncancel={cancelTry}
    onclose={closeWardrobe}
  />
{/if}

{#if loaded.exercises.length === 0}
  <p class="card">Hier komen binnenkort oefeningen.</p>
  <section aria-labelledby="topics-heading">
    <h2 id="topics-heading">Wat moet je kunnen?</h2>
    <ul class="plain">
      {#each loaded.content.meta.topics as topic (topic.id)}
        <li>{topic.label}</li>
      {/each}
    </ul>
  </section>
{:else}
  <div class="overall">
    <button type="button" class="overall-button" aria-pressed={selected === null} onclick={() => (selected = null)}>
      <span class="overall-label">{entry.title}</span>
      <ProgressBar progress={overall} />
    </button>
    <div class="stats">
      <XpTotal xp={progress.global.totalXp} />
      <DailyGoal status={daily} />
    </div>
  </div>
  {#if quest !== null}<DailyQuest {quest} />{/if}

  <section aria-labelledby="topics-heading">
    <h2 id="topics-heading">Doelen</h2>
    <TopicGrid {boxes} {selected} proefwerkTitle={entry.title} onSelect={(topicId) => (selected = topicId)} />
  </section>

  <!-- "Achievements" is the one English word in the UI, on purpose: the owner chose it as a known motivator. -->
  <section aria-labelledby="badges-heading">
    <h2 id="badges-heading">Achievements</h2>
    <BadgeGrid {badges} />
  </section>

  <section aria-labelledby="exercises-heading">
    <h2 id="exercises-heading">Oefeningen</h2>
    <label class="switch">
      <input
        type="checkbox"
        role="switch"
        checked={progress.global.settings.onlyTyping}
        onchange={setOnlyTyping}
        aria-describedby="only-typing-hint"
      />
      <span class="switch-text">
        <span class="switch-label">Alleen typen</span>
        <span id="only-typing-hint" class="muted">Enkel typen, geen meerkeuze</span>
      </span>
    </label>
    {#if speaker.available}
      <label class="switch">
        <input
          type="checkbox"
          role="switch"
          checked={progress.global.settings.autoSpeak}
          onchange={setAutoSpeak}
          aria-describedby="auto-speak-hint"
        />
        <span class="switch-text">
          <span class="switch-label">Antwoord automatisch voorlezen</span>
          <span id="auto-speak-hint" class="muted">Hoor het juiste Frans meteen na je antwoord</span>
        </span>
      </label>
    {/if}
    {#if shown.length === 0}
      <p class="muted">Voor dit onderwerp zijn er nog geen oefeningen. Kies een ander onderwerp.</p>
    {:else}
      <a class="button mix" href={mixHref()}>
        <span class="mix-label"><span aria-hidden="true">🎲</span> Mix: een beetje van alles</span>
        <span class="mix-hint">{MIX_ROUND_SIZE} vragen uit verschillende oefeningen</span>
      </a>
      <ul class="tiles">
        {#each shown as tile (tile.exercise.id)}
          <li>
            <ExerciseTile
              exercise={tile.exercise}
              progress={tile.progress}
              href={roundHref(tile.exercise.id)}
              discovery={discoveryOf(discovery, tile.exercise.id)}
            />
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  {#if mistakes.length > 0}
    <section aria-labelledby="mistakes-heading">
      <h2 id="mistakes-heading">Mijn fouten</h2>
      <p class="muted">Deze regels gingen de laatste tijd het vaakst mis. Met wat extra oefening zitten ze zo goed.</p>
      <MistakeList rows={mistakes} practiseHref={ruleHref} />
    </section>
  {/if}
{/if}

<style>
  .back {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    margin-bottom: 0.75rem;
  }

  .back::before {
    content: '\2190\00a0';
  }

  section {
    margin-top: 1.25rem;
  }

  .greeting {
    margin-bottom: 1rem;
  }

  /* On a narrow phone the XP and the daily goal move under the progress button together. */
  .overall {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-top: 1rem;
  }

  .stats {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .overall-button {
    flex: 1 1 12rem;
    display: grid;
    gap: 0.25rem;
    min-height: 2.75rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--color-control-border);
    border-radius: 0.625rem;
    background: var(--color-surface);
    color: inherit;
    text-align: left;
    cursor: pointer;
  }

  .overall-button:hover {
    border-color: var(--color-primary);
  }

  .overall-button[aria-pressed='true'] {
    border: 2px solid var(--color-primary);
    padding: calc(0.5rem - 1px) calc(0.75rem - 1px);
  }

  /* The selection is also shown with a mark, not with the border colour only. */
  .overall-button[aria-pressed='true'] .overall-label::before {
    content: '\2713\00a0';
    color: var(--color-primary);
  }

  .overall-label {
    font-weight: 600;
  }

  .plain {
    margin: 0;
    padding-left: 1.25rem;
    display: grid;
    gap: 0.5rem;
  }

  .switch {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 2.75rem;
    margin-bottom: 0.75rem;
    cursor: pointer;
  }

  .switch-text {
    display: grid;
  }

  .switch-label {
    font-weight: 600;
  }

  /* A track with a knob; the knob's side and the check mark show the state, not the colour alone. */
  .switch input {
    appearance: none;
    flex: none;
    position: relative;
    width: 3.25rem;
    height: 1.875rem;
    margin: 0;
    border: 2px solid var(--color-muted);
    border-radius: 999px;
    background: var(--color-surface);
    cursor: pointer;
  }

  .switch input::before {
    content: '';
    position: absolute;
    top: 0.1875rem;
    left: 0.1875rem;
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 50%;
    background: var(--color-muted);
    transition: transform 0.15s ease;
  }

  .switch input:checked {
    border-color: var(--color-primary);
    background: var(--color-primary);
  }

  .switch input:checked::before {
    content: '\2713';
    display: grid;
    place-items: center;
    font-size: 0.875rem;
    color: var(--color-primary);
    background: var(--color-on-primary);
    transform: translateX(1.375rem);
  }

  @media (prefers-reduced-motion: reduce) {
    .switch input::before {
      transition: none;
    }
  }

  .mix {
    display: flex;
    flex-direction: column;
    width: 100%;
    margin-bottom: 0.75rem;
    padding: 0.625rem 1.25rem;
    border-radius: 0.75rem;
    text-align: center;
  }

  .mix-label {
    font-size: 1.125rem;
  }

  .mix-hint {
    font-size: 0.875rem;
    font-weight: 400;
  }

  .tiles {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
    gap: 0.75rem;
  }

  .tiles li {
    display: grid;
    min-width: 0;
  }
</style>
