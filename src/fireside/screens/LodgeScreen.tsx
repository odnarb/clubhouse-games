import { useState, type ReactNode } from 'react'
import cabin from '../../assets/fireside/cabin.webp'
import { scoreOf } from '../../game/engine'
import {
  ME_ID,
  mySeat,
  needsMe,
  openScreen,
  openTab,
  playWith,
  presenceOf,
  quickMatch,
  tableFor,
  useWorld,
  type Table,
  type World,
} from '../../online/world'
import {
  IconBell,
  IconBolt,
  IconEye,
  IconFlag,
  IconFlame,
  IconFriends,
  IconLive,
  IconPlay,
  IconPlus,
  IconSend,
  IconTables,
  IconTrophy,
  PegGlyph,
} from '../icons'
import { Avatar, Chip, LiveTableRow, Meta, MyTableRow, RowList, SectionTitle, TextAction, TourneyCard, Wordmark } from '../ui'
import { InboxSheet } from './InboxSheet'
import { CreateTableSheet } from './TablesScreen'

function ActionTile({ icon, title, detail, onClick }: { icon: ReactNode; title: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="fs-felt-panel flex flex-col items-start gap-3 p-4 text-left transition-transform active:scale-[0.985]">
      <span className="grid size-10 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffefbb,#d4a046_45%,#7d5216_92%)] text-[#3a2408] shadow-[0_4px_10px_rgb(0_0_0/0.5)]">
        {icon}
      </span>
      <span>
        <span className="block text-[21px] font-semibold leading-tight">{title}</span>
        <span className="fs-caps mt-1 block text-[8.5px] text-ivory/60">{detail}</span>
      </span>
    </button>
  )
}

/** The game waiting on you, front and centre. */
function ResumeCard({ world, table }: { world: World; table: Table }) {
  const opponent = table.seats.opp ? world.people[table.seats.opp] : undefined
  const game = table.game
  return (
    <button
      type="button"
      onClick={() => openScreen({ kind: 'table', id: table.id })}
      className="fs-felt-panel mt-3 flex w-full items-center gap-3 p-3.5 text-left transition-transform active:scale-[0.99]"
      aria-label={`Resume ${table.name}`}
    >
      <Avatar person={opponent} size={48} presence="online" />
      <div className="min-w-0 flex-1">
        <Chip tone="live">Your turn</Chip>
        <p className="mt-1 truncate text-[19px] font-semibold leading-tight">{table.name}</p>
        <Meta
          items={[
            { icon: IconFriends, text: `vs ${opponent?.first ?? 'Guest'}` },
            { icon: IconFlag, text: `to ${table.target}` },
          ]}
        />
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {game && (
          <span className="fs-gilt font-garamond text-[20px] font-bold leading-none">
            {scoreOf(game, 'you')}–{scoreOf(game, 'opp')}
          </span>
        )}
        <span className="grid size-10 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffefbb,#d4a046_45%,#7d5216_92%)] text-[#3a2408] shadow-[0_4px_10px_rgb(0_0_0/0.5)]">
          <IconPlay className="size-[18px] translate-x-[1px]" />
        </span>
      </div>
    </button>
  )
}

export function LodgeScreen() {
  const world = useWorld()
  const [sheet, setSheet] = useState<'create' | 'inbox' | null>(null)
  const me = world.people[ME_ID]
  const tables = Object.values(world.tables)
  const mine = tables.filter((t) => mySeat(t) && t.status !== 'finished')
  const resume = mine.find(needsMe)
  const others = mine.filter((t) => t !== resume)
  const live = tables.filter((t) => t.status === 'playing' && !mySeat(t) && t.visibility !== 'private')
  const friends = world.friends.map((id) => world.people[id])
  const around = friends.filter((f) => presenceOf(world, f.id) !== 'offline').length
  const inbox = world.invites.length + world.incoming.length
  const hour = new Date().getHours()
  const greeting = hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 17 ? 'Good afternoon' : 'Good evening'
  const featured = world.tournaments['fireside-friday'] ?? Object.values(world.tournaments)[0]

  return (
    <div className="pb-8">
      <div className="relative h-[300px] overflow-hidden">
        <img src={cabin} alt="" className="absolute inset-0 h-full w-full object-cover object-[74%_42%]" draggable={false} />
        <div className="absolute inset-0 bg-gradient-to-b from-[rgb(20_11_6/0.78)] via-[rgb(20_11_6/0.12)] to-[#140b06]" />
        <div className="fs-firelight" />
        <div className="relative flex items-center justify-between px-5" style={{ paddingTop: 'calc(var(--safe-top) + 6px)' }}>
          <div className="flex items-center gap-2">
            <PegGlyph className="h-6 w-auto text-brass-hi" />
            <Wordmark size={27} />
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" className="fs-icon-btn relative bg-black/30" aria-label={`Inbox, ${inbox} new`} onClick={() => setSheet('inbox')}>
              <IconBell className="size-5" />
              {inbox > 0 && (
                <span className="fs-badge" style={{ left: 'auto', right: -4, top: -4 }}>
                  {inbox}
                </span>
              )}
            </button>
            <button type="button" onClick={() => openTab('you')} aria-label="Your profile">
              <Avatar person={me} size={38} />
            </button>
          </div>
        </div>
        <div className="absolute inset-x-5 bottom-[58px]">
          <h1 className="font-garamond text-[40px] font-semibold leading-none">
            {greeting},
            <br />
            {me.first}.
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-[16.5px] italic text-ivory/75">
            <IconFlame className="size-4 text-brass-hi" />
            The fire’s lit · {around} friends by the fire
          </p>
        </div>
      </div>

      <div className="relative z-10 -mt-10 px-5">
        <div className="grid grid-cols-2 gap-3">
          <ActionTile icon={<IconBolt className="size-5" />} title="Quick match" detail="Play a bot · to 121" onClick={quickMatch} />
          <ActionTile icon={<IconPlus className="size-5" />} title="New table" detail="Choose your game" onClick={() => setSheet('create')} />
        </div>
        <p className="mt-3 text-center text-[14px] italic leading-snug text-ivory/65">Offline POC · Bot opponents · Demo friends and chat</p>

        {resume && <ResumeCard world={world} table={resume} />}

        {others.length > 0 && (
          <>
            <SectionTitle icon={IconTables}>Your tables</SectionTitle>
            <RowList>
              {others.map((table) => (
                <MyTableRow key={table.id} world={world} table={table} />
              ))}
            </RowList>
          </>
        )}

        <SectionTitle icon={IconFlame} action={<TextAction onClick={() => openTab('friends')}>All</TextAction>}>
          By the fire
        </SectionTitle>
        <div className="fs-scroll -mx-5 flex gap-4 overflow-x-auto px-5 pb-1">
          {friends.map((friend) => {
            const presence = presenceOf(world, friend.id)
            const table = tableFor(world, friend.id)
            return (
              <div key={friend.id} className="flex w-[64px] shrink-0 flex-col items-center gap-1.5">
                <Avatar person={friend} size={58} presence={presence} />
                <span className="w-full truncate text-center text-[15px] font-semibold leading-none">{friend.first}</span>
                {presence === 'online' ? (
                  <button type="button" className="fs-caps flex items-center gap-1 text-[8.5px] text-brass-hi" onClick={() => playWith(friend.id)}>
                    <IconSend className="size-3" />
                    Invite
                  </button>
                ) : presence === 'playing' && table?.spectators ? (
                  <button
                    type="button"
                    className="fs-caps flex items-center gap-1 text-[8.5px] text-brass-hi"
                    onClick={() => openScreen({ kind: 'table', id: table.id })}
                  >
                    <IconEye className="size-3" />
                    Watch
                  </button>
                ) : (
                  <span className="fs-caps text-[8.5px] text-ivory/40">{presence === 'playing' ? 'Busy' : presence}</span>
                )}
              </div>
            )
          })}
        </div>

        <SectionTitle icon={IconLive} action={<TextAction onClick={() => openTab('tables')}>All</TextAction>}>
          Live tables
        </SectionTitle>
        <RowList>
          {live.slice(0, 3).map((table) => (
            <LiveTableRow key={table.id} world={world} table={table} />
          ))}
        </RowList>

        {featured && (
          <>
            <SectionTitle icon={IconTrophy} action={<TextAction onClick={() => openTab('tourneys')}>All</TextAction>}>
              Tonight
            </SectionTitle>
            <TourneyCard world={world} tourney={featured} />
          </>
        )}
      </div>

      {sheet === 'create' && <CreateTableSheet onClose={() => setSheet(null)} />}
      {sheet === 'inbox' && <InboxSheet onClose={() => setSheet(null)} />}
    </div>
  )
}
