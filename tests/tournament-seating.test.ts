import assert from 'node:assert/strict'
import test from 'node:test'
import { tournamentSeatVisits } from '../src/useTournamentSeat'

test('opens a new seat once, preserves Back and the current game, and seats the next round', () => {
  const visit = tournamentSeatVisits('practice')
  const first = { tournamentId: 'weekly', tableId: 'first-round' }
  const final = { tournamentId: 'weekly', tableId: 'final' }
  assert.equal(visit([], null), undefined)
  assert.equal(visit([first], 'regular-game'), undefined)
  assert.deepEqual(visit([first], null), first)
  assert.equal(visit(null, first.tableId), undefined)
  assert.equal(visit([first], null), undefined)
  assert.equal(visit(null, null), undefined)
  assert.equal(visit([first], null), undefined)
  assert.equal(visit([final], first.tableId), undefined)
  assert.deepEqual(visit([final], null), final)
})

test('Back from a manually opened match also keeps the player in the bracket', () => {
  const visit = tournamentSeatVisits('online:a')
  const first = { tournamentId: 'club', tableId: 'table-a' }
  visit(null, first.tableId)
  assert.equal(visit([first], null), undefined)
})
