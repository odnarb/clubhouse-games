import assert from 'node:assert/strict'
import test from 'node:test'
import { DEAL_DURATION_MS } from '../shared/deal-timing'
import {
  hasNewIncoming, isOlderSoundSnapshot, planGameSounds, turnActionKey,
  type GameSoundSnapshot,
} from '../src/fireside/gameSoundEvents'

const state = (overrides: Partial<GameSoundSnapshot> = {}): GameSoundSnapshot => ({
  scope: 'online:table-a:member-a', gameNo: 1, seat: 'you', phase: 'discard', hand: 1,
  starterId: null, winner: null, actionKey: '1:discard:you', events: [], ...overrides,
})
const cues = (previous: GameSoundSnapshot | null, next: GameSoundSnapshot) => planGameSounds(previous, next).map(x => x.cue)

test('historical snapshots, duplicate polls and route/seat changes are quiet', () => {
  const current = state({ phase: 'game-over', winner: 'you', actionKey: null,
    events: [{ id: 17, kind: 'peg', points: 2 }] })
  assert.deepEqual(cues(null, current), [])
  assert.deepEqual(cues(current, { ...current }), [])
  assert.deepEqual(cues(state(), { ...current, scope: 'online:other-table:member-a' }), [])
  assert.deepEqual(cues(state(), { ...current, seat: 'opp' }), [])
  // Recovered snapshots are consumed as a baseline; the next identical poll stays quiet.
  assert.deepEqual(cues(current, current), [])
})

test('observed deals and rematches shuffle once; turn cue follows shuffle', () => {
  const waiting = state({ gameNo: 0, phase: null, hand: 0, actionKey: null })
  assert.deepEqual(planGameSounds(waiting, state()), [{ cue: 'shuffle', delay: 0 }, { cue: 'turn', delay: DEAL_DURATION_MS }])
  const counted = state({ phase: 'show', actionKey: null })
  const nextHand = state({ hand: 2, actionKey: '2:discard:you' })
  assert.deepEqual(cues(counted, nextHand), ['shuffle', 'turn'])
  assert.deepEqual(cues(nextHand, { ...nextHand }), [])
  assert.deepEqual(cues(state({ phase: 'game-over', actionKey: null }), state({ gameNo: 2 })), ['shuffle', 'turn'])
})

test('starter, card play and scoring use distinct cues without duplicating a batch', () => {
  const before = state({ phase: 'cut', actionKey: null })
  const cut = state({ phase: 'pegging', starterId: '11H', actionKey: '1:play:you:1',
    events: [{ id: 1, kind: 'heels', points: 2 }] })
  assert.deepEqual(cues(before, cut), ['flip', 'peg', 'turn'])
  const played = { ...cut, actionKey: null, events: [
    ...cut.events, { id: 2, kind: 'card' as const, points: 0 }, { id: 3, kind: 'peg' as const, points: 2 },
  ] }
  assert.deepEqual(cues(cut, played), ['deal', 'peg'])
  assert.deepEqual(cues(played, played), [])
})

test('victory sounds once for either local seat, never for the rival or a spectator', () => {
  for (const seat of ['you', 'opp'] as const) {
    const before = state({ seat, phase: 'pegging', actionKey: null })
    const won = { ...before, phase: 'game-over' as const, winner: seat }
    assert.deepEqual(cues(before, won), ['win'])
    assert.deepEqual(cues(won, won), [])
    assert.deepEqual(cues(before, { ...won, winner: seat === 'you' ? 'opp' : 'you' }), [])
  }
  assert.deepEqual(cues(state({ seat: null }), state({ seat: null, phase: 'game-over', winner: 'you', actionKey: null })), [])
})

test('local action identities are stable across opponent discard/polls but change on a new play', () => {
  const discard = turnActionKey(1, 'discard', 'opp', true, false, 2)
  assert.equal(discard, turnActionKey(1, 'discard', 'opp', true, false, 3))
  assert.equal(turnActionKey(1, 'discard', null, true, false, 3), null)
  assert.equal(turnActionKey(1, 'pegging', 'opp', false, false, 3), null)
  const turn = turnActionKey(1, 'pegging', 'opp', false, true, 3)
  assert.notEqual(turn, turnActionKey(1, 'pegging', 'opp', false, true, 4))
})

test('older game/event snapshots cannot rewind the sound cursor', () => {
  const current = state({ gameNo: 3, events: [{ id: 8, kind: 'card', points: 0 }] })
  assert.equal(isOlderSoundSnapshot(current, state({ gameNo: 2 })), true)
  assert.equal(isOlderSoundSnapshot(current, { ...current, events: [{ id: 7, kind: 'card', points: 0 }] }), true)
  assert.deepEqual(cues(current, state({ gameNo: 2 })), [])
  assert.equal(isOlderSoundSnapshot(current, { ...current, gameNo: 4, events: [] }), false)
})

test('manual counting only cues the seat declaring or reviewing, even while the pegging turn is held', () => {
  const declaration = { source: 'play', owner: 'you', stage: 'declare', declared: null } as const
  const review = { ...declaration, stage: 'muggins', declared: 2 } as const
  assert.ok(turnActionKey(2, 'pegging', 'you', false, false, 7, declaration))
  assert.equal(turnActionKey(2, 'pegging', 'opp', false, true, 7, declaration), null)
  assert.ok(turnActionKey(2, 'pegging', 'opp', false, false, 8, review))
  assert.equal(turnActionKey(2, 'pegging', 'you', false, true, 8, review), null)
  assert.equal(turnActionKey(2, 'pegging', null, false, false, 8, review), null)
})

test('incoming messages baseline history and ignore repeated IDs', () => {
  assert.equal(hasNewIncoming(null, ['a']), false)
  assert.equal(hasNewIncoming(new Set(['a']), ['a']), false)
  assert.equal(hasNewIncoming(new Set(['a']), ['a', 'b']), true)
  assert.equal(hasNewIncoming(new Set(['a', 'b']), ['b']), false)
})
