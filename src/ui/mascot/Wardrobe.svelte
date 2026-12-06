<script lang="ts">
  import type { AccessoryId, DanceId, OutfitChange, WardrobeSection, WardrobeThing } from '../../core/progress/index.ts'
  import Accessory from './Accessory.svelte'
  import { PALETTES } from './palette.ts'
  import Scene from './Scene.svelte'

  /**
   * "Coco aankleden": every item of the wardrobe by section. Unlocked items are buttons that put on or take off an
   * accessory or background, or choose the colour or the dance (`aria-pressed` is what is chosen); locked ones are dimmed, with a
   * lock and their condition. Coco itself, above the panel, is the live preview.
   */
  let {
    id,
    sections,
    onchange,
    onclose,
  }: {
    id: string
    sections: readonly WardrobeSection[]
    onchange: (change: OutfitChange) => void
    onclose: () => void
  } = $props()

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
  }

  const DANCE_ICONS: Readonly<Record<DanceId, string>> = {
    dansje: '🕺',
    pirouette: '🌀',
    salto: '🤸',
    kraaien: '📣',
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
    {:else}
      <svg viewBox={VIEWBOX[thing.id]}><Accessory id={thing.id} /></svg>
    {/if}
  </span>
{/snippet}

<section {id} class="card wardrobe" aria-labelledby={titleId}>
  <h2 id={titleId}>Coco aankleden</h2>
  <p class="muted">Tik op iets om het Coco te laten dragen, en nog eens om het weer af te doen. Met XP en Achievements komt er meer bij.</p>
  {#each sections as section (section.kind)}
    <h3>{section.title}</h3>
    <ul class="items">
      {#each section.items as item (item.thing.id)}
        <li>
          {#if item.unlocked}
            <button type="button" class="item" aria-pressed={item.chosen} onclick={() => onchange(item.change)}>
              {@render thumbnail(item.thing)}
              <span class="name">{item.name}</span>
              {#if item.chosen}<span class="check" aria-hidden="true">✓</span>{/if}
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
  <button type="button" class="button done" onclick={onclose}>Klaar</button>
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
</style>
