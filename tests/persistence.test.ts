import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { buildSync } from 'esbuild'
import { nextAutoStep } from '../src/game/autoplay'
import { createGame, gameReducer } from '../src/game/engine'
import { loadWorld, saveWorld, WORLD_STORAGE_KEY, WORLD_STORAGE_VERSION, type SnapshotStorage } from '../src/online/persistence'
import type { World } from '../src/online/world'

type WorldApi = typeof import('../src/online/world')

class MemoryStorage implements SnapshotStorage {
  values = new Map<string, string>()
  writes = 0
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.writes++; this.values.set(key, value) }
}

// Bundle the real store, including its portraits, once. Each VM is a fresh WebView
// session sharing only disk storage; no private store setters or live timers leak across reloads.
const worldSource = buildSync({
  entryPoints: [fileURLToPath(new URL('../src/online/world.ts', import.meta.url))],
  bundle: true, platform: 'browser', format: 'cjs', write: false, logLevel: 'silent',
  loader: { '.webp': 'dataurl' }, define: { 'process.env.NODE_ENV': '"production"' },
}).outputFiles[0].text

function browser(storage = new MemoryStorage()) {
  let now = 1700000000000
  let timerId = 0
  let seed = 729
  const timers = new Map<number, { at: number; repeat: number; callback: () => void }>()
  const events = new Map<string, Set<() => void>>()
  const addEventListener = (name: string, callback: () => void) => {
    const listeners = events.get(name) ?? new Set()
    listeners.add(callback)
    events.set(name, listeners)
  }
  const removeEventListener = (name: string, callback: () => void) => events.get(name)?.delete(callback)
  const schedule = (callback: () => void, delay = 0, repeat = 0) => {
    const id = ++timerId
    timers.set(id, { at: now + delay, repeat, callback })
    return id
  }
  const setTimeout = (callback: () => void, delay = 0) => schedule(callback, delay)
  const setInterval = (callback: () => void, delay: number) => schedule(callback, delay, delay)
  const clearTimeout = (id: number) => timers.delete(id)
  const document = { visibilityState: 'visible', addEventListener, removeEventListener }
  const window = { setTimeout, clearTimeout, setInterval, clearInterval: clearTimeout, addEventListener, removeEventListener }
  const math = Object.create(Math) as Math
  math.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
  const module = { exports: {} }
  runInNewContext(worldSource, {
    module, exports: module.exports, window, document, localStorage: storage,
    setTimeout, clearTimeout, console, Math: math,
    Date: class extends Date { static now() { return now } },
  })
  return {
    api: module.exports as WorldApi,
    storage,
    advance(ms: number) {
      const end = now + ms
      for (let guard = 0; guard < 10000; guard++) {
        const next = [...timers.entries()].filter(([, timer]) => timer.at <= end)
          .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0]
        if (!next) { now = end; return }
        const [id, timer] = next
        now = timer.at
        if (timer.repeat) timer.at += timer.repeat
        else timers.delete(id)
        timer.callback()
      }
      throw new Error('Timer loop did not settle')
    },
    hide() {
      document.visibilityState = 'hidden'
      events.get('visibilitychange')?.forEach((listener) => listener())
    },
    pagehide() { events.get('pagehide')?.forEach((listener) => listener()) },
  }
}

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const noFallback = (): World => { throw new Error('A valid saved world should restore without reseeding') }
const stored = (storage: MemoryStorage) => JSON.parse(storage.getItem(WORLD_STORAGE_KEY)!)

test('practice records start empty and migrate the old sample baseline exactly once', () => {
  const session = browser()
  const fresh = plain(session.api.getWorld())
  assert.deepEqual(fresh.stats, { played: 0, won: 0, skunks: 0 })
  assert.deepEqual(fresh.history, [])
  session.api.joinTable('lakeside')
  const legacy = plain(session.api.getWorld()) as World & { practiceProgressVersion?: 1 }
  Reflect.deleteProperty(legacy, 'practiceProgressVersion')
  legacy.stats = { played: 30, won: 17, skunks: 4 }
  const actual = { id: 'played-match', opponent: 'eli', you: 121, them: 89, won: true, skunk: true, when: 'Just now' }
  legacy.history = [actual, { ...actual, id: 'r1' }, { ...actual, id: 'r4' }]
  saveWorld(legacy, session.storage)
  const migrated = loadWorld(noFallback, session.storage)
  assert.deepEqual(migrated.stats, { played: 3, won: 2, skunks: 1 })
  assert.deepEqual(migrated.history, [actual])
  assert.deepEqual(migrated.tables.lakeside.game, legacy.tables.lakeside.game)
  assert.equal(migrated.practiceProgressVersion, 1)
  saveWorld(migrated, session.storage)
  assert.deepEqual(loadWorld(noFallback, session.storage).stats, migrated.stats)
})

test('a WebView reload retains active cards, settings, friends, chat, history, and navigation', () => {
  const first = browser()
  first.api.joinTable('lakeside')
  first.api.updateSettings({ felt: 'blue', hints: false, sound: false, haptics: false })
  first.api.acceptFriend('priya')
  first.api.acceptFriend('priya') // A rapid second tap must not make the persisted friends invalid.
  first.api.sendChat('lakeside', 'Good luck!')
  const game = first.api.getWorld().tables.lakeside.game!
  first.api.act('lakeside', { type: 'discard', player: 'you', cardIds: game.hands.you.slice(0, 2).map((c) => c.id) })
  first.api.openTab('friends')
  first.api.openScreen({ kind: 'table', id: 'lakeside' })
  assert.equal(first.api.flushWorld(), true)
  const before = plain(first.api.getWorld())
  const envelope = stored(first.storage)
  assert.equal(envelope.version, WORLD_STORAGE_VERSION)
  assert.equal(typeof envelope.savedAt, 'number')
  const second = browser(first.storage)
  const after = plain(second.api.getWorld())
  assert.deepEqual(after.tables.lakeside.game, before.tables.lakeside.game)
  assert.deepEqual(after.tables.lakeside.practiceHands, before.tables.lakeside.practiceHands)
  assert.equal(after.tables.lakeside.practiceHands?.[0].kept.length, 4)
  assert.deepEqual(after.settings, before.settings)
  assert.deepEqual(after.friends, before.friends)
  assert.equal(after.friends.filter((id) => id === 'priya').length, 1)
  assert.deepEqual(after.tables.lakeside.chat, before.tables.lakeside.chat)
  assert.deepEqual(after.history, before.history)
  assert.deepEqual(after.stats, before.stats)
  assert.deepEqual(after.nav, before.nav)
  assert.deepEqual(after.notices, [])

  // No old timer is carried over. Starting the restored store derives the pending
  // bot discard and cut from the saved cards and advances without user intervention.
  second.api.startWorld()
  second.advance(4500)
  const resumed = second.api.getWorld().tables.lakeside.game!
  assert.equal(resumed.discarded.opp, true)
  assert.ok(resumed.starter)
  assert.equal(resumed.phase, 'pegging')
  assert.deepEqual(plain(resumed.hands.you), before.tables.lakeside.game!.hands.you)
})

test('completed practice saves only personal decisions and starts a clean review on rematch', () => {
  const session = browser()
  session.api.joinTable('lakeside')
  let table = session.api.getWorld().tables.lakeside
  const seat = table.seats.you === 'me' ? 'you' : 'opp'
  const ownTurns: Array<{ count: number; id: string | null }> = []
  for (let moves = 0; moves < 2000 && table.status === 'playing'; moves++) {
    const game = table.game!
    const step = nextAutoStep(game, { you: 'bot', opp: 'bot' }, true)
    assert.ok(step)
    const action = step.action
    if ((action.type === 'play' || action.type === 'go') && action.player === seat)
      ownTurns.push({ count: game.peg.count, id: action.type === 'play' ? action.cardId : null })
    session.api.act(table.id, action)
    table = session.api.getWorld().tables.lakeside
  }
  assert.equal(table.status, 'finished')
  assert.equal(session.api.flushWorld(), true)
  const restored = browser(session.storage)
  const record = plain(restored.api.getWorld().history[0])
  assert.equal(record.reason, 'completed')
  assert.ok(record.practiceHands && record.practiceHands.length > 1)
  assert.deepEqual(record.practiceHands.flatMap(hand => hand.turns.map(turn => ({
    count: turn.count, id: turn.card?.id ?? null,
  }))), ownTurns)
  for (const hand of record.practiceHands) {
    assert.equal(new Set([...hand.kept, ...hand.discarded].map(card => card.id)).size, 6)
    assert.ok(hand.turns.every(turn => !turn.card || hand.kept.some(card => card.id === turn.card!.id)))
  }
  restored.api.rematch('lakeside')
  assert.deepEqual(plain(restored.api.getWorld().tables.lakeside.practiceHands), [])
  assert.deepEqual(plain(restored.api.getWorld().history[0]), record)
})

test('older saves gain enabled hints without losing the active game or other preferences', () => {
  const first = browser()
  assert.equal(first.api.getWorld().settings.hints, true)
  first.api.joinTable('lakeside')
  first.api.updateSettings({ felt: 'blue', sound: false })
  first.api.flushWorld()
  const envelope = stored(first.storage)
  delete envelope.world.settings.hints
  first.storage.setItem(WORLD_STORAGE_KEY, JSON.stringify(envelope))
  const restored = loadWorld(noFallback, first.storage)
  assert.equal(restored.settings.hints, true)
  assert.equal(restored.settings.sound, false)
  assert.equal(restored.settings.felt, 'blue')
  assert.deepEqual(restored.tables.lakeside.game, envelope.world.tables.lakeside.game)
  assert.deepEqual(restored.nav, envelope.world.nav)
  assert.equal(saveWorld(restored, first.storage), true)
  assert.equal(stored(first.storage).world.settings.hints, true)
})

test('snapshots restore throughout a complete game, including counting and game over', () => {
  const fixture = plain(browser().api.getWorld())
  const storage = new MemoryStorage()
  let game = createGame({ target: 61 })
  fixture.tables.lakeside = { ...fixture.tables.lakeside, seats: { you: 'me', opp: 'eli' }, status: 'playing', target: 61, game }
  const phases = new Set<string>()
  for (let guard = 0; guard < 2000; guard++) {
    fixture.tables.lakeside.game = game
    fixture.tables.lakeside.status = game.phase === 'game-over' ? 'finished' : 'playing'
    phases.add(game.phase)
    assert.equal(saveWorld(fixture, storage), true)
    const restored = loadWorld(noFallback, storage)
    assert.deepEqual(restored.tables.lakeside.game, game)
    if (game.phase === 'game-over') break
    const step = nextAutoStep(game, { you: 'bot', opp: 'bot' }, true)
    assert.ok(step)
    game = gameReducer(game, step.action)
  }
  assert.deepEqual([...phases].sort(), ['cut', 'discard', 'game-over', 'pegging', 'show'])
})

test('missing, corrupt, incompatible, or structurally invalid snapshots safely reseed', () => {
  const fixture = plain(browser().api.getWorld())
  const envelope = { version: WORLD_STORAGE_VERSION, savedAt: Date.now(), world: fixture }
  const invalid: Array<string | null> = [null, '{broken', 'null', '{}', JSON.stringify({ ...envelope, version: 999 })]
  const mutations: Array<(world: any) => void> = [
    (w) => { delete w.tables['porch-light'].game.peg },
    (w) => { w.tables['porch-light'].game.deck[1] = w.tables['porch-light'].game.deck[0] },
    (w) => { w.tables['porch-light'].game.hands.you[0].rank = 99 },
    (w) => { w.tables['porch-light'].game.peg.count = 90 },
    (w) => { w.settings.felt = 'ultraviolet' },
    (w) => { w.settings.hints = 'false' },
    (w) => { w.settings.hints = null },
    (w) => { w.friends.push('missing-person') },
    (w) => { w.tournaments['sit-and-go'].rounds = [[]]; w.tournaments['sit-and-go'].status = 'running' },
  ]
  for (const mutate of mutations) {
    const world = plain(fixture)
    mutate(world)
    invalid.push(JSON.stringify({ ...envelope, world }))
  }
  for (const raw of invalid) {
    const storage = new MemoryStorage()
    if (raw !== null) storage.setItem(WORLD_STORAGE_KEY, raw)
    let calls = 0
    const restored = loadWorld(() => { calls++; return fixture }, storage)
    assert.equal(restored, fixture)
    assert.equal(calls, 1)
  }
})

test('unavailable or full storage does not prevent gameplay or fresh startup', () => {
  const fixture = plain(browser().api.getWorld())
  const inaccessible: SnapshotStorage = {
    getItem() { throw new Error('Storage disabled') },
    setItem() { throw new Error('Quota exceeded') },
  }
  assert.equal(loadWorld(() => fixture, inaccessible), fixture)
  assert.equal(saveWorld(fixture, inaccessible), false)
  assert.equal(saveWorld(fixture, null), false)
})

test('a failed local save is observable, stays failed through edits, and a retry preserves progress', () => {
  class RecoverableStorage extends MemoryStorage {
    unavailable = true
    override setItem(key: string, value: string) {
      if (this.unavailable) throw new Error('Quota exceeded')
      super.setItem(key, value)
    }
  }
  const storage = new RecoverableStorage()
  const session = browser(storage)
  session.api.updateSettings({ sound: false })
  assert.equal(session.api.getLocalSaveStatus(), 'pending')
  session.advance(350)
  assert.equal(session.api.getLocalSaveStatus(), 'error')
  const notices = JSON.stringify(session.api.getWorld().notices)
  session.api.updateSettings({ felt: 'blue' })
  assert.equal(session.api.getLocalSaveStatus(), 'error')
  session.advance(350)
  assert.equal(JSON.stringify(session.api.getWorld().notices), notices)
  storage.unavailable = false
  assert.equal(session.api.flushWorld(), true)
  assert.equal(session.api.getLocalSaveStatus(), 'saved')
  const restored = browser(storage).api.getWorld()
  assert.equal(restored.settings.sound, false)
  assert.equal(restored.settings.felt, 'blue')
})

test('quick-match searches, table invitations, and friend requests resume after restart', () => {
  const first = browser()
  first.api.quickMatch()
  const searchId = first.api.getWorld().nav.stack[0].id
  first.api.playWith('margaret')
  const invitedId = first.api.getWorld().nav.stack[0].id
  first.api.requestFriend('hank')
  assert.equal(first.api.getWorld().tables[searchId].searching, true)
  first.api.flushWorld()

  const second = browser(first.storage)
  second.api.startWorld()
  second.advance(6500)
  const world = second.api.getWorld()
  assert.equal(world.tables[searchId].status, 'playing')
  assert.equal(world.tables[searchId].searching, false)
  assert.equal(world.tables[invitedId].status, 'playing')
  assert.equal(world.tables[invitedId].seats.opp, 'margaret')
  assert.deepEqual(plain(world.outgoing), [])
  assert.equal(world.friends.filter((id) => id === 'hank').length, 1)
})

test('the last practice view pauses bot timers and disk writes until play resumes', () => {
  const session = browser()
  const leaveFirst = session.api.startWorld()
  const leaveSecond = session.api.startWorld()
  session.api.quickMatch()
  const tableId = session.api.getWorld().nav.stack[0].id
  leaveFirst()
  leaveSecond()
  const paused = plain(session.api.getWorld())
  const writes = session.storage.writes
  session.advance(60000)
  session.pagehide()
  assert.deepEqual(plain(session.api.getWorld()), paused)
  assert.equal(session.storage.writes, writes)
  const leaveResumed = session.api.startWorld()
  session.advance(6500)
  assert.equal(session.api.getWorld().tables[tableId].status, 'playing')
  leaveResumed()
})

test('tournament invitation responses and explicit seat filling resume after restart', () => {
  const first = browser()
  const invited = first.api.hostTourney({ name: 'Friends cup', format: 'sit-and-go', target: 61, spectators: true, invite: ['margaret', 'walt', 'june'] })
  const filled = first.api.hostTourney({ name: 'Open cup', format: 'sit-and-go', target: 61, spectators: true, invite: [] })
  first.api.fillTourney(filled)
  first.api.flushWorld()
  const second = browser(first.storage)
  second.api.startWorld()
  second.advance(6500)
  for (const id of [invited, filled]) {
    const tournament = second.api.getWorld().tournaments[id]
    assert.equal(tournament.status, 'running')
    assert.equal(tournament.entrants.length, 4)
    assert.equal(tournament.rounds[0].length, 2)
    assert.equal(tournament.filling, false)
    assert.deepEqual(plain(tournament.invited), [])
  }
  second.api.flushWorld()
  assert.equal(loadWorld(noFallback, second.storage).tournaments[filled].status, 'running')
})

test('incoming invitations survive reload and can still be accepted', () => {
  const first = browser()
  first.api.startWorld()
  first.advance(38500)
  const invite = first.api.getWorld().invites.find((i) => i.from === 'margaret')
  assert.ok(invite)
  first.api.flushWorld()
  const second = browser(first.storage)
  assert.equal(second.api.getWorld().invites[0].id, invite.id)
  second.api.acceptInvite(invite.id)
  assert.equal(second.api.getWorld().tables[invite.tableId].status, 'playing')
  assert.deepEqual(plain(second.api.getWorld().invites), [])
})

test('rapid changes debounce, while visibility, pagehide, and native flush save immediately', () => {
  const session = browser()
  session.api.startWorld()
  const initialWrites = session.storage.writes
  session.api.updateSettings({ felt: 'red' })
  session.api.updateSettings({ sound: false })
  session.api.openTab('you')
  assert.equal(session.storage.writes, initialWrites)
  session.advance(299)
  assert.equal(session.storage.writes, initialWrites)
  session.advance(1)
  assert.equal(session.storage.writes, initialWrites + 1)
  assert.equal(stored(session.storage).world.settings.felt, 'red')

  session.api.updateSettings({ felt: 'blue' })
  session.hide()
  assert.equal(stored(session.storage).world.settings.felt, 'blue')
  session.api.openTab('friends')
  session.pagehide()
  assert.equal(stored(session.storage).world.nav.tab, 'friends')
  session.api.updateSettings({ sound: true })
  session.api.flushWorld()
  assert.equal(stored(session.storage).world.settings.sound, true)
  const flushed = session.storage.writes
  session.advance(300)
  assert.equal(session.storage.writes, flushed, 'flushing cancels the queued debounce')
})

test('reset persists fresh demo state before an immediate reload and retains preferences', () => {
  const first = browser()
  first.api.updateSettings({ felt: 'red', hints: false, haptics: false })
  first.api.quickMatch()
  const removedId = first.api.getWorld().nav.stack[0].id
  first.api.acceptFriend('priya')
  first.api.flushWorld()
  first.api.resetDemo()
  const second = browser(first.storage)
  const world = second.api.getWorld()
  assert.equal(world.tables[removedId], undefined)
  assert.equal(world.friends.includes('priya'), false)
  assert.equal(world.incoming.includes('priya'), true)
  assert.equal(world.settings.felt, 'red')
  assert.equal(world.settings.haptics, false)
  assert.equal(world.settings.hints, false)
  assert.deepEqual(plain(world.nav), { tab: 'lodge', stack: [] })
  first.advance(8000)
  assert.equal(first.api.getWorld().tables[removedId], undefined, 'old pending search was canceled')
})

test('stale navigation and invitations are pruned without discarding a valid saved game', () => {
  const fixture = plain(browser().api.getWorld())
  fixture.nav = { tab: 'tables', stack: [{ kind: 'table', id: 'removed-table' }, { kind: 'table', id: 'porch-light' }] }
  fixture.invites = [{ id: 'stale', from: 'hazel', tableId: 'porch-light' }]
  fixture.tables['porch-light'].searching = true
  fixture.tables['porch-light'].invited = ['margaret']
  const storage = new MemoryStorage()
  saveWorld(fixture, storage)
  const restored = loadWorld(noFallback, storage)
  assert.deepEqual(restored.nav.stack, [{ kind: 'table', id: 'porch-light' }])
  assert.deepEqual(restored.invites, [])
  assert.equal(restored.tables['porch-light'].searching, false)
  assert.deepEqual(restored.tables['porch-light'].invited, [])
  assert.deepEqual(restored.tables['porch-light'].game, fixture.tables['porch-light'].game)
})
