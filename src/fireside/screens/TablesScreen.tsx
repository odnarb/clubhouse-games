import { TableDirectory, TableSetupFields, type DirectoryView } from './TableDirectory'
import type { CreateTableInput } from '../../../shared/protocol'
import { defaultTableName } from '../../../shared/table-name'
import { useState } from 'react'
import type { TournamentRules } from '../../../shared/table-rules'
import { TournamentRuleFields } from '../TournamentRuleFields'
import { DEFAULT_TURN_CLOCK } from '../../../shared/turn-clock'
import { TurnClockFields } from '../table/TurnClockControls'
import {
  activePersonalTables,
  canWatchTable,
  createTable,
  ME_ID,
  mySeat,
  openScreen,
  presenceOf,
  quickMatch,
  watchBotGame,
  useWorld,
} from '../../online/world'
import { IconChair, IconCheck, IconLive, IconPlus, IconSend, IconUser } from '../icons'
import {
  Avatar,
  EmptyState,
  Field,
  LiveTableRow,
  MyTableRow,
  OpenSeatRow,
  practiceAvailability,
  RowList,
  Sheet,
} from '../ui'

export function CreateTableSheet({ onClose, invite: preset = [] }: { onClose: () => void; invite?: string[] }) {
  const world = useWorld()
  const me = world.people[ME_ID]
  const [fields, setFields] = useState<Pick<CreateTableInput, 'name' | 'target' | 'visibility' | 'spectators'>>({
    name: defaultTableName(me.handle, me.name), target: 121, visibility: 'friends', spectators: world.settings.allowWatch,
  })
  const [rules, setRules] = useState<TournamentRules>()
  const [turnClock, setTurnClock] = useState(DEFAULT_TURN_CLOCK)
  const [invite, setInvite] = useState<string[]>(preset)

  const toggle = (id: string) =>
    setInvite((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]))
  const open = () => {
    const id = createTable({ ...fields, invite, rules, turnClock })
    onClose()
    openScreen({ kind: 'table', id })
  }

  return (
    <Sheet
      title="New table"
      icon={IconPlus}
      onClose={onClose}
      footer={
        <button type="button" className="fs-btn w-full" disabled={!fields.name.trim()} onClick={open}>
          {invite.length ? <IconSend className="size-4" /> : <IconChair className="size-4" />}
          {invite.length ? `Create table & invite ${invite.length}` : 'Create table'}
        </button>
      }
    >
      <TableSetupFields value={fields} onChange={changes => setFields(current => ({ ...current, ...changes }))} />
      <TournamentRuleFields rules={rules} onChange={setRules} />
      <TurnClockFields value={turnClock} onChange={setTurnClock} />
      <Field label={`Invite friends${invite.length ? ` · ${invite.length} selected` : ''}`} icon={IconSend}>
        <RowList>
          {world.friends.map((id) => {
            const person = world.people[id]
            const presence = presenceOf(world, id)
            const on = invite.includes(id)
            return (
              <button
                key={id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(id)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left"
              >
                <Avatar person={person} size={38} presence={presence} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] font-semibold leading-tight">{person.name}</span>
                  <span className="block text-[13.5px] italic text-ivory/55">{practiceAvailability[presence]}</span>
                </span>
                <span
                  className={`grid size-6 place-items-center rounded-full border ${
                    on ? 'border-transparent bg-[linear-gradient(180deg,#f6dc9c,#b98431)] text-[#2b1806]' : 'border-[rgb(241_211_139/0.4)]'
                  }`}
                >
                  {on && <IconCheck className="size-4" />}
                </span>
              </button>
            )
          })}
        </RowList>
      </Field>
    </Sheet>
  )
}

export function TablesScreen() {
  const world = useWorld()
  const [view, setView] = useState<DirectoryView>(world.nav.tablesView === 'live' ? 'live' : 'public')
  const [creating, setCreating] = useState(false)
  const tables = Object.values(world.tables)
  const open = tables.filter((t) => t.status === 'waiting' && !t.seats.you && t.visibility !== 'private')
  const live = tables.filter(t => t.status === 'playing' && !mySeat(t) && canWatchTable(world, t))
  const mine = activePersonalTables(world)
    .sort((a, b) => (a.status === 'playing' ? -1 : 0) - (b.status === 'playing' ? -1 : 0))

  const newTable = (
    <button type="button" className="fs-btn fs-btn-sm" onClick={() => setCreating(true)}>
      <IconPlus className="size-4" />
      New table
    </button>
  )

  return (
    <>
      <TableDirectory view={view} onViewChange={setView} openCount={open.length} liveCount={live.length}
        onQuick={quickMatch} onCreate={() => setCreating(true)}>
          {view === 'public' &&
            (open.length ? (
              <RowList>
                {open.map((table) => (
                  <OpenSeatRow key={table.id} world={world} table={table} />
                ))}
              </RowList>
            ) : (
              <EmptyState icon={IconChair} title="Every seat is taken" body="Open a table and invite a friend." action={newTable} />
            ))}
          {view === 'live' &&
            (live.length ? (
              <RowList>
                {live.map((table) => (
                  <LiveTableRow key={table.id} world={world} table={table} />
                ))}
              </RowList>
            ) : (
              <EmptyState icon={IconLive} title="No games underway" body="Two practice partners can play a hand for you to watch."
                action={<button type="button" className="fs-btn fs-btn-sm" onClick={watchBotGame}>Watch a bot game</button>} />
            ))}
          {view === 'mine' &&
            (mine.length ? (
              <RowList>
                {mine.map((table) => (
                  <MyTableRow key={table.id} world={world} table={table} />
                ))}
              </RowList>
            ) : (
              <EmptyState icon={IconUser} title="No active tables" body="Take an open seat or start a table of your own." action={newTable} />
            ))}
      </TableDirectory>
      {creating && <CreateTableSheet onClose={() => setCreating(false)} />}
    </>
  )
}
