<script lang="ts">
  import { loadIndex } from './core/content/loader.ts'
  import ErrorScreen from './ui/ErrorScreen.svelte'
  import MuteButton from './ui/MuteButton.svelte'
  import NotFound from './ui/NotFound.svelte'
  import NoticeBanner from './ui/NoticeBanner.svelte'
  import ProefwerkHome from './ui/ProefwerkHome.svelte'
  import RoundScreen from './ui/RoundScreen.svelte'
  import StartScreen from './ui/StartScreen.svelte'
  import { findEntry, findRound, findRule, findTopic, href } from './ui/route.ts'
  import { navigate, router } from './ui/router.svelte.ts'
  import { loadPrepared } from './ui/state/content.ts'

  const indexLoad = loadIndex()

  const toStart = () => navigate({ name: 'start' })
</script>

{#snippet loading()}
  <p class="muted" role="status">Even laden…</p>
{/snippet}

<header>
  <div class="page bar">
    <a class="logo" href={href({ name: 'start' })}>French=FUN</a>
    <MuteButton />
  </div>
</header>

<main class="page">
  <NoticeBanner />
  {#await indexLoad}
    {@render loading()}
  {:then index}
    {@const route = router.route}
    {#if route.name === 'start'}
      <StartScreen entries={index.proefwerken} />
    {:else if route.name === 'not-found'}
      <NotFound message="Deze pagina bestaat niet." onBack={toStart} />
    {:else}
      {@const entry = findEntry(index.proefwerken, route)}
      {#if entry === undefined}
        <NotFound message="Dit proefwerk staat er niet (meer) tussen." onBack={toStart} />
      {:else}
        {#await loadPrepared(entry)}
          {@render loading()}
        {:then loaded}
          {#if route.name === 'proefwerk'}
            <ProefwerkHome {entry} {loaded} />
          {:else if route.name === 'rule-round'}
            {@const rule = findRule(loaded.content, route)}
            {@const toHome = () => navigate({ name: 'proefwerk', schoolyear: entry.schoolyear, id: entry.id })}
            {#if rule === undefined}
              <NotFound message="Deze regel bestaat niet in dit proefwerk." onBack={toHome} />
            {:else}
              {#key `${entry.schoolyear}/${entry.id}/regel/${rule.id}`}
                <RoundScreen {loaded} source={{ kind: 'rule', rule }} onBack={toHome} />
              {/key}
            {/if}
          {:else if route.name === 'mix-round'}
            {@const mix = findTopic(loaded.content, route)}
            {@const toHome = () => navigate({ name: 'proefwerk', schoolyear: entry.schoolyear, id: entry.id })}
            {#if mix === undefined}
              <NotFound message="Dit onderwerp bestaat niet in dit proefwerk." onBack={toHome} />
            {:else}
              {#key `${entry.schoolyear}/${entry.id}/mix/${mix.topic?.id ?? ''}`}
                <RoundScreen {loaded} source={{ kind: 'mix', topic: mix.topic }} onBack={toHome} />
              {/key}
            {/if}
          {:else}
            {@const round = findRound(loaded.content, route)}
            {@const toHome = () => navigate({ name: 'proefwerk', schoolyear: entry.schoolyear, id: entry.id })}
            {#if round === undefined}
              <NotFound message="Deze oefening bestaat niet in dit proefwerk." onBack={toHome} />
            {:else}
              {#key `${entry.schoolyear}/${entry.id}/${round.exercise.id}/${round.topic?.id ?? ''}`}
                <RoundScreen {loaded} source={{ kind: 'exercise', exercise: round.exercise, topic: round.topic }} onBack={toHome} />
              {/key}
            {/if}
          {/if}
        {:catch error}
          <ErrorScreen {error} />
        {/await}
      {/if}
    {/if}
  {:catch error}
    <ErrorScreen {error} />
  {/await}
</main>

<style>
  header {
    background: var(--color-surface);
    border-bottom: 1px solid var(--color-border);
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding-top: 0.5rem;
    padding-bottom: 0.5rem;
  }

  .logo {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    font-size: 1.25rem;
    font-weight: 800;
    color: var(--color-primary);
    text-decoration: none;
  }
</style>
