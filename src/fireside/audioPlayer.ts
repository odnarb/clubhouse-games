export type SoundCue = 'shuffle' | 'deal' | 'flip' | 'peg' | 'turn' | 'reminder' | 'win' | 'message'

type PlayerOptions = {
  urls: Record<SoundCue, string>
  createContext: () => AudioContext | null
  fetchAudio: (url: string) => Promise<ArrayBuffer>
  now: () => number
  isVisible: () => boolean
}

const cooldownMs: Record<SoundCue, number> = {
  shuffle: 700, deal: 65, flip: 90, peg: 90, turn: 900, reminder: 5000, win: 1500, message: 450,
}
const maxLateStartMs = 250
const maxVoices = 3

/** One decoded, local sound bank. There is deliberately no queued playback. */
export function createSoundPlayer(options: PlayerOptions) {
  let context: AudioContext | null = null
  let output: GainNode | null = null
  let enabled = true
  let active = true
  let generation = 0
  let resumePending: Promise<void> | null = null
  const buffers = new Map<SoundCue, Promise<AudioBuffer | null>>()
  const lastRequest = new Map<SoundCue, number>()
  const voices = new Set<{ source: AudioBufferSourceNode; gain: GainNode }>()
  const allowed = () => enabled && active && options.isVisible()

  function stopAll() {
    generation++
    lastRequest.clear()
    for (const voice of voices) {
      try { voice.source.stop() } catch { /* Already ended. */ }
      voice.source.disconnect()
      voice.gain.disconnect()
    }
    voices.clear()
  }

  function load(cue: SoundCue): Promise<AudioBuffer | null> {
    const existing = buffers.get(cue)
    if (existing) return existing
    const audio = context
    if (!audio) return Promise.resolve(null)
    // A broken asset remains silent and cannot reject a gameplay event or retry on every frame.
    const result = Promise.resolve().then(() => options.fetchAudio(options.urls[cue]))
      .then((bytes) => audio.decodeAudioData(bytes))
      .catch(() => null)
    buffers.set(cue, result)
    return result
  }

  function resume() {
    if (!context || context.state === 'running' || resumePending) return
    try {
      resumePending = context.resume().catch(() => {}).finally(() => { resumePending = null })
    } catch { resumePending = null }
  }

  function unlock() {
    if (!allowed()) return
    if (!context) {
      try {
        context = options.createContext()
        if (!context) return
        output = context.createGain()
        output.gain.value = 0.75
        output.connect(context.destination)
      } catch {
        context = null
        output = null
        return
      }
    }
    // Called synchronously from a pointer/key gesture, before autoplay activation is lost.
    resume()
    for (const cue of Object.keys(options.urls) as SoundCue[]) void load(cue)
  }

  function play(cue: SoundCue, gain = 1) {
    if (!allowed() || !context || !output) return
    const requestedAt = options.now()
    const previous = lastRequest.get(cue)
    if (previous !== undefined && requestedAt - previous < cooldownMs[cue]) return
    lastRequest.set(cue, requestedAt)
    const requestGeneration = generation
    const audio = context
    const target = output
    const pendingResume = resumePending
    void Promise.all([load(cue), pendingResume]).then(([buffer]) => {
      if (!buffer || !allowed() || requestGeneration !== generation || audio.state !== 'running'
        || options.now() - requestedAt > maxLateStartMs) return
      // A rapid first interaction can request several plays while decoding: only its latest request is relevant.
      if (lastRequest.get(cue) !== requestedAt) return
      if (voices.size >= maxVoices) {
        const oldest = voices.values().next().value
        if (oldest) {
          try { oldest.source.stop() } catch { /* Already ended. */ }
          oldest.source.disconnect()
          oldest.gain.disconnect()
          voices.delete(oldest)
        }
      }
      const source = audio.createBufferSource()
      const level = audio.createGain()
      level.gain.value = Math.max(0, Math.min(1, gain))
      source.buffer = buffer
      source.connect(level).connect(target)
      const voice = { source, gain: level }
      voices.add(voice)
      source.onended = () => {
        source.disconnect()
        level.disconnect()
        voices.delete(voice)
      }
      try { source.start() } catch {
        source.disconnect()
        level.disconnect()
        voices.delete(voice)
      }
    }).catch(() => { /* Sound failure must never interrupt play. */ })
  }

  return {
    unlock,
    play,
    setEnabled(value: boolean) {
      if (enabled === value) return
      enabled = value
      if (!value) stopAll()
    },
    setActive(value: boolean) {
      if (active === value) return
      active = value
      if (!value) stopAll()
    },
    stop: stopAll,
  }
}
