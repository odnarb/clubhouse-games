import { eliminationLabel, type TournamentElimination } from '../../../shared/tournament-bracket'
import { IconBracket, IconChevronLeft } from '../icons'

export function TournamentHeading({ name, elimination, onBack }: { name: string; elimination?: TournamentElimination; onBack: () => void }) {
  return <header className="fs-tournament-heading flex items-center gap-3 px-4 pb-2" style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}>
    <button type="button" className="fs-icon-btn shrink-0" onClick={onBack} aria-label="Back to tournaments">
      <IconChevronLeft className="size-5" />
    </button>
    <div className="min-w-0">
      <p className="fs-caps flex items-center gap-1.5 text-[9px] text-brass-hi/80">
        <IconBracket className="size-3.5" />{eliminationLabel(elimination)}
      </p>
      <h1 className="truncate font-garamond text-[31px] font-semibold leading-tight">{name}</h1>
    </div>
  </header>
}
