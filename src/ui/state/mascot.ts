// One phrase picker for the whole app, so Coco does not repeat itself from one screen to the next either.
import { phrasePicker } from '../mascot/mascot.ts'

export const pickPhrase = phrasePicker(Math.random)
