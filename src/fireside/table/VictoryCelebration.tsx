import type { ReactNode, RefObject } from 'react'
import type { MatchCareerReceipt } from '../../../shared/career'
import victoryPeg from '../../assets/fireside/victory-peg.webp'
import { PlayingCard } from '../cards'

export function VictoryCelebration({ headingId, heading, title = 'You won!', names, scores, detail, career, practice, action, count }: {
  headingId: string
  heading?: RefObject<HTMLHeadingElement | null>
  title?: string
  names: [string, string]
  scores: [number, number]
  detail: string
  career?: MatchCareerReceipt | null
  practice: boolean
  action: ReactNode
  count?: ReactNode
}) {
  const best = career?.bestHand
  const awards: string[] = []
  if (career?.completionXp) awards.push(`${career.completionXp} for the game`)
  if (career?.handXp) awards.push(`${career.handXp} for ${career.goodHands + career.greatHands === 1 ? 'the hand' : 'hands'}`)
  return <section className="fs-victory">
    <div className="fs-victory-mark" aria-hidden="true">Table <b>121</b></div>
    <div className="fs-victory-layout">
      <div className="fs-victory-feature" data-hint-context>
        <img className="fs-victory-peg" src={victoryPeg} alt="" width="400" height="600" />
        <h2 ref={heading} id={headingId} tabIndex={-1}>{title}</h2>
        {detail && <p className="fs-victory-detail">{detail}</p>}
        <dl className="fs-victory-scores" aria-label="Final scores">
          {names.map((name, i) => <div key={i}><dt title={name}>{name}</dt><dd>{scores[i]}</dd></div>)}
        </dl>
      </div>
      <div className="fs-victory-record" data-last-count={count ? true : undefined}>
        {best && <section className="fs-victory-hand" aria-label="Best hand this game">
          <div className="fs-victory-hand-heading"><h3>Best hand this game</h3><span><strong>{best.points}</strong> {best.points === 1 ? 'pt' : 'pts'}</span></div>
          <div className="fs-victory-cards">
            <div className="fs-victory-kept" role="group" aria-label="Kept cards">
              {best.cards.map(card => <PlayingCard key={card.id} card={card} width="var(--victory-card)" />)}
            </div>
            <div className="fs-victory-starter" role="group" aria-label="Starter card">
              <PlayingCard card={best.starter} width="var(--victory-card)" /><small>Starter</small>
            </div>
          </div>
        </section>}
        {!!career?.totalXp && <div className="fs-victory-xp">
          <strong>+{career.totalXp}</strong><div><b>{practice ? 'Practice XP' : 'Clubhouse XP'}</b><small>{awards.join(' · ')}</small></div>
        </div>}
        {count}
        {action}
      </div>
    </div>
  </section>
}
