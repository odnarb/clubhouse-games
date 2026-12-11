import { useState } from 'react'
import type { SeatRecovery } from '../../shared/protocol'
import { ClubApi, requestId } from './api'
import { ErrorNotice } from './ui'
import { useRetryableAction } from './useRetryableAction'

export function SeatRecoveryNotice({ api, tableId, recovery, missing, present, onRefresh }: {
  api: ClubApi; tableId: string; recovery: SeatRecovery; missing: string; present: string; onRefresh: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const operation = useRetryableAction()
  const seconds = recovery.remainingSeconds
  const remaining = seconds === null ? '' : Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  const resolve = () => {
    const body = { requestId: requestId(), absent: recovery.absent, deadline: recovery.deadline }
    void operation.run(async () => {
      try { return await api.request('/api/tables/' + encodeURIComponent(tableId) + '/resolve-absence', { method: 'POST', body }) }
      finally { onRefresh() }
    }, () => setConfirm(false))
  }
  return <section className="club-recovery-notice" aria-label="Seat connection">
    <strong>{missing} lost contact.</strong>{' '}
    <span>{seconds === null ? 'Their seat is held.' : seconds > 0
      ? <>Seat held for <time>{remaining}</time>.</> : 'The reconnect period has ended.'}</span>
    {recovery.canResolve && (confirm ? <div>
      <p>Award this match to {present} and update the bracket?</p>
      <button className="fs-btn fs-btn-sm" disabled={operation.busy} onClick={operation.canRetry ? () => void operation.retry() : resolve}>Award match</button>
      <button className="club-text-button" disabled={operation.busy} onClick={() => setConfirm(false)}>Keep waiting</button>
    </div> : <button className="club-text-button" onClick={() => setConfirm(true)}>Resolve match…</button>)}
    <ErrorNotice message={operation.error} />
  </section>
}
