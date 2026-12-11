import type { Member, SocialSnapshot, TableSnapshot } from '../../shared/protocol'
import { secondaryHandle } from '../member-labels'
import { InboxContent } from '../fireside/screens/InboxContent'
import { memberPortrait } from '../fireside/ui'
import { ApiFailure, ClubApi } from './api'
import { ScheduledTime } from './TournamentSchedule'
import { ErrorNotice } from './ui'
import { useRetryableAction } from './useRetryableAction'

export function ConnectedInbox({ api, social, onRefresh, onOpenTable, onOpenTournament, onOpenMember, showEmpty = true }: {
  api: ClubApi
  social: SocialSnapshot
  onRefresh: () => void
  onOpenTable: (id: string) => void
  onOpenTournament: (id: string) => void
  onOpenMember?: (member: Member) => void
  showEmpty?: boolean
}) {
  const operation = useRetryableAction()
  const respond = (kind: 'invites' | 'friend-requests', id: string, accept: boolean, offerId?: string) => {
    const path = `/api/${kind}/${encodeURIComponent(id)}/respond`
    const options = { method: 'POST', body: { accept, ...(offerId && { offerId }) } } as const
    if (kind === 'invites') {
      void operation.run(async () => {
        try { return await api.request<TableSnapshot | null>(path, options) }
        catch (error) {
          if (error instanceof ApiFailure && [403, 404, 409].includes(error.status)) onRefresh()
          throw error
        }
      }, table => {
        onRefresh()
        if (accept && table) onOpenTable(table.id)
      })
    } else void operation.run(() => api.request(path, options), onRefresh)
  }
  return <>
    <ErrorNotice message={operation.error} onRetry={operation.canRetry ? () => void operation.retry() : undefined} />
    <InboxContent busy={operation.busy} showEmpty={showEmpty}
      tables={social.invites.map(invite => ({
        id: invite.id, person: memberPortrait(invite.from), title: `${invite.from.displayName} invited you`, detail: invite.tableName,
        action: 'Accept invite', onAction: () => respond('invites', invite.id, true, invite.offerId), onDismiss: () => respond('invites', invite.id, false, invite.offerId),
      }))}
      requests={social.incoming.map(request => ({
        id: request.id, person: memberPortrait(request.from), title: request.from.displayName, detail: secondaryHandle(request.from),
        action: 'Accept', onAction: () => respond('friend-requests', request.id, true), onDismiss: () => respond('friend-requests', request.id, false),
        onPerson: onOpenMember ? () => onOpenMember(request.from) : undefined,
      }))}
      tournaments={(social.tournamentInvites ?? []).map(event => ({
        id: event.id, title: event.name, detail: <>{event.entrants.length} of {event.size} seats · To {event.target}
          {event.scheduledStartAt && <span className="block"><ScheduledTime at={event.scheduledStartAt} /></span>}</>,
        action: 'View', onAction: () => onOpenTournament(event.id),
      }))}
    />
  </>
}
