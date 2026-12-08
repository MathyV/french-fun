<script lang="ts">
  import type { AccessoryId } from '../../core/progress/index.ts'

  /**
   * One of Coco's accessories as SVG content, drawn around the origin of its anchor in the mascot's viewBox units:
   * `head` on top of the head, `eyes` between the eyes, `neck` under the wattle. Mascot.svelte places it in the
   * anchor group; the wardrobe draws it alone as a thumbnail.
   */
  let { id }: { id: AccessoryId } = $props()

  const LINE = '#3b2f2f'

  /** The heart of a heart-shaped lens, about 15 wide and 12 high around the origin. */
  const HEART = 'M0 6 C-4 3.5 -8 0.5 -7.6 -3 C-7.2 -6.8 -2 -7.6 0 -3.4 C2 -7.6 7.2 -6.8 7.6 -3 C8 0.5 4 3.5 0 6 Z'

  /** The links of the gold chain, along a curve that dips under the wattle, each turned along the curve. */
  const LINKS = Array.from({ length: 13 }, (_, index) => {
    const t = index / 12
    const x = 21 * (2 * t - 1)
    const y = -5 * ((1 - t) ** 2 + t ** 2) + 22 * t * (1 - t)
    const angle = (Math.atan2(32 - 64 * t, 42) * 180) / Math.PI
    return { x, y, angle, flat: index % 2 === 1 }
  })
</script>

<g stroke={LINE} stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
  {#if id === 'baret'}
    <path d="M4 -13 l1.5 -4" fill="none" stroke-width="2.5" />
    <ellipse cx="2" cy="-7" rx="17" ry="6.5" transform="rotate(-8 2 -7)" fill="#2b2d42" />
    <path d="M-12 -4 q14 4 28 -4" fill="none" stroke="#4b4f6b" stroke-width="1.2" />
  {:else if id === 'koptelefoon'}
    <path d="M-27 20 q-2 -38 27 -38 q29 0 27 38" fill="none" stroke="#3451c6" stroke-width="3.5" />
    <rect x="-34" y="10" width="9" height="16" rx="4" fill="#e0393e" />
    <rect x="25" y="10" width="9" height="16" rx="4" fill="#e0393e" />
  {:else if id === 'bloem'}
    <g transform="translate(13 -4)">
      <circle cx="0" cy="-5" r="3.8" fill="#ff8fc7" />
      <circle cx="4.8" cy="-1.5" r="3.8" fill="#ff8fc7" />
      <circle cx="3" cy="4" r="3.8" fill="#ff8fc7" />
      <circle cx="-3" cy="4" r="3.8" fill="#ff8fc7" />
      <circle cx="-4.8" cy="-1.5" r="3.8" fill="#ff8fc7" />
      <circle cx="0" cy="0" r="2.6" fill="#f5b82e" />
    </g>
  {:else if id === 'koksmuts'}
    <path d="M-11 -5 c-9 0 -10 -13 -2 -14 c0 -9 13 -10 13 -4 c2 -6 15 -4 13 4 c8 1 7 14 -2 14 z" fill="#ffffff" />
    <rect x="-11" y="-6" width="22" height="7" rx="1.5" fill="#ffffff" />
    <path d="M-4 -6 v-5 M4 -6 v-5" fill="none" stroke-width="1.2" />
  {:else if id === 'feesthoedje'}
    <g transform="rotate(12)">
      <path d="M-8 -3 L0 -25 L8 -3 Z" fill="#3451c6" />
      <circle cx="-2" cy="-9" r="1.6" fill="#f5b82e" stroke="none" />
      <circle cx="3" cy="-14" r="1.6" fill="#ffffff" stroke="none" />
      <circle cx="0" cy="-19" r="1.4" fill="#f5b82e" stroke="none" />
      <circle cx="0" cy="-26" r="3" fill="#e0393e" />
    </g>
  {:else if id === 'kroon'}
    <path d="M-12 -2 L-13 -15 L-6 -9 L0 -18 L6 -9 L13 -15 L12 -2 Z" fill="#f5b82e" />
    <circle cx="0" cy="-6" r="2" fill="#e0393e" />
    <circle cx="-7" cy="-5" r="1.4" fill="#3451c6" />
    <circle cx="7" cy="-5" r="1.4" fill="#3451c6" />
  {:else if id === 'zonnebril'}
    <path d="M-16 -2 L-22 -4 M16 -2 L22 -4" fill="none" />
    <rect x="-16.5" y="-5.5" width="13.5" height="10" rx="3.5" fill="#1f2333" />
    <rect x="3" y="-5.5" width="13.5" height="10" rx="3.5" fill="#1f2333" />
    <path d="M-3 -2 q3 -2.5 6 0" fill="none" />
    <path d="M-13 -3 l3 0 M6 -3 l3 0" fill="none" stroke="#ffffff" stroke-width="1.4" />
  {:else if id === 'bril'}
    <path d="M-15 -1 L-21 -3 M15 -1 L21 -3" fill="none" />
    <circle cx="-9" cy="0" r="6.5" fill="#ffffff" fill-opacity="0.2" stroke="#8a4b2a" stroke-width="2" />
    <circle cx="9" cy="0" r="6.5" fill="#ffffff" fill-opacity="0.2" stroke="#8a4b2a" stroke-width="2" />
    <path d="M-2.5 -1 q2.5 -2.5 5 0" fill="none" stroke="#8a4b2a" stroke-width="2" />
  {:else if id === 'sjaal'}
    <path d="M-22 -4 Q-15 0 -7 1.5 L-7 8 Q-15 6.5 -22 2 Z" fill="#3451c6" />
    <path d="M-7 1.5 Q0 2.5 7 1.5 L7 8 Q0 9 -7 8 Z" fill="#ffffff" />
    <path d="M7 1.5 Q15 0 22 -4 L22 2 Q15 6.5 7 8 Z" fill="#e0393e" />
    <path d="M9 7 L7 19 L13 20 L15 7 Z" fill="#e0393e" />
    <path d="M7.6 15.5 L13.6 16.3" fill="none" stroke="#ffffff" stroke-width="1.6" />
  {:else if id === 'strikje'}
    <path d="M0 4 L-10 -2 L-10 10 Z" fill="#e0393e" />
    <path d="M0 4 L10 -2 L10 10 Z" fill="#e0393e" />
    <circle cx="-6" cy="4" r="1" fill="#ffffff" stroke="none" />
    <circle cx="6" cy="4" r="1" fill="#ffffff" stroke="none" />
    <circle cx="0" cy="4" r="2.6" fill="#b3202a" />
  {:else if id === 'medaille'}
    <path d="M-9 -5 L-2 10 M9 -5 L2 10" fill="none" stroke="#3451c6" stroke-width="3.2" />
    <circle cx="0" cy="13" r="6" fill="#f5b82e" />
    <path d="M0 9.5 l1 2.3 2.4 0.2 -1.8 1.6 0.6 2.4 -2.2 -1.3 -2.2 1.3 0.6 -2.4 -1.8 -1.6 2.4 -0.2 z" fill="#fff3c4" stroke="none" />
  {:else if id === 'bonnet'}
    <path d="M-14 -5 C-14 -24 14 -24 14 -5 Z" fill="#3451c6" stroke="none" />
    <path d="M-13.25 -10 Q0 -12.5 13.25 -10 L10.4 -15 Q0 -17.5 -10.4 -15 Z" fill="#ffffff" stroke="none" />
    <path d="M-6 -11.6 l1.5 -2.4 1.5 2.4 M-1.5 -12 l1.5 -2.4 1.5 2.4 M3 -11.6 l1.5 -2.4 1.5 2.4" fill="none" stroke="#e0393e" stroke-width="1.2" />
    <path d="M-14 -5 C-14 -24 14 -24 14 -5" fill="none" />
    <rect x="-15.5" y="-7" width="31" height="8" rx="3" fill="#e0393e" />
    <path d="M-10 -5 v4 M-5 -5 v4 M0 -5 v4 M5 -5 v4 M10 -5 v4" fill="none" stroke="#b3202a" stroke-width="1.2" />
    <circle cx="0" cy="-23" r="5.5" fill="#ffffff" />
    <path d="M-2.5 -24.5 q1 -1.5 2.5 -1 M1 -21 q1.5 0 2 -1.5" fill="none" stroke="#c9cde0" stroke-width="1.1" />
  {:else if id === 'kepie'}
    <g transform="rotate(-6)">
      <path d="M-12 -9 L-8.5 -23 L8.5 -23 L12 -9 Z" fill="#e0393e" />
      <path d="M-5.5 -9.5 L-3.8 -22 M5.5 -9.5 L3.8 -22" fill="none" stroke="#f5b82e" stroke-width="1.2" />
      <ellipse cx="0" cy="-23" rx="8.5" ry="2.4" fill="#c62e33" />
      <rect x="-13" y="-10" width="26" height="9" rx="1.5" fill="#3451c6" />
      <path d="M-12 -7.6 H12" fill="none" stroke="#f5b82e" stroke-width="1.3" />
      <path d="M-15 -1.5 Q0 9 15 -1.5 Z" fill="#1f2333" />
      <path d="M-8 1.2 Q0 4 8 1.2" fill="none" stroke="#6b7290" stroke-width="1.1" />
      <path d="M-12 -2.6 H12" fill="none" stroke="#f5b82e" stroke-width="1.4" />
      <circle cx="0" cy="-5" r="2.4" fill="#f5b82e" stroke-width="1.2" />
      <circle cx="-12" cy="-2.6" r="1.3" fill="#f5b82e" stroke-width="1" />
      <circle cx="12" cy="-2.6" r="1.3" fill="#f5b82e" stroke-width="1" />
    </g>
  {:else if id === 'piratenhoed'}
    <g transform="translate(0 3)">
      <path d="M7 -17 C10 -26 16 -31 22 -30 C19 -27 16 -22 12 -16 Z" fill="#e0393e" />
      <path d="M9 -18 C12 -23 16 -27 20 -29" fill="none" stroke="#b3202a" stroke-width="1.1" />
      <path d="M-13 -9 C-13 -26 13 -26 13 -9 Z" fill="#1f2333" />
      <path d="M-23 -15 Q-19 -1 0 2 Q19 -1 23 -15 Q12 -8 0 -9 Q-12 -8 -23 -15 Z" fill="#2b2d42" />
      <path d="M-22 -13.2 Q-12 -6.5 0 -7.4 Q12 -6.5 22 -13.2" fill="none" stroke="#f5b82e" stroke-width="1.4" />
      <path d="M0 -6.8 l1.4 2.9 3.2 0.4 -2.3 2.2 0.6 3.1 -2.9 -1.5 -2.9 1.5 0.6 -3.1 -2.3 -2.2 3.2 -0.4 z" fill="#f5b82e" stroke-width="1.1" />
    </g>
  {:else if id === 'hartjesbril'}
    <path d="M-16 -1 L-22 -3 M16 -1 L22 -3" fill="none" stroke="#d6246e" stroke-width="2" />
    <path d={HEART} transform="translate(-9 0.5)" fill="#ff6fa8" fill-opacity="0.75" stroke="#d6246e" stroke-width="2" />
    <path d={HEART} transform="translate(9 0.5)" fill="#ff6fa8" fill-opacity="0.75" stroke="#d6246e" stroke-width="2" />
    <path d="M-1.8 -1.5 q1.8 -1.6 3.6 0" fill="none" stroke="#d6246e" stroke-width="2" />
    <path d="M-13.5 -3.5 q1 -2 3 -2 M4.5 -3.5 q1 -2 3 -2" fill="none" stroke="#ffffff" stroke-width="1.4" />
  {:else if id === 'monocle'}
    <path d="M14 5 Q21 15 15 26" fill="none" stroke-width="3.2" stroke-dasharray="0.1 3" />
    <path d="M14 5 Q21 15 15 26" fill="none" stroke="#f5b82e" stroke-width="1.6" stroke-dasharray="0.1 3" />
    <circle cx="9" cy="0" r="6.6" fill="#eaf4ff" fill-opacity="0.3" stroke="#f5b82e" stroke-width="2.6" />
    <circle cx="9" cy="0" r="7.9" fill="none" stroke-width="1" />
    <circle cx="9" cy="0" r="5.3" fill="none" stroke-width="1" />
    <path d="M5.5 -2.5 q1.2 -2 3.5 -2.4" fill="none" stroke="#ffffff" stroke-width="1.4" />
    <circle cx="15" cy="26" r="1.8" fill="#f5b82e" stroke-width="1" />
  {:else if id === 'ketting'}
    {#each LINKS as link, index (index)}
      <g transform="translate({link.x} {link.y}) rotate({link.angle})">
        {#if link.flat}
          <rect x="-3.6" y="-1.5" width="7.2" height="3" rx="1.5" fill="#e0a21f" stroke-width="1.3" />
        {:else}
          <ellipse cx="0" cy="0" rx="3.6" ry="2.9" fill="#f5b82e" stroke-width="1.3" />
          <ellipse cx="0" cy="0" rx="1.5" ry="0.8" fill="#a8741a" stroke="none" />
        {/if}
      </g>
    {/each}
    <path d="M2.8 7.2 A4 4 0 1 0 2.8 12.8" fill="none" stroke-width="5" />
    <path d="M2.8 7.2 A4 4 0 1 0 2.8 12.8" fill="none" stroke="#f5b82e" stroke-width="2.6" />
    <circle cx="0" cy="4.8" r="1.4" fill="#f5b82e" stroke-width="1" />
  {/if}
</g>
