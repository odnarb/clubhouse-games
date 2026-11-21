import { useState } from 'react'
import {
  createTable,
  ME_ID,
  mySeat,
  openScreen,
  presenceOf,
  quickMatch,
  useWorld,
  type GameLength,
  type Visibility,
} from '../../online/world'
import { IconBolt, IconChair, IconCheck, IconEye, IconFlag, IconFriends, IconLive, IconPlus, IconSend, IconTables, IconUser } from '../icons'
import {
  AppBar,
  Avatar,
  EmptyState,
  Field,
  LiveTableRow,
  MyTableRow,
  OpenSeatRow,
  PRESENCE,
  RowList,
  Segmented,
  Sheet,
  ToggleRow,
  VISIBILITY,
} from '../ui'

export function CreateTableSheet({ onClose, invite: preset = [] }: { onClose: () => void; invite?: string[] }) {
  const world = useWorld()
  const me = world.people[ME_ID]
  const [name, setName] = useState(`${me.first}’s table`)
  const [target, setTarget] = useState<GameLength>(121)
  const [visibility, setVisibility] = useState<Visibility>('friends')
  const [spectators, setSpectators] = useState(true)
  const [invite, setInvite] = useState<string[]>(preset)

  const toggle = (id: string) =>
    setInvite((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]))
  const open = () => {
    const id = createTable({ name, target, visibility, spectators, invite })
    onClose()
    openScreen({ kind: 'table', id })
  }

  return (
    <Sheet
      title="New table"
      icon={IconPlus}
      onClose={onClose}
      footer={
        <button type="button" className="fs-btn w-full" onClick={open}>
          {invite.length ? <IconSend className="size-4" /> : <IconChair className="size-4" />}
          {invite.length ? `Open & invite ${invite.length}` : 'Open the table'}
        </button>
      }
    >
      <Field label="Table name" icon={IconTables}>
        <input className="fs-input" value={name} maxLength={28} onChange={(e) => setName(e.target.value)} aria-label="Table name" />
      </Field>
      <Field label="Game length" icon={IconFlag}>
        <Segmented
          label="Game length"
          value={target}
          options={[
            { value: 121, label: 'Full · 121' },
            { value: 61, label: 'Short · 61' },
          ]}
          onChange={setTarget}
        />
      </Field>
      <Field label="Who can sit down" icon={IconChair}>
        <Segmented
          label="Who can sit down"
          value={visibility}
          options={(['public', 'friends', 'private'] as Visibility[]).map((value) => ({
            value,
            label: VISIBILITY[value].label,
            icon: VISIBILITY[value].icon,
          }))}
          onChange={setVisibility}
        />
      </Field>
      <div className="mt-3 border-y border-[rgb(241_211_139/0.12)]">
        <ToggleRow
          icon={IconEye}
          label="Allow spectators"
          hint="Others can watch from the rail. Hands stay hidden."
          checked={spectators}
          onChange={setSpectators}
        />
      </div>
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
                  <span className="block text-[13.5px] italic text-ivory/55">{PRESENCE[presence].label}</span>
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

type View = 'open' | 'live' | 'mine'

export function TablesScreen() {
  const world = useWorld()
  const [view, setView] = useState<View>('open')
  const [creating, setCreating] = useState(false)
  const tables = Object.values(world.tables)
  const open = tables.filter((t) => t.status === 'waiting' && !t.seats.you && t.visibility !== 'private')
  const live = tables.filter((t) => t.status === 'playing' && !mySeat(t) && t.visibility !== 'private')
  const mine = tables
    .filter((t) => mySeat(t))
    .sort((a, b) => (a.status === 'playing' ? -1 : 0) - (b.status === 'playing' ? -1 : 0))

  const newTable = (
    <button type="button" className="fs-btn fs-btn-sm" onClick={() => setCreating(true)}>
      <IconPlus className="size-4" />
      New table
    </button>
  )

  return (
    <div className="pb-8">
      <AppBar
        kicker="The lodge"
        title="Tables"
        right={
          <button type="button" className="fs-btn fs-btn-sm" onClick={() => setCreating(true)}>
            <IconPlus className="size-4" />
            New
          </button>
        }
      />
      <div className="px-5">
        <div className="mt-3">
          <Segmented
            label="Show tables"
            value={view}
            options={[
              { value: 'open', label: `Seats · ${open.length}`, icon: IconChair },
              { value: 'live', label: `Live · ${live.length}`, icon: IconLive },
              { value: 'mine', label: 'Mine', icon: IconUser },
            ]}
            onChange={setView}
          />
        </div>
        <div className="mt-5">
          {view === 'open' &&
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
              <EmptyState icon={IconLive} title="No games underway" body="Check back when the lodge fills up." />
            ))}
          {view === 'mine' &&
            (mine.length ? (
              <RowList>
                {mine.map((table) => (
                  <MyTableRow key={table.id} world={world} table={table} />
                ))}
              </RowList>
            ) : (
              <EmptyState icon={IconUser} title="You haven’t sat down yet" body="Take an open seat or start a table of your own." action={newTable} />
            ))}
        </div>

        <div className="fs-felt-panel mt-6 p-4">
          <p className="text-[19px] font-semibold leading-tight">Can’t find the right game?</p>
          <p className="mt-1 text-[15px] italic leading-snug text-ivory/65">
            Jump into a quick match, or open your own table and choose who sits down and who can watch.
          </p>
          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            <button type="button" className="fs-btn fs-btn-sm h-10" onClick={quickMatch}>
              <IconBolt className="size-4" />
              Quick match
            </button>
            <button type="button" className="fs-btn fs-btn-ghost fs-btn-sm h-10" onClick={() => setCreating(true)}>
              <IconFriends className="size-4" />
              With friends
            </button>
          </div>
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[14px] italic text-ivory/45">
          <IconEye className="size-3.5" />
          Spectators watch from the rail. Hands always stay hidden.
        </p>
      </div>
      {creating && <CreateTableSheet onClose={() => setCreating(false)} />}
    </div>
  )
}
