<script lang="ts">
  import { tick } from 'svelte'
  import { TITLES } from '../../core/progress/index.ts'
  import type { AccessoryId, DanceId, OutfitChange, WardrobeSection, WardrobeThing, WardrobeView } from '../../core/progress/index.ts'
  import Accessory from './Accessory.svelte'
  import { PALETTES } from './palette.ts'
  import Scene from './Scene.svelte'

  /**
   * "Coco aankleden": every item of the wardrobe by section. Unlocked items are buttons that put on or take off an
   * accessory, background or title, or choose the colour or the dance (`aria-pressed` is what is chosen); items earned
   * with XP or badges that are still locked are dimmed, with a lock and their condition. Shop items not bought yet are
   * buttons with their price: a tap tries one on (`trying`), and the bar at the bottom of the screen buys it or puts
   * it back. An item newly earned with XP or a badge has a golden dot until it is tapped (`onseen`). Coco itself, above
   * the panel, is the live preview.
   */
  let {
    id,
    sections,
    trying,
    onchange,
    onseen,
    ontry,
    onbuy,
    oncancel,
    onclose,
  }: {
    id: string
    sections: readonly WardrobeSection[]
    /** The shop item Coco tries on, or null. */
    trying: WardrobeView | null
    onchange: (change: OutfitChange) => void
    /** The student tapped an item marked as new. */
    onseen: (id: string) => void
    ontry: (item: WardrobeView) => void
    onbuy: (item: WardrobeView) => void
    oncancel: () => void
    onclose: () => void
  } = $props()

  let bar: HTMLDivElement | undefined = $state()
  let list: HTMLElement | undefined = $state()

  /** A tap on an item: wear or choose it when it is Coco's, try it on (or put it back) when it is for sale. */
  async function tap(item: WardrobeView): Promise<void> {
    if (item.forSale === null) {
      if (item.isNew) onseen(item.thing.id)
      onchange(item.change)
      return
    }
    if (trying?.thing.id === item.thing.id) {
      oncancel()
      return
    }
    ontry(item)
    await tick()
    bar?.querySelector('button')?.focus()
  }

  /** Back from the bar to the item it was about. */
  async function back(item: WardrobeView, buy: boolean): Promise<void> {
    if (buy) onbuy(item)
    else oncancel()
    await tick()
    list?.querySelector<HTMLButtonElement>(`[data-item="${item.thing.id}"]`)?.focus()
  }

  const dutchTitle = (thing: WardrobeThing) => (thing.kind === 'title' ? (TITLES.find((title) => title.id === thing.id)?.dutch ?? '') : '')

  /** The part of each accessory's anchor space its thumbnail shows: the drawing with a small margin. */
  const VIEWBOX: Readonly<Record<AccessoryId, string>> = {
    baret: '-18 -20 40 22',
    koptelefoon: '-36 -22 72 50',
    bloem: '3 -16 20 20',
    koksmuts: '-22 -26 44 30',
    feesthoedje: '-12 -32 30 34',
    kroon: '-15 -20 30 20',
    zonnebril: '-24 -8 48 16',
    bril: '-23 -9 46 18',
    sjaal: '-24 -6 48 28',
    strikje: '-12 -4 24 16',
    medaille: '-12 -7 24 28',
    bonnet: '-17 -30 34 33',
    kepie: '-17 -27 34 34',
    piratenhoed: '-25 -29 50 36',
    hartjesbril: '-24 -9 48 17',
    monocle: '0 -9 22 38',
    ketting: '-26 -9 52 27',
  }

  const DANCE_ICONS: Readonly<Record<DanceId, string>> = {
    dansje: '🕺',
    pirouette: '🌀',
    salto: '🤸',
    kraaien: '📣',
    cancan: '💃',
    breakdance: '🌪️',
  }

  const titleId = $props.id()
</script>

{#snippet thumbnail(thing: WardrobeThing)}
  <span class="thumb" aria-hidden="true">
    {#if thing.kind === 'colour'}
      {@const palette = PALETTES[thing.id]}
      <svg viewBox="-20 -24 40 44">
        <g stroke="#3b2f2f" stroke-width="1.8">
          <circle cx="-5" cy="-13" r="4.5" fill={palette.comb} />
          <circle cx="5" cy="-13" r="4.5" fill={palette.comb} />
          <circle cx="0" cy="-16" r="5" fill={palette.comb} />
          <circle cx="0" cy="3" r="15" fill={palette.body} />
          <ellipse cx="-13" cy="6" rx="4" ry="7" fill={palette.wing} />
          <ellipse cx="13" cy="6" rx="4" ry="7" fill={palette.wing} />
        </g>
      </svg>
    {:else if thing.kind === 'background'}
      <span class="scene-thumb"><Scene id={thing.id} /></span>
    {:else if thing.kind === 'dance'}
      <span class="emoji">{DANCE_ICONS[thing.id]}</span>
    {:else if thing.kind === 'title'}
      <span class="emoji">🎖️</span>
    {:else}
      <svg viewBox={VIEWBOX[thing.id]}><Accessory id={thing.id} /></svg>
    {/if}
  </span>
{/snippet}

<section {id} class="card wardrobe" aria-labelledby={titleId}>
  <h2 id={titleId}>Coco aankleden</h2>
  <p class="muted">
    Tik op iets om het Coco te laten dragen, en nog eens om het weer af te doen. Met XP en Achievements komt er meer bij.
    Wat een 🛒 heeft, koop je met je XP: tik erop om het eerst te passen.
  </p>
  <div bind:this={list}>
    {#each sections as section (section.kind)}
      <h3>{section.title}</h3>
      <ul class="items">
        {#each section.items as item (item.thing.id)}
          {@const tried = trying?.thing.id === item.thing.id}
          <!-- While Coco tries an item on, it replaces what Coco wears in that section. -->
          {@const pressed = tried || (item.chosen && !section.items.some((other) => other.thing.id === trying?.thing.id))}
          <li>
            {#if item.unlocked || item.forSale !== null}
              <button
                type="button"
                class="item"
                class:for-sale={item.forSale !== null}
                data-item={item.thing.id}
                aria-pressed={pressed}
                onclick={() => tap(item)}
              >
                {@render thumbnail(item.thing)}
                <span class="name">
                  {#if item.thing.kind === 'title'}<i lang="fr">{item.name}</i>{:else}{item.name}{/if}
                  {#if item.forSale !== null}<span class="visually-hidden">, te koop voor {item.forSale.price} XP</span>{/if}
                  {#if item.isNew}<span class="visually-hidden">, nieuw</span>{/if}
                </span>
                {#if item.thing.kind === 'title'}<span class="condition">{dutchTitle(item.thing)}</span>{/if}
                {#if item.forSale !== null}
                  <span class="price" class:short={item.forSale.missing > 0} aria-hidden="true">🛒 {item.forSale.price} XP</span>
                {/if}
                {#if pressed}<span class="check" aria-hidden="true">✓</span>
                {:else if item.isNew}<span class="new-dot" aria-hidden="true"></span>{/if}
              </button>
            {:else}
              <div class="item locked">
                {@render thumbnail(item.thing)}
                <span class="name">{item.name}<span class="visually-hidden">, op slot:</span></span>
                <span class="condition">{item.condition}</span>
                <span class="lock" aria-hidden="true">🔒</span>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/each}
  </div>
  <button type="button" class="button done" onclick={onclose}>Klaar</button>
  {#if trying !== null && trying.forSale !== null}
    {@const item = trying}
    {@const sale = trying.forSale}
    <div class="tryout card" role="group" aria-label="Passen: {item.name}" bind:this={bar}>
      <p class="tryout-text" aria-live="polite">
        {#if sale.missing > 0}
          <strong>{item.name}</strong> kost {sale.price} XP. Nog {sale.missing} XP sparen!
        {:else}
          <strong>{item.name}</strong> voor {sale.price} XP?
        {/if}
      </p>
      <div class="tryout-actions">
        {#if sale.missing === 0}
          <button type="button" class="button" onclick={() => back(item, true)}>Kopen</button>
        {/if}
        <button type="button" class="button button-secondary" onclick={() => back(item, false)}>Terug</button>
      </div>
    </div>
  {/if}
</section>

<style>
  .wardrobe {
    margin-bottom: 1rem;
  }

  h2 {
    margin-top: 0;
  }

  h3 {
    margin: 1rem 0 0.5rem;
    font-size: 1rem;
  }

  .items {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(5.75rem, 1fr));
    gap: 0.5rem;
  }

  .items li {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .item {
    position: relative;
    display: grid;
    justify-items: center;
    align-content: start;
    gap: 0.25rem;
    min-height: 2.75rem;
    padding: 0.5rem 0.25rem;
    border: 1px solid var(--color-control-border);
    border-radius: 0.75rem;
    background: var(--color-surface);
    color: inherit;
    font: inherit;
    text-align: center;
    overflow-wrap: break-word;
  }

  button.item {
    cursor: pointer;
  }

  button.item:hover {
    border-color: var(--color-primary);
  }

  /* What Coco wears: a thicker border and a check mark, not the colour alone. */
  .item[aria-pressed='true'] {
    border: 2px solid var(--color-primary);
    padding: calc(0.5rem - 1px) calc(0.25rem - 1px);
    background: var(--color-bg);
  }

  .check {
    position: absolute;
    top: 0.25rem;
    right: 0.375rem;
    color: var(--color-primary);
    font-weight: 800;
  }

  /* Newly earned and not tapped yet: a golden dot with a dark ring, so it stands out on the light card. */
  .new-dot {
    position: absolute;
    top: 0.375rem;
    right: 0.375rem;
    width: 0.75rem;
    height: 0.75rem;
    border: 2px solid var(--color-accent-text);
    border-radius: 50%;
    background: var(--color-gold);
  }

  .locked {
    border-style: dashed;
  }

  .locked .thumb {
    filter: grayscale(1);
    opacity: 0.4;
  }

  .lock {
    position: absolute;
    top: 0.25rem;
    right: 0.375rem;
    font-size: 0.75rem;
  }

  .thumb {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
  }

  .thumb svg {
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .scene-thumb {
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: 0.5rem;
  }

  .emoji {
    font-size: 1.75rem;
    line-height: 1;
  }

  .name {
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.2;
  }

  .condition {
    font-size: 0.75rem;
    color: var(--color-muted);
    line-height: 1.2;
  }

  .done {
    width: 100%;
    margin-top: 1rem;
  }

  .price {
    font-size: 0.75rem;
    font-weight: 700;
    line-height: 1.2;
    color: var(--color-primary);
  }

  /* Not enough XP yet: the price stays readable, in the muted colour. */
  .price.short {
    color: var(--color-muted);
  }

  .for-sale {
    border-style: dashed;
  }

  .for-sale[aria-pressed='true'] {
    border-style: solid;
  }

  /* While Coco tries something on, the bar to buy it or put it back stays at the bottom of the screen. */
  .tryout {
    position: fixed;
    left: 50%;
    bottom: 0.75rem;
    z-index: 10;
    width: min(calc(100% - 1.5rem), 36rem);
    transform: translateX(-50%);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin: 0;
    box-shadow: 0 0.25rem 1.25rem rgb(0 0 0 / 0.2);
  }

  .tryout-text {
    margin: 0;
  }

  .tryout-actions {
    display: flex;
    gap: 0.5rem;
  }

  /* The bar must not hide the last items and the Klaar button. */
  .wardrobe:has(.tryout) {
    padding-bottom: 6rem;
  }
</style>
