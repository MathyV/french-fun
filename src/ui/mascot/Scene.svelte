<script lang="ts">
  import type { BackgroundId } from '../../core/progress/index.ts'

  /**
   * A still scene behind Coco, drawn in a 100x100 box that fills its parent. The middle stays calm, where Coco
   * stands; the details sit at the edges and the ground at the bottom, under Coco's feet. Decorative only.
   */
  let { id }: { id: BackgroundId } = $props()

  const uid = $props.id()
  const sky = `${uid}-sky`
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
  {/if}
</svg>

<style>
  .scene {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
