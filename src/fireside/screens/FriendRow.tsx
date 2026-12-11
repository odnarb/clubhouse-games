import type { ReactNode } from 'react'
import type { Presence } from '../../online/people'
import { IconChevronRight } from '../icons'
import { Avatar } from '../ui'

export function FriendRow({ person, presence, detail, onProfile, action }: {
  person: { name: string; avatar?: string }
  presence: Presence
  detail: ReactNode
  onProfile?: () => void
  action?: ReactNode
}) {
  const identity = <>
    <Avatar person={person} size={44} presence={presence} />
    <span className="min-w-0 flex-1">
      <strong className="fs-person-name block truncate text-[18px] font-semibold leading-tight">{person.name}</strong>
      {detail}
    </span>
    {onProfile && !action && <IconChevronRight className="size-4 text-brass/70" />}
  </>
  const row = 'flex min-h-12 min-w-0 flex-1 items-center gap-3 py-1 text-left'
  return <div className="fs-friend-row flex items-center gap-3 px-4 py-3">
    {onProfile ? <button type="button" className={row} aria-label={`${person.name}’s profile`} onClick={onProfile}>{identity}</button>
      : <div className={row}>{identity}</div>}
    {action}
  </div>
}
