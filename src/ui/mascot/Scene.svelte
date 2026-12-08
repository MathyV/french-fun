<script lang="ts">
  import type { BackgroundId } from '../../core/progress/index.ts'

  /**
   * A still scene behind Coco, drawn in a 100x100 box that fills its parent. The middle stays calm, where Coco
   * stands; the details sit at the edges and the ground at the bottom, under Coco's feet. Decorative only.
   */
  let { id }: { id: BackgroundId } = $props()

  const uid = $props.id()
  const sky = `${uid}-sky`
  const glow = `${uid}-glow`
  const water = `${uid}-water`
  const bay = `${uid}-bay`
  const mount = `${uid}-mount`
</script>

<svg class="scene" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  {#if id === 'weide'}
    <rect width="100" height="100" fill="#d4ecff" />
    <circle cx="14" cy="14" r="8" fill="#ffd54d" />
    <ellipse cx="80" cy="18" rx="12" ry="4.5" fill="#ffffff" />
    <path d="M0 78 q25 -14 50 -4 t50 -6 v32 h-100 z" fill="#a6d98a" />
    <path d="M0 88 q30 -8 60 -2 t40 -2 v16 h-100 z" fill="#7cc26a" />
    <g fill="#ffffff">
      <circle cx="8" cy="90" r="1.8" />
      <circle cx="90" cy="86" r="1.8" />
      <circle cx="80" cy="95" r="1.8" />
    </g>
    <g fill="#f5b82e">
      <circle cx="8" cy="90" r="0.8" />
      <circle cx="90" cy="86" r="0.8" />
      <circle cx="80" cy="95" r="0.8" />
    </g>
  {:else if id === 'strand'}
    <rect width="100" height="100" fill="#c9ecff" />
    <circle cx="86" cy="14" r="8" fill="#ffd54d" />
    <rect y="62" width="100" height="14" fill="#6cc3e8" />
    <path d="M0 66 q8 -2 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" fill="none" stroke="#ffffff" stroke-width="1.2" />
    <path d="M0 76 q50 -6 100 0 v24 h-100 z" fill="#f6dfa6" />
    <path d="M10 92 v-26" stroke="#8a6a3d" stroke-width="1.4" />
    <path d="M0 68 q10 -12 20 0 z" fill="#e0393e" />
    <path d="M6.5 68 q3.5 -12 7 0 z" fill="#ffffff" />
  {:else if id === 'parijs'}
    <defs>
      <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffd9b0" />
        <stop offset="1" stop-color="#ffc2cf" />
      </linearGradient>
    </defs>
    <rect width="100" height="100" fill="url(#{sky})" />
    <circle cx="16" cy="20" r="7" fill="#fff1c9" />
    <g fill="#6b5a8e">
      <path d="M87 30 l1 -6 l1 6 l3 26 l5 30 h-4 q-3 -10 -5 -10 q-2 0 -5 10 h-4 l5 -30 z" />
      <rect x="83" y="54" width="10" height="2" />
      <rect x="85.5" y="40" width="5" height="1.6" />
    </g>
    <path d="M0 86 h100 v14 h-100 z" fill="#b9a6cf" />
    <g fill="#9c88b8">
      <rect x="0" y="74" width="9" height="12" />
      <rect x="9" y="78" width="7" height="8" />
      <rect x="66" y="76" width="9" height="10" />
    </g>
  {:else if id === 'bergen'}
    <rect width="100" height="100" fill="#d8ecff" />
    <path d="M-5 80 l25 -42 l18 26 l14 -18 l22 30 l14 -22 l17 26 v20 h-110 z" fill="#8ea5c8" />
    <g fill="#ffffff">
      <path d="M20 38 l-6.5 11 l3.5 -1.5 l3 2 l3 -2 l3.5 1.5 z" />
      <path d="M52 46 l-5 7 l2.5 -1 l2.5 1.5 l2.5 -1.5 l2.5 1 z" />
      <path d="M88 52 l-5 8 l2.5 -1 l2.5 1.5 l2.5 -1.5 l2.5 1 z" />
    </g>
    <path d="M0 84 q50 -10 100 0 v16 h-100 z" fill="#86c46f" />
  {:else if id === 'lavendelveld'}
    <rect width="100" height="100" fill="#fff0d6" />
    <circle cx="84" cy="16" r="8" fill="#ffc94d" />
    <path d="M0 70 q50 -6 100 0 v30 h-100 z" fill="#b7d48f" />
    <g stroke="#9a7fd6" stroke-width="3.2" stroke-linecap="round">
      <path d="M0 76 h100" />
      <path d="M0 84 h100" />
      <path d="M0 93 h100" />
    </g>
    <path d="M6 70 v-10 M4 60 h4" stroke="#7c6a52" stroke-width="1.4" />
    <circle cx="6" cy="55" r="6" fill="#7aa35a" />
  {:else if id === 'sterrenhemel'}
    <defs>
      <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#26306b" />
        <stop offset="1" stop-color="#4a4f9c" />
      </linearGradient>
    </defs>
    <rect width="100" height="100" fill="url(#{sky})" />
    <path d="M90 8 a10 10 0 1 0 6 16 a8 8 0 1 1 -6 -16 z" fill="#fff4c2" />
    <g fill="#fff4c2">
      <circle cx="10" cy="12" r="1.3" />
      <circle cx="24" cy="6" r="0.9" />
      <circle cx="6" cy="34" r="1" />
      <circle cx="16" cy="52" r="1.2" />
      <circle cx="94" cy="44" r="1.1" />
      <circle cx="78" cy="10" r="0.8" />
      <circle cx="86" cy="62" r="0.9" />
      <path d="M12 26 l1 2.5 l2.5 1 l-2.5 1 l-1 2.5 l-1 -2.5 l-2.5 -1 l2.5 -1 z" />
      <path d="M92 30 l0.8 2 l2 0.8 l-2 0.8 l-0.8 2 l-0.8 -2 l-2 -0.8 l2 -0.8 z" />
    </g>
    <path d="M0 84 q50 -10 100 0 v16 h-100 z" fill="#2f3a73" />
  {:else if id === 'regenboog'}
    <rect width="100" height="100" fill="#dff1ff" />
    <g fill="none" stroke-width="5">
      <path d="M2 84 a48 48 0 0 1 96 0" stroke="#f28b8b" />
      <path d="M7 84 a43 43 0 0 1 86 0" stroke="#f9c06a" />
      <path d="M12 84 a38 38 0 0 1 76 0" stroke="#f5e27a" />
      <path d="M17 84 a33 33 0 0 1 66 0" stroke="#9bd88f" />
      <path d="M22 84 a28 28 0 0 1 56 0" stroke="#8cc4f0" />
      <path d="M27 84 a23 23 0 0 1 46 0" stroke="#b8a3e6" />
    </g>
    <g fill="#ffffff">
      <ellipse cx="6" cy="82" rx="10" ry="6" />
      <ellipse cx="94" cy="82" rx="10" ry="6" />
    </g>
    <path d="M0 86 q50 -6 100 0 v14 h-100 z" fill="#9fd68a" />
  {:else if id === 'vuurwerk'}
    <rect width="100" height="100" fill="#22285a" />
    {#each [{ x: 16, y: 18, colour: '#ff6b6f' }, { x: 84, y: 16, colour: '#ffffff' }, { x: 88, y: 50, colour: '#7f9cff' }, { x: 10, y: 52, colour: '#ffd54d' }] as burst (burst.x)}
      <g stroke={burst.colour} stroke-width="1.4" stroke-linecap="round" transform="translate({burst.x} {burst.y})">
        {#each [0, 45, 90, 135, 180, 225, 270, 315] as angle (angle)}
          <path d="M0 -3.5 v-5" transform="rotate({angle})" />
        {/each}
      </g>
    {/each}
    <path d="M0 88 h100 v12 h-100 z" fill="#1a1f47" />
  {:else if id === 'bakkerij'}
    <rect width="100" height="100" fill="#f6e4c3" />
    <rect width="100" height="10" fill="#2f5d62" />
    <text x="50" y="7.4" text-anchor="middle" font-family="Georgia, serif" font-size="6" font-weight="700" letter-spacing="0.6" fill="#f5c96a">BOULANGERIE</text>
    <rect y="10" width="100" height="10" fill="#fff6e8" />
    <g fill="#d9484a">
      {#each [0, 20, 40, 60, 80] as x (x)}
        <rect {x} y="10" width="10" height="10" />
        <path d="M{x} 20 a5 5 0 0 0 10 0 z" />
      {/each}
    </g>
    <g fill="#fff6e8">
      {#each [10, 30, 50, 70, 90] as x (x)}
        <path d="M{x} 20 a5 5 0 0 0 10 0 z" />
      {/each}
    </g>
    <g fill="#2f5d62">
      <rect x="0" y="32" width="23" height="48" rx="1" />
      <rect x="77" y="32" width="23" height="48" rx="1" />
    </g>
    <g fill="#fff3d9">
      <rect x="2.5" y="34.5" width="18" height="43" />
      <rect x="79.5" y="34.5" width="18" height="43" />
    </g>
    <g fill="#c9a26b">
      <rect x="2.5" y="51" width="18" height="1.6" />
      <rect x="79.5" y="51" width="18" height="1.6" />
      <rect x="2.5" y="67.4" width="18" height="1.6" />
    </g>
    {#each [{ x: 7, y: 49 }, { x: 16, y: 49 }, { x: 84, y: 49 }, { x: 93, y: 49 }, { x: 11.5, y: 44 }, { x: 88.5, y: 44 }] as croissant (`${croissant.x}-${croissant.y}`)}
      <g transform="translate({croissant.x} {croissant.y})">
        <path d="M-4.6 1.4 q1 -5.4 4.6 -5.4 q3.6 0 4.6 5.4 q-1.4 0.6 -2.4 -0.6 q-0.8 -2 -2.2 -2 q-1.4 0 -2.2 2 q-1 1.2 -2.4 0.6 z" fill="#e39a43" />
        <path d="M-2 -2.6 l0.8 2 M0 -3.4 v2 M2 -2.6 l-0.8 2" stroke="#b5672a" stroke-width="0.6" stroke-linecap="round" />
      </g>
    {/each}
    <g fill="#c98443">
      <ellipse cx="7.5" cy="64" rx="4.5" ry="3.4" />
      <ellipse cx="15.5" cy="64" rx="4.5" ry="3.4" />
    </g>
    <path d="M0 86 h100 v14 h-100 z" fill="#c8b293" />
    <path d="M0 86 h100" stroke="#a89072" stroke-width="1" />
    <path d="M0 93 h100 M14 86 l-3 7 M38 86 l-1 7 M62 86 l1 7 M86 86 l3 7 M24 93 l-2 7 M76 93 l2 7" stroke="#b79f80" stroke-width="0.6" />
    <path d="M3 92 l3 -18 h8 l3 18" fill="none" stroke="#8a5a2c" stroke-width="1.2" />
    <rect x="4" y="73" width="12" height="12" rx="0.8" fill="#8a5a2c" />
    <rect x="5" y="74" width="10" height="10" fill="#34433f" />
    <path d="M6.5 76.5 q1.5 -1 3 0 t3 0 M6.5 79.5 h6 M6.5 82 h4" fill="none" stroke="#f4efe4" stroke-width="0.6" stroke-linecap="round" />
    <g stroke="#e2a656" stroke-width="3" stroke-linecap="round">
      <path d="M86 84 l-4 -18" />
      <path d="M89 84 v-20" />
      <path d="M92 84 l4 -17" />
    </g>
    <g stroke="#f6d59c" stroke-width="0.7" stroke-linecap="round">
      <path d="M83.6 72.6 l1.4 -0.8 M82.4 68 l1.4 -0.8 M88.3 70 h1.4 M88.3 66 h1.4 M94.4 72 l1.4 0.6 M95.6 67.6 l1.4 0.6" />
    </g>
    <path d="M80 80 h18 l-2 12 h-14 z" fill="#a8743e" />
    <path d="M80.6 84 h16.8 M81.2 88 h15.6" stroke="#8a5a2c" stroke-width="0.7" />
  {:else if id === 'mont-saint-michel'}
    <defs>
      <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#6f9ad6" />
        <stop offset="0.6" stop-color="#f4c3a6" />
        <stop offset="1" stop-color="#ffe2b3" />
      </linearGradient>
      <radialGradient id={glow}>
        <stop offset="0" stop-color="#fff4cf" stop-opacity="0.9" />
        <stop offset="1" stop-color="#fff4cf" stop-opacity="0" />
      </radialGradient>
      <linearGradient id={water} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffdcb8" />
        <stop offset="1" stop-color="#b9cde6" />
      </linearGradient>
      <clipPath id={bay}>
        <rect y="66" width="100" height="9" />
      </clipPath>
      <g id={mount}>
        <path d="M54 66 C58 64 62 61 65 57 L69 51 L73 46 L79 42 L85 44 L91 49 L96 54 L100 57 V66 Z" fill="#8d84a0" />
        <path d="M84 44 L85 44 L91 49 L96 54 L100 57 V66 H86 Z" fill="#776e8e" />
        <g fill="#f0dcc0">
          <rect x="62" y="56" width="4" height="6" />
          <rect x="66" y="52" width="4" height="6" />
          <rect x="70" y="48" width="3.5" height="5" />
          <rect x="89" y="50" width="4" height="6" />
          <rect x="94" y="54" width="5" height="6" />
        </g>
        <g fill="#5b6283">
          <path d="M61.5 56 l2.5 -2.5 l2.5 2.5 z" />
          <path d="M65.5 52 l2.5 -2.5 l2.5 2.5 z" />
          <path d="M69.5 48 l2.25 -2.2 l2.25 2.2 z" />
          <path d="M88.5 50 l2.5 -2.5 l2.5 2.5 z" />
          <path d="M93.5 54 l3 -2.5 l3 2.5 z" />
        </g>
        <rect x="57" y="61" width="43" height="5" fill="#d6c3a4" />
        <g fill="#d6c3a4">
          {#each [58, 62, 66, 70, 74, 78, 82, 86, 90, 94, 98] as x (x)}
            <rect {x} y="60" width="2" height="1.2" />
          {/each}
        </g>
        <g fill="#e4d3b5">
          <rect x="60" y="58" width="4" height="8" />
          <rect x="75" y="59" width="4" height="7" />
          <rect x="92" y="58" width="4.5" height="8" />
        </g>
        <g fill="#5b6283">
          <path d="M59.6 58 l2.4 -2 l2.4 2 z" />
          <path d="M74.6 59 l2.4 -2 l2.4 2 z" />
          <path d="M91.6 58 l2.65 -2 l2.65 2 z" />
        </g>
        <rect x="68" y="34" width="26" height="16" fill="#e2cfae" />
        <rect x="84" y="34" width="10" height="16" fill="#c4ae8e" />
        <path d="M71 37 v9 M74 37 v9 M77 37 v9 M80 37 v9" stroke="#a08c74" stroke-width="0.8" />
        <path d="M87 37 v9 M90.5 37 v9" stroke="#9c876c" stroke-width="0.8" />
        <g fill="#ffd27a">
          <rect x="63.4" y="58.5" width="1.2" height="1.6" />
          <rect x="67.4" y="54.5" width="1.2" height="1.6" />
          <rect x="90.4" y="52.5" width="1.2" height="1.6" />
          <rect x="96" y="56.5" width="1.2" height="1.6" />
        </g>
        <rect x="72" y="27" width="18" height="7" fill="#e9d8ba" />
        <path d="M71 27 L76 23 H88 L91 27 Z" fill="#5b6283" />
        <rect x="78" y="15" width="5" height="14" fill="#ecdcc0" />
        <rect x="80.5" y="15" width="2.5" height="14" fill="#cdb898" />
        <path d="M79.2 18 v3 M81.8 18 v3" stroke="#8d7c69" stroke-width="0.7" />
        <path d="M78 15 L80.5 2.5 L83 15 Z" fill="#5b6283" />
        <path d="M77.4 15.4 l0.6 -3 l0.6 3 z M82.4 15.4 l0.6 -3 l0.6 3 z" fill="#5b6283" />
        <circle cx="80.5" cy="1.8" r="0.9" fill="#ffcf4d" />
      </g>
    </defs>
    <rect width="100" height="66" fill="url(#{sky})" />
    <circle cx="10" cy="58" r="26" fill="url(#{glow})" />
    <circle cx="10" cy="59" r="6" fill="#fff2c4" />
    <g fill="#f7b9a8">
      <ellipse cx="17" cy="21" rx="14" ry="2.2" />
      <ellipse cx="31" cy="26" rx="10" ry="1.6" />
      <ellipse cx="59" cy="11" rx="11" ry="1.8" />
    </g>
    <g fill="#fff0e2">
      <ellipse cx="16" cy="20" rx="13" ry="1.8" />
      <ellipse cx="30" cy="25" rx="9" ry="1.2" />
      <ellipse cx="58" cy="10" rx="10" ry="1.4" />
    </g>
    <path d="M4 8 q2 -2 4 0 q2 -2 4 0 M15 4 q1.5 -1.5 3 0 q1.5 -1.5 3 0" fill="none" stroke="#5b5470" stroke-width="0.8" stroke-linecap="round" />
    <path d="M0 66 V62 Q10 60 22 62 Q34 64 46 63 L52 66 Z" fill="#b5a9c4" />
    <rect y="66" width="100" height="9" fill="url(#{water})" />
    <g clip-path="url(#{bay})" opacity="0.35">
      <use href="#{mount}" transform="translate(0 132) scale(1 -1)" />
    </g>
    <path d="M3 68 h14 M5 70.5 h10 M7.5 73 h5" stroke="#fff2c4" stroke-width="0.9" stroke-linecap="round" />
    <use href="#{mount}" />
    <path d="M0 75 Q50 72 100 75 V100 H0 Z" fill="#e9d2a6" />
    <path d="M2 79 h10 M18 81 h8 M76 79 h12" stroke="#f6e6c6" stroke-width="0.8" stroke-linecap="round" />
    <path d="M100 78 C86 80 80 83 66 84 S40 85 30 88" fill="none" stroke="#bcd2e6" stroke-width="1.6" stroke-linecap="round" />
    <path d="M0 88 Q30 84 60 87 T100 86 V100 H0 Z" fill="#9cbb7a" />
    <path d="M0 95 Q50 91 100 95 V100 H0 Z" fill="#86a865" />
    {#each [{ x: 9, y: 89, flip: 1 }, { x: 91, y: 92, flip: -1 }] as sheep (sheep.x)}
      <g transform="translate({sheep.x} {sheep.y}) scale({sheep.flip} 1)">
        <path d="M-2.5 1.5 v2.6 M2 1.5 v2.6" stroke="#3d3a45" stroke-width="0.9" />
        <ellipse rx="4.4" ry="2.9" fill="#fbf7ef" />
        <ellipse cx="4.4" cy="-0.8" rx="1.7" ry="1.3" fill="#3d3a45" />
      </g>
    {/each}
  {/if}
</svg>

<style>
  .scene {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
