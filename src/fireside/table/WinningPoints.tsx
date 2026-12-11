import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cardName, type Card } from '../../game/cards'
import type { CountReceipt as Receipt, GameEvent, PegPair, Played, Player, ShowStep } from '../../game/engine'
import { itemLabel } from '../../game/scoring'
import { CountCards } from './CountCards'
import { CountReceipt } from './ManualCountPanel'
import { HandScorePicks, reviewedTitle } from './panels'

type WinningPlay = {
  events: GameEvent[]; pegs: Record<Player, PegPair>; winner: Player | null
  starter: Card | null; sequence: Played[]; previous: Played[]
  step?: Omit<ShowStep, 'score'> & { score: ShowStep['score'] | null }
  review?: ShowStep[]
  lastCount?: Receipt | null
}

/** The review is a local reading step. The final award is already settled on the server. */
export function WinningPoints({ storageKey, game, names, viewer, children, actions }: {
  storageKey: string; game: WinningPlay; names: Record<Player, string>; viewer?: Player | null; children: ReactNode; actions?: ReactNode
}) {
  const [seen, setSeen] = useState(() => {
    try { return localStorage.getItem(storageKey) === 'yes' } catch { return false }
  })
  const [selection, select] = useState<number | null>(null)
  const final = game.events.slice().reverse().find(e => e.player === game.winner && e.points > 0)
  const title = useRef<HTMLHeadingElement>(null)
  const visible = !!final && !seen
  useEffect(() => {
    if (visible && !document.querySelector('[aria-modal="true"]')) title.current?.focus({ preventScroll: true })
  }, [visible])
  if (!visible || !final || !game.winner) return <>{children}</>

  const { a, b } = game.pegs[game.winner]
  const score = Math.max(a,b)
  const previous = Math.max(0, Math.min(a,b))
  const review = final.kind === 'show' ? game.review : undefined
  const index = selection ?? ((review?.length ?? 1) - 1)
  const step = final.kind === 'show' ? (review?.[index] ?? game.step) : undefined
  const plays = game.sequence.length ? game.sequence : game.previous
  const cards = step?.cards ?? (final.kind === 'heels' ? [] : plays.map(play => play.card))
  const starter = step || final.kind === 'heels' ? game.starter : undefined
  const scored = step ? reviewedTitle(step, names, viewer) + ' · ' + (step.score?.total ?? final.points) + ' points' : final.label
  const receipt = review?.length ? step?.receipt : game.lastCount
  return <><section className="fs-winning-points fs-felt" aria-label="Winning points">
    <div className="fs-winning-reading">
      <h2 ref={title} tabIndex={-1}>Winning points</h2>
      <p className="fs-win-award">{names[game.winner]} <strong>{previous} → {score}</strong></p>
      <p>{score - previous} {score - previous === 1 ? 'point' : 'points'} to finish.</p>
      {review && review.length > 1 && <HandScorePicks steps={review} names={names} viewer={viewer} index={index} select={select} />}
      <h3>{scored}</h3>
      {(cards.length > 0 || starter) && <CountCards cards={cards} starter={starter} label={step ? scored : final.kind === 'heels' ? 'Starter' : 'Final plays'} className="fs-winning-cards" />}
      {step?.score && <ul>{step.score.items.map((item, index) => <li key={index}>
        <span>{itemLabel(item)}</span> <small>{item.cards.map(cardName).join(', ')}</small> <b>+{item.points}</b>
      </li>)}</ul>}
      {receipt && <CountReceipt receipt={receipt} name={seat => names[seat]} />}
    </div>
    <button type="button" className="fs-btn" onClick={() => {
      try { localStorage.setItem(storageKey, 'yes') } catch { /* In-memory acknowledgment still works. */ }
      setSeen(true)
    }}>See result</button>
  </section>{actions}</>
}
