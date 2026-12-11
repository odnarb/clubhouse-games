import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useSwipeDismiss } from '../components/use-swipe-dismiss'
import { availableFinish, careerLevel } from '../../shared/career'
import { BoardFinishContext } from './board-finishes'
import { activePersonalTables, dismissNotice, flushWorld, mySeat, needsMe, openScreen, openTab, runNotice, startWorld, useLocalSaveStatus, useWorld, WorldOverride, type Tab } from '../online/world'
import { useTournamentSeat } from '../useTournamentSeat'
import type { TournamentSeat } from '../../shared/protocol'
import { configureFeedback } from './audio'
import { useNotificationSound } from './useNotificationSound'
import { IconLink, IconSend, IconTables, IconTrophy, IconX, PegGlyph } from './icons'
import { FriendsScreen } from './screens/FriendsScreen'
import { LodgeScreen } from './screens/LodgeScreen'
import { ProfileScreen } from './screens/ProfileScreen'
import { TablesScreen } from './screens/TablesScreen'
import { TourneyScreen } from './screens/TourneyScreen'
import { TourneysScreen } from './screens/TourneysScreen'
import { StatusBar } from './table/parts'
import { TableScreen } from './table/TableScreen'
import { Avatar, PracticeLevelContext } from './ui'

import { FiresideShell } from './FiresideShell'
import { useDeviceTheme } from '../display-settings'

function NoticeBanner() {
  const world = useWorld()
  const notice = world.notices[0]
  const banner = useRef<HTMLDivElement>(null)
  const dismissRef = useSwipeDismiss(banner, () => { if (notice) dismissNotice(notice.id) }, { handleOnly: true, allowUp: true })
  const screen = world.nav.stack[world.nav.stack.length - 1]
  const alreadyAtMatch = notice?.action?.kind === 'open-table' && screen?.kind === 'table' && notice.action.target === screen.id
  useEffect(() => {
    if (!notice) return
    if (alreadyAtMatch) { dismissNotice(notice.id); return }
    const timer = window.setTimeout(() => dismissNotice(notice.id), notice.action ? 9000 : 5200)
    return () => window.clearTimeout(timer)
  }, [notice, alreadyAtMatch])
  if (!notice || alreadyAtMatch) return null
  const person = notice.person ? world.people[notice.person] : undefined
  const kind = notice.action?.kind
  const NoticeIcon =
    kind === 'open-tourney' ? IconTrophy : kind === 'open-table' ? IconTables : kind === 'accept-invite' ? IconSend : /link/i.test(notice.title) ? IconLink : null
  return (
    <div className="pointer-events-none absolute inset-x-3 z-[80]" style={{ top: 'calc(var(--safe-top) + 6px)' }}>
      <div key={notice.id} ref={dismissRef} role="status" data-swipe-handle className="fs-notice fs-sheet fs-slide-down pointer-events-auto flex items-center gap-3 rounded-[20px] p-3 pr-3.5">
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
          <button type="button" aria-label="Dismiss notification" className="fs-notice-dismiss shrink-0 p-1 text-ivory/80" onClick={() => dismissNotice(notice.id)}>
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

function enterTournamentSeat(seat: TournamentSeat) {
  openTab('tourneys')
  openScreen({ kind: 'tourney', id: seat.tournamentId })
  openScreen({ kind: 'table', id: seat.tableId })
}

export function AppShell({ framed }: { framed: boolean }) {
  const world = useWorld()
  const theme = useDeviceTheme()
  const saveStatus = useLocalSaveStatus()
  const { sound, haptics } = world.settings
  useEffect(() => startWorld(), [])
  useLayoutEffect(() => configureFeedback({ sound, haptics }), [sound, haptics])
  const inviteIds = useMemo(() => world.invites.map(invite => invite.id), [world.invites])
  useNotificationSound('offline-invites', inviteIds)

  const screen = world.nav.stack[world.nav.stack.length - 1]
  const preview = useContext(WorldOverride)
  const seats = useMemo(() => Object.values(world.tables).flatMap(table =>
    table.status === 'playing' && table.tournamentId && mySeat(table)
      ? [{ tournamentId: table.tournamentId, tableId: table.id }] : []), [world.tables])
  const currentTable = screen?.kind === 'table' ? world.tables[screen.id] : undefined
  useTournamentSeat(preview ? null : 'practice', seats,
    currentTable && mySeat(currentTable) ? currentTable.id : null, enterTournamentSeat)
  const badges: Partial<Record<Tab, number>> = {
    lodge: world.invites.length,
    tables: activePersonalTables(world).filter(needsMe).length,
    friends: world.incoming.length,
  }

  return (
    <PracticeLevelContext.Provider value={careerLevel(world.practiceXp)}>
    <BoardFinishContext.Provider value={availableFinish(world.settings.boardFinish, world.practiceXp)}>
    <FiresideShell framed={framed} felt={(!framed && theme?.theme.felt) || world.settings.felt} tab={world.nav.tab} badges={badges} onNavigate={screen?.kind === 'table' ? undefined : openTab}
      overlay={<>
        <NoticeBanner />
        {saveStatus === 'error' && <div className="fs-save-error" role="status">
          <p>Your latest practice progress isn’t saved on this device.</p>
          <button type="button" className="fs-btn fs-btn-sm" onClick={flushWorld}>Retry save</button>
        </div>}
      </>}>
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
          {framed && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-50 bg-[linear-gradient(180deg,rgb(20_11_6/0.9),rgb(20_11_6/0))]">
              <StatusBar />
            </div>
          )}
        </>
      )}
    </FiresideShell>
    </BoardFinishContext.Provider>
    </PracticeLevelContext.Provider>
  )
}
