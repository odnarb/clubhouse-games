export function MatchResult({ won, compact = false }: { won: boolean; compact?: boolean }) {
  const label = won ? 'Win' : 'Loss'
  return (
    <span className="fs-match-result" data-outcome={won ? 'win' : 'loss'} data-compact={compact}>
      {compact ? <><span aria-hidden>{label[0]}</span><span className="sr-only">{label}</span></> : label}
    </span>
  )
}
