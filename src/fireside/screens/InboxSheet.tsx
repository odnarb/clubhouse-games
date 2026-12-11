import { acceptFriend, acceptInvite, declineFriend, declineInvite, useWorld } from '../../online/world'
import { IconBell } from '../icons'
import { Sheet } from '../ui'
import { InboxContent } from './InboxContent'

export function InboxSheet({ onClose }: { onClose: () => void }) {
  const world = useWorld()
  return (
    <Sheet title="Inbox" icon={IconBell} onClose={onClose}>
      <InboxContent
        tables={world.invites.map(invite => {
          const person = world.people[invite.from]
          const table = world.tables[invite.tableId]
          return {
            id: invite.id, person, title: `${person.first} invited you`,
            detail: table ? `${table.name} · to ${table.target}` : 'Table invitation',
            action: 'Join table', onAction: () => { onClose(); acceptInvite(invite.id) },
            onDismiss: () => declineInvite(invite.id),
          }
        })}
        requests={world.incoming.map(id => {
          const person = world.people[id]
          return {
            id, person, title: person.name, detail: `${person.place} · rated ${person.rating}`,
            action: 'Accept', onAction: () => acceptFriend(id), onDismiss: () => declineFriend(id),
          }
        })}
      />
    </Sheet>
  )
}
