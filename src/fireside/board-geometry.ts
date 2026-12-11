import type { Player } from '../game/engine'

export const BOARD = { width: 1000, height: 340, left: 200, right: 800, centerY: 170 }
const lanes: Record<Player, number> = { opp: 118, you: 90 }
const along = (i: number) => (i + Math.floor(i / 5) * 0.8) * (600 / 44.6)
const around = (i: number) => (1.8 + i + Math.floor(i / 5) * 0.8) * (Math.PI / 25)

/** Both start holes and the common game hole lie outside the two numbered lanes. */
export function holePoint(player: Player, hole: number) {
  const { left, right, centerY } = BOARD
  const r = lanes[player]
  if (hole >= 121) return { x: 128, y: centerY }
  if (hole <= 0) return { x: hole === 0 ? 172 : 152, y: centerY + (player === 'opp' ? -24 : 24) }
  const n = hole - 1
  if (n < 40) return { x: left + along(n), y: centerY + r }
  if (n < 60) {
    const angle = Math.PI / 2 - around(n - 40)
    return { x: right + r * Math.cos(angle), y: centerY + r * Math.sin(angle) }
  }
  if (n < 100) return { x: right - along(n - 60), y: centerY - r }
  const angle = -Math.PI / 2 - around(n - 100)
  return { x: left + r * Math.cos(angle), y: centerY + r * Math.sin(angle) }
}

export const ovalTrack = { width: BOARD.width, height: BOARD.height, point: holePoint }

// Each player's outer row goes out thirty holes, then the inner row returns to the start.
export function circuitHolePoint(player: Player, score: number, target: number) {
  if (score >= target) return { x: 33, y: 98 }
  const outward = player === 'you' ? 53 : 143
  if (score <= 0) return { x: score === 0 ? 49 : 31, y: outward }
  const station = (score - 1) % 60
  const column = station < 30 ? station : 59 - station
  const x = 78 + 89 * Math.floor(column / 5) + 14.8 * (column % 5)
  return { x, y: station < 30 ? outward : player === 'you' ? 71 : 125 }
}

export function circuitNumber(score: number, target: number) {
  return target > 61 && score > 60 ? 2 : 1
}

const singleCircuit = { width: 660, height: 180, point: (player: Player, score: number) => circuitHolePoint(player, score, 61) }
const doubleCircuit = { ...singleCircuit, point: (player: Player, score: number) => circuitHolePoint(player, score, 121) }
export const circuitTrack = (target: number) => target === 61 ? singleCircuit : doubleCircuit

/** A single award advances only its rear peg. A reset or skipped score snapshot seats both immediately. */
export function isPegAdvance(from: number, to: number, oldFront: number, front: number) {
  return front === oldFront && from < front && front < to && to - front <= 29
}

export function pegTravel(player: Player, from: number, to: number, track = ovalTrack) {
  const end = track.point(player, to)
  let previous = track.point(player, from)
  let distance = 0
  const stops = []
  for (let hole = from; hole <= to; hole++) {
    const point = track.point(player, hole)
    distance += Math.hypot(point.x - previous.x, point.y - previous.y)
    // The carrier has the board's dimensions. Percent transforms stay aligned even if it rotates or resizes.
    const x = (point.x - end.x) / track.width * 100
    const y = (point.y - end.y) / track.height * 100
    stops.push({ transform: `translate(${x}%, ${y}%)`, distance })
    previous = point
  }
  const carry = stops.map(stop => ({
    transform: stop.transform,
    offset: 0.18 + 0.62 * stop.distance / distance,
  }))
  return {
    frames: [{ ...carry[0], offset: 0 }, ...carry, { transform: 'translate(0%, 0%)', offset: 1 }],
    duration: Math.min(630, Math.round(360 + distance * 0.48)),
  }
}
