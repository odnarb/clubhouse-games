import { cardName, cardValue } from '../../game/cards'
import type { GameEvent, Played, Player } from '../../game/engine'

type Names = Record<Player, string>

export function latestPlay(events: readonly GameEvent[], sequence: readonly Played[], names: Names) {
  const last = sequence[sequence.length - 1]
  if (!last) return null
  const cardIndex = events.map(event => event.kind).lastIndexOf('card')
  const fromCard = cardIndex < 0 ? [] : events.slice(cardIndex + 1)
  const points = fromCard.filter(event => event.player === last.by && ['peg','go','last'].includes(event.kind)).reduce((sum, event) => sum + event.points, 0)
  return { actor: names[last.by], card: last.card, count: sequence.reduce((n, play) => n + cardValue(play.card), 0), points }
}

/** Only public moves and awarded points enter the announcement. A poll may deliver several plays. */
export function announcePlayEvents(events: readonly GameEvent[], names: Names) {
  const lines: string[] = []
  for (const e of events) {
    if (e.kind === 'card' && e.play) lines.push(`${names[e.player]} played ${cardName(e.play.card)}, count ${e.play.count}.`)
    else if (e.kind === 'say-go') lines.push(`${names[e.player]} called Go.`)
    else if (['peg','go','last'].includes(e.kind) && e.points > 0) lines.push(`${names[e.player]} scored ${e.points}. ${e.label}.`)
  }
  return lines.join(' ')
}
