import assert from 'node:assert/strict'
import test from 'node:test'
import { circuitNumber, circuitTrack, holePoint, isPegAdvance, pegTravel } from '../src/fireside/board-geometry'

test('only a rear peg moving past an unchanged marker represents a single score', () => {
  assert(isPegAdvance(-1, 2, 0, 0))
  assert(isPegAdvance(108, 121, 117, 117))
  assert(isPegAdvance(34, 61, 44, 44))
  assert(!isPegAdvance(2, 2, 0, 0))
  assert(!isPegAdvance(22, -1, 20, 0))
  assert(!isPegAdvance(41, 52, 44, 48))
  assert(!isPegAdvance(40, 48, 38, 38))
  assert(!isPegAdvance(0, 69, 1, 1))
})

test('both lanes carry the peg around each bend before seating at the actual game hole', () => {
  for (const player of ['opp', 'you'] as const) {
    for (const [from, to] of [[37, 63], [94, 121], [-1, 2], [57, 61]]) {
      const travel = pegTravel(player, from, to)
      const end = holePoint(player, to)
      assert(travel.duration >= 360 && travel.duration <= 630)
      assert.equal(travel.frames[0].offset, 0)
      assert.equal(travel.frames.at(-1)!.offset, 1)
      for (let hole = from; hole <= to; hole++) {
        const frame = travel.frames[hole - from + 1]
        const xy = frame.transform.match(/translate\(([-.\d]+)%, ([-.\d]+)%\)/)!
        const drilled = holePoint(player, hole)
        assert(Math.abs(Number(xy[1]) * 10 + end.x - drilled.x) < 1e-7)
        assert(Math.abs(Number(xy[2]) * 3.4 + end.y - drilled.y) < 1e-7)
        assert(frame.offset > travel.frames[hole - from].offset)
      }
    }
  }
})

test('traditional rails have six groups of five on each row, counted out and back', () => {
  const { point } = circuitTrack(121)
  for (const player of ['you', 'opp'] as const) {
    const stations = Array.from({ length: 60 }, (_, i) => point(player, i + 1))
    assert.equal(new Set(stations.map(p => `${p.x},${p.y}`)).size, 60)
    assert.deepEqual([point(player, -1).x, point(player, 0).x, stations[0].x], [31, 49, 78])
    for (let i = 1; i < 30; i++) {
      assert(Math.abs(stations[i].x - stations[i - 1].x - (i % 5 === 0 ? 29.8 : 14.8)) < 1e-6)
      assert.equal(stations[i].x, stations[59 - i].x)
    }
    assert.equal(stations[29].x, stations[30].x)
    assert.equal(Math.abs(stations[29].y - stations[30].y), 18)
    assert.equal(stations[0].x, stations[59].x)
    assert.deepEqual(point(player, 60), point(player, 120))
    assert.deepEqual(point(player, 61), point(player, 1))
    assert.deepEqual(point(player, 121), { x: 33, y: 98 })
    assert.deepEqual(circuitTrack(61).point(player, 61), point(player, 121))
  }
  assert.deepEqual([59, 60, 61, 120, 121].map(score => circuitNumber(score, 121)), [1, 1, 2, 2, 2])
  assert.equal(circuitNumber(61, 61), 1)
})

test('circuit animations carry each peg through its own turns, lap boundary and finishing hole', () => {
  for (const target of [61, 121]) {
    const track = circuitTrack(target)
    for (const player of ['you', 'opp'] as const) {
      for (const [from, to] of [[-1, 2], [28, 33], [58, Math.min(64, target)], [target - 3, target]]) {
        const last = track.point(player, to)
        const { frames } = pegTravel(player, from, to, track)
        for (let score = from; score <= to; score++) {
          const frame = frames[score - from + 1]
          const [, x, y] = frame.transform.match(/translate\(([-.\d]+)%, ([-.\d]+)%\)/)!
          const expected = track.point(player, score)
          assert(Math.abs(last.x + Number(x) / 100 * track.width - expected.x) < 1e-7)
          assert(Math.abs(last.y + Number(y) / 100 * track.height - expected.y) < 1e-7)
          assert(frame.offset > frames[score - from].offset)
        }
      }
    }
  }
})
