export type TournamentElimination = 'single' | 'double'
type Size = 4 | 8

export function defaultTournamentName(handle: string) {
  const nickname = handle.trim().replace(/^@/, '').trim()
  return nickname ? `Tournament by ${nickname}` : 'My tournament'
}

export function eliminationLabel(elimination?: TournamentElimination) {
  return elimination === 'double' ? 'Double elimination' : 'Single elimination'
}

// A slot comes either from the initial shuffle or from the result of an earlier game.
type Slot = number | { game: DrawGame; result: 'winner' | 'loser' }
type DrawGame = { name: string; a: Slot; b: Slot }
const game = (name: string, a: Slot, b: Slot): DrawGame => ({ name, a, b })
const winner = (game: DrawGame): Slot => ({ game, result: 'winner' })
const loser = (game: DrawGame): Slot => ({ game, result: 'loser' })

export function openingTournamentPairs<T>(entrants: T[]): [T, T][] {
  const matches: [T, T][] = []
  for (let i = 0; i < entrants.length; i += 2) matches.push([entrants[i], entrants[i + 1]])
  return matches
}

function pair(slots: Slot[], name: string): DrawGame[] {
  return openingTournamentPairs(slots).map(([a, b]) => game(name, a, b))
}

function draw(size: Size, double: boolean): DrawGame[][] {
  const seeds = Array.from({ length: size }, (_, i) => i)
  const quarters = size === 8 ? pair(seeds, double ? 'Winners’ quarterfinal' : 'Quarterfinal') : []
  const semis = pair(size === 8 ? quarters.map(winner) : seeds, double ? 'Winners’ semifinal' : 'Semifinal')
  const upperFinal = game(double ? 'Winners’ final' : 'Final', winner(semis[0]), winner(semis[1]))
  if (!double) return size === 8 ? [quarters, semis, [upperFinal]] : [semis, [upperFinal]]

  let lowerSurvivor: DrawGame
  let rounds: DrawGame[][]
  if (size === 8) {
    const lowerOpen = pair(quarters.map(loser), 'Lower round 1')
    // Cross halves when semifinalists drop down so they cannot replay their opening opponent here.
    const lowerNext = semis.map((semi, index) => game('Lower round 2', loser(semi), winner(lowerOpen[1 - index])))
    lowerSurvivor = game('Lower semifinal', winner(lowerNext[0]), winner(lowerNext[1]))
    rounds = [quarters, [...semis, ...lowerOpen], [upperFinal, ...lowerNext], [lowerSurvivor]]
  } else {
    lowerSurvivor = game('Lower semifinal', loser(semis[0]), loser(semis[1]))
    rounds = [semis, [upperFinal, lowerSurvivor]]
  }
  const lowerFinal = game('Lower final', loser(upperFinal), winner(lowerSurvivor))
  const grandFinal = game('Grand final', winner(upperFinal), winner(lowerFinal))
  const reset = game('Deciding final', loser(grandFinal), winner(grandFinal))
  return [...rounds, [lowerFinal], [grandFinal], [reset]]
}

const draws = {
  single: { 4: draw(4, false), 8: draw(8, false) },
  double: { 4: draw(4, true), 8: draw(8, true) },
}

export function tournamentRoundName(size: Size, elimination: TournamentElimination | undefined, roundIndex: number) {
  const round = draws[elimination ?? 'single'][size][roundIndex]
  if (round && (round.length === 1 || elimination !== 'double')) return round[0].name
  return `Round ${roundIndex + 1}`
}

export function tournamentMatchName(size: Size, elimination: TournamentElimination | undefined, roundIndex: number, matchIndex: number) {
  return draws[elimination ?? 'single'][size][roundIndex]?.[matchIndex]?.name
    ?? tournamentRoundName(size, elimination, roundIndex)
}

export function tournamentTableName(eventName: string, stageName: string) {
  const title = `${eventName} · ${stageName}`
  return title.length <= 28 ? title : stageName
}

type Result = { a: string; b: string; winner: string | null }
type NextRound =
  | { status: 'waiting' }
  | { status: 'play'; pairs: [string, string][] }
  | { status: 'complete'; champion: string }

/** Both game services use the same draw. The first grand-final seat always comes from the undefeated bracket. */
export function nextTournamentRound(size: Size, elimination: TournamentElimination | undefined, entrants: string[], rounds: Result[][]): NextRound {
  const layout = draws[elimination ?? 'single'][size]
  const current = rounds[rounds.length - 1]
  if (current?.some(match => !match.winner)) return { status: 'waiting' }
  const final = current?.[0]
  if (rounds.length === layout.length || (elimination === 'double' && rounds.length === layout.length - 1 && final.winner === final.a))
    return { status: 'complete', champion: final.winner! }

  const results = new Map<DrawGame, Result>()
  rounds.forEach((round, i) => round.forEach((match, j) => results.set(layout[i][j], match)))
  function player(slot: Slot): string {
    if (typeof slot === 'number') return entrants[slot]
    const match = results.get(slot.game)!
    if (slot.result === 'winner') return match.winner!
    return match.winner === match.a ? match.b : match.a
  }
  return { status: 'play', pairs: layout[rounds.length].map(match => [player(match.a), player(match.b)]) }
}
