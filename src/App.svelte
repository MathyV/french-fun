<script lang="ts">
  import { loadIndex, loadProefwerk, type LoadedEntry } from './core/content/loader.ts'
  import type { ProefwerkContent } from './core/content/schema.ts'
  import ErrorScreen from './ui/ErrorScreen.svelte'
  import NotFound from './ui/NotFound.svelte'
  import ProefwerkHome from './ui/ProefwerkHome.svelte'
  import RoundScreen from './ui/RoundScreen.svelte'
  import StartScreen from './ui/StartScreen.svelte'
  import { findEntry, findRound, href } from './ui/route.ts'
  import { navigate, router } from './ui/router.svelte.ts'

  const indexLoad = loadIndex()

  // Each proefwerk is loaded once per session, so going back and forth does not reload it.
  const loaded = new Map<string, Promise<ProefwerkContent>>()
  function proefwerk(entry: LoadedEntry): Promise<ProefwerkContent> {
    const key = `${entry.schoolyear}/${entry.id}`
    let content = loaded.get(key)
    if (content === undefined) {
      content = loadProefwerk(entry)
      loaded.set(key, content)
    }
    return content
  }

  const toStart = () => navigate({ name: 'start' })
</script>

{#snippet loading()}
  <p class="muted" role="status">Even laden…</p>
{/snippet}

<header>
  <div class="page bar">
    <a class="logo" href={href({ name: 'start' })}>French=FUN</a>
  </div>
</header>

<main class="page">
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
        {#await proefwerk(entry)}
          {@render loading()}
        {:then content}
          {#if route.name === 'proefwerk'}
            <ProefwerkHome {entry} {content} />
          {:else}
            {@const round = findRound(content, route)}
            {@const toHome = () => navigate({ name: 'proefwerk', schoolyear: entry.schoolyear, id: entry.id })}
            {#if round === undefined}
              <NotFound message="Deze oefening bestaat niet in dit proefwerk." onBack={toHome} />
            {:else}
              <RoundScreen exercise={round.exercise} topic={round.topic} onBack={toHome} />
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
    padding-top: 0.5rem;
    padding-bottom: 0.5rem;
  }

  .logo {
    display: inline-block;
    padding: 0.25rem 0;
    font-size: 1.25rem;
    font-weight: 800;
    color: var(--color-primary);
    text-decoration: none;
  }
</style>
