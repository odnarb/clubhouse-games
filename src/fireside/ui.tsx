import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode, type SVGProps } from 'react'
import { createPortal } from 'react-dom'
import { useSwipeDismiss } from '../components/use-swipe-dismiss'
import { avatarInitials } from '../member-labels'
import type { Member } from '../../shared/protocol'
import type { TableFelt } from '../../shared/table-styles'
import { scoreOf } from '../game/engine'
import { describeTableRules } from '../../shared/table-rules'
import { eliminationLabel } from '../../shared/tournament-bracket'
import {
  firstName,
  canWatchTable,
  watchTable,
  joinTable,
  joinTourney,
  ME_ID,
  needsMe,
  openScreen,
  presenceOf,
  type FeltTheme,
  type Person,
  type Presence,
  type Table,
  type Tournament,
  type Visibility,
  type World,
} from '../online/world'
import {
  IconBolt,
  IconBracket,
  IconChair,
  IconCheck,
  IconChevronRight,
  IconEye,
  IconEyeOff,
  IconFlag,
  IconFriends,
  IconGlobe,
  IconHourglass,
  IconLive,
  IconLock,
  IconSearch,
  IconStar,
  IconTrophy,
} from './icons'

export type Icon = ComponentType<SVGProps<SVGSVGElement>>

type PortraitPresence = Presence | 'hidden'
export const PRESENCE: Record<PortraitPresence, { label: string; color: string }> = {
  online: { label: 'Online', color: '#86d48f' },
  playing: { label: 'At a table', color: '#e9b55e' },
  away: { label: 'Away', color: '#a89a84' },
  offline: { label: 'Offline', color: '#817970' },
  hidden: { label: 'Hidden', color: '#a89a84' },
}

export const practiceAvailability: Record<Presence, string> = {
  online: 'Available', playing: 'At a practice table', away: 'Away', offline: 'Unavailable',
}

export const VISIBILITY: Record<Visibility, { label: string; icon: Icon }> = {
  public: { label: 'Anyone', icon: IconGlobe },
  friends: { label: 'Friends', icon: IconFriends },
  private: { label: 'Invited', icon: IconLock },
}

/** The app's name, with the winning number set in gilt. */
export function Wordmark({ size = 27, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex items-baseline gap-[0.24em] font-garamond font-semibold leading-none ${className}`}
      style={{ fontSize: size }}
    >
      <span className="italic">Table</span>
      <span className="fs-gilt tracking-[-0.01em]">121</span>
    </span>
  )
}

export type AvatarPerson = Pick<Person, 'name' | 'avatar'> & { id?: string; level?: number; presence?: Presence }
export const PracticeLevelContext = createContext<number | undefined>(undefined)
export const HiddenMemberContext = createContext<string | null>(null)

export function memberPortrait(member: Member): AvatarPerson {
  return { id: member.id, name: member.displayName, level: member.level, presence: member.online ? 'online' : 'offline' }
}

export function presenceDescription(status: PortraitPresence) {
  return status === 'hidden' ? 'Online, hidden from other players' : PRESENCE[status].label
}

export function Avatar({
  person,
  size = 44,
  presence,
  thinking = false,
  className = '',
}: {
  person?: AvatarPerson
  size?: number
  presence?: Presence | null
  thinking?: boolean
  className?: string
}) {
  const practiceLevel = useContext(PracticeLevelContext)
  const hiddenMember = useContext(HiddenMemberContext)
  const practiceSelf = practiceLevel !== undefined && person?.id === ME_ID
  const level = practiceSelf ? practiceLevel : person?.level
  let status: PortraitPresence | null | undefined = presence ?? person?.presence
  if (practiceLevel !== undefined) status = practiceSelf ? 'offline' : null
  else if (hiddenMember && person?.id === hiddenMember) status = 'hidden'
  if (presence === null) status = null
  const initials = person ? avatarInitials(person.name) : '?'
  return (
    <span className={`fs-avatar ${thinking ? 'fs-ring-pulse' : ''} ${className}`} style={{ width: size, height: size }}>
      <span className="fs-avatar-face" style={{ fontSize: size * 0.34 }}>
        {person?.avatar ? <img src={person.avatar} alt="" draggable={false} /> : initials}
      </span>
      {status && <span className="fs-presence" role="img" aria-label={presenceDescription(status)}
        title={presenceDescription(status)} style={{ background: PRESENCE[status].color }} />}
      {level !== undefined && <span className="fs-avatar-level" role="img" aria-label={`Level ${level}`}
        title={`Level ${level}`}>Lv {level}</span>}
    </span>
  )
}

export function AvatarPair({ a, b, size = 40 }: { a?: AvatarPerson; b?: AvatarPerson; size?: number }) {
  return (
    <span className="relative flex flex-none" style={{ width: size * (a?.level || b?.level || a?.id === ME_ID || b?.id === ME_ID ? 2.12 : 1.55), height: size }}>
      <Avatar person={a} size={size} className="absolute left-0 top-0" />
      <Avatar person={b} size={size} className="absolute right-0 top-0" />
    </span>
  )
}

export function AvatarStack({ people, size = 28, max = 5 }: { people: (AvatarPerson & Pick<Person, 'id'>)[]; size?: number; max?: number }) {
  return (
    <span className="flex items-center">
      {people.slice(0, max).map((person, i) => (
        <Avatar key={person.id} person={person} size={size} className={i ? '-ml-2.5' : ''} />
      ))}
      {people.length > max && <span className="ml-1.5 text-[14px] italic text-ivory/80">+{people.length - max}</span>}
    </span>
  )
}

export function AppBar({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="fs-appbar flex items-end justify-between gap-3 px-5 pb-2" style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}>
      <h1 className="min-w-0 font-garamond text-[34px] font-semibold leading-[1.05]">{title}</h1>
      {right && <div className="flex shrink-0 items-center gap-2 pb-1">{right}</div>}
    </header>
  )
}

export function SectionTitle({ children, icon: Glyph, action }: { children: ReactNode; icon?: Icon; action?: ReactNode }) {
  return (
    <div className="fs-section-title mb-3 mt-7 flex items-center gap-2">
      {Glyph && <Glyph className="size-[15px] shrink-0 text-brass-hi/80" />}
      <h2 className="fs-caps shrink-0 text-[10px] text-brass-hi/80">{children}</h2>
      <span className="fs-rule flex-1" />
      {action}
    </div>
  )
}

export function TextAction({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="fs-text-action fs-caps flex shrink-0 items-center gap-0.5 text-[9.5px] text-brass-hi">
      {children}
      <IconChevronRight className="size-3" />
    </button>
  )
}

export function LiveDot({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`fs-live-dot ${className}`} />
}

export function Chip({ icon: Glyph, tone = 'muted', children }: { icon?: Icon; tone?: 'muted' | 'brass' | 'live'; children: ReactNode }) {
  return (
    <span className={`fs-chip is-${tone}`}>
      {tone === 'live' ? <LiveDot /> : Glyph && <Glyph className="size-3" />}
      {children}
    </span>
  )
}

type MetaEntry = { icon: Icon; text: ReactNode; tone?: 'brass' | 'live' }
export type MetaItem = MetaEntry | false | null | undefined

/** A line of small facts, each led by an icon: rating, game length, who can join, watchers. */
export function Meta({ items, className = '' }: { items: MetaItem[]; className?: string }) {
  return (
    <span className={`fs-meta flex min-w-0 items-center gap-x-2.5 overflow-hidden whitespace-nowrap text-[13.5px] italic text-ivory/80 ${className}`}>
      {items
        .filter((item): item is MetaEntry => Boolean(item))
        .map(({ icon: Glyph, text, tone }, i) => (
          <span
            key={i}
            className={`flex min-w-0 items-center gap-1 ${tone === 'brass' ? 'text-brass-hi/90' : tone === 'live' ? 'fs-meta-live not-italic' : ''}`}
          >
            <Glyph className="size-3.5 shrink-0 opacity-80" />
            <span className="truncate">{text}</span>
          </span>
        ))}
    </span>
  )
}

export function Sheet({
  title,
  icon: Glyph,
  onClose,
  children,
  footer,
}: {
  title: string
  icon?: Icon
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [host, setHost] = useState<Element | null>(null)
  const panel = useRef<HTMLElement>(null)
  const dismissRef = useSwipeDismiss(panel, onClose, { viewKey: title })
  const close = useRef(onClose)
  close.current = onClose
  useLayoutEffect(() => {
    // Anchor to this app frame, including framed previews, independently of the opener's scroll.
    setHost(anchor.current?.closest('.fs-app') ?? document.body)
  }, [])
  useEffect(() => {
    const dialog = panel.current
    if (!dialog || dialog.closest('[inert]')) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const controls = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
    )).filter(element => element.tabIndex >= 0 && element.getClientRects().length > 0)
    const first = dialog.querySelector<HTMLElement>('[data-initial-focus]') ?? controls()[0]
    first?.focus({ preventScroll: true })
    const isFrontSheet = () => {
      const sheets = host?.querySelectorAll('.fs-sheet-overlay > [aria-modal="true"]')
      return !document.querySelector('dialog[open]') && sheets?.[sheets.length - 1] === dialog
    }
    const onKey = (event: KeyboardEvent) => {
      if (!isFrontSheet()) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        close.current()
      } else if (event.key === 'Tab') {
        const items = controls()
        const first = items[0], last = items[items.length - 1]
        if (!dialog.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
          event.preventDefault()
          const next = event.shiftKey ? last : first
          next?.focus()
        }
      }
    }
    const onBack = (event: Event) => {
      if (!isFrontSheet()) return
      event.preventDefault()
      event.stopImmediatePropagation()
      close.current()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('table121:back', onBack, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('table121:back', onBack, true)
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [host])

  return (
    <>
      <span hidden ref={anchor} />
      {host && createPortal(<div className="fs-sheet-overlay absolute inset-0 z-[70] flex flex-col justify-end">
      <div data-swipe-scrim aria-hidden="true" className="fs-fade absolute inset-0 bg-black/60" onClick={onClose} />
      <section ref={dismissRef} role="dialog" aria-modal="true" aria-label={title} className="fs-sheet fs-slide-up relative flex max-h-[90%] flex-col rounded-t-[28px]">
        <div data-swipe-handle className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-ivory/25" />
        <header data-swipe-handle className="flex shrink-0 items-center justify-between gap-3 px-5 pb-1 pt-3">
          <h2 className="flex min-w-0 items-center gap-2.5 font-garamond text-[27px] font-semibold leading-tight">
            {Glyph && <Glyph className="size-6 shrink-0 text-brass-hi" />}
            <span className="min-w-0 break-words">{title}</span>
          </h2>
          <button type="button" onClick={onClose} className="fs-caps shrink-0 text-[10.5px] text-brass-hi">
            Close
          </button>
        </header>
        <div className="fs-scroll min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-5 pb-5">{children}</div>
        {footer && <div className="shrink-0 px-5 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 14px)' }}>{footer}</div>}
      </section>
      </div>, host)}
    </>
  )
}

export function Field({ label, icon: Glyph, children }: { label: string; icon?: Icon; children: ReactNode }) {
  return (
    <div className="mt-5">
      <p className="fs-label mb-2 flex items-center gap-1.5">
        {Glyph && <Glyph className="size-3.5 text-brass-hi/80" />}
        {label}
      </p>
      {children}
    </div>
  )
}

export function ToggleRow({
  label,
  hint,
  icon: Glyph,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  icon?: Icon
  checked: boolean
  onChange: (value: boolean) => void
}) {
  const hintId = useId()
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} aria-describedby={hint ? hintId : undefined}
      onClick={() => onChange(!checked)} className="fs-setting-row flex min-h-12 w-full items-center gap-3.5 py-3.5 text-left">
      {Glyph && (
        <span className="fs-icon-ring">
          <Glyph className="size-[18px]" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[18px] font-semibold leading-tight">{label}</span>
        {hint && <span id={hintId} className="mt-0.5 block text-[14.5px] italic leading-snug text-ivory/80">{hint}</span>}
      </span>
      <span className="fs-switch" aria-hidden="true" />
    </button>
  )
}

/** A tappable settings or link row with a leading icon. */
export function NavRow({ icon: Glyph, label, hint, onClick, href }: { icon: Icon; label: string; hint?: string; onClick?: () => void; href?: string }) {
  const body = (
    <>
      <span className="fs-icon-ring">
        <Glyph className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[18px] font-semibold leading-tight">{label}</span>
        {hint && <span className="mt-0.5 block text-[14.5px] italic leading-snug text-ivory/80">{hint}</span>}
      </span>
      <IconChevronRight className="size-4 shrink-0 text-brass/70" />
    </>
  )
  const className = 'fs-setting-row flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors active:bg-white/5'
  return href ? (
    <a href={href} className={className}>
      {body}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {body}
    </button>
  )
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string; ariaLabel?: string; icon?: Icon }[]
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="fs-seg">
      {options.map((option) => (
        <button key={String(option.value)} type="button" data-setting-choice aria-label={option.ariaLabel} aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.icon && <option.icon className="size-3.5 shrink-0" />}
          {option.label}
        </button>
      ))}
    </div>
  )
}

export const FELTS: { id: FeltTheme; name: string; color: string }[] = [
  { id: 'green', name: 'Forest', color: 'Green' },
  { id: 'red', name: 'Claret', color: 'Red' },
  { id: 'blue', name: 'Harbor', color: 'Blue' },
]

export function FeltPicker({ value, onChange }: { value: FeltTheme; onChange: (felt: FeltTheme) => void }) {
  return <FeltSwatches value={value} onChange={onChange} options={FELTS} />
}

export function FeltSwatches<T extends TableFelt>({ value, onChange, options, disabled }: {
  value: T; onChange: (felt: T) => void; options: readonly { id: T; color: string; name: string; locked?: boolean }[]; disabled?: boolean
}) {
  return (
    <div role="radiogroup" aria-label="Table felt" className="fs-felt-choices grid grid-cols-3 gap-3">
      {options.map((felt) => (
        <button
          key={felt.id}
          type="button"
          role="radio"
          aria-checked={value === felt.id}
          disabled={disabled || felt.locked}
          aria-label={`${felt.color} · ${felt.name}${felt.locked ? ' · Club membership' : ''}`}
          onClick={() => onChange(felt.id)}
          className="flex flex-col items-center gap-1.5"
        >
          <span data-felt={felt.id} className={`fs-felt-swatch ${value === felt.id ? 'is-active' : ''}`}>
            {value === felt.id && (
              <span className="absolute left-2.5 top-2.5 grid size-5 place-items-center rounded-full bg-[linear-gradient(180deg,#f6dc9c,#b98431)] text-[#2b1806]">
                <IconCheck className="size-3.5" />
              </span>
            )}
          </span>
          <span className="text-[17px] font-semibold leading-none">{felt.color}</span>
          <span className="fs-caps text-[8.5px] text-ivory/65">{felt.locked ? 'Club membership' : felt.name}</span>
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ icon: Glyph = IconHourglass, title, body, action }: { icon?: Icon; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="fs-empty fs-panel flex flex-col items-center px-5 py-7 text-center">
      <span className="fs-icon-ring size-12">
        <Glyph className="size-6" />
      </span>
      <p className="mt-3 text-[19px] font-semibold">{title}</p>
      <p className="mt-1 text-[15px] italic leading-snug text-ivory/55">{body}</p>
      {action && <div className="mt-4 flex gap-2.5">{action}</div>}
    </div>
  )
}

function Row({ children, onClick, label }: { children: ReactNode; onClick?: () => void; label?: string }) {
  const className = 'fs-table-list-row flex w-full items-center gap-3 px-4 py-3 text-left'
  return onClick ? (
    <button type="button" onClick={onClick} aria-label={label} className={`${className} transition-colors active:bg-white/5`}>
      {children}
    </button>
  ) : (
    <div className={className}>{children}</div>
  )
}

const scoreline = (table: Table) =>
  table.game ? `${scoreOf(table.game, 'you')}–${scoreOf(table.game, 'opp')}` : '0–0'

/** One of your own tables. */
export function MyTableRow({ world, table }: { world: World; table: Table }) {
  const opponent = table.seats.opp ? world.people[table.seats.opp] : undefined
  const turn = needsMe(table)
  const waiting = table.searching
    ? 'Finding an opponent…'
    : table.invited.length
      ? `Waiting for ${table.invited.map((id) => firstName(world, id)).join(', ')}`
      : 'Open seat'
  return (
    <Row onClick={() => openScreen({ kind: 'table', id: table.id })} label={`Open ${table.name}`}>
      <AvatarPair a={world.people[ME_ID]} b={opponent} size={38} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[18px] font-semibold leading-tight">{table.name}</p>
        <Meta
          items={
            table.status === 'waiting'
              ? [{ icon: table.searching ? IconSearch : IconHourglass, text: waiting }]
              : [
                  { icon: IconFriends, text: `vs ${opponent?.first ?? 'Guest'}` },
                  { icon: IconFlag, text: `to ${table.target}` },
                ]
          }
        />
        {table.rules && <p className="text-sm text-brass">Tournament mode</p>}
      </div>
      {table.status !== 'waiting' && (
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="fs-gilt font-garamond text-[19px] font-bold leading-none">{scoreline(table)}</span>
          {turn ? <Chip tone="live">Your turn</Chip> : table.status === 'finished' && <Chip>Final</Chip>}
        </div>
      )}
      <IconChevronRight className="size-4 shrink-0 text-brass/70" />
    </Row>
  )
}

/** A game between other players that you can watch. */
export function LiveTableRow({ world, table }: { world: World; table: Table }) {
  const a = table.seats.you ? world.people[table.seats.you] : undefined
  const b = table.seats.opp ? world.people[table.seats.opp] : undefined
  return (
    <Row>
      <AvatarPair a={a} b={b} size={38} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[18px] font-semibold leading-tight">
          {a?.first} & {b?.first}
        </p>
        <Meta
          items={[
            { icon: IconLive, text: 'Live', tone: 'live' },
            { icon: IconFlag, text: table.target },
            table.spectators ? { icon: IconEye, text: table.watchers } : { icon: IconEyeOff, text: 'Private' },
          ]}
        />
        {table.rules && <p className="text-sm text-brass">Tournament mode</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span className="fs-gilt font-garamond text-[20px] font-bold leading-none">{scoreline(table)}</span>
        {canWatchTable(world, table) ? (
          <button type="button" className="fs-btn fs-btn-ghost fs-btn-sm gap-1" onClick={() => watchTable(table.id)}>
            <IconEye className="size-3.5" />
            Watch
          </button>
        ) : (
          <Chip icon={IconLock}>Private</Chip>
        )}
      </div>
    </Row>
  )
}

/** A table with an empty seat waiting for a player. */
export function OpenSeatRow({ world, table }: { world: World; table: Table }) {
  const host = world.people[table.host]
  const visibility = VISIBILITY[table.visibility]
  return (
    <Row>
      <Avatar person={host} size={42} presence={presenceOf(world, host.id)} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[18px] font-semibold leading-tight">{table.name}</p>
        <Meta
          items={[
            { icon: IconStar, text: `${host.first} · ${host.rating}` },
            { icon: IconFlag, text: table.target },
            { icon: visibility.icon, text: visibility.label },
          ]}
        />
        {table.rules && <p className="text-sm text-brass">Tournament mode · {describeTableRules(table.rules)}</p>}
      </div>
      <button type="button" className="fs-btn fs-btn-sm shrink-0 gap-1.5" onClick={() => joinTable(table.id)}>
        <IconChair className="size-4" />
        Sit
      </button>
    </Row>
  )
}

export function RowList({ children }: { children: ReactNode }) {
  return <div className="fs-panel divide-y divide-[rgb(241_211_139/0.1)] overflow-hidden">{children}</div>
}

export function TourneyCard({ world, tourney }: { world: World; tourney: Tournament }) {
  const joined = tourney.entrants.includes(ME_ID)
  const people = tourney.entrants.map((id) => world.people[id]).filter(Boolean)
  const knockout = tourney.format === 'knockout'
  const caption = tourney.status === 'registering'
    ? `${people.length} of ${tourney.size} seats`
    : tourney.status === 'running' ? 'In progress' : `Won by ${firstName(world, tourney.champion)}`
  return <TournamentCard name={tourney.name} size={tourney.size} target={tourney.target} spectators={tourney.spectators}
    format={eliminationLabel(tourney.elimination)} icon={knockout ? IconBracket : IconBolt} status={tourney.status}
    description={tourney.blurb} people={people} caption={caption} registerLabel="Starts when full"
    action={tourney.status === 'registering' && !joined ? (
          <button
            type="button"
            className="fs-btn fs-btn-sm gap-1.5"
            onClick={() => {
              joinTourney(tourney.id)
              openScreen({ kind: 'tourney', id: tourney.id })
            }}
          >
            <IconChair className="size-4" />
            Join tournament
          </button>
        ) : (
          <button
            type="button"
            className="fs-btn fs-btn-ghost fs-btn-sm gap-1.5"
            onClick={() => openScreen({ kind: 'tourney', id: tourney.id })}
          >
            {tourney.status === 'registering' ? <IconCheck className="size-4" /> : <IconBracket className="size-4" />}
            {tourney.status === 'registering' ? 'View event' : 'View bracket'}
          </button>
        )} />
}

export function TournamentCard({ name, size, target, spectators, format, icon: FormatIcon = IconBracket, status,
  people, caption, description, action, badges, registerLabel = 'Registration open', onOpen }: {
  name: string; size: number; target: number; spectators: boolean; format: string; icon?: Icon
  status: 'registering' | 'running' | 'complete' | 'cancelled'
  people: (AvatarPerson & Pick<Person, 'id'>)[]; caption: string; description?: ReactNode
  action: ReactNode; badges?: ReactNode; registerLabel?: string; onOpen?: () => void
}) {
  return (
    <article className="fs-tournament-card fs-felt-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="fs-caps flex items-center gap-1.5 text-[9px] text-brass-hi/90">
          <FormatIcon className="size-4" />{format}
        </p>
        {status === 'running' ? <Chip tone="live">Live</Chip>
          : <Chip icon={status === 'complete' ? IconTrophy : IconHourglass}>
              {status === 'complete' ? 'Complete' : status === 'cancelled' ? 'Cancelled' : registerLabel}
            </Chip>}
      </div>
      <h3 className="mt-1.5 font-garamond text-[27px] font-semibold leading-tight">
        {onOpen ? <button type="button" className="text-left" onClick={onOpen}>{name}</button> : name}
      </h3>
      {description && <p className="mt-1 text-[15px] italic leading-snug text-ivory/70">{description}</p>}
      <Meta className="fs-tourney-meta mt-2.5" items={[{ icon: IconFriends, text: `${size} players` }, { icon: IconFlag, text: `to ${target}` },
        spectators ? { icon: IconEye, text: 'Spectators' } : { icon: IconLock, text: 'Private' }]} />
      {badges && <div className="mt-2.5">{badges}</div>}
      {status === 'registering' && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-black/30">
        <div aria-hidden="true" className="h-full rounded-full bg-gradient-to-r from-[#b98431] to-[#f6dc9c]"
          style={{ width: `${people.length / size * 100}%` }} />
      </div>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <AvatarStack people={people} /><span className="text-[14px] italic text-ivory/70">{caption}</span>
        </div>{action}
      </div>
    </article>
  )
}
