import { useCallback, useState, type CSSProperties } from 'react'
import type { MatchRecord } from '../../shared/protocol'
import { cardName, cardValue, type Card } from '../game/cards'
import type { HandLedger, HandPoints } from '../game/scorecard'
import type { GameRecord } from '../online/world'
import type { PracticeHand } from '../online/practice-review'
import type { ClubApi } from '../mvp/api'
import { ErrorNotice, useRemote } from '../mvp/ui'
import { PlayingCard } from './cards'
import { IconChevronLeft, IconChevronRight } from './icons'
import { MatchResult } from './MatchResult'
import { reviewDiscard, type DiscardReview } from '../game/discard-review'
import { useDeviceTheme } from '../display-settings'
import { DiscardComparison } from './DiscardComparison'

type RecordSource = GameRecord | MatchRecord
type ReviewHand = { number: number; ledger?: HandLedger; practice?: PracticeHand; retained?: MatchRecord['retainedHand'] }
type View = 'Cards' | 'Pegging' | 'Points'

function recordedHands(record: RecordSource): ReviewHand[] {
  const hands = new Map<number, ReviewHand>()
  for (const ledger of record.scorecard ?? []) hands.set(ledger.number, { number: ledger.number, ledger })
  if ('practiceHands' in record) {
    for (const practice of record.practiceHands ?? []) {
      hands.set(practice.number, { ...hands.get(practice.number), number: practice.number, practice })
    }
  }
  if ('retainedHand' in record && record.retainedHand) {
    const retained = record.retainedHand
    hands.set(retained.number, { ...hands.get(retained.number), number: retained.number, retained })
  }
  return [...hands.values()].sort((a, b) => a.number - b.number)
}

function CardGroup({ title, cards }: { title: string; cards: Card[] }) {
  return <section className="match-card-group" aria-label={title}>
    <h4>{title}</h4>
    <div className="match-card-row" style={{ '--review-count': cards.length, '--review-gaps': Math.max(1, cards.length - 1) } as CSSProperties}>
      {cards.map(card => <PlayingCard key={card.id} card={card} width="var(--review-card)" />)}
    </div>
  </section>
}

function HandCards({ hand, opponent }: { hand: ReviewHand; opponent: string }) {
  const cards = hand.ledger?.cards
  const discarded = cards?.discarded ?? hand.practice?.discarded ?? []
  const shown = cards?.shown ?? hand.retained?.shown
  const shownHand = shown?.find(s => s.owner === 'you' && !s.isCrib)
  const kept = discarded.length && cards?.dealt?.length
    ? cards.dealt.filter(c => !discarded.some(d => d.id === c.id))
    : hand.practice?.kept ?? shownHand?.cards ?? (hand.retained?.own.length === 4 ? hand.retained.own : undefined)
  const own = kept?.length ? kept : cards?.dealt ?? hand.retained?.own
  const starter = cards?.starter ?? hand.practice?.starter ?? hand.retained?.starter
  const other = shown?.find(s => s.owner === 'opp' && !s.isCrib)
  const crib = shown?.find(s => s.isCrib)
  if (!own?.length && !starter && !other && !crib && !discarded.length)
    return <p className="match-review-note">No hand cards were saved for this deal.</p>
  return <div className="match-card-spreads">
    {(!!own?.length || starter) && <div className="match-deal" style={{ '--deal-card-count': (own?.length ?? 0) + Number(!!starter) } as CSSProperties}>
      {!!own?.length && <CardGroup title={kept?.length ? 'Your hand' : 'Your deal'} cards={own} />}
      {starter && <CardGroup title="Starter" cards={[starter]} />}
    </div>}
    {!!discarded.length && <CardGroup title="Your discards" cards={discarded} />}
    {other && <CardGroup title={opponent + '’s hand'} cards={other.cards} />}
    {crib && <CardGroup title={crib.owner === 'you' ? 'Your crib' : opponent + '’s crib'} cards={crib.cards} />}
  </div>
}

function Pegging({ hand, opponent }: { hand: ReviewHand; opponent: string }) {
  const plays = hand.ledger?.cards?.plays
  const turns = plays?.length ? plays : hand.practice?.turns.map(t => ({
    by: 'you' as const, card: t.card, count: t.count + (t.card ? cardValue(t.card) : 0),
  })) ?? []
  if (!turns.length) return <p className="match-review-note">No pegging plays were recorded for this deal.</p>
  return <section className="match-pegging">
    <h4>{plays?.length ? 'Play order' : 'Your recorded plays'}</h4>
    <ol>{turns.map((turn, index) => <li key={index}>
      <span className="match-play-number" aria-label={'Play ' + (index + 1)}>{index + 1}</span>
      {turn.card ? <PlayingCard card={turn.card} width="var(--review-play-card)" /> : <span className="match-go">Go</span>}
      <span className="match-play-owner">{turn.by === 'you' ? 'You' : opponent}</span>
      <span className="match-play-count">Count <strong>{turn.count}</strong></span>
    </li>)}</ol>
  </section>
}

const pointRows: [keyof HandPoints, string][] = [['pegging', 'Pegging'], ['hand', 'Hand'], ['crib', 'Crib'], ['heels', 'His heels']]
function HandPointsTable({ row, opponent }: { row?: HandLedger; opponent: string }) {
  if (!row) return <p className="match-review-note">No points breakdown was saved for this deal.</p>
  const total = (column: HandPoints) => pointRows.reduce((sum, [key]) => sum + column[key], 0)
  return <table className="match-points">
    <caption className="sr-only">Points awarded in hand {row.number}</caption>
    <thead><tr><th scope="col">Points</th><th scope="col">You</th><th scope="col">{opponent}</th></tr></thead>
    <tbody>{pointRows.map(([key, label]) => <tr key={key}><th scope="row">{label}</th><td>{row.you[key]}</td><td>{row.opp[key]}</td></tr>)}</tbody>
    <tfoot><tr><th scope="row">Total</th><td>{total(row.you)}</td><td>{total(row.opp)}</td></tr></tfoot>
  </table>
}

function ArchivedDiscard({ record, hand, api }: { record: RecordSource; hand: ReviewHand; api?: ClubApi }) {
  const [open, setOpen] = useState(false)
  const proDevice = useDeviceTheme()?.theme.tier === 'pro'
  const practice = hand.practice
  const eligible = api ? ('canReviewDiscards' in record && record.canReviewDiscards &&
    hand.ledger?.cards?.dealt?.length === 6 && hand.ledger.cards.discarded?.length === 2) :
    proDevice && practice?.kept.length === 4 && practice.discarded.length === 2 && !('event' in record && record.event)
  const load = useCallback(async (signal: AbortSignal) => {
    if (api) return api.request<DiscardReview>('/api/history/' + encodeURIComponent(record.id) + '/discards/' + hand.number, { signal })
    if (!practice) throw new Error('The original discard was not saved.')
    return reviewDiscard([...practice.kept, ...practice.discarded], practice.discarded.map(c=>c.id), practice.ownCrib)
  }, [api, record.id, hand.number, practice])
  const result = useRemote(open && eligible ? load : null, null)
  if (!eligible) return null
  const starter = hand.ledger?.cards?.starter ?? practice?.starter
  const awarded = hand.ledger?.you.hand
  const shown = hand.ledger?.cards?.shown.some(row=>row.owner==='you' && !row.isCrib)
  return <section className="fs-study">
    <button type="button" className="fs-study-text" aria-expanded={open} onClick={()=>setOpen(!open)}>Review this discard</button>
    {open && <>{result.data ? <>
        <p>{result.data.ownCrib ? 'You dealt. The crib was yours.' : 'Your opponent dealt. The crib was theirs.'}</p>
        <DiscardComparison review={result.data} />
        {starter && <p>The starter was the {cardName(starter)}.{shown && awarded !== undefined ? ' Your hand earned '+awarded+' points.' : ''}</p>}
      </> : !result.error && <p role="status">Comparing the throws…</p>}
      <ErrorNotice message={result.error} onRetry={result.refresh} />
    </>}
  </section>
}

function HandBook({ record, opponent, api }: { record: RecordSource; opponent: string; api?: ClubApi }) {
  const hands = recordedHands(record)
  const [selected, setSelected] = useState<number | null>(null)
  const [view, setView] = useState<View | null>(null)
  if (!hands.length) return <p className="match-review-note">Only the final score was saved for this match.</p>
  const index = Math.max(0, hands.findIndex(hand => selected === null
    ? !!(hand.ledger?.cards || hand.practice || hand.retained) : hand.number === selected))
  const hand = hands[index]
  const handReference = 'tableId' in record
    ? `Table ${record.tableId} / Game ${record.gameNo} / Hand ${hand.number}`
    : `Local match ${record.id} / Hand ${hand.number}`
  const hasCards = !!(hand.ledger?.cards || hand.practice || hand.retained)
  const activeView = view ?? (hasCards ? 'Cards' : 'Points')
  const dealer = hand.ledger?.dealer ?? hand.retained?.dealer ?? (hand.practice?.ownCrib ? 'you' : 'opp')
  const choose = (n: number) => setSelected(n)
  return <section className="match-handbook" aria-label="Hand history">
    <div className="match-hand-navigation">
      <div>
        <label className="match-select-wrap">
          <select aria-label="Choose a hand" value={hand.number} onChange={e => choose(Number(e.target.value))}>
            {hands.map(h => <option key={h.number} value={h.number}>Hand {h.number}</option>)}
          </select>
          <IconChevronRight aria-hidden="true" />
        </label>
        <p>{dealer === 'you' ? 'You dealt' : 'Opponent dealt'} · {hands.length} {hands.length === 1 ? 'hand' : 'hands'} saved</p>
      </div>
      <div className="match-hand-arrows">
        <button type="button" aria-label="Previous hand" disabled={index === 0} onClick={() => choose(hands[index - 1].number)}><IconChevronLeft /></button>
        <button type="button" aria-label="Next hand" disabled={index === hands.length - 1} onClick={() => choose(hands[index + 1].number)}><IconChevronRight /></button>
      </div>
    </div>
    <details className="match-hand-reference">
      <summary>Hand reference</summary>
      <code>{handReference}</code>
    </details>
    <div className="match-review-views" role="group" aria-label="Hand details">
      {(['Cards', 'Pegging', 'Points'] as const).map(v =>
        <button key={v} type="button" aria-pressed={activeView === v} onClick={() => setView(v)}>{v}</button>)}
    </div>
    {activeView === 'Cards' ? <><HandCards hand={hand} opponent={opponent} /><ArchivedDiscard key={hand.number} record={record} hand={hand} api={api} /></> :
      activeView === 'Pegging' ? <Pegging hand={hand} opponent={opponent} /> :
      <HandPointsTable row={hand.ledger} opponent={opponent} />}
  </section>
}

function ConnectedHands({ api, recordId, opponent }: { api: ClubApi; recordId: string; opponent: string }) {
  const load = useCallback((signal: AbortSignal) =>
    api.request<MatchRecord>('/api/history/' + encodeURIComponent(recordId), { signal }), [api, recordId])
  const detail = useRemote(load, null)
  return <>
    <ErrorNotice message={detail.error} onRetry={detail.refresh} />
    {!detail.data && !detail.error && <p className="match-review-note" role="status">Opening hand history…</p>}
    {detail.data && <HandBook record={detail.data} opponent={opponent} api={api} />}
  </>
}

export function MatchReview({ record, opponentName, api }: { record: RecordSource; opponentName: string; api?: ClubApi }) {
  const date = record.completedAt ? new Date(record.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''
  const metadata = [date, record.reason === 'disconnect' ? 'Reconnect period expired' : record.reason === 'forfeit' ? 'Forfeit' : '', record.skunk ? 'Skunk' : ''].filter(Boolean).join(' · ')
  return <article className="match-review" aria-label={'Match against ' + opponentName}>
    <header className="match-final">
      <div className="match-final-result"><MatchResult won={record.won} />{metadata && <span>{metadata}</span>}</div>
      <div className="match-final-score" role="group" aria-label="Final score">
        <div><strong>{record.you}</strong><span>You</span></div>
        <span className="match-final-dash" aria-hidden="true">–</span>
        <div><strong>{record.them}</strong><span>{opponentName}</span></div>
      </div>
    </header>
    {api ? <ConnectedHands key={record.id} api={api} recordId={record.id} opponent={opponentName} /> :
      <HandBook key={record.id} record={record} opponent={opponentName} />}
  </article>
}
