import type { ReactNode } from 'react'
import {
  tournamentMatchName, tournamentRoundName, type TournamentElimination,
} from '../../../shared/tournament-bracket'

export function TournamentRoundList<M extends { id: string }>({ size, elimination, rounds, renderMatch }: {
  size: 4 | 8
  elimination?: TournamentElimination
  rounds: M[][]
  renderMatch: (match: M) => ReactNode
}) {
  const stages = rounds.map((matches, index) => {
    const labels = matches.map((_, i) => tournamentMatchName(size, elimination, index, i))
    const uniform = labels.length > 0 && labels.every(label => label === labels[0])
    const stage = uniform ? labels[0] : tournamentRoundName(size, elimination, index)
    const title = uniform && matches.length > 1 && stage.endsWith('final') ? stage + 's' : stage
    const entries = <div className="tour-round-entries">
      {matches.map((match, i) => {
        return <div key={match.id}>
          {!uniform && labels[i] !== labels[i - 1] && <h3 className="tour-match-label">{labels[i]}</h3>}
          {renderMatch(match)}
        </div>
      })}
    </div>
    if (elimination === 'double' && index < rounds.length - 1) {
      return <details key={index} className="tour-round tour-earlier-round">
        <summary>{title}</summary>{entries}
      </details>
    }
    return <section key={index} className="tour-round">
      <h2 className="re-section-title">{title}</h2>
      {elimination === 'double' && title === 'Grand final' &&
        <p className="tour-final-note">If the unbeaten finalist loses, both players return for a deciding game.</p>}
      {entries}
    </section>
  })
  return <div className="tour-round-list">{elimination === 'double' ? stages.reverse() : stages}</div>
}
