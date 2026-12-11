export type SoundCue = 'shuffle' | 'deal' | 'flip' | 'peg' | 'turn' | 'reminder' | 'win' | 'message' | 'fold' | 'knock' | 'chips' | 'menu'

type PlayerOptions<Cue extends SoundCue> = {
  urls: Record<Cue, string>
  createContext: () => AudioContext | null
  fetchAudio: (url: string) => Promise<ArrayBuffer>
  now: () => number
  isVisible: () => boolean
}

const cooldownMs: Record<SoundCue, number> = {
  shuffle: 700, deal: 65, flip: 90, peg: 90, turn: 900, reminder: 5000, win: 1500, message: 450,
  fold: 80, knock: 120, chips: 90, menu: 65,
}
const maxLateStartMs = 250
const maxVoices = 3

export function createBrowserSoundPlayer<Cue extends SoundCue>(urls: Record<Cue, string>, isVisible: () => boolean) {
  return createSoundPlayer({
    urls,
    createContext: () => {
      if (typeof window === 'undefined') return null
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      return Ctor ? new Ctor() : null
    },
    fetchAudio: async url => {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Sound asset unavailable (${response.status})`)
      return response.arrayBuffer()
    },
    now: () => performance.now(),
    isVisible,
  })
}

/** One decoded, local sound bank. There is deliberately no queued playback. */
export function createSoundPlayer<Cue extends SoundCue>(options: PlayerOptions<Cue>) {
  let context: AudioContext | null = null
  let output: GainNode | null = null
  let enabled = true
  let active = true
  let generation = 0
  let resumePending: Promise<void> | null = null
  const buffers = new Map<SoundCue, Promise<AudioBuffer | null>>()
  const lastRequest = new Map<SoundCue, number>()
  let tableVolume = 1, alertVolume = 1
  const volumeFor = (cue: SoundCue) => ['turn', 'reminder', 'message', 'win'].includes(cue) ? alertVolume : tableVolume
  const voices = new Set<{ source: AudioBufferSourceNode; gain: GainNode; cue: SoundCue; level: number }>()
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

  function load(cue: Cue): Promise<AudioBuffer | null> {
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
    for (const cue of Object.keys(options.urls) as Cue[]) void load(cue)
  }

  function play(cue: Cue, gain = 1) {
    if (!allowed() || !context || !output || !volumeFor(cue)) return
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
      const cueLevel = Math.max(0, Math.min(1, gain))
      level.gain.value = cueLevel * volumeFor(cue)
      source.buffer = buffer
      source.connect(level).connect(target)
      const voice = { source, gain: level, cue, level: cueLevel }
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
    setVolumes(table: number, alerts: number) {
      tableVolume = table
      alertVolume = alerts
      for (const voice of voices) voice.gain.gain.value = voice.level * volumeFor(voice.cue)
    },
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
