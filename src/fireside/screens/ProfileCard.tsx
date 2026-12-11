import type { ReactNode } from 'react'
import type { Stats } from '../../../shared/protocol'
import { IconFlame, IconPercent, IconSliders, IconTables, IconTrophy, IconUser } from '../icons'
import { Avatar, Segmented, type AvatarPerson, type Icon } from '../ui'

export function ProfileTabs({ value, onChange }: {
  value: 'overview' | 'settings'
  onChange: (view: 'overview' | 'settings') => void
}) {
  return <div className="my-4">
    <Segmented label="Your profile view" value={value} onChange={onChange}
      options={[{ value: 'overview', label: 'Overview', icon: IconUser }, { value: 'settings', label: 'Settings', icon: IconSliders }]} />
  </div>
}

export function ProfileCard({ person, detail, badge, online }: {
  person: AvatarPerson
  detail?: string
  badge: ReactNode
  online?: boolean
}) {
  return (
    <div className="fs-profile-card fs-felt-panel mt-3 flex items-center gap-4 p-4">
      <Avatar person={person} size={72} presence={online === undefined ? null : online ? 'online' : 'offline'} />
      <div className="min-w-0">
        <p className="truncate font-garamond text-[27px] font-semibold leading-tight">{person.name}</p>
        {detail && <p className="fs-profile-detail truncate text-[15px] italic">{detail}</p>}
        <div className="mt-1.5">{badge}</div>
      </div>
    </div>
  )
}

export function ProfileStats({ stats }: { stats: Pick<Stats, 'played' | 'won' | 'skunks'> }) {
  const tiles: [Icon, string, number | string][] = [
    [IconTables, 'Games', stats.played], [IconTrophy, 'Wins', stats.won],
    [IconPercent, 'Win rate', `${Math.round(stats.won / Math.max(1, stats.played) * 100)}%`],
    [IconFlame, 'Skunks', stats.skunks],
  ]
  return (
    <div className="fs-profile-stats mt-3 grid grid-cols-4 gap-2">
      {tiles.map(([Glyph, label, value]) => (
        <div key={label} className="fs-panel flex flex-col items-center px-1 py-3 text-center">
          <Glyph className="size-4 text-brass-hi/80" />
          <p className="fs-gilt mt-1.5 font-garamond text-[24px] font-bold leading-none">{value}</p>
          <p className="fs-label mt-1.5 text-[8px]">{label}</p>
        </div>
      ))}
    </div>
  )
}
