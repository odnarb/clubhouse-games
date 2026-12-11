import assert from 'node:assert/strict'
import test from 'node:test'
import { observeTurnDeadline } from '../src/fireside/table/turn-countdown'

test('absolute turn countdown updates on second boundaries and expires exactly once', () => {
  const read = observeTurnDeadline(15_500)
  assert.deepEqual(read(0, true), { seconds: 16, nextTick: 500, expiredNow: false })
  assert.deepEqual(read(14_510), { seconds: 1, nextTick: 990, expiredNow: false })
  assert.deepEqual(read(15_500), { seconds: 0, nextTick: null, expiredNow: true })
  assert.equal(read(15_501).expiredNow, false)
})

test('expired snapshots stay silent across opening, resuming and re-enabling a clock', () => {
  const read = observeTurnDeadline(2000)
  assert.equal(read(2001, true).expiredNow, false)
  const paused = observeTurnDeadline(5000)
  paused(4800, true)
  assert.equal(paused(5100, true).expiredNow, false)
  assert.equal(paused(5200).expiredNow, false)
})
