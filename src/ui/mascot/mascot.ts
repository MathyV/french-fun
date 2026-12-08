// Coco, the mascot: its moods, what it says, and which mood follows from what the student does. Pure, so the
// choice of mood and words is unit tested and the components only draw. See docs/PLAN.md, "Avatar / mascot".
import { OUTCOME_POLICY } from '../../core/checker/policy.ts'
import type { Rng } from '../../core/generators/index.ts'
import { daysBetween } from '../../core/progress/index.ts'
import type { Day, ProefwerkProgress } from '../../core/progress/index.ts'
import type { RoundSummary } from '../../core/session/index.ts'
import type { Play } from '../round-view.ts'

export const MOODS = ['idle', 'happy', 'celebrating', 'encouraging', 'proud', 'sleepy'] as const
export type Mood = (typeof MOODS)[number]

/** A moment Coco reacts to. Each cue has its own phrases and one mood. */
export type Cue =
  | 'welcome'
  | 'greeting'
  | 'missed'
  | 'correct'
  | 'mistake'
  | 'combo'
  | 'roundGood'
  | 'roundDone'
  | 'goal'
  | 'quest'
  | 'badge'
  | 'unlock'
  | 'wardrobe'
  | 'dressed'
  | 'tryOn'
  | 'saving'
  | 'bought'

export const CUE_MOOD: Readonly<Record<Cue, Mood>> = {
  welcome: 'idle',
  greeting: 'idle',
  missed: 'sleepy',
  correct: 'happy',
  mistake: 'encouraging',
  combo: 'celebrating',
  roundGood: 'celebrating',
  roundDone: 'encouraging',
  goal: 'proud',
  quest: 'proud',
  badge: 'celebrating',
  unlock: 'celebrating',
  wardrobe: 'idle',
  dressed: 'happy',
  tryOn: 'happy',
  saving: 'encouraging',
  bought: 'celebrating',
}

/** Short Dutch phrases per cue: playful, never mocking. French words are a wink to what the student learns. */
export const PHRASES: Readonly<Record<Cue, readonly string[]>> = {
  welcome: ['Salut! Ik ben Coco. Zullen we samen Frans oefenen?', 'Bonjour! Ik ben Coco en ik oefen graag met je mee.'],
  greeting: [
    'Bonjour! Klaar om te oefenen?',
    'Salut! Welke oefening kies je?',
    'Coucou! Zin in een rondje Frans?',
    'Hé, daar ben je weer!',
    'Allez, on y va? Kies maar een oefening.',
    'Bonjour! Een paar minuutjes oefenen doet wonderen.',
  ],
  missed: [
    'Ik heb je gemist!',
    'Oh, daar ben je! Ik had je gemist.',
    'Zzz... Oh, bonjour! Fijn dat je er weer bent.',
    'Eindelijk terug! Ik viel bijna in slaap.',
  ],
  correct: ['Top!', 'Très bien!', 'Dat zit goed!', 'Straf!', 'Parfait!', 'Mooi zo!', 'Juist!', 'Zo gaat het goed!'],
  mistake: [
    'Geen zorgen, dat leer je zo!',
    'Geen paniek, fouten maken hoort erbij.',
    'Volgende keer lukt het wel!',
    'Goed geprobeerd! Lees even mee.',
    'Van fouten leer je het meest.',
    'Niet erg, oefening baart kunst.',
    'Courage! Hier leer je net iets bij.',
  ],
  combo: [
    'Wat een reeks!',
    'Je bent op dreef!',
    'Niet te stoppen!',
    'Magnifique! Ga zo door!',
    'Alles juist, blijven gaan!',
    'Oh là là, wat ben jij in vorm!',
  ],
  roundGood: [
    'Wat een ronde!',
    'Bravo! Dat was een topronde.',
    'Félicitations! Daar mag je trots op zijn.',
    'Super gedaan!',
    'Formidable! Nog eentje?',
    'Chapeau! Dat zit erin.',
    'Zo gaat dat proefwerk vlot!',
  ],
  roundDone: [
    'Ronde klaar! Elke ronde maakt je sterker.',
    'Goed doorgezet!',
    'Knap dat je volhoudt.',
    'Weer een ronde verder. Bien joué!',
    'Nog een ronde? Dan zit het er nog beter in.',
    'Oefenen loont. Op naar de volgende!',
  ],
  goal: ['Doel gehaald! Ik ben trots op je.', 'Weer een dag op rij. Chapeau!', 'Dagdoel bereikt, bravo!', 'Wat een doorzetter ben jij!'],
  quest: [
    'Dagopdracht gelukt! Ik ben trots op je.',
    'Opdracht voltooid. Chapeau!',
    'Missie geslaagd! Die bonus-XP heb je verdiend.',
    'Dagopdracht in de pocket. Très bien!',
    'Zo, die opdracht is binnen. Bravo!',
  ],
  badge: [
    'Nieuwe Achievement! Proficiat!',
    'Kijk eens wat je verdiend hebt!',
    'Weer een Achievement erbij. Bravo!',
    'Wauw, een nieuwe Achievement!',
    'Chapeau! Die heb je verdiend.',
    'Hop, in je verzameling ermee!',
  ],
  unlock: [
    'Iets nieuws voor mij? Merci!',
    'Oh là là, iets nieuws om aan te trekken!',
    'Kijk eens wat ik erbij heb!',
    'Nieuwe spullen! Kleed je me straks aan?',
    'Wat een cadeau. Merci beaucoup!',
    'Daar word ik helemaal blij van!',
  ],
  wardrobe: ['Wat zal ik aantrekken?', 'Kies maar wat ik draag!', 'Tijd voor een nieuwe look!'],
  dressed: [
    'Staat me goed, hè?',
    'Très chic!',
    'Zo ga ik mee naar de les!',
    'Ik voel me een echte Parijzenaar.',
    'Magnifique, merci!',
    'Wat ben ik mooi vandaag!',
  ],
  tryOn: [
    'Oh là là, wat mooi!',
    'Mag ik dit houden?',
    'Dit past perfect bij mij.',
    'Kijk eens hoe chic!',
    'Dit wil ik zo graag!',
    'Hmm, dit staat me wel heel goed.',
  ],
  saving: [
    'Nog even sparen, dan is het van ons!',
    'Nog wat XP verdienen en het is van mij.',
    'Dat wordt sparen. Ik wacht wel!',
    'Elke goede oefening brengt het dichterbij.',
    'Nog een paar rondes, en dan...!',
    'Sparen is ook leuk. Allez!',
  ],
  bought: [
    'Merci! Wat een cadeau!',
    'Youpi, helemaal van mij!',
    'Merci beaucoup! Ik ben zo blij!',
    'Al dat sparen was het waard!',
    'Wauw, dit draag ik met trots!',
    'Hoera! Bedankt voor het harde werken!',
  ],
}

/** Picks a phrase for a cue, never the one it picked last for that cue. */
export type PhrasePicker = (cue: Cue) => string

export function phrasePicker(rng: Rng): PhrasePicker {
  const last = new Map<Cue, number>()
  return (cue) => {
    const phrases = PHRASES[cue]
    const previous = last.get(cue)
    // Draw among the others: the previous phrase is skipped by shifting every index at or past it by one.
    const choices = previous === undefined ? phrases.length : phrases.length - 1
    let index = Math.min(Math.floor(rng() * choices), choices - 1)
    if (previous !== undefined && index >= previous) index++
    last.set(cue, index)
    return phrases[index]
  }
}

/** What Coco shows: a mood, and a speech bubble when it has something to say. */
export interface MascotView {
  mood: Mood
  phrase: string | null
}

export const IDLE: MascotView = { mood: 'idle', phrase: null }

export function react(cue: Cue, pick: PhrasePicker): MascotView {
  return { mood: CUE_MOOD[cue], phrase: pick(cue) }
}

/** Days without practice after which Coco is sleepy on the proefwerk home. */
export const SLEEPY_AFTER_DAYS = 3

/** The last day anything of the proefwerk was practised, null when nothing was. */
export function lastPractised(progress: ProefwerkProgress): Day | null {
  let last: Day | null = null
  for (const entry of [...Object.values(progress.items), ...Object.values(progress.exercises)]) {
    if (last === null || entry.last > last) last = entry.last
  }
  return last
}

/** The greeting on the proefwerk home: a welcome the first time, sleepy after some days away. */
export function homeCue(progress: ProefwerkProgress, today: Day): Cue {
  const last = lastPractised(progress)
  if (last === null) return 'welcome'
  return daysBetween(last, today) >= SLEEPY_AFTER_DAYS ? 'missed' : 'greeting'
}

/** Correct steps in a row that make Coco celebrate: at every multiple. */
export const COMBO_STEP = 5


/** True when every answer of the answered step counts as right (a typo or a wrong pair does not). */
export function stepCorrect(play: Play): boolean {
  const answers = play.round.outcomes.slice(play.stepStart)
  if (answers.length === 0) throw new Error('the current step has no answer yet')
  return answers.every((outcome) => !OUTCOME_POLICY[outcome.kind].countsAsMistake)
}

/** Coco's reaction to the step just answered in `play`, by the round's streak of correct steps (Round.streak). */
export function onAnswer(play: Play, pick: PhrasePicker): MascotView {
  if (!stepCorrect(play)) return react('mistake', pick)
  return react(play.round.streak % COMBO_STEP === 0 ? 'combo' : 'correct', pick)
}


/** Share of first answers right from which a round counts as good: the same bar as the summary's "Heel goed!". */
export const GOOD_ROUND_SHARE = 0.8

/** What else the finished round brought, besides its score. */
export interface RoundExtras {
  /** Something new for Coco (coco.ts) was unlocked by the round. */
  newUnlock: boolean
  /** At least one Achievement badge reached a new level at the end of the round. */
  newBadge: boolean
  /** The round reached the daily goal. */
  goalReached: boolean
  /** The round completed today's quest. */
  questDone: boolean
}

/**
 * Coco at the end of the round: a party for something new to wear or do, or else for a new badge, proud when the round completed today's quest or else
 * reached the daily goal, a party after a good round, a pat on the back after any other.
 */
export function onRoundEnd(
  result: Pick<RoundSummary, 'correct' | 'total'>,
  pick: PhrasePicker,
  extras: RoundExtras,
): MascotView {
  const good = result.total > 0 && result.correct / result.total >= GOOD_ROUND_SHARE
  const cue: Cue = extras.newUnlock
    ? 'unlock'
    : extras.newBadge
    ? 'badge'
    : extras.questDone
      ? 'quest'
      : extras.goalReached
        ? 'goal'
        : good
          ? 'roundGood'
          : 'roundDone'
  return react(cue, pick)
}
