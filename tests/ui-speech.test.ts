import { describe, expect, it } from 'vitest'
import { canListen, canSpeak, normaliseLang, pickFrenchVoice, shouldAutoSpeak, speechText, utteranceLang } from '../src/ui/audio/speech.ts'
import type { VoiceInfo } from '../src/ui/audio/speech.ts'

function voice(name: string, lang: string, localService = true, voiceURI = name): VoiceInfo {
  return { name, lang, voiceURI, localService }
}

describe('normaliseLang', () => {
  it('turns Android underscores into hyphens and fixes the case', () => {
    expect(normaliseLang('fr_FR')).toBe('fr-FR')
    expect(normaliseLang('FR-be')).toBe('fr-BE')
  })

  it('keeps a bare language and drops subtags after the region', () => {
    expect(normaliseLang('fr')).toBe('fr')
    expect(normaliseLang('fr-FR-x-frc-local')).toBe('fr-FR')
    expect(normaliseLang('fr-x-frc')).toBe('fr')
  })
})

describe('pickFrenchVoice', () => {
  it('has no voice without a French one, even when other voices exist', () => {
    expect(pickFrenchVoice([])).toBeNull()
    expect(pickFrenchVoice([voice('Xander', 'nl-NL'), voice('Google US English', 'en-US', false)])).toBeNull()
  })

  it('prefers France or Belgium over other French regions', () => {
    const canada = voice('Amélie', 'fr-CA')
    const belgium = voice('Belge', 'fr-BE')
    const france = voice('Thomas', 'fr-FR')
    expect(pickFrenchVoice([canada, belgium])).toBe(belgium)
    expect(pickFrenchVoice([canada, france])).toBe(france)
    expect(pickFrenchVoice([canada, voice('Swiss', 'fr-CH')])).toBe(canada)
  })

  it('takes a French voice of another region when there is nothing better', () => {
    const canada = voice('Amélie', 'fr-CA')
    expect(pickFrenchVoice([voice('Xander', 'nl-NL'), canada])).toBe(canada)
  })

  it('prefers a local voice, then keeps the browser order', () => {
    const google = voice('Google français', 'fr-FR', false)
    const hortense = voice('Microsoft Hortense', 'fr-FR', true)
    const julie = voice('Microsoft Julie', 'fr-FR', true)
    expect(pickFrenchVoice([google, hortense, julie])).toBe(hortense)
    expect(pickFrenchVoice([google])).toBe(google)
  })

  it('puts Apple Eloquence voices after the others of the same region', () => {
    const eddy = voice('Eddy (français (France))', 'fr-FR', true, 'com.apple.eloquence.fr-FR.Eddy')
    const thomas = voice('Thomas', 'fr-FR', true, 'com.apple.voice.compact.fr-FR.Thomas')
    expect(pickFrenchVoice([eddy, thomas])).toBe(thomas)
    expect(pickFrenchVoice([eddy, voice('Amélie', 'fr-CA')])).toBe(eddy)
  })

  it('recognises Android tags with an underscore', () => {
    const android = voice('fr-fr-x-frd-local', 'fr_FR')
    expect(pickFrenchVoice([voice('Amélie', 'fr_CA'), android])).toBe(android)
  })
})

describe('utteranceLang', () => {
  it("uses the voice's own tag, fr-FR for a voice without a region", () => {
    expect(utteranceLang(voice('a', 'fr_BE'))).toBe('fr-BE')
    expect(utteranceLang(voice('a', 'fr'))).toBe('fr-FR')
  })
})

describe('speechText', () => {
  it('trims and turns no-break spaces into plain ones', () => {
    expect(speechText("  J'habite en Allemagne. ")).toBe("J'habite en Allemagne.")
    expect(speechText('')).toBe('')
    expect(speechText('Tu aimes aller en vacances o\u00f9\u00a0?')).toBe('Tu aimes aller en vacances où ?')
    expect(speechText('Attention\u202f!')).toBe('Attention !')
  })
})

describe('canSpeak and shouldAutoSpeak', () => {
  const on = { muted: false, autoSpeak: true }

  it('reads after every answer when the switch is on and the sound is on', () => {
    expect(canSpeak('je me lève', true, on)).toBe(true)
    expect(shouldAutoSpeak('je me lève', true, on)).toBe(true)
  })

  it('reads nothing while muted, not even with the button', () => {
    const muted = { muted: true, autoSpeak: true }
    expect(canSpeak('je me lève', true, muted)).toBe(false)
    expect(shouldAutoSpeak('je me lève', true, muted)).toBe(false)
  })

  it('keeps the button but does not read by itself with the switch off', () => {
    const off = { muted: false, autoSpeak: false }
    expect(canSpeak('je me lève', true, off)).toBe(true)
    expect(shouldAutoSpeak('je me lève', true, off)).toBe(false)
  })

  it('reads nothing without a French voice or without French text', () => {
    expect(canSpeak('je me lève', false, on)).toBe(false)
    expect(shouldAutoSpeak('je me lève', false, on)).toBe(false)
    expect(canSpeak('', true, on)).toBe(false)
    expect(shouldAutoSpeak('  ', true, on)).toBe(false)
  })
})

describe('canListen', () => {
  it('asks listen steps only with a French voice and the sound on', () => {
    expect(canListen(true, { muted: false })).toBe(true)
    expect(canListen(true, { muted: true })).toBe(false)
    expect(canListen(false, { muted: false })).toBe(false)
  })
})
