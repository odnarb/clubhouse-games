import type { ReactNode } from 'react'
import { IconSearch, IconUserPlus } from '../icons'
import { Sheet } from '../ui'

export function FindPlayersButton({ onClick, handlesOnly = false }: { onClick: () => void; handlesOnly?: boolean }) {
  return <button type="button" onClick={onClick} className="fs-find-players fs-input mt-3 flex items-center gap-2.5 text-left text-ivory/55">
    <IconSearch className="size-4 shrink-0 text-brass-hi/70" />
    <span className="truncate text-[17px] italic">{handlesOnly ? 'Find players by @handle' : 'Find players by name or @handle'}</span>
  </button>
}

export function FindPlayersSheet({ query, onQuery, onClose, handlesOnly = false, children }: {
  query: string
  onQuery: (value: string) => void
  onClose: () => void
  handlesOnly?: boolean
  children: ReactNode
}) {
  return <Sheet title="Find players" icon={IconUserPlus} onClose={onClose}>
    <div className="relative mt-1">
      <IconSearch className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-brass-hi/70" />
      <input type="search" data-initial-focus className="fs-input pl-11" placeholder={handlesOnly ? 'Search by @handle' : 'Search by name or @handle'}
        value={query} onChange={event => onQuery(event.target.value)} aria-label="Search players"
        autoCapitalize="none" spellCheck={false} maxLength={handlesOnly ? 33 : undefined} />
    </div>
    <div className="mt-4">{children}</div>
  </Sheet>
}
