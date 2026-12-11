import { useEffect, useRef, type ReactNode } from 'react'
import { ClubDialog } from '../../mvp/ui'

export function CloseWaitingAction({ quick, onClick, disabled }: { quick?: boolean; onClick: () => void; disabled?: boolean }) {
  return <button type="button" className="fs-btn fs-btn-ghost fs-table-primary" aria-haspopup="dialog" disabled={disabled} onClick={onClick}>
    {quick ? 'Cancel search' : 'Close table'}
  </button>
}

export function TableExitConfirmation({ kind, tableName, opponentName, elimination, quickMatch, onCancel, onDismiss = onCancel, onConfirm, disabled, busy, children }: {
  kind: 'close' | 'forfeit'
  tableName: string
  opponentName?: string
  elimination?: boolean
  quickMatch?: boolean
  onCancel: () => void
  onDismiss?: () => void
  onConfirm: () => void
  disabled?: boolean
  busy?: boolean
  children?: ReactNode
}) {
  const keep = useRef<HTMLButtonElement>(null)
  useEffect(() => { keep.current?.focus({ preventScroll: true }) }, [])
  const forfeiting = kind === 'forfeit'
  const title = forfeiting
    ? quickMatch ? 'Leave this quick match?' : 'Forfeit this game?'
    : quickMatch ? 'Cancel quick match?' : 'Close this table?'
  return (
    <ClubDialog className="club-exit-dialog" title={title}
      onClose={() => { if (!busy) onDismiss() }}>
      <p>{forfeiting
        ? `${quickMatch ? 'Leaving' : 'Forfeiting the game at ' + tableName} gives ${opponentName || 'your opponent'} the win and records a loss for you.`
        : quickMatch ? 'The search will end. No loss is recorded.'
          : `Closing ${tableName} removes the open seat and cancels its invitations.`}
        {forfeiting && elimination && ' This loss counts toward elimination.'}</p>
      {children}
      <div className="club-exit-actions">
        <button type="button" className="fs-btn fs-btn-sm min-h-12" ref={keep} disabled={busy} onClick={onCancel}>
          {forfeiting ? 'Keep playing' : quickMatch ? 'Keep waiting' : 'Keep table open'}
        </button>
        <button type="button" className="club-exit-confirm" disabled={disabled || busy} onClick={onConfirm}>
          {busy ? (forfeiting ? 'Forfeiting…' : 'Closing…') : forfeiting
            ? quickMatch ? 'Forfeit and leave' : 'Forfeit game'
            : quickMatch ? 'Cancel search' : 'Close table'}
        </button>
      </div>
    </ClubDialog>
  )
}
