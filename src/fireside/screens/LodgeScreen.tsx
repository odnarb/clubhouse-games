import { useState } from 'react'
import { LodgeLayout, LodgeProfileButton, ResumeCard } from '../LodgeLayout'
import { scoreOf } from '../../game/engine'
import {
  ME_ID,
  activePersonalTables,
  canWatchTable,
  mySeat,
  needsMe,
  openScreen,
  openTab,
  playWith,
  presenceOf,
  quickMatch,
  tableFor,
  watchTable,
  useWorld,
} from '../../online/world'
import {
  IconEye,
  IconFlame,
  IconLive,
  IconPlay,
  IconSend,
  IconTables,
  IconTrophy,
} from '../icons'
import { Avatar, LiveTableRow, MyTableRow, practiceAvailability, RowList, SectionTitle, TextAction, TourneyCard } from '../ui'
import { InboxSheet } from './InboxSheet'
import { CreateTableSheet } from './TablesScreen'

export function LodgeScreen() {
  const world = useWorld()
  const [sheet, setSheet] = useState<'create' | 'inbox' | null>(null)
  const me = world.people[ME_ID]
  const tables = Object.values(world.tables)
  const mine = activePersonalTables(world)
  const resume = mine.find(needsMe)
  const others = mine.filter((t) => t !== resume)
  const live = tables.filter((t) => t.status === 'playing' && !mySeat(t) && t.visibility !== 'private')
  const friends = world.friends.map((id) => world.people[id])
  const inbox = world.invites.length + world.incoming.length
  const featured = world.tournaments['fireside-friday'] ?? Object.values(world.tournaments)[0]

  return (
    <>
      <LodgeLayout firstName={me.handle ? me.first : undefined} presenceLabel="Offline practice" inbox={inbox}
        onInbox={() => setSheet('inbox')} profileButton={
          <LodgeProfileButton person={me} status="offline" onOpen={() => openTab('you')} />
        } quickDetail="Bot · 121 points" onQuickMatch={quickMatch} onCreate={() => setSheet('create')}>
        {resume && <ResumeCard name={resume.name} status="Your turn" target={resume.target}
          opponent={resume.seats.opp ? world.people[resume.seats.opp] : undefined}
          score={resume.game ? `${scoreOf(resume.game, 'you')}–${scoreOf(resume.game, 'opp')}` : undefined}
          onOpen={() => openScreen({ kind: 'table', id: resume.id })} />}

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

        <SectionTitle icon={IconFlame} action={<TextAction onClick={() => openTab('friends')}>All friends</TextAction>}>
          Practice partners
        </SectionTitle>
        <div className="fs-lodge-friends fs-scroll -mx-5 flex gap-4 overflow-x-auto px-5 pb-1">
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
                ) : table && mySeat(table) ? (
                  <button type="button" className="fs-caps flex items-center gap-1 text-[8.5px] text-brass-hi"
                    onClick={() => openScreen({ kind: 'table', id: table.id })}>
                    <IconPlay className="size-3" /> Resume
                  </button>
                ) : table && canWatchTable(world, table) ? (
                  <button
                    type="button"
                    className="fs-caps flex items-center gap-1 text-[8.5px] text-brass-hi"
                    onClick={() => watchTable(table.id)}
                  >
                    <IconEye className="size-3" />
                    Watch
                  </button>
                ) : (
                  <span className="fs-caps text-[8.5px] text-ivory/75">{presence === 'playing' ? 'Busy' : practiceAvailability[presence]}</span>
                )}
              </div>
            )
          })}
        </div>

        <SectionTitle icon={IconLive} action={<TextAction onClick={() => openTab('tables', 'live')}>Watch games</TextAction>}>
          Live tables
        </SectionTitle>
        <RowList>
          {live.slice(0, 3).map((table) => (
            <LiveTableRow key={table.id} world={world} table={table} />
          ))}
        </RowList>

        {featured && (
          <>
            <SectionTitle icon={IconTrophy} action={<TextAction onClick={() => openTab('tourneys')}>All events</TextAction>}>
              Tournament
            </SectionTitle>
            <TourneyCard world={world} tourney={featured} />
          </>
        )}
      </LodgeLayout>

      {sheet === 'create' && <CreateTableSheet onClose={() => setSheet(null)} />}
      {sheet === 'inbox' && <InboxSheet onClose={() => setSheet(null)} />}
    </>
  )
}
