// Reads French aloud with the browser's speechSynthesis. The voice is chosen by src/ui/audio/speech.ts from the voices
// the browser lists, and chosen again on every `voiceschanged` event, since Chrome lists its voices only after the
// page has loaded. Without speechSynthesis or without a French voice `available` stays false and nothing is read.
import { progress } from '../state/progress.svelte.ts'
import { pickFrenchVoice, shouldAutoSpeak, speechText, utteranceLang } from './speech.ts'

const synth: SpeechSynthesis | null = typeof speechSynthesis === 'undefined' ? null : speechSynthesis

let voice = $state.raw<SpeechSynthesisVoice | null>(null)

if (synth !== null) {
  const choose = () => {
    voice = pickFrenchVoice(synth.getVoices())
  }
  choose()
  synth.addEventListener('voiceschanged', choose)
}

export const speaker = {
  /** A French voice exists, so the "Beluister" button and the auto-speak switch make sense. */
  get available(): boolean {
    return voice !== null
  },

  /**
   * Reads `french` in French at `rate` (1 is the voice's normal rate), cutting off what was still being read. Call it
   * from a click or key handler: Safari on iOS and Chrome only start speech from a user gesture.
   */
  speak(french: string, rate = 1): void {
    const text = speechText(french)
    if (synth === null || voice === null || text === '') return
    synth.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.voice = voice
    utterance.lang = utteranceLang(voice)
    utterance.rate = rate
    synth.speak(utterance)
  },

  /** Reads `french` right after an answer is judged, when the settings ask for it. */
  afterAnswer(french: string): void {
    if (shouldAutoSpeak(french, voice !== null, progress.global.settings)) this.speak(french)
  },

  /** Stops what is being read and drops what is queued. */
  cancel(): void {
    synth?.cancel()
  },
}
