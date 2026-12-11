import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { buildSync } from 'esbuild'
import { nextAutoStep } from '../src/game/autoplay'
import { newDeck } from '../src/game/cards'
import { createGame, gameReducer, nextHandAction } from '../src/game/engine'
import { creditArchivedHands, GAME_XP, matchCareerReceipt } from '../shared/career'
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
    setTimeout, clearTimeout, console, Math: math, crypto: globalThis.crypto, performance,
    Date: class extends Date { static now() { return Math.floor(now) } },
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

test('practice mirrors the current profile across restart and reset, and clears its identity on sign-out', () => {
  const { api, storage } = browser()
  const initial = plain(api.getWorld())
  assert.equal(initial.people.me.name, 'You')
  const legacy = { ...initial, people: { ...initial.people, me: {
    ...initial.people.me, name: 'Alex Rivers', first: 'Alex', handle: '@alexr', place: 'Bayfield, WI', rating: 1484,
  } } }
  assert.ok(saveWorld(legacy, storage))
  const restored = browser(storage).api
  assert.equal(restored.getWorld().people.me.name, 'You')
  restored.syncPracticeMember({ displayName: '@redpeg', handle: 'redpeg' })
  let fresh = browser(storage).api
  assert.equal(fresh.getWorld().people.me.name, '@redpeg')
  fresh.resetDemo()
  assert.equal(fresh.getWorld().people.me.handle, '@redpeg')
  fresh.syncPracticeMember({ displayName: 'Robin Green', handle: 'bluepeg' })
  fresh = browser(storage).api
  assert.equal(fresh.getWorld().people.me.first, 'Robin')
  assert.equal(fresh.getWorld().people.me.handle, '@bluepeg')
  assert.deepEqual(plain(fresh.getWorld().people.margaret), initial.people.margaret)
  const settings = { name: '', target: 121 as const, visibility: 'friends' as const, spectators: true, invite: [] }
  const namedTable = fresh.createTable(settings)
  assert.equal(fresh.getWorld().tables[namedTable].name, "Robin's table")
  fresh.syncPracticeMember({ displayName: '@bluepeg', handle: 'bluepeg' })
  const handleTable = fresh.createTable(settings)
  assert.equal(fresh.getWorld().tables[handleTable].name, "bluepeg's table")
  assert.equal(fresh.getWorld().tables[namedTable].name, "Robin's table")
  fresh.syncPracticeMember(null)
  const guestTable = fresh.createTable(settings)
  assert.equal(fresh.getWorld().tables[guestTable].name, 'My table')
  assert.deepEqual(plain(browser(storage).api.getWorld().people.me), initial.people.me)
})

test('practice invitation replacement cancels the earlier response across a restart', () => {
  const first = browser()
  first.api.startWorld()
  const world = first.api.getWorld()
  const friend = world.friends.find(id => first.api.presenceOf(world, id) === 'online')!
  assert.ok(friend)
  const settings = { name: '', target: 121 as const, visibility: 'private' as const, spectators: true, invite: [friend] }
  const old = first.api.createTable(settings)
  const fresh = first.api.createTable(settings)
  assert.deepEqual(plain(first.api.getWorld().tables[old].invited), [])
  first.pagehide()
  const legacy = plain(first.api.getWorld())
  legacy.tables[old].invited = [friend]
  assert.ok(saveWorld(legacy, first.storage))
  const restored = browser(first.storage)
  restored.api.startWorld()
  restored.advance(5000)
  assert.equal(restored.api.getWorld().tables[old].status, 'waiting')
  assert.equal(restored.api.getWorld().tables[fresh].seats.opp, friend)
  first.advance(5000)
  assert.equal(first.api.getWorld().tables[old].status, 'waiting')
  assert.equal(first.api.getWorld().tables[fresh].seats.opp, friend)
})

test('Quick match resumes one search or game and clears it from Mine on completion', () => {
  const { api, advance } = browser()
  const mine = () => api.activePersonalTables(api.getWorld())
  api.quickMatch()
  const waiting = mine()[0]
  assert.equal(waiting.status, 'waiting')
  api.openTab('lodge')
  api.quickMatch()
  assert.deepEqual(plain(mine().map(t => t.id)), [waiting.id])
  advance(4000)
  const game = mine()[0]
  assert.equal(game.status, 'playing')
  api.openTab('tables')
  api.quickMatch()
  assert.equal(mine()[0].game, game.game)
  assert.equal(api.forfeitGame(game.id, game.gameNo), true)
  assert.equal(mine().length, 0)
  api.quickMatch()
  assert.notEqual(mine()[0].id, game.id)
  assert.equal(api.getWorld().history[0].reason, 'forfeit')
  assert.equal(api.getWorld().practiceXp, 0)
})

test('older duplicate quick games retire without results and never resurface after the retained game ends', () => {
  const first = browser()
  first.api.quickMatch()
  first.advance(4000)
  const world = plain(first.api.getWorld())
  const active = first.api.activePersonalTables(world)[0]
  delete world.tables[active.id]
  const ids = Array.from({ length: 17 }, (_, n) => 'old-quick-' + n)
  for (const id of ids) world.tables[id] = { ...active, id, quickMatch: undefined }
  const custom = { ...active, id: 'custom', quickMatch: false }
  world.tables[custom.id] = custom
  for (const viewed of [ids[3], null]) {
    const keep = viewed ?? ids[16]
    world.nav.stack = viewed ? [{ kind: 'table', id: ids[0] }, { kind: 'table', id: viewed }] : []
    const storage = new MemoryStorage()
    assert.ok(saveWorld(world, storage))
    const { api } = browser(storage)
    const restored = api.getWorld()
    assert.deepEqual(plain(restored.nav.stack.map(screen => screen.id)), viewed ? [viewed] : [])
    assert.deepEqual(plain(api.activePersonalTables(restored).map(t => t.id)), [keep, custom.id])
    assert.equal(api.activePersonalTables(restored).filter(api.needsMe).length, 2)
    assert.deepEqual(plain(restored.stats), world.stats)
    assert.deepEqual(plain(restored.history), world.history)
    for (const id of ids.filter(id => id !== keep)) {
      assert.equal(restored.tables[id].status, 'superseded')
      assert.deepEqual(plain(restored.tables[id].game), world.tables[id].game)
    }
    api.openTab('tables')
    api.openScreen({ kind: 'table', id: ids[0] })
    assert.equal(api.getWorld().nav.stack.length, 0)
    api.quickMatch()
    assert.equal(api.getWorld().nav.stack[0].id, keep)
    assert.ok(api.forfeitGame(keep, active.gameNo))
    api.flushWorld()
    const next = browser(storage).api
    assert.deepEqual(plain(next.activePersonalTables(next.getWorld()).map(t => t.id)), [custom.id])
    next.quickMatch()
    assert.ok(!ids.includes(next.getWorld().nav.stack[0].id))
    assert.equal(next.getWorld().history.length, 1)
  }
})

test('Watch opens a live two-bot table and protects a previously saved personal seat', () => {
  const first = browser()
  first.api.joinTable('lakeside')
  first.api.flushWorld()
  const session = browser(first.storage)
  const { api } = session
  assert.equal(api.watchTable('lakeside'), false)
  assert.equal(api.watchTable('back-room'), false)
  assert.equal(api.watchTable('quick-61'), false)
  const mine = plain(api.getWorld().tables.lakeside)
  api.watchBotGame()
  const watching = api.getWorld().nav.stack.at(-1)!
  const table = api.getWorld().tables[watching.id]
  assert.deepEqual(plain(api.getWorld().nav), { tab: 'tables', stack: [{ kind: 'table', id: 'porch-light' }] })
  assert.equal(api.mySeat(table), null)
  assert.deepEqual(plain(api.getWorld().tables.lakeside), mine)
  const auto = nextAutoStep(table.game!, { you: 'bot', opp: 'bot' }, true)!
  assert.equal(api.act(table.id, auto.action), false)
  assert.equal(api.forfeitGame(table.id, table.gameNo), false)
  assert.equal(api.watchTable(table.id), true)
  assert.equal(api.getWorld().tables[table.id].watchers, table.watchers)
  api.startWorld()
  session.advance(16000)
  assert(api.getWorld().tables[table.id].game!.nextEventId > table.game!.nextEventId)
  api.goBack()
  assert.deepEqual(plain(api.getWorld().nav), { tab: 'tables', stack: [] })
  assert.deepEqual(plain(api.getWorld().history), [])
})

test('bot exhibition fallback works from private-only live tables and automates tournament declarations and claims', () => {
  const first = browser()
  const fixture = plain(first.api.getWorld())
  Object.values(fixture.tables).forEach(t => { t.spectators = false })
  const oldGame = plain(fixture.tables['porch-light'])
  oldGame.id = 'finished-exhibition'
  oldGame.status = 'finished'
  oldGame.spectators = true
  oldGame.game!.phase = 'game-over'
  oldGame.game!.winner = 'you'
  fixture.tables[oldGame.id] = oldGame
  saveWorld(fixture, first.storage)
  const { api } = browser(first.storage)
  api.watchBotGame()
  const id = api.getWorld().nav.stack.at(-1)!.id
  const exhibit = api.getWorld().tables[id]
  assert.notEqual(id, oldGame.id, 'both former opponents are playing at another table')
  assert.equal(api.mySeat(exhibit), null)
  assert(exhibit.seats.you && exhibit.seats.opp && exhibit.seats.you !== exhibit.seats.opp)
  assert.equal(exhibit.status, 'playing')
  api.watchBotGame()
  assert.equal(api.getWorld().nav.stack.at(-1)!.id, id)

  const tournament = plain(api.getWorld())
  const table = tournament.tables[id]
  table.rules = { muggins: true, manualPegging: true }
  table.game = createGame({ names: table.game!.names, target: table.target, rules: table.rules, autoGo: table.autoGo })
  table.pace = 0.1
  saveWorld(tournament, first.storage)
  const resumed = browser(first.storage)
  resumed.api.startWorld()
  const phases = new Set<string>()
  const initialEvent = table.game.nextEventId
  for (let tick = 0; tick < 500 && resumed.api.getWorld().tables[id].game!.hand === 1; tick++) {
    const state = resumed.api.getWorld().tables[id].game!
    phases.add(state.pendingCount?.stage ?? state.phase)
    resumed.advance(250)
  }
  const observed = resumed.api.getWorld()
  assert.deepEqual([...phases].sort(), ['cut', 'declare', 'discard', 'muggins', 'pegging', 'show'])
  assert.equal(observed.tables[id].game!.hand, 2)
  assert(observed.tables[id].game!.nextEventId > initialEvent)
  assert.deepEqual(plain(observed.stats), { played: 0, won: 0, skunks: 0 })
  assert.deepEqual(plain(observed.history), [])
})

test('waiting practice settings take effect on the first hand and lock when a guest sits', () => {
  const session = browser()
  const id = session.api.createTable({ name: 'After dinner', target: 61, visibility: 'public', spectators: false, invite: [] })
  const rules = { muggins: true, manualPegging: true, manualCounting: false }
  assert.equal(session.api.changeWaitingRules(id, rules), true)
  session.api.flushWorld()
  const loaded = browser(session.storage)
  assert.deepEqual(plain(loaded.api.getWorld().tables[id].rules), rules)
  loaded.api.findOpponent(id)
  loaded.advance(4000)
  const game = loaded.api.getWorld().tables[id].game!
  assert.deepEqual(plain(game.rules), rules)
  assert.equal(game.autoGo, true)
  assert.equal(loaded.api.changeWaitingRules(id), false)
})

test('reopening a legacy practice hand waiting for my Go finishes and archives it exactly once', () => {
  const first = browser()
  first.api.joinTable('lakeside')
  const world = plain(first.api.getWorld())
  const table = world.tables.lakeside
  const deck = newDeck()
  const highCardsFirst = [...deck.filter(c => c.rank >= 10), ...deck.filter(c => c.rank < 10)]
  let game = gameReducer(table.game!, {
    type: 'new-game', names: table.game!.names, target: table.target, deck: highCardsFirst,
    cut: { you: deck.find(c => c.rank === 13)!, opp: deck.find(c => c.rank === 1)! },
  })
  for (const player of ['you', 'opp'] as const)
    game = gameReducer(game, { type: 'discard', player, cardIds: game.hands[player].slice(4).map(c => c.id) })
  game = gameReducer(game, { type: 'cut', index: game.deck.findIndex(c => c.rank === 2) })
  const plays = (['opp', 'you', 'opp'] as const).map(by => ({ by, card: game.peg.remaining[by].shift()! }))
  game.peg = { ...game.peg, sequence: plays, lastBy: 'opp', turn: 'you', count: 30 }
  game.pegs.opp.a = table.target - 1
  table.game = game
  game.autoGo = false
  delete table.autoGo
  world.tournaments['fireside-friday'].autoGo = false
  saveWorld(world, first.storage)

  const resumed = browser(first.storage)
  resumed.api.startWorld()
  const resolved = resumed.api.getWorld()
  assert.equal(resolved.tables.lakeside.status, 'finished')
  assert.equal(resolved.tables.lakeside.game!.winner, 'opp')
  assert.equal(resolved.tables.lakeside.game!.events.filter(e => e.kind === 'say-go').length, 1)
  assert.equal(resolved.tables.lakeside.autoGo, true)
  assert.equal(resolved.tables.lakeside.game!.autoGo, true)
  assert.equal(resolved.tournaments['fireside-friday'].autoGo, true)
  assert.equal(resolved.history.length, 1)
  const again = browser(resumed.storage)
  again.api.startWorld()
  assert.deepEqual(plain(again.api.getWorld().history), plain(resolved.history))
})

test('custom tournament rules, pending declarations and muggins survive a WebView restart', () => {
  const session = browser()
  const rules = { muggins: true, manualPegging: true }
  const id = session.api.createTable({ name: 'Count at the cabin', target: 61, visibility: 'friends', spectators: false, invite: [], rules })
  session.api.findOpponent(id)
  session.advance(4000)
  const game = () => session.api.getWorld().tables[id].game!
  for (let i = 0; i < 8 && !game().pendingCount; i++) {
    const next = nextAutoStep(game(), { you: 'bot', opp: 'bot' }, true)
    assert.ok(next)
    assert.ok(session.api.act(id, next.action))
  }
  const first = game().pendingCount!
  assert.ok(first)
  session.api.flushWorld()
  const reopened = browser(session.storage)
  assert.deepEqual(plain(reopened.api.getWorld().tables[id].rules), rules)
  assert.deepEqual(plain(reopened.api.getWorld().tables[id].game!.pendingCount), plain(first))
  assert.equal(reopened.api.needsMe(reopened.api.getWorld().tables[id]), first.owner === 'you')
  assert.ok(reopened.api.act(id, { type: 'declare-count', player: first.owner, points: 0 }))
  reopened.api.flushWorld()
  const resumed = browser(session.storage)
  assert.equal(resumed.api.getWorld().tables[id].game!.pendingCount?.stage, 'muggins')
  const reviewer = first.owner === 'you' ? 'opp' : 'you'
  assert.equal(resumed.api.needsMe(resumed.api.getWorld().tables[id]), reviewer === 'you')
  assert.ok(resumed.api.act(id, { type: 'claim-muggins', player: reviewer, points: 0 }))
  resumed.api.flushWorld()
  const receipt = loadWorld(noFallback, resumed.storage).tables[id].game!.lastCount
  assert.deepEqual(receipt, { owner: first.owner, source: first.source, declared: 0, credited: 0, claim: 0, claimCredit: 0 })
  resumed.api.forfeitGame(id, resumed.api.getWorld().tables[id].gameNo)
  resumed.api.rematch(id)
  assert.deepEqual(plain(resumed.api.getWorld().tables[id].game!.rules), rules)
  assert.equal(resumed.api.getWorld().tables[id].gameNo, 2)
})

test('browsing away preserves the seat and stale confirmations cannot forfeit another game', () => {
  const { api, advance, storage } = browser()
  const options: Parameters<typeof api.createTable>[0] = { name: 'Evening table', target: 61, visibility: 'friends', spectators: true, invite: [] }
  const id = api.createTable(options)
  api.openScreen({ kind: 'table', id })
  api.goBack()
  assert.equal(api.getWorld().tables[id].status, 'waiting')
  api.findOpponent(id)
  advance(4000)
  const gameNo = api.getWorld().tables[id].gameNo
  assert.equal(api.closeWaitingTable(id), false)
  api.openScreen({ kind: 'table', id })
  api.openTab('tables')
  assert.equal(api.getWorld().tables[id].status, 'playing')
  assert.equal(api.getWorld().history.length, 0)
  assert.ok(api.forfeitGame(id, gameNo))
  const forfeited = api.getWorld().history[0]
  assert.equal(forfeited.reason, 'forfeit')
  assert.equal(api.getWorld().tables[id].endReason, 'forfeit')
  api.flushWorld()
  const previous = stored(storage)
  delete previous.world.tables[id].endReason
  storage.setItem(WORLD_STORAGE_KEY, JSON.stringify(previous))
  assert.equal(loadWorld(noFallback, storage).tables[id].endReason, 'forfeit')
  assert.deepEqual(plain(forfeited.scorecard![0].cards), {
    starter: null, shown: [], plays: [], dealt: plain(api.getWorld().tables[id].game!.hands.you), discarded: [],
  })
  api.rematch(id)
  assert.equal(api.forfeitGame(id, gameNo), false)
  assert.equal(api.getWorld().tables[id].status, 'playing')
  assert.equal(api.getWorld().tables[id].endReason, null)
  assert.equal(api.getWorld().history.length, 1)
  const waiting = api.createTable(options)
  api.findOpponent(waiting)
  assert.ok(api.closeWaitingTable(waiting))
  advance(4000)
  assert.equal(api.getWorld().tables[waiting], undefined)
})

test('practice records start empty and migrate the old sample baseline exactly once', () => {
  const session = browser()
  const fresh = plain(session.api.getWorld())
  assert.deepEqual(fresh.stats, { played: 0, won: 0, skunks: 0 })
  assert.deepEqual(fresh.history, [])
  session.api.joinTable('lakeside')
  const legacy = plain(session.api.getWorld()) as World & { practiceProgressVersion?: 1 }
  Reflect.deleteProperty(legacy, 'practiceProgressVersion')
  delete legacy.practiceXp
  legacy.stats = { played: 30, won: 17, skunks: 4 }
  const actual = { id: 'played-match', opponent: 'eli', you: 121, them: 89, won: true, skunk: true, when: 'Just now' }
  legacy.history = [actual, { ...actual, id: 'r1' }, { ...actual, id: 'r4' }]
  saveWorld(legacy, session.storage)
  const migrated = loadWorld(noFallback, session.storage)
  assert.deepEqual(migrated.stats, { played: 3, won: 2, skunks: 1 })
  assert.deepEqual(migrated.history, [actual])
  assert.equal(migrated.practiceXp, 25)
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

test('an older practice show finishes its counts on resume and keeps the next deal for the player', () => {
  const first = browser()
  first.api.joinTable('lakeside')
  const saved = plain(first.api.getWorld())
  const table = saved.tables.lakeside
  let game = table.game!
  while (game.phase !== 'show')
    game = gameReducer(game, nextAutoStep(game, { you: 'bot', opp: 'bot' }, true)!.action)
  assert.equal(game.show?.index, 0)
  table.game = game
  saveWorld(saved, first.storage)
  const restored = browser(first.storage)
  const stop = restored.api.startWorld()
  const review = restored.api.getWorld().tables.lakeside.game!
  assert.equal(review.show?.index, 2)
  assert.equal(review.scorecard?.[0]?.cards?.shown.length, 3)
  restored.advance(12000)
  assert.equal(restored.api.getWorld().tables.lakeside.game?.hand, review.hand)
  const progress = restored.api.getWorld().practiceXp
  stop()
  const reopened = browser(first.storage)
  reopened.api.startWorld()
  assert.equal(reopened.api.getWorld().practiceXp, progress)
  assert.deepEqual(plain(reopened.api.getWorld().tables.lakeside.game), plain(review))
  assert.ok(reopened.api.act('lakeside', nextHandAction(review)))
  assert.equal(reopened.api.getWorld().tables.lakeside.game?.hand, review.hand + 1)
})

test('completed practice keeps personal decisions and public card history through reload and rematch', () => {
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
  assert.equal(table.endReason, 'completed')
  const earned = creditArchivedHands({ careerXp: GAME_XP, bestHand: null }, session.api.getWorld().history[0])
  assert.equal(session.api.getWorld().practiceXp, earned.careerXp)
  const receipt = matchCareerReceipt(table.game, seat, table.endReason)
  assert.equal(receipt?.totalXp, earned.careerXp)
  assert.deepEqual(plain(receipt?.bestHand), plain(earned.bestHand))
  assert.deepEqual(plain(session.api.getWorld().practiceBestHand), plain(earned.bestHand))
  assert.equal(session.api.flushWorld(), true)
  const previous = stored(session.storage)
  delete previous.world.tables.lakeside.endReason
  // A pre-hand-awards snapshot already received its completion XP.
  delete previous.world.practiceBestHand
  previous.world.practiceXp = GAME_XP
  session.storage.setItem(WORLD_STORAGE_KEY, JSON.stringify(previous))
  const restored = browser(session.storage)
  assert.equal(restored.api.getWorld().tables.lakeside.endReason, 'completed')
  assert.equal(restored.api.getWorld().practiceXp, earned.careerXp)
  assert.deepEqual(plain(restored.api.getWorld().practiceBestHand), plain(earned.bestHand))
  restored.api.flushWorld()
  assert.equal(loadWorld(noFallback, session.storage).practiceXp, earned.careerXp)
  const record = plain(restored.api.getWorld().history[0])
  assert.equal(record.reason, 'completed')
  assert.ok(record.practiceHands && record.practiceHands.length > 1)
  assert.deepEqual(record.practiceHands.flatMap(hand => hand.turns.map(turn => ({
    count: turn.count, id: turn.card?.id ?? null,
  }))), ownTurns)
  for (const hand of record.practiceHands) {
    assert.equal(new Set([...hand.kept, ...hand.discarded].map(card => card.id)).size, 6)
    assert.ok(hand.turns.every(turn => !turn.card || hand.kept.some(card => card.id === turn.card!.id)))
    const row = record.scorecard!.find(r => r.number === hand.number)!
    assert.equal('pockets' in row, false)
    assert.deepEqual(row.cards!.discarded, hand.discarded)
    assert.deepEqual(row.cards!.dealt!.filter(card => !hand.discarded.some(discard => card.id === discard.id)), hand.kept)
    assert.deepEqual(row.cards!.starter, hand.starter)
    // Automatic passes appear in the public record; only decisions made by the player reach coaching.
    assert.deepEqual(row.cards!.plays.filter(play => play.by === 'you' && (play.card || !table.autoGo)).map(play => play.card), hand.turns.map(turn => turn.card))
  }
  restored.api.rematch('lakeside')
  assert.deepEqual(plain(restored.api.getWorld().tables.lakeside.practiceHands), [])
  assert.deepEqual(plain(restored.api.getWorld().history[0]), record)

  // A pre-card-history archive retains its old choices and scores verbatim on upgrade.
  restored.api.flushWorld()
  const old = stored(session.storage)
  for (const row of old.world.history[0].scorecard) delete row.cards
  for (const row of old.world.tables.lakeside.game.scorecard) { delete row.cards; delete row.pockets }
  session.storage.setItem(WORLD_STORAGE_KEY, JSON.stringify(old))
  const legacy = loadWorld(noFallback, session.storage)
  assert.deepEqual(legacy.history[0], old.world.history[0])
  assert.deepEqual(legacy.tables.lakeside.game, old.world.tables.lakeside.game)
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
  let game = createGame({ target: 61, autoGo: fixture.tables.lakeside.autoGo })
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

test('one-step practice invitations reserve one private table and bring the partner to the newest invitation', () => {
  const { api, advance } = browser()
  api.startWorld()
  api.updateSettings({ allowWatch: false })
  api.playWith('margaret')
  const firstId = api.getWorld().nav.stack[0].id
  const first = api.getWorld().tables[firstId]
  assert.equal(first.visibility, 'private')
  assert.equal(first.spectators, false)
  assert.deepEqual(plain(first.invited), ['margaret'])
  api.playWith('margaret')
  assert.equal(api.getWorld().nav.stack[0].id, firstId)
  api.goBack()
  api.playWith('margaret')
  const freshId = api.getWorld().nav.stack[0].id
  assert.notEqual(freshId, firstId)
  assert.equal(api.getWorld().tables[firstId], undefined)
  advance(6500)
  assert.equal(api.getWorld().tables[freshId].seats.opp, 'margaret')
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
  const automatic = { muggins: true, manualPegging: true, manualCounting: false }
  const filled = first.api.hostTourney({ name: 'Open cup', format: 'sit-and-go', target: 61, spectators: true, invite: [], rules: automatic, autoGo: false })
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
    for (const match of tournament.rounds[0]) {
      const game = second.api.getWorld().tables[match.tableId].game!
      assert.deepEqual(plain(game.rules), id === filled ? automatic : { muggins: true, manualPegging: true })
      assert.equal(game.autoGo, true)
    }
    assert.equal(tournament.filling, false)
    assert.deepEqual(plain(tournament.invited), [])
  }
  second.api.flushWorld()
  assert.equal(loadWorld(noFallback, second.storage).tournaments[filled].status, 'running')
})

test('advancing a bot bracket finishes the other match once and preserves the human game', async () => {
  const session = browser()
  session.api.startWorld()
  const id = session.api.hostTourney({ name: 'Practice cup', format: 'sit-and-go', target: 61, spectators: true, invite: [] })
  session.api.fillTourney(id)
  session.advance(6500)
  const round = () => session.api.getWorld().tournaments[id].rounds[0]
  const mine = round().find(match => match.a === 'me' || match.b === 'me')!
  const before = session.api.getWorld().tables[mine.tableId].game
  let done = false
  const advancing = Promise.all([session.api.skipAhead(id), session.api.skipAhead(id)]).then(() => { done = true })
  for (let i = 0; i < 1000 && !done; i++) {
    session.advance(0)
    await new Promise<void>(resolve => setImmediate(resolve))
  }
  assert.ok(done)
  await advancing
  assert.equal(round().filter(match => match.winner).length, 1)
  assert.equal(session.api.getWorld().tables[mine.tableId].game, before)
})

test('a practice host can cancel registration without queued bots reopening the tournament', () => {
  const { api, advance, storage } = browser()
  const options = { name: 'Club evening', format: 'sit-and-go', target: 61, spectators: true, invite: [] } as const
  const id = api.hostTourney({ ...options, invite: [api.getWorld().friends[0]] })
  api.openScreen({ kind: 'tourney', id })
  api.fillTourney(id)
  assert.equal(api.cancelPracticeTournament('fireside-friday'), false)
  assert.equal(api.cancelPracticeTournament(id), true)
  advance(10_000)
  assert.equal(api.getWorld().tournaments[id], undefined)
  assert.equal(api.getWorld().nav.stack.some(s => s.id === id), false)
  assert.equal(Object.values(api.getWorld().tables).some(t => t.tournamentId === id), false)
  api.flushWorld()
  assert.equal(loadWorld(noFallback, storage).tournaments[id], undefined)

  const started = api.hostTourney({ ...options, invite: [] })
  api.fillTourney(started)
  advance(10_000)
  assert.equal(api.getWorld().tournaments[started].status, 'running')
  assert.equal(api.cancelPracticeTournament(started), false)
})

test('offline double elimination keeps a first-loss seat, eliminates on a second forfeit and restores the finished draw', async () => {
  let session = browser()
  session.api.startWorld()
  const id = session.api.hostTourney({ name: '', format: 'sit-and-go', elimination: 'double', target: 61, spectators: true, invite: [] })
  const scoring = { manualCounting: false, muggins: false, manualPegging: false }
  assert.equal(session.api.changeTourneyRules('fireside-friday', scoring), false)
  assert.equal(session.api.changeTourneyRules(id, scoring), true)
  session.api.fillTourney(id)
  session.advance(6500)
  const event = () => session.api.getWorld().tournaments[id]
  assert.equal(event().name, 'My tournament')
  assert.equal(session.api.changeTourneyRules(id, scoring), false)
  for (const match of event().rounds[0]) {
    const table = session.api.getWorld().tables[match.tableId]
    assert.equal(table.name, 'Winners’ semifinal')
    assert.equal(table.autoGo, true)
    assert.deepEqual(plain(table.rules), scoring)
  }
  async function finishOtherTables() {
    let complete = false
    const advancing = session.api.skipAhead(id).then(() => { complete = true })
    for (let i = 0; i < 2000 && !complete; i++) {
      session.advance(0)
      await new Promise<void>(resolve => setImmediate(resolve))
    }
    assert.ok(complete)
    await advancing
  }
  const forfeitMyMatch = () => {
    const match = event().rounds.at(-1)!.find(m => !m.winner && (m.a === 'me' || m.b === 'me'))!
    const table = session.api.getWorld().tables[match.tableId]
    session.api.forfeitGame(table.id, table.gameNo)
  }
  await finishOtherTables()
  forfeitMyMatch()
  assert.equal(event().rounds.length, 2)
  session.api.flushWorld()
  session = browser(session.storage)
  assert.equal(event().elimination, 'double')
  assert.equal(event().status, 'running')
  forfeitMyMatch()
  await finishOtherTables()
  assert.equal(event().status, 'complete')
  assert.ok(event().rounds.length >= 4)
  assert.equal(event().rounds.flat().filter(m => m.a === 'me' || m.b === 'me').length, 2)
  assert.notEqual(event().champion, 'me')
  session.api.flushWorld()
  assert.deepEqual(loadWorld(noFallback, session.storage).tournaments[id], plain(event()))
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
test('custom practice clocks survive restarts, unrelated writes, and advisory expiry', () => {
  const first = browser()
  const { api } = first
  const id = api.createTable({ name: 'Clock table', target: 121, spectators: true, visibility: 'public', invite: [],
    turnClock: { seconds: 15, bell: true } })
  api.findOpponent(id)
  first.advance(4000)
  const original = plain(api.getWorld().tables[id].turnDeadlines!)
  assert(original.you && original.opp)
  api.sendChat(id, 'Hello')
  api.toggleSpectators(id)
  first.advance(16000)
  assert.equal(api.getWorld().tables[id].status, 'playing')
  assert.deepEqual(plain(api.getWorld().tables[id].turnDeadlines), original)
  api.flushWorld()
  const restored = browser(first.storage)
  assert.deepEqual(plain(restored.api.getWorld().tables[id].turnDeadlines), original)
  assert(restored.api.changeTableClock(id, { seconds: 15, bell: false }))
  assert.deepEqual(plain(restored.api.getWorld().tables[id].turnDeadlines), original)
  assert(restored.api.changeTableClock(id, { seconds: 0, bell: false }))
  assert.deepEqual(plain(restored.api.getWorld().tables[id].turnDeadlines), {})
  assert(!restored.api.changeTableClock('porch-light', { seconds: 60, bell: true }))
})

test('quick practice clock changes need a matching response from the other seat', () => {
  const first = browser()
  const { api } = first
  api.quickMatch()
  const id = api.getWorld().nav.stack.at(-1)!.id
  const settings = { seconds: 30, bell: true } as const
  assert(!api.changeTableClock(id, settings))
  first.advance(4000)
  assert(api.changeTableClock(id, settings))
  const firstId = api.getWorld().tables[id].clockProposal!.id
  assert.equal(api.getWorld().tables[id].turnClock!.seconds, 0)
  assert(!api.respondTableClock(id, firstId, true))
  assert(api.respondTableClock(id, firstId, false))
  assert(api.changeTableClock(id, settings))
  assert(!api.respondTableClock(id, firstId, false))
  const secondId = api.getWorld().tables[id].clockProposal!.id
  api.flushWorld()
  const restored = browser(first.storage)
  restored.api.startWorld()
  assert.equal(restored.api.getWorld().tables[id].clockProposal?.id, secondId)
  assert.equal(restored.api.getWorld().tables[id].turnClock!.seconds, 0)
  restored.advance(2600)
  const table = restored.api.getWorld().tables[id]
  assert.equal(table.clockProposal, null)
  assert.deepEqual(plain(table.turnClock), settings)
  assert(table.turnDeadlines?.you)
  assert(!restored.api.respondTableClock(id, secondId, false))
})
