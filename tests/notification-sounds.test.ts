import test from 'node:test'
import assert from 'node:assert/strict'
import { NotificationCursor } from '../src/fireside/notificationCursor.ts'

test('notifications skip history and repeated polls but report newly arriving IDs', () => {
  const cursor = new NotificationCursor()
  assert.equal(cursor.update('member-a', undefined), false)
  assert.equal(cursor.update('member-a', ['old']), false)
  assert.equal(cursor.update('member-a', ['old']), false)
  assert.equal(cursor.update('member-a', ['old', 'new']), true)
  assert.equal(cursor.update('member-a', ['new']), false)
  assert.equal(cursor.update('member-a', ['old', 'new']), false)
})

test('resume/reconnect and account changes consume a baseline without replaying alerts', () => {
  const cursor = new NotificationCursor()
  cursor.update('member-a', ['old'])
  cursor.baseline()
  assert.equal(cursor.update('member-a', ['old', 'background']), false)
  assert.equal(cursor.update('member-a', ['old', 'background', 'fresh']), true)
  assert.equal(cursor.update('member-b', ['different-history']), false)
  assert.equal(cursor.update('member-b', ['different-history', 'next']), true)
})

test('inactive snapshots consume IDs and remain quiet until a new active baseline', () => {
  const cursor = new NotificationCursor()
  cursor.update('member-a', [])
  assert.equal(cursor.update('member-a', ['hidden'], false), false)
  assert.equal(cursor.update('member-a', ['hidden', 'reconnected']), false)
  assert.equal(cursor.update('member-a', ['hidden', 'reconnected', 'live']), true)
})
