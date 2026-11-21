import shuffleUrl from '../assets/audio/classic-v1/shuffle.wav?url'
import dealUrl from '../assets/audio/classic-v1/deal.wav?url'
import flipUrl from '../assets/audio/classic-v1/flip.wav?url'
import pegUrl from '../assets/audio/classic-v1/peg.wav?url'
import turnUrl from '../assets/audio/classic-v1/turn.wav?url'
import reminderUrl from '../assets/audio/classic-v1/reminder.wav?url'
import winUrl from '../assets/audio/classic-v1/win.wav?url'
import messageUrl from '../assets/audio/classic-v1/message.wav?url'
import { createSoundPlayer } from './audioPlayer'

let haptics = true
let nativeActive = true
const visible = () => typeof document === 'undefined' || !document.hidden
const feedbackActive = () => nativeActive && visible()

const player = createSoundPlayer({
  urls: { shuffle: shuffleUrl, deal: dealUrl, flip: flipUrl, peg: pegUrl, turn: turnUrl, reminder: reminderUrl, win: winUrl, message: messageUrl },
  createContext: () => {
    if (typeof window === 'undefined') return null
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    return Ctor ? new Ctor() : null
  },
  fetchAudio: async (url) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Sound asset unavailable (${response.status})`)
    return response.arrayBuffer()
  },
  now: () => performance.now(),
  isVisible: feedbackActive,
})

export const sounds = {
  unlock: () => player.unlock(),
  shuffle: () => player.play('shuffle'),
  deal: () => player.play('deal'),
  flip: () => player.play('flip'),
  peg: () => player.play('peg'),
  turn: () => player.play('turn'),
  reminder: () => player.play('reminder'),
  win: () => player.play('win'),
  message: () => player.play('message'),
  // Existing callers use the same local pack, with quieter selection feedback.
  card: () => player.play('deal'),
  tick: () => player.play('flip', 0.45),
  chime: () => player.play('peg'),
}

export function configureFeedback(options: { sound: boolean; haptics: boolean }) {
  player.setEnabled(options.sound)
  haptics = options.haptics
}

/** Native lifecycle and document visibility both invalidate any pending playback. */
export function setAudioActive(active: boolean) {
  nativeActive = active
  player.setActive(feedbackActive())
  if (!feedbackActive() && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => setAudioActive(nativeActive))
}

export function buzz(ms: number) {
  if (haptics && feedbackActive() && typeof navigator !== 'undefined') navigator.vibrate?.(ms)
}

export function speak(text: string) {
  if (!feedbackActive() || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.rate = 0.96
  utterance.pitch = 0.95
  const voices = window.speechSynthesis.getVoices()
  utterance.voice = voices.find((v) => /en-GB/i.test(v.lang)) ?? voices.find((v) => v.lang.startsWith('en')) ?? null
  window.speechSynthesis.speak(utterance)
}
