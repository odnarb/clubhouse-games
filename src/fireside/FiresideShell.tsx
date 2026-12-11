import { useEffect, useId, useRef, type ComponentType, type CSSProperties, type ReactNode, type RefObject, type SVGProps } from 'react'
import type { Tab } from '../online/world'
import { sounds } from './audio'
import { isStudyRoom } from '../../shared/table-styles'
import { STUDY_ROOM_ART, StudyRoomContext } from './study-rooms'
import { IconFriends, IconLodge, IconTables, IconTrophy, IconUser } from './icons'

// Crop the unused space around each drawing in the main navigation.
const TABS: { id: Tab; label: string; icon: ComponentType<SVGProps<SVGSVGElement>>; viewBox: string }[] = [
  { id: 'lodge', label: 'Lodge', icon: IconLodge, viewBox: '1.8 1.8 20.4 20.4' },
  { id: 'tables', label: 'Tables', icon: IconTables, viewBox: '1.4 1.8 21.2 21.2' },
  { id: 'tourneys', label: 'Tourneys', icon: IconTrophy, viewBox: '2.8 2.8 18.4 18.4' },
  { id: 'friends', label: 'Friends', icon: IconFriends, viewBox: '2.3 2.5 19.4 19.4' },
  { id: 'you', label: 'You', icon: IconUser, viewBox: '3.3 3.7 17.4 17.4' },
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

export function FiresideShell({ framed = false, felt, tab, onNavigate, badges = {}, children, overlay }: {
  framed?: boolean
  felt: string
  tab: Tab
  onNavigate?: (tab: Tab) => void
  badges?: Partial<Record<Tab, number>>
  children: ReactNode
  overlay?: ReactNode
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const navId = useId()
  useParallax(rootRef)
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    // Native change gives one cue per committed value, including slider releases.
    const changed = (event: Event) => {
      if (event.target instanceof Element && event.target.matches('select, input[type="radio"], input[type="checkbox"], input[type="range"], input[type="date"], input[data-setting-field]')) sounds.menuClick()
    }
    const pressed = (event: Event) => {
      const button = event.target instanceof Element && event.target.closest('button')
      if (button && !button.matches(':disabled, [aria-disabled="true"]') &&
        button.matches('[role="switch"], [role="radio"][aria-checked="false"], [data-setting-choice][aria-pressed="false"]')) sounds.menuClick()
    }
    root.addEventListener('change', changed, true)
    root.addEventListener('click', pressed, true)
    return () => {
      root.removeEventListener('change', changed, true)
      root.removeEventListener('click', pressed, true)
    }
  }, [])
  const room = isStudyRoom(felt) ? felt : null
  const style = {
    ...(room && {
      '--room-photo': `url("${STUDY_ROOM_ART[room].room}")`,
      '--room-deck': `url("${STUDY_ROOM_ART[room].deck}")`,
    }),
    '--safe-top': framed ? '47px' : 'env(safe-area-inset-top, 0px)',
    '--safe-bottom': framed ? '18px' : 'env(safe-area-inset-bottom, 0px)',
    '--safe-left': framed ? '0px' : 'env(safe-area-inset-left, 0px)',
    '--safe-right': framed ? '0px' : 'env(safe-area-inset-right, 0px)',
  } as CSSProperties
  return (
    <StudyRoomContext.Provider value={room}>
      <div ref={rootRef} className="fs-app" data-navigation={Boolean(onNavigate)} data-framed={framed}
        data-felt={felt} data-room={room ?? undefined} style={style} onPointerDown={sounds.unlock} onKeyDown={sounds.unlock}>
        {children}
        {onNavigate && (
          <nav className="fs-walnut fs-tabbar" style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }} aria-label="Main">
            {TABS.map(({ id, label, icon: Icon, viewBox }) => {
              const count = badges[id] ?? 0
              const badgeId = count > 0 ? `${navId}-${id}` : undefined
              return (
                <button key={id} type="button" className="fs-tab" aria-label={label} title={label}
                  aria-current={tab === id ? 'page' : undefined} aria-describedby={badgeId} onClick={() => onNavigate(id)}>
                  <Icon viewBox={viewBox} />
                  {badgeId && <span className="fs-nav-dot" id={badgeId}>
                    <span className="sr-only">
                      {id === 'tables' ? `Your turn at ${count} ${count === 1 ? 'table' : 'tables'}`
                        : id === 'friends' ? `${count} friend ${count === 1 ? 'request' : 'requests'}`
                          : `${count} in your inbox`}
                    </span>
                  </span>}
                </button>
              )
            })}
          </nav>
        )}
        {overlay}
      </div>
    </StudyRoomContext.Provider>
  )
}
