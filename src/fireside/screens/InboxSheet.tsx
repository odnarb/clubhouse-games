import { acceptFriend, acceptInvite, declineFriend, declineInvite, useWorld } from '../../online/world'
import { IconBell, IconCheck, IconFriends, IconSend, IconTables, IconX } from '../icons'
import { Avatar, EmptyState, RowList, SectionTitle, Sheet } from '../ui'

export function InboxSheet({ onClose }: { onClose: () => void }) {
  const world = useWorld()
  const empty = !world.invites.length && !world.incoming.length
  return (
    <Sheet title="Inbox" icon={IconBell} onClose={onClose}>
      {empty && <EmptyState icon={IconBell} title="All quiet by the fire" body="Table invitations and friend requests land here." />}
      {world.invites.length > 0 && (
        <>
          <SectionTitle icon={IconTables}>Table invitations</SectionTitle>
          <RowList>
            {world.invites.map((invite) => {
              const from = world.people[invite.from]
              const table = world.tables[invite.tableId]
              return (
                <div key={invite.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar person={from} size={42} presence="online" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17.5px] font-semibold leading-tight">{from.first} invited you</p>
                    <p className="truncate text-[14px] italic text-ivory/55">
                      {table?.name} · to {table?.target}
                    </p>
                  </div>
                  <button type="button" className="fs-icon-btn size-[34px]" aria-label="Pass" onClick={() => declineInvite(invite.id)}>
                    <IconX className="size-4" />
                  </button>
                  <button
                    type="button"
                    className="fs-btn fs-btn-sm"
                    onClick={() => {
                      onClose()
                      acceptInvite(invite.id)
                    }}
                  >
                    <IconSend className="size-3.5" />
                    Join
                  </button>
                </div>
              )
            })}
          </RowList>
        </>
      )}
      {world.incoming.length > 0 && (
        <>
          <SectionTitle icon={IconFriends}>Friend requests</SectionTitle>
          <RowList>
            {world.incoming.map((id) => {
              const person = world.people[id]
              return (
                <div key={id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar person={person} size={42} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17.5px] font-semibold leading-tight">{person.name}</p>
                    <p className="truncate text-[14px] italic text-ivory/55">
                      {person.place} · rated {person.rating}
                    </p>
                  </div>
                  <button type="button" className="fs-icon-btn size-[34px]" aria-label={`Ignore ${person.first}`} onClick={() => declineFriend(id)}>
                    <IconX className="size-4" />
                  </button>
                  <button type="button" className="fs-btn fs-btn-sm gap-1.5" onClick={() => acceptFriend(id)}>
                    <IconCheck className="size-3.5" />
                    Accept
                  </button>
                </div>
              )
            })}
          </RowList>
        </>
      )}
    </Sheet>
  )
}
