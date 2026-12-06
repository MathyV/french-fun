// Which voice reads the French and when the round reads it. Pure, so it is unit tested; src/ui/audio/speaker.svelte.ts
// makes the speechSynthesis calls. See docs/PLAN.md, section 7 "Audio feedback".

/** The fields of a SpeechSynthesisVoice that the choice looks at. */
export interface VoiceInfo {
  name: string
  lang: string
  voiceURI: string
  localService: boolean
}

/** The language tag of every utterance without a voice of its own, and the fallback for a voice without a region. */
export const FRENCH_LANG = 'fr-FR'

/** Regions whose accent the class learns: France, and Belgium next door. */
const PREFERRED_REGIONS = ['fr', 'be']

/**
 * A voice's language tag in BCP 47 form: Chrome on Android reports `fr_FR`, other browsers `fr-FR`. Language in lower
 * case, region in upper case; private-use and other subtags after the region are dropped.
 */
export function normaliseLang(lang: string): string {
  const [language = '', region] = lang.replace(/_/g, '-').split('-')
  const base = language.toLowerCase()
  return region !== undefined && /^[a-z]{2}$/i.test(region) ? `${base}-${region.toUpperCase()}` : base
}

function isFrench(voice: VoiceInfo): boolean {
  return normaliseLang(voice.lang).split('-')[0] === 'fr'
}

/** Apple's Eloquence voices (Eddy, Flo, Grandma, …) sound robotic; Safari lists them next to the better ones. */
function isEloquence(voice: VoiceInfo): boolean {
  return voice.voiceURI.toLowerCase().includes('.eloquence.')
}

/** Lower is better: French of France or Belgium first, then no Eloquence voice, then a voice that works offline. */
function rank(voice: VoiceInfo): number[] {
  const region = normaliseLang(voice.lang).split('-')[1]?.toLowerCase()
  return [
    region !== undefined && PREFERRED_REGIONS.includes(region) ? 0 : 1,
    isEloquence(voice) ? 1 : 0,
    voice.localService ? 0 : 1,
  ]
}

function compareRanks(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

/**
 * The best French voice among `voices`, or null when there is none: then nothing is read, rather than French with a
 * Dutch or English voice. Among equals the browser's order wins.
 */
export function pickFrenchVoice<V extends VoiceInfo>(voices: readonly V[]): V | null {
  let best: V | null = null
  let bestRank: number[] = []
  for (const voice of voices) {
    if (!isFrench(voice)) continue
    const voiceRank = rank(voice)
    if (best === null || compareRanks(voiceRank, bestRank) < 0) {
      best = voice
      bestRank = voiceRank
    }
  }
  return best
}

/** The language tag of an utterance read by `voice`: its own tag, so the engine and the voice agree. */
export function utteranceLang(voice: VoiceInfo): string {
  const lang = normaliseLang(voice.lang)
  return lang.includes('-') ? lang : FRENCH_LANG
}

/**
 * The text to read for an item's `french`: the (narrow) no-break spaces of French typography before `?`, `!` and `:`
 * become plain spaces, so no speech engine stumbles on them; trimmed. Empty means there is nothing to read.
 */
export function speechText(french: string): string {
  return french.replace(/[\u00a0\u202f]/g, ' ').trim()
}

export interface SpeechSettings {
  muted: boolean
  autoSpeak: boolean
}

/** Whether the "Beluister" button is shown: there is French to read, a French voice to read it, and sound is on. */
export function canSpeak(text: string, voiceAvailable: boolean, settings: Pick<SpeechSettings, 'muted'>): boolean {
  return voiceAvailable && !settings.muted && speechText(text) !== ''
}

/**
 * Whether a round can ask listen steps: a French voice reads the item and sound is on. Without, every listen step is
 * typed (setListening in src/core/session/round.ts).
 */
export function canListen(voiceAvailable: boolean, settings: Pick<SpeechSettings, 'muted'>): boolean {
  return voiceAvailable && !settings.muted
}

/** Speech rate of the "Langzamer" button of a listen step; 1 is the voice's normal rate. */
export const SLOW_RATE = 0.7

/**
 * Whether the answer is read out by itself right after it is judged: whenever it could be read with the button and
 * the student left "Antwoord automatisch voorlezen" on. Right or wrong alike, so the student always hears the
 * correct French.
 */
export function shouldAutoSpeak(text: string, voiceAvailable: boolean, settings: SpeechSettings): boolean {
  return settings.autoSpeak && canSpeak(text, voiceAvailable, settings)
}
