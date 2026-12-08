<script lang="ts">
  import { titleOf } from '../../core/progress/index.ts'
  import type { CocoOutfit } from '../../core/progress/index.ts'
  import Accessory from './Accessory.svelte'
  import type { Mood } from './mascot.ts'
  import { PALETTES } from './palette.ts'
  import Scene from './Scene.svelte'

  const PLAIN: CocoOutfit = { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje', background: null, title: null }

  /**
   * Coco the rooster in its outfit, with an optional speech bubble. The drawing is decorative: the bubble carries
   * what Coco says. The accessories are drawn into the anchor groups `head`, `eyes` and `neck`: each anchor's origin
   * sits on that spot of the drawing, in viewBox units (100 is Coco's full height). The outfit's dance is how Coco
   * celebrates. With `scene`, the outfit's background (if any) is drawn behind Coco, never behind the bubble, so the
   * bubble's text keeps its contrast. With `action`, the drawing is a button with a visible label under it. With
   * `named`, the title Coco carries (if any) stands above the bubble, as the speaker's name.
   */
  let {
    mood,
    phrase = null,
    size = 'small',
    outfit = PLAIN,
    scene = false,
    action = null,
    named = false,
  }: {
    mood: Mood
    phrase?: string | null
    size?: 'small' | 'large' | 'huge'
    outfit?: CocoOutfit
    scene?: boolean
    action?: { label: string; expanded: boolean; controls: string; onclick: () => void } | null
    named?: boolean
  } = $props()

  const palette = $derived(PALETTES[outfit.colour])
  const title = $derived(named ? titleOf(outfit) : null)
  const ink = $derived(palette.ink ?? '#3b2f2f')
  const outline = $derived(palette.outline ?? '#3b2f2f')
  // On a light ink the glint of the pupils is drawn in the body colour, so it still shows.
  const glint = $derived(palette.ink === undefined ? '#ffffff' : palette.body)
</script>

<div class="mascot {size}">
  {#if action === null}
    {@render drawing()}
  {:else}
    <button type="button" class="dress" aria-expanded={action.expanded} aria-controls={action.controls} onclick={action.onclick}>
      {@render drawing()}
      <span class="dress-label">{action.label}</span>
    </button>
  {/if}
  {#if title !== null}
    <div class="speech">
      <p class="nameplate">Coco, <i lang="fr">{title.name}</i></p>
      {@render bubble()}
    </div>
  {:else}
    {@render bubble()}
  {/if}
</div>

{#snippet bubble()}
  {#if phrase !== null}
    {#key phrase}
      <p class="bubble">{phrase}</p>
    {/key}
  {/if}
{/snippet}

{#snippet drawing()}
  <span class="stage">
    {#if scene && outfit.background !== null}
      <span class="backdrop"><Scene id={outfit.background} /></span>
    {/if}
    {@render coco()}
  </span>
{/snippet}

{#snippet coco()}
  <svg class="coco mood-{mood} dance-{outfit.dance}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <g class="confetti">
      <rect x="10" y="12" width="5" height="3" rx="1" fill="#3451c6" />
      <rect x="84" y="16" width="5" height="3" rx="1" fill="#e0393e" />
      <rect x="22" y="4" width="4" height="4" rx="2" fill="#f5b82e" />
      <rect x="70" y="5" width="5" height="3" rx="1" fill="#3451c6" />
      <rect x="90" y="40" width="4" height="4" rx="2" fill="#f5b82e" />
      <rect x="4" y="36" width="5" height="3" rx="1" fill="#e0393e" />
    </g>
    <g class="zzz" fill="#555c70" font-family="system-ui, sans-serif" font-weight="700">
      <text x="76" y="30" font-size="10">z</text>
      <text x="84" y="20" font-size="13">z</text>
    </g>
    <g class="notes" fill="#3451c6" font-family="system-ui, sans-serif" font-weight="700">
      <text x="74" y="24" font-size="13">♪</text>
      <text x="85" y="36" font-size="11">♫</text>
    </g>
    <g class="whole">
      <g class="tail" stroke="#3b2f2f" stroke-width="2">
        <ellipse cx="17" cy="44" rx="6" ry="15" transform="rotate(-45 17 44)" fill="#3451c6" />
        <ellipse cx="21" cy="38" rx="6" ry="15" transform="rotate(-25 21 38)" fill="#ffffff" />
        <ellipse cx="27" cy="35" rx="6" ry="14" transform="rotate(-8 27 35)" fill="#e0393e" />
      </g>
      <g class="feet" stroke="#e08a00" stroke-width="3" stroke-linecap="round">
        <path class="foot foot-left" d="M42 86 v8 M38 95 h8" />
        <path class="foot foot-right" d="M58 86 v8 M54 95 h8" />
      </g>
      <g class="comb" fill={palette.comb} stroke="#3b2f2f" stroke-width="2">
        <circle cx="43" cy="31" r="5.5" />
        <circle cx="57" cy="31" r="5.5" />
        <circle cx="50" cy="27" r="6.5" />
      </g>
      <circle class="body" cx="50" cy="60" r="30" fill={palette.body} stroke={outline} stroke-width="2.5" />
      {#if palette.stars === true}
        <g class="stars" fill="#fff4c2">
          <path d="M31 72 l1.2 3 l3 1.2 l-3 1.2 l-1.2 3 l-1.2 -3 l-3 -1.2 l3 -1.2 z" />
          <path d="M66 75 l0.9 2.2 l2.2 0.9 l-2.2 0.9 l-0.9 2.2 l-0.9 -2.2 l-2.2 -0.9 l2.2 -0.9 z" />
          <path d="M70 40 l0.8 2 l2 0.8 l-2 0.8 l-0.8 2 l-0.8 -2 l-2 -0.8 l2 -0.8 z" />
          <circle cx="29" cy="45" r="1" />
          <circle cx="44" cy="82" r="0.9" />
          <circle cx="57" cy="85" r="1.1" />
          <circle cx="73" cy="56" r="0.8" />
        </g>
      {/if}
      <ellipse class="wing wing-left" cx="23" cy="64" rx="6.5" ry="11" fill={palette.wing} stroke={outline} stroke-width="2" />
      <ellipse class="wing wing-right" cx="77" cy="64" rx="6.5" ry="11" fill={palette.wing} stroke={outline} stroke-width="2" />
      <g class="anchor" data-anchor="neck" transform="translate(50 72)">
        {#if outfit.neck !== null}<Accessory id={outfit.neck} />{/if}
      </g>
      <g class="face">
        <g class="cheeks" fill="#ffb3b3">
          <circle cx="33" cy="60" r="4.5" />
          <circle cx="67" cy="60" r="4.5" />
        </g>
        <g class="brows" fill="none" stroke={ink} stroke-width="2" stroke-linecap="round">
          <path d="M37 43 q4 -3 8 0" />
          <path d="M55 43 q4 -3 8 0" />
        </g>
        <g class="eyes-open">
          <g class="pupils" fill={ink}>
            <ellipse cx="41" cy="51" rx="3.4" ry="4.4" />
            <ellipse cx="59" cy="51" rx="3.4" ry="4.4" />
            <circle cx="42.2" cy="49.3" r="1.2" fill={glint} />
            <circle cx="60.2" cy="49.3" r="1.2" fill={glint} />
          </g>
        </g>
        <g class="eyes-happy" fill="none" stroke={ink} stroke-width="2.5" stroke-linecap="round">
          <path d="M37 53 q4 -6 8 0" />
          <path d="M55 53 q4 -6 8 0" />
        </g>
        <g class="eyes-sleepy" fill="none" stroke={ink} stroke-width="2.5" stroke-linecap="round">
          <path d="M37 51 q4 4 8 0" />
          <path d="M55 51 q4 4 8 0" />
        </g>
        <path class="wattle" d="M50 63 q-4.5 5 -2 9 q2 2.5 4 0 q2.5 -4 -2 -9 z" fill={palette.comb} stroke="#3b2f2f" stroke-width="1.5" />
        <path class="beak" d="M43.5 57 q6.5 -4 13 0 l-6.5 7.5 z" fill="#f5b82e" stroke="#3b2f2f" stroke-width="2" stroke-linejoin="round" />
      </g>
      <g class="anchor" data-anchor="eyes" transform="translate(50 51)">
        {#if outfit.eyes !== null}<Accessory id={outfit.eyes} />{/if}
      </g>
      <g class="anchor" data-anchor="head" transform="translate(50 31)">
        {#if outfit.head !== null}<Accessory id={outfit.head} />{/if}
      </g>
    </g>
  </svg>
{/snippet}

<style>
  .mascot {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    min-width: 0;
  }

  .stage {
    position: relative;
    flex: none;
    display: block;
  }

  /* The scene fills Coco's box, with Coco standing on its ground. */
  .backdrop {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: 0.75rem;
  }

  .coco {
    position: relative;
    display: block;
    flex: none;
    width: 3.5rem;
    height: 3.5rem;
    overflow: visible;
  }

  .large .coco {
    width: 4.5rem;
    height: 4.5rem;
  }

  /* The live preview of the wardrobe. */
  .huge .coco {
    width: 7rem;
    height: 7rem;
  }

  /* Transforms pivot on points of the 100x100 drawing. */
  .coco * {
    transform-box: view-box;
  }

  .dress {
    flex: none;
    display: grid;
    justify-items: center;
    gap: 0.125rem;
    min-width: 2.75rem;
    min-height: 2.75rem;
    padding: 0.25rem;
    border: 1px solid transparent;
    border-radius: 0.75rem;
    background: none;
    color: var(--color-primary);
    font: inherit;
    cursor: pointer;
  }

  .dress:hover,
  .dress[aria-expanded='true'] {
    border-color: var(--color-primary);
  }

  .dress-label {
    font-size: 0.8125rem;
    font-weight: 700;
    line-height: 1.2;
  }

  .speech {
    display: grid;
    gap: 0.25rem;
    justify-items: start;
    min-width: 0;
  }

  .nameplate {
    margin: 0 0 0 0.75rem;
    font-size: 0.8125rem;
    font-weight: 700;
    line-height: 1.2;
    color: var(--color-primary);
  }

  .bubble {
    position: relative;
    margin: 0;
    padding: 0.375rem 0.75rem;
    border: 2px solid var(--color-border);
    border-radius: 1rem;
    background: var(--color-surface);
    font-weight: 600;
    line-height: 1.35;
    animation: pop 0.25s ease-out;
  }

  /* The bubble's tail points at Coco. */
  .bubble::before {
    content: '';
    position: absolute;
    top: 50%;
    left: -0.5rem;
    width: 0.75rem;
    height: 0.75rem;
    border-left: 2px solid var(--color-border);
    border-bottom: 2px solid var(--color-border);
    background: var(--color-surface);
    transform: translateY(-50%) rotate(45deg);
  }

  /* What each mood shows. */
  .eyes-happy,
  .eyes-sleepy,
  .brows,
  .confetti,
  .zzz,
  .notes {
    display: none;
  }

  .mood-celebrating.dance-kraaien .notes {
    display: inline;
  }

  .mood-happy .eyes-open,
  .mood-celebrating .eyes-open,
  .mood-proud .eyes-open,
  .mood-sleepy .eyes-open {
    display: none;
  }

  .mood-happy .eyes-happy,
  .mood-celebrating .eyes-happy,
  .mood-proud .eyes-happy,
  .mood-sleepy .eyes-sleepy,
  .mood-encouraging .brows,
  .mood-celebrating .confetti,
  .mood-sleepy .zzz {
    display: inline;
  }

  .wing-left {
    transform-origin: 27px 58px;
  }

  .wing-right {
    transform-origin: 73px 58px;
  }

  .whole {
    transform-origin: 50px 95px;
  }

  .eyes-open {
    transform-origin: 50px 51px;
  }

  .foot-left {
    transform-origin: 42px 86px;
  }

  .foot-right {
    transform-origin: 58px 86px;
  }

  /* Poses: they hold still when motion is reduced. */
  .mood-happy .wing,
  .mood-celebrating .wing {
    rotate: 0deg;
  }

  .mood-happy .wing-left,
  .mood-celebrating .wing-left {
    rotate: 35deg;
  }

  .mood-happy .wing-right,
  .mood-celebrating .wing-right {
    rotate: -35deg;
  }

  .mood-encouraging .whole {
    rotate: -6deg;
  }

  .mood-encouraging .wing-right {
    rotate: -60deg;
  }

  .mood-proud .whole {
    scale: 1.06;
  }

  .mood-sleepy .whole {
    rotate: 4deg;
  }

  /* Motion. */
  .mood-idle .eyes-open {
    animation: blink 5s infinite;
  }

  .mood-idle .pupils {
    animation: look 8s ease-in-out infinite;
  }

  .mood-happy .whole {
    animation: jump 0.45s ease-out 2;
  }

  /* The celebration dances of the wardrobe; each lasts about two seconds. */
  .mood-celebrating.dance-dansje .whole {
    animation: dance 0.5s ease-in-out 4;
  }

  .mood-celebrating.dance-pirouette .whole {
    animation: pirouette 1s ease-in-out 2;
  }

  .mood-celebrating.dance-salto .whole {
    transform-origin: 50px 60px;
    animation: salto 1s ease-in-out 2;
  }

  .mood-celebrating.dance-kraaien .whole {
    animation: crow 1.1s ease-in-out 2;
  }

  .mood-celebrating.dance-kraaien .notes text {
    animation: drift 1.1s ease-out 2;
  }

  .mood-celebrating.dance-kraaien .notes text:nth-child(2) {
    animation-delay: 0.3s;
  }

  .mood-celebrating.dance-cancan .whole {
    animation: cancan 1s ease-in-out 2;
  }

  .mood-celebrating.dance-cancan .foot-left {
    animation: kick-left 1s ease-in-out 2;
  }

  .mood-celebrating.dance-cancan .foot-right {
    animation: kick-right 1s ease-in-out 2;
  }

  .mood-celebrating.dance-breakdance .whole {
    transform-origin: 50px 60px;
    animation: breakdance 2.4s ease-in-out;
  }

  .mood-celebrating.dance-breakdance .foot-left {
    animation: splits-left 2.4s ease-in-out;
  }

  .mood-celebrating.dance-breakdance .foot-right {
    animation: splits-right 2.4s ease-in-out;
  }

  .stars > * {
    animation: twinkle 2.4s ease-in-out infinite;
  }

  .stars > :nth-child(odd) {
    animation-delay: -1.2s;
  }

  .stars > :nth-child(3n) {
    animation-delay: -0.6s;
  }

  .mood-celebrating .wing {
    animation: flap 0.25s ease-in-out 8 alternate;
  }

  .mood-celebrating .confetti rect {
    animation: fall 1.6s ease-in both;
  }

  .mood-celebrating .confetti rect:nth-child(even) {
    animation-delay: 0.2s;
  }

  .mood-encouraging .wing-right {
    animation: wave 0.4s ease-in-out 3 alternate;
  }

  .mood-proud .whole {
    animation: bob 0.8s ease-in-out 2;
  }

  .mood-sleepy .whole {
    animation: breathe 3.5s ease-in-out infinite;
  }

  .mood-sleepy .zzz text {
    animation: drift 3.5s ease-out infinite;
  }

  .mood-sleepy .zzz text:nth-child(2) {
    animation-delay: 1.2s;
  }

  @keyframes blink {
    0%,
    94%,
    100% {
      scale: 1 1;
    }
    97% {
      scale: 1 0.1;
    }
  }

  @keyframes look {
    0%,
    30%,
    90%,
    100% {
      translate: 0 0;
    }
    40%,
    55% {
      translate: -2.5px 0;
    }
    65%,
    80% {
      translate: 2.5px 0;
    }
  }

  @keyframes jump {
    0%,
    100% {
      translate: 0 0;
    }
    45% {
      translate: 0 -12px;
    }
  }

  @keyframes dance {
    0%,
    100% {
      translate: 0 0;
      rotate: 0deg;
    }
    25% {
      translate: 0 -8px;
      rotate: -10deg;
    }
    75% {
      translate: 0 -8px;
      rotate: 10deg;
    }
  }

  @keyframes flap {
    to {
      scale: 1 0.7;
    }
  }

  @keyframes fall {
    from {
      translate: 0 -30px;
      opacity: 0;
    }
    30% {
      opacity: 1;
    }
    to {
      translate: 0 0;
      opacity: 1;
    }
  }

  @keyframes wave {
    from {
      rotate: -60deg;
    }
    to {
      rotate: -40deg;
    }
  }

  @keyframes bob {
    50% {
      translate: 0 -4px;
    }
  }

  @keyframes breathe {
    50% {
      scale: 1.03 0.98;
    }
  }

  @keyframes drift {
    from {
      translate: 0 4px;
      opacity: 0;
    }
    30% {
      opacity: 1;
    }
    to {
      translate: 4px -6px;
      opacity: 0;
    }
  }

  /* A turn on the spot: the drawing narrows to its side and comes back mirrored, then turns back. */
  @keyframes pirouette {
    0%,
    100% {
      scale: 1 1;
      translate: 0 0;
    }
    25% {
      scale: 0.1 1;
      translate: 0 -6px;
    }
    50% {
      scale: -1 1;
      translate: 0 -10px;
    }
    75% {
      scale: -0.1 1;
      translate: 0 -6px;
    }
  }

  @keyframes salto {
    0% {
      translate: 0 0;
      rotate: 0deg;
    }
    50% {
      translate: 0 -16px;
      rotate: -180deg;
    }
    100% {
      translate: 0 0;
      rotate: -360deg;
    }
  }

  /* Head back and chest out, as a rooster crows. */
  @keyframes crow {
    0%,
    100% {
      rotate: 0deg;
      scale: 1;
    }
    30%,
    70% {
      rotate: -10deg;
      scale: 1.06;
    }
  }

  /* French cancan: high kicks, left then right, hopping onto the other leg and leaning away from the kick. */
  @keyframes cancan {
    0%,
    50%,
    100% {
      translate: 0 0;
      rotate: 0deg;
    }
    12%,
    62% {
      translate: 0 -10px;
    }
    25% {
      translate: 7px -4px;
      rotate: 12deg;
    }
    75% {
      translate: -7px -4px;
      rotate: -12deg;
    }
  }

  /* A kick swings the leg out and up, stretched to show it off. */
  @keyframes kick-left {
    0%,
    45%,
    100% {
      rotate: 0deg;
      scale: 1 1;
    }
    20%,
    30% {
      rotate: 75deg;
      scale: 1.8;
    }
  }

  @keyframes kick-right {
    0%,
    55%,
    100% {
      rotate: 0deg;
      scale: 1 1;
    }
    70%,
    80% {
      rotate: -75deg;
      scale: 1.8;
    }
  }

  /* Breakdance: a crouch, a windmill rolling over to a head-spin, then up again into a freeze. */
  @keyframes breakdance {
    0% {
      translate: 0 0;
      rotate: 0deg;
      scale: 1 1;
    }
    8% {
      translate: 0 8px;
      rotate: 0deg;
      scale: 1.08 0.88;
    }
    28% {
      translate: -12px 4px;
      rotate: -360deg;
      scale: 1 1;
    }
    42% {
      translate: 0 -5px;
      rotate: -540deg;
      scale: 1 1;
    }
    46.5% {
      scale: 0.1 1;
    }
    51% {
      scale: -1 1;
    }
    55.5% {
      scale: -0.1 1;
    }
    60% {
      scale: 1 1;
    }
    64.5% {
      scale: 0.1 1;
    }
    69% {
      scale: -1 1;
    }
    73.5% {
      scale: -0.1 1;
    }
    78% {
      translate: 0 -5px;
      rotate: -540deg;
      scale: 1 1;
    }
    88% {
      translate: 0 -16px;
      rotate: -720deg;
      scale: 1 1;
    }
    94% {
      translate: 0 0;
      rotate: -728deg;
      scale: 1.06 0.94;
    }
    100% {
      translate: 0 0;
      rotate: -720deg;
      scale: 1 1;
    }
  }

  /* The legs swing wide in the windmill and stay spread in a V during the head-spin. */
  @keyframes splits-left {
    0%,
    8%,
    88%,
    100% {
      rotate: 0deg;
      scale: 1 1;
    }
    18% {
      rotate: 90deg;
      scale: 1.7;
    }
    28% {
      rotate: 20deg;
      scale: 1.2;
    }
    42%,
    78% {
      rotate: 45deg;
      scale: 1.6;
    }
  }

  @keyframes splits-right {
    0%,
    12%,
    88%,
    100% {
      rotate: 0deg;
      scale: 1 1;
    }
    23% {
      rotate: -90deg;
      scale: 1.7;
    }
    32% {
      rotate: -20deg;
      scale: 1.2;
    }
    42%,
    78% {
      rotate: -45deg;
      scale: 1.6;
    }
  }

  @keyframes twinkle {
    50% {
      opacity: 0.35;
    }
  }

  @keyframes pop {
    from {
      scale: 0.85;
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .coco *,
    .bubble {
      animation: none !important;
    }
  }
</style>
