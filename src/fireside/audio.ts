// Small synthesized sound kit: no audio files needed.
let context: AudioContext | null = null
let output: GainNode | null = null
let noise: AudioBuffer | null = null
let enabled = true
let haptics = true

function audio() {
  if (typeof window === 'undefined') return null
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    context = new Ctor()
    output = context.createGain()
    output.gain.value = 0.5
    output.connect(context.destination)
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (context.state === 'suspended') void context.resume()
  return context
}

type Burst = { delay?: number; duration: number; gain: number; type: BiquadFilterType; frequency: number; q?: number }

function burst(ctx: AudioContext, { delay = 0, duration, gain, type, frequency, q = 1 }: Burst) {
  if (!output || !noise) return
  const t = ctx.currentTime + delay
  const source = ctx.createBufferSource()
  source.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.frequency.value = frequency
  filter.Q.value = q
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(gain, t)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  source.connect(filter).connect(amp).connect(output)
  source.start(t, Math.random() * 1.5)
  source.stop(t + duration + 0.05)
}

function tone(ctx: AudioContext, frequency: number, duration: number, gain: number, endFrequency?: number, delay = 0) {
  if (!output) return
  const t = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  osc.type = endFrequency ? 'triangle' : 'sine'
  osc.frequency.setValueAtTime(frequency, t)
  if (endFrequency) osc.frequency.exponentialRampToValueAtTime(endFrequency, t + duration)
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0.0001, t)
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.008)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  osc.connect(amp).connect(output)
  osc.start(t)
  osc.stop(t + duration + 0.05)
}

function play(fn: (ctx: AudioContext) => void) {
  if (!enabled) return
  const ctx = audio()
  if (ctx) fn(ctx)
}

export const sounds = {
  unlock: () => {
    if (enabled) audio()
  },
  card: () =>
    play((ctx) => {
      burst(ctx, { duration: 0.06, gain: 0.3, type: 'highpass', frequency: 2200, q: 0.8 })
      burst(ctx, { delay: 0.01, duration: 0.09, gain: 0.12, type: 'lowpass', frequency: 700 })
    }),
  peg: () =>
    play((ctx) => {
      burst(ctx, { duration: 0.035, gain: 0.45, type: 'bandpass', frequency: 3000, q: 4 })
      tone(ctx, 420, 0.09, 0.25, 170)
    }),
  chime: () =>
    play((ctx) => {
      tone(ctx, 659.25, 1.2, 0.12)
      tone(ctx, 987.77, 1.0, 0.06, undefined, 0.012)
      tone(ctx, 1318.5, 0.8, 0.035, undefined, 0.024)
    }),
  tick: () => play((ctx) => burst(ctx, { duration: 0.02, gain: 0.16, type: 'bandpass', frequency: 4200, q: 3 })),
}

export function configureFeedback(options: { sound: boolean; haptics: boolean }) {
  enabled = options.sound
  haptics = options.haptics
}

export function buzz(ms: number) {
  if (haptics && typeof navigator !== 'undefined') navigator.vibrate?.(ms)
}

export function speak(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.rate = 0.96
  utterance.pitch = 0.95
  const voices = window.speechSynthesis.getVoices()
  utterance.voice = voices.find((v) => /en-GB/i.test(v.lang)) ?? voices.find((v) => v.lang.startsWith('en')) ?? null
  window.speechSynthesis.speak(utterance)
}
