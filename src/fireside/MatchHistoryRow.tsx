import type { MatchRecord } from '../../shared/protocol'
import type { GameRecord } from '../online/world'
import { IconChevronRight } from './icons'
import { MatchResult } from './MatchResult'
import { PlayingCard } from './cards'
import { matchPreviewCards } from '../game/match-preview'

export type ArchiveEntry = { record: GameRecord | MatchRecord; opponentName: string }

export function MatchHistoryRow({ record, opponentName, onOpen }: ArchiveEntry & { onOpen?: () => void }) {
  const date = record.completedAt
    ? new Date(record.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : 'when' in record && record.when !== 'Just now' ? record.when : ''
  let context = 'Practice'
  if ('tableId' in record) {
    context = record.matchType === 'rated' ? 'Rated' : record.matchType === 'casual' ? 'Casual' : 'Online game'
  } else if (record.event) context = record.event
  const detail = [date, context, record.reason === 'disconnect' ? 'Reconnect period expired' : record.reason === 'forfeit' ? 'Forfeit' : '', record.skunk ? 'Skunk' : ''].filter(Boolean).join(' · ')
  let preview = 'gameNo' in record ? record.previewCards : matchPreviewCards(record.scorecard)
  if (!preview?.length && 'practiceHands' in record) preview = record.practiceHands?.find(hand => hand.kept.length)?.kept
  const hasPreview = Boolean(onOpen && preview?.length)
  const result = record.won ? 'Win' : 'Loss'
  const content = <>
    <MatchResult won={record.won} compact />
    <span className="fs-match-row-copy">
      <strong>{opponentName}</strong>
      <small>{detail}</small>
    </span>
    <span className="fs-match-row-score">{record.you}–{record.them}</span>
    {onOpen && <IconChevronRight className="fs-match-row-arrow" aria-hidden />}
    {hasPreview && <span className="fs-match-preview" aria-hidden>
      {preview?.slice(0, 3).map(card => <PlayingCard key={card.id} card={card} width="var(--match-preview-width)" />)}
    </span>}
  </>
  return onOpen
    ? <button type="button" className="fs-match-row" data-match-id={record.id} data-preview={hasPreview}
        aria-label={`View match against ${opponentName}. ${result}, ${record.you} to ${record.them}. ${detail}`} onClick={onOpen}>{content}</button>
    : <div className="fs-match-row">{content}</div>
}
