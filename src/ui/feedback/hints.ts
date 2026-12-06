// The Dutch texts of the tip button (src/ui/feedback/HintPanel.svelte). See docs/SESSION.md, section "Tips".
import type { HintOffer, SingleInteraction } from '../../core/session/index.ts'

/** Shown under a disabled tip button when the student's total XP is below its cost. */
export const NOT_ENOUGH_XP = 'Je hebt nog te weinig XP voor deze tip. Verdien eerst wat XP met goede antwoorden!'

/** The tip button with its cost, such as `Tip kopen (−8 XP)`. */
export function hintButtonLabel(offer: Pick<HintOffer, 'level' | 'cost'>): string {
  return `${offer.level === 1 ? 'Tip kopen' : 'Nog een tip kopen'} (−${offer.cost} XP)`
}

/** What buying the tip of `level` shows and means for the question's XP and the streak. */
export function hintEffect(level: 1 | 2, interaction: SingleInteraction): string {
  if (level === 1) return 'Je krijgt uitleg die je op weg helpt. Deze vraag levert dan nog de helft van de XP op.'
  const shows = interaction === 'type' || interaction === 'listen' ? 'Je ziet hoe het antwoord begint.' : 'De helft van de foute antwoorden wordt weggestreept.'
  return `${shows} Deze vraag levert dan geen XP meer op, maar met een goed antwoord blijft je reeks staan.`
}
