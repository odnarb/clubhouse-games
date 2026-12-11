import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultTournamentName, nextTournamentRound, tournamentMatchName, tournamentTableName } from '../shared/tournament-bracket'

type Match = { a: string; b: string; winner: string | null }

for (const size of [4, 8] as const) {
  test(`every ${size}-player double-elimination draw requires two losses to eliminate anyone`, () => {
    const entrants = Array.from({ length: size }, (_, i) => String(i))
    const lengths = new Set<number>()
    function play(rounds: Match[][], losses: number[], played: number) {
      const next = nextTournamentRound(size, 'double', entrants, rounds)
      if (next.status === 'complete') {
        lengths.add(played)
        for (const id of entrants) {
          if (id === next.champion) assert.ok(losses[+id] <= 1)
          else assert.equal(losses[+id], 2)
        }
        return
      }
      assert.equal(next.status, 'play')
      const seats = next.pairs.flat()
      assert.equal(seats.length, new Set(seats).size)
      assert.ok(seats.every(id => losses[+id] < 2))
      for (let outcomes = 0; outcomes < 2 ** next.pairs.length; outcomes++) {
        const updated = [...losses]
        const matches = next.pairs.map(([a, b], index) => {
          const winner = outcomes & (1 << index) ? a : b
          updated[+(winner === a ? b : a)]++
          return { a, b, winner }
        })
        play([...rounds, matches], updated, played + matches.length)
      }
    }
    play([], Array(size).fill(0), 0)
    assert.deepEqual([...lengths].sort((a, b) => a - b), [2 * size - 2, 2 * size - 1])
  })
}

test('old single-elimination brackets wait for both matches and award one final', () => {
  const entrants = ['A', 'B', 'C', 'D']
  const opening = [{ a: 'A', b: 'B', winner: 'A' }, { a: 'C', b: 'D', winner: null as string | null }]
  assert.deepEqual(nextTournamentRound(4, undefined, entrants, [opening]), { status: 'waiting' })
  opening[1].winner = 'D'
  assert.deepEqual(nextTournamentRound(4, undefined, entrants, [opening]), { status: 'play', pairs: [['A', 'D']] })
  assert.deepEqual(nextTournamentRound(4, undefined, entrants, [opening, [{ a: 'A', b: 'D', winner: 'D' }]]),
    { status: 'complete', champion: 'D' })
  assert.equal(tournamentMatchName(8, 'double', 1, 2), 'Lower round 1')
  assert.equal(defaultTournamentName(' @NightOwl '), 'Tournament by NightOwl')
  assert.equal(defaultTournamentName(''), 'My tournament')
})

test('tournament table names keep complete event and stage labels within the 28-character limit', () => {
  assert.equal(tournamentTableName('Saturday Cup', 'Grand final'), 'Saturday Cup · Grand final')
  assert.equal(tournamentTableName('Tournament by NightOwl', 'Winners’ semifinal'), 'Winners’ semifinal')
})
