// The colours of Coco's drawing per colour of the wardrobe (src/core/progress/coco.ts): subtle variants of the body,
// the wings and the comb and wattle. The tail keeps the blue-white-red of the French flag in every one.
import type { ColourId } from '../../core/progress/index.ts'

export interface Palette {
  body: string
  wing: string
  comb: string
}

export const PALETTES: Readonly<Record<ColourId, Palette>> = {
  klassiek: { body: '#fff6e6', wing: '#f3dfbf', comb: '#e0393e' },
  zonnig: { body: '#fff0b3', wing: '#f6d36b', comb: '#ef5a24' },
  munt: { body: '#e3f6ec', wing: '#b9e3cd', comb: '#e0393e' },
  lavendel: { body: '#f0e8fb', wing: '#d6c4f0', comb: '#d63a7a' },
  goud: { body: '#ffe28f', wing: '#eeb33b', comb: '#c81d4e' },
}
