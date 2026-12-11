import type { ReactNode } from 'react'
import { IconBell, IconFriends, IconTables, IconTrophy, IconX } from '../icons'
import { Avatar, EmptyState, RowList, SectionTitle } from '../ui'

export type InboxItem = {
  id: string
  title: string
  detail: ReactNode
  person?: { name: string; avatar?: string }
  action: string
  onAction: () => void
  onDismiss?: () => void
  onPerson?: () => void
}

export function InboxContent({ tables, requests, tournaments = [], busy = false, showEmpty = true }: {
  tables: InboxItem[]
  requests: InboxItem[]
  tournaments?: InboxItem[]
  busy?: boolean
  showEmpty?: boolean
}) {
  const sections = [
    { title: 'Table invitations', icon: IconTables, items: tables },
    { title: 'Friend requests', icon: IconFriends, items: requests },
    { title: 'Tournament invitations', icon: IconTrophy, items: tournaments },
  ]
  if (!sections.some(section => section.items.length)) return showEmpty
    ? <EmptyState icon={IconBell} title="No new invitations or requests" body="Table invitations, tournament invitations and friend requests appear here." />
    : null
  return sections.filter(section => section.items.length).map(({ title, icon, items }) => (
    <section key={title}>
      <SectionTitle icon={icon}>{title}</SectionTitle>
      <RowList>{items.map(item => {
        const identity = <>
          {item.person ? <Avatar person={item.person} size={40} /> : <span className="fs-icon-ring"><IconTrophy className="size-5" /></span>}
          <span className="min-w-0 flex-1">
            <strong className="block truncate text-[17.5px] font-semibold leading-tight">{item.title}</strong>
            <span className="block break-words text-[14px] italic leading-tight text-ivory/60">{item.detail}</span>
          </span>
        </>
        const rowClass = 'flex min-h-12 min-w-0 flex-1 items-center gap-2.5 py-1 text-left'
        return <div key={item.id} className="fs-inbox-row flex items-center gap-1.5 px-3 py-2.5">
          {item.onPerson ? <button type="button" className={rowClass} onClick={item.onPerson}>{identity}</button>
            : <div className={rowClass}>{identity}</div>}
          {item.onDismiss && <button type="button" className="fs-icon-btn shrink-0" disabled={busy}
            aria-label={`Decline ${item.title}`} onClick={item.onDismiss}><IconX className="size-4" /></button>}
          <button type="button" className="fs-btn fs-btn-sm shrink-0" disabled={busy} onClick={item.onAction}>{item.action}</button>
        </div>
      })}</RowList>
    </section>
  ))
}
