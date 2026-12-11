import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_TABLE_PREFERENCES, parseTablePreferences } from '../src/fireside/table-preferences'
import { announcePlayEvents, latestPlay } from '../src/fireside/table/play-recap'
import type { GameEvent } from '../src/game/engine'
import type { Card } from '../src/game/cards'

const seven: Card = { rank: 7, suit: 'D', id: '7D' }
const eight: Card = { rank: 8, suit: 'C', id: '8C' }
const names = { you: 'You', opp: 'Riley' }

test('older or malformed presentation settings fall back without turning on input or audio surprises', () => {
  assert.deepEqual(parseTablePreferences(null), DEFAULT_TABLE_PREFERENCES)
  assert.deepEqual(parseTablePreferences({ motion: 'slow', confirmPegging: 'false', tableVolume: NaN }), DEFAULT_TABLE_PREFERENCES)
  const prefs = parseTablePreferences({ contrastFaces: true, motion: 'fast', alertVolume: -1, tableVolume: 72.6 })
  assert.deepEqual([prefs.contrastFaces, prefs.motion, prefs.alertVolume, prefs.tableVolume], [true, 'fast', 0, 73])
  assert.equal(parseTablePreferences({ chatSounds: false }).chatSounds, false)
  assert.equal(parseTablePreferences({ chatSounds: 'false' }).chatSounds, true)
})

test('play recap uses the public run and only points already awarded, including after count resets', () => {
  const sequence = [{ by: 'you' as const, card: eight }, { by: 'opp' as const, card: seven }]
  const events: GameEvent[] = [
    { id: 8, kind: 'heels', player: 'opp', label: 'His heels', points: 2 },
    { id: 9, kind: 'card', player: 'you', label: '', points: 0, play: { card: eight, count: 8 } },
    { id: 10, kind: 'card', player: 'opp', label: '', points: 0, play: { card: seven, count: 15 } },
    { id: 11, kind: 'peg', player: 'opp', label: 'Fifteen two', points: 2 },
  ]
  assert.deepEqual(latestPlay(events, sequence, names), { actor: 'Riley', card: seven, count: 15, points: 2 })
  assert.equal(latestPlay(events.slice(0, -1), sequence, names)?.points, 0)
  assert.equal(latestPlay(events, [], names), null)
  assert.equal(announcePlayEvents(events, names), 'You played 8 of clubs, count 8. Riley played 7 of diamonds, count 15. Riley scored 2. Fifteen two.')
})
