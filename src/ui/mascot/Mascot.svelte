<script lang="ts">
  import type { Mood } from './mascot.ts'

  /**
   * Coco the rooster with an optional speech bubble. The drawing is decorative: the bubble carries what Coco says.
   * Accessories are drawn later into the anchor groups `head` (beret), `eyes` (sunglasses) and `neck` (scarf): each
   * anchor's origin sits on that spot of the drawing, in viewBox units (100 is Coco's full height).
   */
  let { mood, phrase = null, size = 'small' }: { mood: Mood; phrase?: string | null; size?: 'small' | 'large' } = $props()
</script>

<div class="mascot {size}">
  <svg class="coco mood-{mood}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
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
    <g class="whole">
      <g class="tail" stroke="#3b2f2f" stroke-width="2">
        <ellipse cx="17" cy="44" rx="6" ry="15" transform="rotate(-45 17 44)" fill="#3451c6" />
        <ellipse cx="21" cy="38" rx="6" ry="15" transform="rotate(-25 21 38)" fill="#ffffff" />
        <ellipse cx="27" cy="35" rx="6" ry="14" transform="rotate(-8 27 35)" fill="#e0393e" />
      </g>
      <g class="feet" stroke="#e08a00" stroke-width="3" stroke-linecap="round">
        <path d="M42 86 v8 M38 95 h8" />
        <path d="M58 86 v8 M54 95 h8" />
      </g>
      <g class="comb" fill="#e0393e" stroke="#3b2f2f" stroke-width="2">
        <circle cx="43" cy="31" r="5.5" />
        <circle cx="57" cy="31" r="5.5" />
        <circle cx="50" cy="27" r="6.5" />
      </g>
      <circle class="body" cx="50" cy="60" r="30" fill="#fff6e6" stroke="#3b2f2f" stroke-width="2.5" />
      <ellipse class="wing wing-left" cx="23" cy="64" rx="6.5" ry="11" fill="#f3dfbf" stroke="#3b2f2f" stroke-width="2" />
      <ellipse class="wing wing-right" cx="77" cy="64" rx="6.5" ry="11" fill="#f3dfbf" stroke="#3b2f2f" stroke-width="2" />
      <g class="anchor" data-anchor="neck" transform="translate(50 72)"></g>
      <g class="face">
        <g class="cheeks" fill="#ffb3b3">
          <circle cx="33" cy="60" r="4.5" />
          <circle cx="67" cy="60" r="4.5" />
        </g>
        <g class="brows" fill="none" stroke="#3b2f2f" stroke-width="2" stroke-linecap="round">
          <path d="M37 43 q4 -3 8 0" />
          <path d="M55 43 q4 -3 8 0" />
        </g>
        <g class="eyes-open">
          <g class="pupils" fill="#3b2f2f">
            <ellipse cx="41" cy="51" rx="3.4" ry="4.4" />
            <ellipse cx="59" cy="51" rx="3.4" ry="4.4" />
            <circle cx="42.2" cy="49.3" r="1.2" fill="#ffffff" />
            <circle cx="60.2" cy="49.3" r="1.2" fill="#ffffff" />
          </g>
        </g>
        <g class="eyes-happy" fill="none" stroke="#3b2f2f" stroke-width="2.5" stroke-linecap="round">
          <path d="M37 53 q4 -6 8 0" />
          <path d="M55 53 q4 -6 8 0" />
        </g>
        <g class="eyes-sleepy" fill="none" stroke="#3b2f2f" stroke-width="2.5" stroke-linecap="round">
          <path d="M37 51 q4 4 8 0" />
          <path d="M55 51 q4 4 8 0" />
        </g>
        <path class="wattle" d="M50 63 q-4.5 5 -2 9 q2 2.5 4 0 q2.5 -4 -2 -9 z" fill="#e0393e" stroke="#3b2f2f" stroke-width="1.5" />
        <path class="beak" d="M43.5 57 q6.5 -4 13 0 l-6.5 7.5 z" fill="#f5b82e" stroke="#3b2f2f" stroke-width="2" stroke-linejoin="round" />
      </g>
      <g class="anchor" data-anchor="eyes" transform="translate(50 51)"></g>
      <g class="anchor" data-anchor="head" transform="translate(50 31)"></g>
    </g>
  </svg>
  {#if phrase !== null}
    {#key phrase}
      <p class="bubble">{phrase}</p>
    {/key}
  {/if}
</div>

<style>
  .mascot {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    min-width: 0;
  }

  .coco {
    flex: none;
    width: 3.5rem;
    height: 3.5rem;
    overflow: visible;
  }

  .large .coco {
    width: 4.5rem;
    height: 4.5rem;
  }

  /* Transforms pivot on points of the 100x100 drawing. */
  .coco * {
    transform-box: view-box;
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
  .zzz {
    display: none;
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

  .mood-celebrating .whole {
    animation: dance 0.5s ease-in-out 4;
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
