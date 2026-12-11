import { useEffect, useId, useRef, useState } from 'react'
import type { PublicGame } from '../../../shared/protocol'
import { type Card } from '../../game/cards'
import { other, type CountReceipt as Receipt, type Player } from '../../game/engine'
import { PlayingCard } from '../cards'
import { CountCards } from './CountCards'

type Count = NonNullable<PublicGame['pendingCount']>
type CountAction = 'declare-count' | 'claim-muggins'

export function countActor(count: Count) {
  return count.stage === 'declare' ? count.owner : other(count.owner)
}

export function CountReceipt({ receipt, name, previous = false, atTable }: {
  receipt?: Receipt | null
  name: (player: Player) => string
  previous?: boolean
  atTable?: { seat: Player | null; dealer: Player }
}) {
  if (!receipt) return null
  const { owner, source, declared, credited, claim, claimCredit } = receipt
  const label = { hand: 'Hand', crib: 'Crib', play: 'Play', go: 'Go', heels: 'Starter' }[source]
  if (atTable) {
    const who = atTable.seat ? (owner === atTable.seat ? 'You' : 'Opp.') : (owner === atTable.dealer ? 'Dealer' : 'Pone')
    const points = (asked: number, scored: number) => asked === scored ? `+${scored}` : `${asked}→${scored}`
    return <p className="t121-count-receipt is-live-receipt">
      <span aria-hidden="true">{label} · {who} {points(declared, credited)}{claim !== null && (claim ? ` · Claim ${points(claim, claimCredit ?? 0)}` : ' · Pass')}</span>
      <span className="sr-only">{label}. {name(owner)} declared {declared} and pegged {credited}.
        {claim !== null && ` ${name(other(owner))} ${claim ? `claimed ${claim} and pegged ${claimCredit}` : 'passed'}.`}</span>
    </p>
  }
  return <p className="t121-count-receipt" aria-label="Last completed count">
    <span><strong>{previous ? `Previous ${label.toLowerCase()}` : `${label} result`}</strong> · {name(owner)} declared {declared} and pegged {credited}.</span>
    {claim !== null && <span>{name(other(owner))} {claim === 0 ? 'passed.' : `claimed ${claim} and pegged ${claimCredit}.`}</span>}
  </p>
}

export function ManualCountPanel({ count, receipt, seat, name, hand, show, starter, sequence, runningTotal, lastCard, disabled, onAction }: {
  count: Count
  receipt?: Receipt | null
  seat: Player | null
  name: (player: Player) => string
  hand: number
  show: { cards: Card[]; index: number } | null
  starter: Card | null
  sequence: { card: Card; by: Player }[]
  runningTotal: number
  lastCard: boolean
  disabled: boolean
  onAction: (type: CountAction, points: number) => void | boolean
}) {
  const [amount, setAmount] = useState('')
  const [rejected, setRejected] = useState(false)
  const amountLabel = useId()
  const actor = countActor(count)
  const mine = seat === actor
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (mine && !document.querySelector('dialog[open], [aria-modal="true"]')) heading.current?.focus({ preventScroll: true })
  }, [mine, count.stage, count.source])
  const review = count.stage === 'muggins'
  const showingHand = count.source === 'hand' || count.source === 'crib'
  const quickCount = !showingHand && !review
  const owned = seat === count.owner ? 'Your' : `${name(count.owner)}’s`
  const title = showingHand ? `${owned} ${count.source}` : count.source === 'heels' ? 'Starter'
    : count.source === 'go' ? 'Go' : lastCard ? 'Final play' : 'Cards played'
  const pointLabel = (points: number) => `${points} ${points === 1 ? 'point' : 'points'}`
  const cards = showingHand ? show?.cards ?? [] : count.source === 'heels' ? [] : sequence.map(play => play.card)
  const submit = (points: number) => {
    const accepted = onAction(review ? 'claim-muggins' : 'declare-count', points)
    setRejected(accepted === false)
  }
  const choose = (value: string) => {
    setAmount(value)
    setRejected(false)
  }
  return (
    <section className="t121-count" aria-label={review ? 'Muggins review' : 'Manual count'}>
      <div className="t121-count-layout">
        <div className="t121-count-evidence" data-hint-context>
          <p className="fs-label">Hand {hand}{showingHand && show ? <> · Count {show.index + 1}/3</> : ' · Pegging'}</p>
          <div className="t121-count-heading">
            <h2 ref={heading} tabIndex={-1}>{title}</h2>
            {!showingHand && count.source !== 'heels' && <p>Count <strong>{runningTotal}</strong></p>}
          </div>
          {count.source === 'heels' ? <div className="t121-count-cards t121-single-starter" role="group" aria-label="Starter">
            {starter && <PlayingCard card={starter} width="var(--single-starter-width)" />}
          </div> : <CountCards cards={cards} starter={showingHand ? starter : undefined}
            label={showingHand ? title : 'Cards in play order'} className="t121-count-cards"
            playAt={showingHand ? undefined : i => ({ near: sequence[i].by === seat, name: name(sequence[i].by) })} />}
        </div>
        <div className="t121-count-entry">
          <div aria-live="polite" data-hint-context>
            <h3>{review ? 'Muggins' : mine ? 'Your count' : `${name(actor)} is counting`}</h3>
            {review && <p>{seat === count.owner ? 'You' : name(count.owner)} declared <strong>{pointLabel(count.declared ?? 0)}</strong>.</p>}
            {!mine && review && <p>{name(actor)} is checking the count.</p>}
          </div>
          {mine && <form className="t121-count-form" data-review={review} data-quick={quickCount} onSubmit={event => {
            event.preventDefault()
            if (!disabled && amount !== '') submit(Number(amount))
          }}>
            {quickCount ? <fieldset className="t121-count-choices" data-hint-target="manual-count" disabled={disabled}>
              <legend className="sr-only">Your points</legend>
              <div>
                {[0, 1, 2].map(points => <button type="button" key={points}
                  aria-label={pointLabel(points)} aria-pressed={amount === String(points)}
                  onClick={() => choose(String(points))}>{points}</button>)}
                <select aria-label="Other point total" value={Number(amount) > 2 ? amount : ''}
                  onChange={event => choose(event.target.value)}>
                  <option value="" disabled>More</option>
                  {Array.from({ length: 27 }, (_, i) => <option key={i + 3} value={i + 3}>{i + 3}</option>)}
                </select>
              </div>
            </fieldset> : <label data-hint-target="manual-count">
              <span id={amountLabel} className="sr-only">{review ? 'Missed points' : 'Your points'}</span>
              <select aria-labelledby={amountLabel} value={amount} required disabled={disabled}
                onChange={event => choose(event.target.value)}>
                <option value="" disabled>{review ? 'Missed pts' : 'Points'}</option>
                {Array.from({ length: review ? 29 : 30 }, (_, i) => review ? i + 1 : i).map(n =>
                  <option key={n} value={n}>{n}</option>,
                )}
              </select>
            </label>}
            <button className="fs-btn" data-hint-target="manual-count" aria-label={review ? 'Claim points' : 'Declare count'} disabled={disabled || amount === ''}>
              {review ? 'Claim' : 'Declare'}
            </button>
            {review && <button type="button" className="fs-btn fs-btn-ghost" data-hint-target="manual-count"
              disabled={disabled} onClick={() => submit(0)}>Pass</button>}
            {rejected && <p role="alert">The table could not accept that move. Check whose turn it is.</p>}
          </form>}
          {mine && <p>{review ? 'Opponent overcounted? Claim the full score. Overclaims score zero.'
            : 'An overcount scores zero.'}</p>}
        </div>
        <CountReceipt receipt={receipt} name={name} previous />
      </div>
    </section>
  )
}
