import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentType, type CSSProperties, type RefObject, type SVGProps } from 'react'
import { dismissNotice, flushWorld, needsMe, openTab, runNotice, startWorld, useLocalSaveStatus, useWorld, type Tab } from '../online/world'
import { configureFeedback, sounds } from './audio'
import { useNotificationSound } from './useNotificationSound'
import { IconFriends, IconLink, IconLodge, IconSend, IconTables, IconTrophy, IconUser, IconX, PegGlyph } from './icons'
import { FriendsScreen } from './screens/FriendsScreen'
import { LodgeScreen } from './screens/LodgeScreen'
import { ProfileScreen } from './screens/ProfileScreen'
import { TablesScreen } from './screens/TablesScreen'
import { TourneyScreen } from './screens/TourneyScreen'
import { TourneysScreen } from './screens/TourneysScreen'
import { StatusBar } from './table/parts'
import { TableScreen } from './table/TableScreen'
import { Avatar } from './ui'

const TABS: { id: Tab; label: string; icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: 'lodge', label: 'Lodge', icon: IconLodge },
  { id: 'tables', label: 'Tables', icon: IconTables },
  { id: 'tourneys', label: 'Tourneys', icon: IconTrophy },
  { id: 'friends', label: 'Friends', icon: IconFriends },
  { id: 'you', label: 'You', icon: IconUser },
]

/** Mouse movement tilts the board and slides the firelight sheen. */
function useParallax(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    const set = (x: number, y: number) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        el.style.setProperty('--px', x.toFixed(3))
        el.style.setProperty('--py', y.toFixed(3))
      })
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const rect = el.getBoundingClientRect()
      set(((event.clientX - rect.left) / rect.width) * 2 - 1, ((event.clientY - rect.top) / rect.height) * 2 - 1)
    }
    const leave = () => set(0, 0)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [ref])
}

function NoticeBanner() {
  const world = useWorld()
  const notice = world.notices[0]
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => dismissNotice(notice.id), notice.action ? 9000 : 5200)
    return () => window.clearTimeout(timer)
  }, [notice])
  if (!notice) return null
  const person = notice.person ? world.people[notice.person] : undefined
  const kind = notice.action?.kind
  const NoticeIcon =
    kind === 'open-tourney' ? IconTrophy : kind === 'open-table' ? IconTables : kind === 'accept-invite' ? IconSend : /link/i.test(notice.title) ? IconLink : null
  return (
    <div className="pointer-events-none absolute inset-x-3 z-[80]" style={{ top: 'calc(var(--safe-top) + 6px)' }}>
      <div key={notice.id} role="status" className="fs-sheet fs-slide-down pointer-events-auto flex items-center gap-3 rounded-[20px] p-3 pr-3.5">
        {person ? (
          <Avatar person={person} size={40} />
        ) : (
          <span className="fs-icon-ring size-10">{NoticeIcon ? <NoticeIcon className="size-5" /> : <PegGlyph className="h-5 w-auto" />}</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-semibold leading-tight">{notice.title}</p>
          {notice.body && <p className="truncate text-[14px] italic text-ivory/60">{notice.body}</p>}
        </div>
        {notice.action ? (
          <button type="button" className="fs-btn fs-btn-sm shrink-0" onClick={() => runNotice(notice)}>
            {notice.action.label}
          </button>
        ) : (
          <button type="button" aria-label="Dismiss" className="shrink-0 p-1 text-ivory/50" onClick={() => dismissNotice(notice.id)}>
            <IconX className="size-4" />
          </button>
        )}
      </div>
    </div>
  )
}

function TabScreen({ tab }: { tab: Tab }) {
  switch (tab) {
    case 'tables':
      return <TablesScreen />
    case 'tourneys':
      return <TourneysScreen />
    case 'friends':
      return <FriendsScreen />
    case 'you':
      return <ProfileScreen />
    default:
      return <LodgeScreen />
  }
}

export function AppShell({ framed }: { framed: boolean }) {
  const world = useWorld()
  const saveStatus = useLocalSaveStatus()
  const rootRef = useRef<HTMLDivElement>(null)
  const { sound, haptics } = world.settings
  useEffect(() => startWorld(), [])
  useLayoutEffect(() => configureFeedback({ sound, haptics }), [sound, haptics])
  const inviteIds = useMemo(() => world.invites.map(invite => invite.id), [world.invites])
  useNotificationSound('offline-invites', inviteIds)
  useParallax(rootRef)

  const screen = world.nav.stack[world.nav.stack.length - 1]
  const badges: Partial<Record<Tab, number>> = {
    lodge: world.invites.length,
    tables: Object.values(world.tables).filter(needsMe).length,
    friends: world.incoming.length,
  }
  const style = {
    '--safe-top': framed ? '47px' : 'env(safe-area-inset-top, 0px)',
    '--safe-bottom': framed ? '18px' : 'env(safe-area-inset-bottom, 0px)',
    '--safe-left': framed ? '0px' : 'env(safe-area-inset-left, 0px)',
    '--safe-right': framed ? '0px' : 'env(safe-area-inset-right, 0px)',
  } as CSSProperties

  return (
    <div ref={rootRef} className="fs-app" data-navigation={screen?.kind !== 'table'} data-framed={framed} data-felt={world.settings.felt} style={style} onPointerDown={sounds.unlock} onKeyDown={sounds.unlock}>
      {screen?.kind === 'table' ? (
        <TableScreen key={screen.id} tableId={screen.id} framed={framed} />
      ) : (
        <>
          <main
            key={screen ? `${screen.kind}:${screen.id}` : world.nav.tab}
            data-screen={screen?.kind ?? world.nav.tab}
            className="fs-lodge fs-scroll fs-screen-in relative min-h-0 flex-1 overflow-y-auto"
          >
            {screen?.kind === 'tourney' ? <TourneyScreen id={screen.id} /> : <TabScreen tab={world.nav.tab} />}
          </main>
          <nav className="fs-walnut fs-tabbar" style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }} aria-label="Main">
            {TABS.map((tab) => {
              const badge = badges[tab.id] ?? 0
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  type="button"
                  className="fs-tab"
                  aria-current={world.nav.tab === tab.id ? 'page' : undefined}
                  onClick={() => openTab(tab.id)}
                >
                  <Icon className="size-[22px]" />
                  <span className="fs-caps text-[8px] tracking-[0.14em]">{tab.label}</span>
                  {badge > 0 && <span className="fs-badge">{badge}</span>}
                </button>
              )
            })}
          </nav>
          {framed && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-50 bg-[linear-gradient(180deg,rgb(20_11_6/0.9),rgb(20_11_6/0))]">
              <StatusBar />
            </div>
          )}
        </>
      )}
      <NoticeBanner />
      {saveStatus === 'error' && <div className="fs-save-error" role="status">
        <p>Your latest practice progress isn’t saved on this device.</p>
        <button type="button" className="fs-btn fs-btn-sm" onClick={flushWorld}>Retry save</button>
      </div>}
    </div>
  )
}
