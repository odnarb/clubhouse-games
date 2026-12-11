import type { ReactNode } from 'react'
import type { CreateTableInput } from '../../../shared/protocol'
import { TABLE_STYLES } from '../../../shared/table-styles'
import { useStudyRoom } from '../study-rooms'
import { IconBolt, IconChair, IconEye, IconFlag, IconLive, IconPlus, IconTables, IconUser } from '../icons'
import { AppBar, Field, Segmented, ToggleRow, VISIBILITY } from '../ui'

export type DirectoryView = 'public' | 'live' | 'mine'

export function TableDirectory({ view, onViewChange, openCount, liveCount, onCreate, onQuick, quickBusy, children, codeForm }: {
  view: DirectoryView
  onViewChange: (value: DirectoryView) => void
  openCount?: number
  liveCount?: number
  onCreate: () => void
  onQuick: () => void
  quickBusy?: boolean
  children: ReactNode
  codeForm?: ReactNode
}) {
  const room = useStudyRoom()
  const newTableButton = <button type="button" className="fs-btn fs-btn-sm" aria-label="New table" onClick={onCreate}>
    <IconPlus className="size-4" />New
  </button>
  return (
    <div className={room ? 'fs-table-directory fs-room-directory' : 'fs-table-directory pb-8'}>
      {room ? <header className="fs-room-directory-cover">
        <h1>{TABLE_STYLES[room].name}</h1>
      </header> : <AppBar title="Tables" right={newTableButton} />}
      <div className={room ? 'fs-room-directory-body' : 'px-5'}>
        {room && <div className="fs-room-directory-heading"><h2>Tables</h2>{newTableButton}</div>}
        <div className="mt-3">
          <Segmented label="Show tables" value={view} onChange={onViewChange} options={[
            { value: 'public', label: openCount === undefined ? 'Seats' : `Seats · ${openCount}`, icon: IconChair },
            { value: 'live', label: liveCount === undefined ? 'Live' : `Live · ${liveCount}`, icon: IconLive },
            { value: 'mine', label: 'Mine', icon: IconUser },
          ]} />
        </div>
        <div className="mt-5">{children}</div>
        <button type="button" className="fs-btn mt-5 w-full" disabled={quickBusy} onClick={onQuick}>
          <IconBolt className="size-4" />{quickBusy ? 'Finding a seat…' : 'Quick match'}
        </button>
        {codeForm}
        <p className="fs-directory-note mt-5 flex items-center justify-center gap-1.5 text-center text-[14px] italic">
          <IconEye className="size-3.5 shrink-0" />Players’ hands stay private while you watch.
        </p>
      </div>
    </div>
  )
}

type TableFields = Pick<CreateTableInput, 'name' | 'target' | 'visibility' | 'spectators'>

export function TableSetupFields({ value, onChange }: { value: TableFields; onChange: (changes: Partial<TableFields>) => void }) {
  return (
    <>
      <Field label="Table name" icon={IconTables}>
        <input className="fs-input" data-setting-field aria-label="Table name" value={value.name} maxLength={28}
          onChange={event => onChange({ name: event.target.value })} />
      </Field>
      <Field label="Game length" icon={IconFlag}>
        <Segmented label="Game length" value={value.target}
          options={[{ value: 121, label: '121 pts', ariaLabel: '121 points' }, { value: 61, label: '61 pts', ariaLabel: '61 points' }]}
          onChange={target => onChange({ target })} />
      </Field>
      <Field label="Who can join" icon={IconChair}>
        <Segmented label="Who can join" value={value.visibility}
          options={(['public', 'friends', 'private'] as const).map(id => ({ value: id, label: VISIBILITY[id].label }))}
          onChange={visibility => onChange({ visibility })} />
      </Field>
      <div className="mt-3 border-y border-[rgb(241_211_139/0.12)]">
        <ToggleRow icon={IconEye} label="Allow spectators" hint="Spectators can see the board and the cards played."
          checked={value.spectators} onChange={spectators => onChange({ spectators })} />
      </div>
    </>
  )
}
