// Synthesises the cues of src/ui/audio/sounds.ts with the Web Audio API: no audio files. One AudioContext for the
// whole session, created at the first sound; every sound is played from a click or key handler, so that is a user
// gesture and autoplay policies let it start. Without Web Audio the app stays silent.
import type { AnswerCue, ApplausePlan } from './sounds.ts'

/** The Audio Session API (Safari), not yet in TypeScript's DOM types. */
interface AudioSessionNavigator {
  audioSession?: { type: string }
}

/** undefined: not created yet; null: this browser has no Web Audio. */
let context: AudioContext | null | undefined

function audio(): AudioContext | null {
  if (context === undefined) context = createContext()
  if (context !== null && context.state !== 'running') void context.resume()
  return context
}

function createContext(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null
  // Ambient sound mixes with other audio and follows the iPhone's silent switch.
  const session = (navigator as AudioSessionNavigator).audioSession
  if (session !== undefined) session.type = 'ambient'
  try {
    return new AudioContext()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotSupportedError') return null
    throw error
  }
}

/** A sine or triangle note from `start` with a quick attack and an exponential decay. */
function note(ctx: AudioContext, out: AudioNode, frequency: number, start: number, length: number, gain: number, type: OscillatorType = 'sine'): OscillatorNode {
  const osc = new OscillatorNode(ctx, { type, frequency })
  const env = new GainNode(ctx, { gain: 0 })
  env.gain.setValueAtTime(0, start)
  env.gain.linearRampToValueAtTime(gain, start + 0.01)
  env.gain.exponentialRampToValueAtTime(0.0001, start + length)
  osc.connect(env).connect(out)
  osc.start(start)
  osc.stop(start + length + 0.02)
  return osc
}

const C6 = 1046.5
const E6 = 1318.5
const G5 = 784
const C5 = 523.25

export function playAnswer(cue: AnswerCue): void {
  const ctx = audio()
  if (ctx === null) return
  const t = ctx.currentTime
  const out = ctx.destination
  switch (cue.kind) {
    case 'correct':
      note(ctx, out, C6, t, 0.12, 0.12)
      note(ctx, out, E6, t + 0.07, 0.35, 0.12)
      break
    case 'combo': {
      // A rising arpeggio (root, third, fifth, octave) that starts higher the longer the streak.
      const root = C5 * cue.pitch
      ;[1, 1.26, 1.5, 2].forEach((ratio, i) => note(ctx, out, root * ratio, t + i * 0.06, i === 3 ? 0.35 : 0.12, 0.1))
      break
    }
    case 'almost':
      note(ctx, out, G5, t, 0.3, 0.07, 'triangle')
      break
    case 'mistake': {
      // A low, soft "boop" that glides slightly down: neutral, never a buzzer.
      const osc = note(ctx, out, 330, t, 0.28, 0.09)
      osc.frequency.exponentialRampToValueAtTime(262, t + 0.2)
      break
    }
  }
}

let noise: AudioBuffer | undefined

/** One second of white noise, shared by every clap and cheer. */
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noise === undefined || noise.sampleRate !== ctx.sampleRate) {
    noise = new AudioBuffer({ length: ctx.sampleRate, sampleRate: ctx.sampleRate })
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return noise
}

/** Applause: every clap a short band-passed noise burst; a cheer a longer swell whose band rises and falls. */
export function playApplause(plan: ApplausePlan): void {
  const ctx = audio()
  if (ctx === null) return
  const buffer = noiseBuffer(ctx)
  const t = ctx.currentTime + 0.05
  const master = new GainNode(ctx, { gain: plan.gain })
  master.connect(ctx.destination)
  for (const clap of plan.claps) {
    const source = new AudioBufferSourceNode(ctx, { buffer })
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: clap.frequency, Q: 1.2 })
    const env = new GainNode(ctx, { gain: 0 })
    const start = t + clap.at
    env.gain.setValueAtTime(clap.level, start)
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.05)
    source.connect(band).connect(env).connect(master)
    source.start(start, Math.random() * 0.9, 0.06)
  }
  for (let i = 0; i < plan.cheers; i++) {
    const start = t + plan.duration * (0.1 + (0.6 * i) / plan.cheers)
    const length = Math.min(1.2, plan.duration * 0.6)
    const source = new AudioBufferSourceNode(ctx, { buffer, loop: true })
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 500, Q: 4 })
    band.frequency.setValueAtTime(500, start)
    band.frequency.exponentialRampToValueAtTime(1400, start + length * 0.4)
    band.frequency.exponentialRampToValueAtTime(700, start + length)
    const env = new GainNode(ctx, { gain: 0 })
    env.gain.setValueAtTime(0, start)
    env.gain.linearRampToValueAtTime(1, start + length * 0.3)
    env.gain.linearRampToValueAtTime(0, start + length)
    source.connect(band).connect(env).connect(master)
    source.start(start)
    source.stop(start + length)
  }
}
