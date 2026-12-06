<script lang="ts">
  import type { AccessoryId } from '../../core/progress/index.ts'

  /**
   * One of Coco's accessories as SVG content, drawn around the origin of its anchor in the mascot's viewBox units:
   * `head` on top of the head, `eyes` between the eyes, `neck` under the wattle. Mascot.svelte places it in the
   * anchor group; the wardrobe draws it alone as a thumbnail.
   */
  let { id }: { id: AccessoryId } = $props()

  const LINE = '#3b2f2f'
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
  {/if}
</g>
