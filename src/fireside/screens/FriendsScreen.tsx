import { useState } from 'react'
import { FriendRow } from './FriendRow'
import { FindPlayersButton, FindPlayersSheet } from './FindPlayers'
import { scoreOf } from '../../game/engine'
import {
  acceptFriend,
  canWatchTable,
  declineFriend,
  ME_ID,
  mySeat,
  openScreen,
  playWith,
  presenceOf,
  requestFriend,
  tableFor,
  useWorld,
  watchTable,
  type Person,
  type World,
} from '../../online/world'
import {
  IconCheck,
  IconEye,
  IconFlame,
  IconLock,
  IconMapPin,
  IconMoon,
  IconPlay,
  IconSearch,
  IconStar,
  IconTables,
  IconUserPlus,
  IconX,
} from '../icons'
import { AppBar, Avatar, Chip, EmptyState, Meta, RowList, SectionTitle, type Icon } from '../ui'

function PracticeFriend({ world, person }: { world: World; person: Person }) {
  const presence = presenceOf(world, person.id)
  const table = tableFor(world, person.id)
  const detail =
    presence === 'playing' && table?.game
      ? { icon: IconTables, text: `${table.name} · ${scoreOf(table.game, 'you')}–${scoreOf(table.game, 'opp')}` }
      : presence === 'online'
        ? { icon: IconMapPin, text: person.place }
        : { icon: IconMoon, text: presence === 'away' ? 'Away' : 'Unavailable' }
  return (
    <FriendRow person={person} presence={presence} detail={<Meta items={[detail]} />} action={<>
      {presence === 'online' && (
        <button type="button" className="fs-btn fs-btn-sm gap-1.5" aria-label={`Invite ${person.first} to play`} onClick={() => playWith(person.id)}>
          <IconPlay className="size-3.5" />
          Invite
        </button>
      )}
      {presence === 'playing' &&
        (table && mySeat(table) ? (
          <button type="button" className="fs-btn fs-btn-sm gap-1.5" onClick={() => openScreen({ kind: 'table', id: table.id })}>
            <IconPlay className="size-3.5" />
            Resume
          </button>
        ) : table && canWatchTable(world, table) ? (
          <button type="button" className="fs-btn fs-btn-ghost fs-btn-sm gap-1.5" onClick={() => watchTable(table.id)}>
            <IconEye className="size-3.5" />
            Watch
          </button>
        ) : (
          <Chip icon={IconLock}>Private</Chip>
        ))}
    </>} />
  )
}

function AddFriendSheet({ onClose }: { onClose: () => void }) {
  const world = useWorld()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const results = Object.values(world.people).filter(
    (p) =>
      p.id !== ME_ID &&
      !world.friends.includes(p.id) &&
      (!q || p.name.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q)),
  )
  return (
    <FindPlayersSheet query={query} onQuery={setQuery} onClose={onClose}>
        {results.length ? (
          <RowList>
            {results.map((person) => {
              const requested = world.outgoing.includes(person.id)
              const incoming = world.incoming.includes(person.id)
              return (
                <div key={person.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Avatar person={person} size={40} presence={presenceOf(world, person.id)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17.5px] font-semibold leading-tight">{person.name}</p>
                    <Meta items={[{ icon: IconStar, text: `${person.handle} · ${person.rating}` }]} />
                  </div>
                  {requested ? (
                    <Chip icon={IconCheck} tone="brass">
                      Sent
                    </Chip>
                  ) : incoming ? (
                    <button type="button" className="fs-btn fs-btn-sm gap-1.5" onClick={() => acceptFriend(person.id)}>
                      <IconCheck className="size-3.5" />
                      Accept
                    </button>
                  ) : (
                    <button type="button" className="fs-btn fs-btn-ghost fs-btn-sm gap-1.5" onClick={() => requestFriend(person.id)}>
                      <IconUserPlus className="size-3.5" />
                      Add
                    </button>
                  )}
                </div>
              )
            })}
          </RowList>
        ) : (
          <EmptyState icon={IconSearch} title="No one by that name" body="Try a first name or an @handle." />
        )}
    </FindPlayersSheet>
  )
}

export function FriendsScreen() {
  const world = useWorld()
  const [adding, setAdding] = useState(false)
  const friends = world.friends.map((id) => world.people[id])
  const groups: { title: string; icon: Icon; people: Person[] }[] = [
    { title: 'Available to practice', icon: IconFlame, people: friends.filter((f) => presenceOf(world, f.id) === 'online') },
    { title: 'At a table', icon: IconTables, people: friends.filter((f) => presenceOf(world, f.id) === 'playing') },
    { title: 'Unavailable', icon: IconMoon, people: friends.filter((f) => ['away', 'offline'].includes(presenceOf(world, f.id))) },
  ]

  return (
    <div className="fs-friends-screen pb-8">
      <AppBar title="Friends" />
      <div className="px-5">
        <FindPlayersButton onClick={() => setAdding(true)} />

        <p className="mt-3 text-[15px] italic text-ivory/65">These practice partners play on this device.</p>

        {world.incoming.length > 0 && (
          <>
            <SectionTitle icon={IconUserPlus}>Requests · {world.incoming.length}</SectionTitle>
            <RowList>
              {world.incoming.map((id) => {
                const person = world.people[id]
                return (
                  <div key={id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar person={person} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[18px] font-semibold leading-tight">{person.name}</p>
                      <Meta items={[{ icon: IconStar, text: `Rated ${person.rating} · ${person.place}` }]} />
                    </div>
                    <button type="button" className="fs-icon-btn" aria-label={`Decline request from ${person.first}`} onClick={() => declineFriend(id)}>
                      <IconX className="size-4" />
                    </button>
                    <button
                      type="button"
                      className="grid size-12 shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#f6dc9c,#b98431)] text-[#2b1806] shadow-[0_4px_10px_rgb(0_0_0/0.45)]"
                      aria-label={`Accept request from ${person.first}`}
                      onClick={() => acceptFriend(id)}
                    >
                      <IconCheck className="size-4" />
                    </button>
                  </div>
                )
              })}
            </RowList>
          </>
        )}
        {world.outgoing.length > 0 && (
          <p className="mt-4 flex items-center gap-1.5 text-[14.5px] italic text-ivory/55">
            <IconCheck className="size-3.5 text-brass-hi/80" />
            Waiting to hear back from {world.outgoing.map((id) => world.people[id].first).join(', ')}.
          </p>
        )}
        {groups
          .filter((group) => group.people.length)
          .map((group) => (
            <div key={group.title}>
              <SectionTitle icon={group.icon}>
                {group.title} · {group.people.length}
              </SectionTitle>
              <RowList>
                {group.people.map((person) => (
                  <PracticeFriend key={person.id} world={world} person={person} />
                ))}
              </RowList>
            </div>
          ))}
      </div>
      {adding && <AddFriendSheet onClose={() => setAdding(false)} />}
    </div>
  )
}
