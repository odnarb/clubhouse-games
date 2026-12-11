import assert from 'node:assert/strict'
import test from 'node:test'
import { createSoundPlayer, type SoundCue } from '../src/fireside/audioPlayer.ts'

const cues: SoundCue[] = ['shuffle', 'deal', 'flip', 'peg', 'turn', 'reminder', 'win', 'message']
const flush = () => new Promise<void>((resolve) => setImmediate(resolve))
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

function harness() {
  let time = 0
  let visible = true
  let contexts = 0
  let resumeFails = false
  const fetched: string[] = []
  const fetchFailures = new Set<SoundCue>()
  const decodeFailures = new Set<SoundCue>()
  const pending = new Map<SoundCue, ReturnType<typeof deferred<AudioBuffer>>>()
  const sources: { buffer: AudioBuffer | null; started: boolean; stopped: boolean; gain?: number; finish: () => void }[] = []
  const context = {
    state: 'suspended',
    destination: {},
    resume() {
      if (resumeFails) return Promise.reject(new Error('Gesture required'))
      this.state = 'running'
      return Promise.resolve()
    },
    createGain() {
      return { gain: { value: 1 }, connect: () => {}, disconnect: () => {} }
    },
    decodeAudioData(bytes: ArrayBuffer) {
      const cue = cues[new Uint8Array(bytes)[0]]
      if (decodeFailures.has(cue)) return Promise.reject(new Error('Invalid audio'))
      return pending.get(cue)?.promise ?? Promise.resolve({ cue } as unknown as AudioBuffer)
    },
    createBufferSource() {
      const record = { buffer: null as AudioBuffer | null, started: false, stopped: false, finish: () => {} }
      const source = {
        buffer: null as AudioBuffer | null,
        onended: null as (() => void) | null,
        connect(gain: { gain: { value: number }; connect: () => void }) { return gain },
        disconnect() {},
        start() { record.started = true; record.buffer = this.buffer },
        stop() { record.stopped = true; this.onended?.() },
      }
      record.finish = () => source.onended?.()
      sources.push(record)
      return source
    },
  }
  const player = createSoundPlayer({
    urls: Object.fromEntries(cues.map(cue => [cue, cue])) as Record<SoundCue, string>,
    createContext: () => { contexts++; return context as unknown as AudioContext },
    fetchAudio: async url => {
      fetched.push(url)
      if (fetchFailures.has(url as SoundCue)) throw new Error('Missing asset')
      return Uint8Array.of(cues.indexOf(url as SoundCue)).buffer
    },
    now: () => time,
    isVisible: () => visible,
  })
  return {
    player, context, sources, fetched, pending, fetchFailures, decodeFailures,
    contexts: () => contexts,
    at(value: number) { time = value },
    visible(value: boolean) { visible = value },
    failResume(value: boolean) { resumeFails = value },
    started: () => sources.filter(source => source.started),
    active: () => sources.filter(source => source.started && !source.stopped),
  }
}

test('no autoplay before a gesture; one gesture preloads the eight bundled assets once', async () => {
  const h = harness()
  h.player.play('win')
  assert.equal(h.contexts(), 0)
  h.player.unlock()
  h.player.unlock()
  await flush()
  assert.equal(h.contexts(), 1)
  assert.equal(h.fetched.length, 8)
  h.player.play('deal')
  await flush()
  assert.equal(h.started().length, 1)
  assert.equal((h.started()[0].buffer as unknown as { cue: string }).cue, 'deal')
})

test('muting invalidates a decoding cue even if sound is reenabled before decode completes', async () => {
  const h = harness()
  const decode = deferred<AudioBuffer>()
  h.pending.set('deal', decode)
  h.player.unlock()
  h.player.play('deal')
  h.player.setEnabled(false)
  h.player.setEnabled(true)
  decode.resolve({ cue: 'deal' } as unknown as AudioBuffer)
  await flush()
  assert.equal(h.started().length, 0)
  h.at(100)
  h.player.play('deal')
  await flush()
  assert.equal(h.started().length, 1)
  h.player.setEnabled(false)
  assert.equal(h.active().length, 0)
})

test('a slow asset does not play stale feedback when it eventually decodes', async () => {
  const h = harness()
  const decode = deferred<AudioBuffer>()
  h.pending.set('turn', decode)
  h.player.unlock()
  h.player.play('turn')
  h.at(251)
  decode.resolve({ cue: 'turn' } as unknown as AudioBuffer)
  await flush()
  assert.equal(h.started().length, 0)
  h.at(1000)
  h.player.play('turn')
  await flush()
  assert.equal(h.started().length, 1)
})

test('backgrounding stops active sounds, invalidates pending work and never replays it on resume', async () => {
  const h = harness()
  const decode = deferred<AudioBuffer>()
  h.pending.set('win', decode)
  h.player.unlock()
  await flush()
  h.player.play('deal')
  await flush()
  h.player.play('win')
  h.player.setActive(false)
  assert.equal(h.active().length, 0)
  h.player.setActive(true)
  decode.resolve({ cue: 'win' } as unknown as AudioBuffer)
  await flush()
  assert.equal(h.started().length, 1)
  h.visible(false)
  h.player.play('message')
  await flush()
  assert.equal(h.started().length, 1)
  h.visible(true)
  h.at(100)
  h.player.play('message')
  await flush()
  assert.equal(h.started().length, 2)
})

test('repeated requests do not stack while decoding and simultaneous voices are bounded', async () => {
  const h = harness()
  const decode = deferred<AudioBuffer>()
  h.pending.set('deal', decode)
  h.player.unlock()
  h.player.play('deal')
  h.at(20)
  h.player.play('deal')
  h.at(90)
  h.player.play('deal')
  decode.resolve({ cue: 'deal' } as unknown as AudioBuffer)
  await flush()
  assert.equal(h.started().length, 1)
  for (const cue of ['flip', 'peg', 'turn', 'win'] as SoundCue[]) h.player.play(cue)
  await flush()
  assert.equal(h.started().length, 5)
  assert.equal(h.active().length, 3)
  assert.equal(h.sources[0].stopped, true)
})

test('failed fetch/decode stays silent without rejecting gameplay or refetching every event', async () => {
  const h = harness()
  h.fetchFailures.add('flip')
  h.decodeFailures.add('peg')
  h.player.unlock()
  await flush()
  h.player.play('flip')
  h.player.play('peg')
  h.player.play('message')
  await flush()
  assert.equal(h.started().length, 1)
  h.at(1000)
  h.player.unlock()
  h.player.play('flip')
  h.player.play('peg')
  await flush()
  assert.equal(h.fetched.length, 8)
  assert.equal(h.started().length, 1)
})

test('table sounds and attention cues can be heard or muted independently', async () => {
  const h = harness()
  h.player.unlock()
  await flush()
  h.player.setVolumes(0, 0.5)
  h.player.play('shuffle')
  h.player.play('reminder')
  await flush()
  assert.equal(h.started().length, 1)
  assert.deepEqual(h.started()[0].buffer, { cue: 'reminder' })
  h.player.setVolumes(0.25, 0)
  h.player.play('flip')
  h.player.play('message')
  await flush()
  assert.equal(h.started().length, 2)
  assert.deepEqual(h.started()[1].buffer, { cue: 'flip' })
})

test('rejected context resume is safe and a later gesture can recover', async () => {
  const h = harness()
  h.failResume(true)
  h.player.unlock()
  h.player.play('deal')
  await flush()
  assert.equal(h.started().length, 0)
  h.failResume(false)
  h.at(100)
  h.player.unlock()
  h.player.play('deal')
  await flush()
  assert.equal(h.started().length, 1)
})
