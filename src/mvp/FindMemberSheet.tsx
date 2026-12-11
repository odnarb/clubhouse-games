import { useCallback, useEffect, useState } from 'react'
import type { Member, SocialSnapshot } from '../../shared/protocol'
import { secondaryHandle } from '../member-labels'
import { IconSearch } from '../fireside/icons'
import { Avatar, EmptyState, memberPortrait, RowList } from '../fireside/ui'
import { FindPlayersSheet } from '../fireside/screens/FindPlayers'
import { ClubApi } from './api'
import { ErrorNotice, useRemote } from './ui'
import { useRetryableAction } from './useRetryableAction'

export function FindMemberSheet({ api, memberId, social, blocked, onClose, onProfile, onSent }: {
  api: ClubApi
  memberId: string
  social: SocialSnapshot | null
  blocked: string[]
  onClose: () => void
  onProfile: (member: Member) => void
  onSent: () => void
}) {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [relationships, setRelationships] = useState<Record<string, 'friend' | 'sent'>>({})
  const handle = query.trim().replace(/^@/, '').toLowerCase()
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(handle), 250)
    return () => clearTimeout(timer)
  }, [handle])
  const load = useCallback((signal: AbortSignal) =>
    api.request<{ members: Member[] }>(`/api/members?q=${encodeURIComponent(debounced)}`, { signal }), [api, debounced])
  const search = useRemote(handle.length >= 2 && handle === debounced ? load : null)
  const results = search.data?.members.filter(person => person.id !== memberId && !blocked.includes(person.id))
  const request = useRetryableAction()
  return <FindPlayersSheet handlesOnly query={query} onQuery={setQuery} onClose={onClose}>
    <ErrorNotice message={search.error} onRetry={search.refresh} />
    <ErrorNotice message={request.error} onRetry={request.canRetry ? () => void request.retry() : undefined} />
    {handle.length < 2 ? <p className="text-[16px] italic text-ivory/65">Enter at least two characters of a player’s handle.</p>
      : !results && !search.error ? <p role="status">Finding players…</p>
      : results?.length ? <RowList>
        {results.map(person => {
          const isFriend = relationships[person.id] === 'friend' || social?.friends.some(friend => friend.id === person.id)
          const pending = relationships[person.id] === 'sent' || social?.outgoing.some(item => item.to.id === person.id)
          const incoming = social?.incoming.find(item => item.from.id === person.id)
          const handleDetail = secondaryHandle(person)
          return <div key={person.id} className="flex items-center gap-3 px-4 py-2.5">
            <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-1 text-left" onClick={() => onProfile(person)}>
              <Avatar person={memberPortrait(person)} size={40} />
              <span className="min-w-0"><strong className="block truncate text-[17px]">{person.displayName}</strong>
                {handleDetail && <span className="block truncate text-[14px] italic text-ivory/60">{handleDetail}</span>}</span>
            </button>
            <button type="button" className="fs-btn fs-btn-sm" disabled={!social || request.busy || isFriend || pending}
              onClick={() => {
                const path = incoming ? `/api/friend-requests/${encodeURIComponent(incoming.id)}/respond` : '/api/friend-requests'
                void request.run(() => api.request(path, { method: 'POST', body: incoming ? { accept: true } : { memberId: person.id } }),
                  () => { setRelationships(previous => ({ ...previous, [person.id]: incoming ? 'friend' : 'sent' })); onSent() })
              }}>{isFriend ? 'Friends' : pending ? 'Sent' : incoming ? 'Accept' : 'Add'}</button>
          </div>
        })}
      </RowList> : results && <EmptyState icon={IconSearch} title="No players found" body="Try the beginning of their handle." />}
  </FindPlayersSheet>
}
