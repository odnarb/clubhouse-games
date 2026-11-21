import { useState } from 'react'
import { scoreOf } from '../../game/engine'
import {
  acceptFriend,
  declineFriend,
  ME_ID,
  notify,
  openScreen,
  playWith,
  presenceOf,
  requestFriend,
  tableFor,
  useWorld,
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
  IconShare,
  IconStar,
  IconTables,
  IconUserPlus,
  IconX,
} from '../icons'
import { AppBar, Avatar, Chip, EmptyState, Meta, RowList, SectionTitle, Sheet, type Icon } from '../ui'

function FriendRow({ world, person }: { world: World; person: Person }) {
  const presence = presenceOf(world, person.id)
  const table = tableFor(world, person.id)
  const detail =
    presence === 'playing' && table?.game
      ? { icon: IconTables, text: `${table.name} · ${scoreOf(table.game, 'you')}–${scoreOf(table.game, 'opp')}` }
      : presence === 'online'
        ? { icon: IconMapPin, text: person.place }
        : { icon: IconMoon, text: presence === 'away' ? 'Away from the fire' : 'Offline' }
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Avatar person={person} size={44} presence={presence} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[18px] font-semibold leading-tight">{person.name}</p>
        <Meta items={[detail]} />
      </div>
      {presence === 'online' && (
        <button type="button" className="fs-btn fs-btn-sm gap-1.5" onClick={() => playWith(person.id)}>
          <IconPlay className="size-3.5" />
          Play
        </button>
      )}
      {presence === 'playing' &&
        (table?.spectators ? (
          <button type="button" className="fs-btn fs-btn-ghost fs-btn-sm gap-1.5" onClick={() => openScreen({ kind: 'table', id: table.id })}>
            <IconEye className="size-3.5" />
            Watch
          </button>
        ) : (
          <Chip icon={IconLock}>Private</Chip>
        ))}
    </div>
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
    <Sheet title="Find players" icon={IconUserPlus} onClose={onClose}>
      <div className="relative mt-1">
        <IconSearch className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-brass-hi/70" />
        <input
          className="fs-input pl-11"
          placeholder="Search by name or @handle"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search players"
          autoFocus
        />
      </div>
      <div className="mt-4">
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
      </div>
    </Sheet>
  )
}

function shareInvite() {
  notify({ title: 'Demo invitations', body: 'Use Add to try friend requests. Online invitations will be available in a future version.' })
}

export function FriendsScreen() {
  const world = useWorld()
  const [adding, setAdding] = useState(false)
  const friends = world.friends.map((id) => world.people[id])
  const groups: { title: string; icon: Icon; people: Person[] }[] = [
    { title: 'By the fire', icon: IconFlame, people: friends.filter((f) => presenceOf(world, f.id) === 'online') },
    { title: 'At a table', icon: IconTables, people: friends.filter((f) => presenceOf(world, f.id) === 'playing') },
    { title: 'Away', icon: IconMoon, people: friends.filter((f) => ['away', 'offline'].includes(presenceOf(world, f.id))) },
  ]

  return (
    <div className="pb-8">
      <AppBar
        kicker="Your demo circle"
        title="Friends"
        right={
          <button type="button" className="fs-btn fs-btn-sm" onClick={() => setAdding(true)}>
            <IconUserPlus className="size-4" />
            Add
          </button>
        }
      />
      <div className="px-5">
        <button type="button" onClick={() => setAdding(true)} className="fs-input mt-3 flex items-center gap-2.5 text-left text-ivory/45">
          <IconSearch className="size-4 shrink-0 text-brass-hi/70" />
          <span className="truncate text-[17px] italic">Find players by name or @handle</span>
        </button>

        <div className="fs-felt-panel mt-3 flex items-center gap-3 p-3.5">
          <span className="fs-icon-ring">
            <IconShare className="size-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-semibold leading-tight">Try your circle</p>
            <p className="text-[14px] italic leading-snug text-ivory/60">Friends and requests are simulated on this device.</p>
          </div>
          <button type="button" className="fs-btn fs-btn-sm shrink-0 gap-1.5" onClick={shareInvite}>
            <IconShare className="size-3.5" />
            Details
          </button>
        </div>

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
                    <button type="button" className="fs-icon-btn size-[34px]" aria-label={`Ignore ${person.first}`} onClick={() => declineFriend(id)}>
                      <IconX className="size-4" />
                    </button>
                    <button
                      type="button"
                      className="grid size-[34px] place-items-center rounded-full bg-[linear-gradient(180deg,#f6dc9c,#b98431)] text-[#2b1806] shadow-[0_4px_10px_rgb(0_0_0/0.45)]"
                      aria-label={`Accept ${person.first}`}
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
                  <FriendRow key={person.id} world={world} person={person} />
                ))}
              </RowList>
            </div>
          ))}
      </div>
      {adding && <AddFriendSheet onClose={() => setAdding(false)} />}
    </div>
  )
}
