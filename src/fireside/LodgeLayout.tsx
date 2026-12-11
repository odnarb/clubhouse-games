import type { ReactNode } from 'react'
import { GameSwitch } from '../GameSwitch'
import type { ClubApi } from '../mvp/api'
import { DailyDiscardEntry } from './DailyDiscard'
import cabin from '../assets/fireside/cabin.webp'
import { STUDY_ROOM_ART, useStudyRoom } from './study-rooms'
import { IconBell, IconBolt, IconFlag, IconFlame, IconFriends, IconPlay, IconPlus } from './icons'
import { Avatar, Chip, Meta, PRESENCE, presenceDescription, Wordmark, type AvatarPerson } from './ui'
import { SharedPhoneEntry } from './SharedPhoneGame'

export function LodgeProfileButton({ person, status, onOpen }: { person: AvatarPerson; status: 'online' | 'offline' | 'hidden'; onOpen: () => void }) {
  return <button type="button" className="fs-lodge-profile" aria-label="Your profile"
    aria-description={presenceDescription(status)} onClick={onOpen}>
    <Avatar person={person} size={38} />
    <span aria-hidden="true">{PRESENCE[status].label}</span>
  </button>
}

function ActionTile({ icon, title, detail, onClick, disabled }: { icon: ReactNode; title: string; detail: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="fs-lodge-action fs-felt-panel flex flex-col items-start gap-3 p-4 text-left transition-transform active:scale-[0.985]">
      <span className="fs-lodge-action-icon grid size-10 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffefbb,#d4a046_45%,#7d5216_92%)] text-[#3a2408] shadow-[0_4px_10px_rgb(0_0_0/0.5)]">
        {icon}
      </span>
      <span>
        <span className="fs-lodge-action-title block text-[21px] font-semibold leading-tight">{title}</span>
        <span className="fs-lodge-tile-detail fs-caps mt-1 block text-[8.5px]">{detail}</span>
      </span>
    </button>
  )
}

export function LodgeLayout({ firstName, presenceLabel, inbox, onInbox, profileButton, quickDetail, quickBusy, onQuickMatch, onCreate, dailyApi, memberId, children }: {
  dailyApi?: ClubApi
  memberId?: string
  firstName?: string
  presenceLabel?: string
  inbox: number
  onInbox: () => void
  profileButton: ReactNode
  quickDetail: string
  quickBusy?: boolean
  onQuickMatch: () => void
  onCreate: () => void
  children: ReactNode
}) {
  const hour = new Date().getHours()
  const room = useStudyRoom()
  const greeting = hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="fs-lodge-home pb-8">
      <div className="fs-lodge-photo relative flex min-h-[300px] flex-col justify-between gap-3 overflow-hidden pb-[58px]">
        <img src={room ? STUDY_ROOM_ART[room].room : cabin} alt="" className="absolute inset-0 h-full w-full object-cover object-[74%_42%]" draggable={false} />
        <div className="fs-lodge-photo-shade absolute inset-0" />
        <div className="fs-firelight" />
        <div className="fs-lodge-brand-row relative flex items-center justify-between px-5" style={{ paddingTop: 'calc(var(--safe-top) + 6px)' }}>
          <div className="flex items-center gap-2">
            <img src="/table121-launch.webp" alt="" width={44} height={44} draggable={false}
              className="fs-lodge-emblem size-11 shrink-0 rounded-[22%]" />
            <Wordmark size={27} />
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" className="fs-icon-btn relative bg-black/30" aria-label={`Inbox, ${inbox} new`} onClick={onInbox}>
              <IconBell className="size-5" />
              {inbox > 0 && (
                <span className="fs-badge" style={{ left: 'auto', right: -4, top: -4 }}>
                  {inbox}
                </span>
              )}
            </button>
            {profileButton}
          </div>
        </div>
        <div className="fs-lodge-greeting relative mx-5">
          <h1 className="font-garamond text-[40px] font-semibold leading-none [overflow-wrap:anywhere]">
            {firstName ? <>{greeting}, <br />{firstName}.</> : <>Welcome to <br />the lodge.</>}
          </h1>
          {presenceLabel && <p className="mt-2 flex items-center gap-1.5 text-[16.5px] italic text-ivory/75">
            <IconFlame className="size-4 text-brass-hi" />
            {presenceLabel}
          </p>}
        </div>
      </div>

      <div className="fs-lodge-content relative z-10 -mt-10 px-5">
        <GameSwitch to="poker" />
        <div className="grid grid-cols-2 gap-3">
          <ActionTile icon={<IconBolt className="size-5" />} title="Quick match" detail={quickDetail} onClick={onQuickMatch} disabled={quickBusy} />
          <ActionTile icon={<IconPlus className="size-5" />} title="New table" detail="61 or 121 points" onClick={onCreate} />
        </div>
        <DailyDiscardEntry api={dailyApi} memberId={memberId} />
        {children}
        <SharedPhoneEntry />
      </div>
    </div>
  )
}

export function ResumeCard({ name, opponent, status, target, score, onOpen }: {
  name: string
  opponent?: { name: string; avatar?: string }
  status: string
  target: number
  score?: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="fs-resume-card fs-felt-panel mt-3 flex w-full items-center gap-3 p-3.5 text-left transition-transform active:scale-[0.99]"
      aria-label={`Resume ${name}`}
    >
      <Avatar person={opponent} size={48} />
      <div className="min-w-0 flex-1">
        <Chip tone="live">{status}</Chip>
        <p className="mt-1 truncate text-[19px] font-semibold leading-tight">{name}</p>
        <Meta
          items={[
            { icon: IconFriends, text: `vs ${opponent?.name ?? 'Guest'}` },
            { icon: IconFlag, text: `to ${target}` },
          ]}
        />
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {score && (
          <span className="fs-gilt font-garamond text-[20px] font-bold leading-none">
            {score}
          </span>
        )}
        <span className="grid size-10 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffefbb,#d4a046_45%,#7d5216_92%)] text-[#3a2408] shadow-[0_4px_10px_rgb(0_0_0/0.5)]">
          <IconPlay className="size-[18px] translate-x-[1px]" />
        </span>
      </div>
    </button>
  )
}
