import { useLayoutEffect, useRef, useState } from 'react'
import type { ClubApi } from '../mvp/api'
import { MatchHistory } from '../mvp/MatchHistory'
import { ClubDialog } from '../mvp/ui'
import { MatchHistoryRow, type ArchiveEntry } from './MatchHistoryRow'
import { MatchReview } from './MatchReview'

type ArchiveSource = { api: ClubApi; practice?: never } | { api?: never; practice: ArchiveEntry[] }

export function MatchArchive({ api, practice, initialMatch, onClose }: ArchiveSource & {
  initialMatch?: ArchiveEntry
  onClose: () => void
}) {
  const [selected, setSelected] = useState(initialMatch)
  const list = useRef<HTMLDivElement>(null)
  const lastEntry = useRef<HTMLElement | null>(null)
  const listScroll = useRef(0)

  function open(entry: ArchiveEntry) {
    lastEntry.current = list.current?.querySelector<HTMLButtonElement>(`button[data-match-id="${CSS.escape(entry.record.id)}"]`) ?? null
    listScroll.current = list.current?.parentElement?.scrollTop ?? 0
    setSelected(entry)
  }
  useLayoutEffect(() => {
    if (!lastEntry.current || !list.current) return
    const scroll = list.current.parentElement
    if (scroll) scroll.scrollTop = selected ? 0 : listScroll.current
    if (selected) list.current.closest('dialog')?.querySelector<HTMLButtonElement>('header button')?.focus({ preventScroll: true })
    else lastEntry.current.focus({ preventScroll: true })
  }, [selected])

  return <ClubDialog className={selected ? 'match-archive-dialog match-archive-detail' : 'match-archive-dialog'} title={selected ? 'Match details' : 'Match history'}
    backLabel={selected && !initialMatch ? 'Back to match history' : 'Back to profile'}
    onClose={selected && !initialMatch ? () => setSelected(undefined) : onClose}>
    {!initialMatch && <div ref={list} hidden={Boolean(selected)} className="fs-match-index">
      {api ? <MatchHistory api={api} onOpen={open} /> : practice?.length
        ? <div className="fs-match-list">{practice.map(entry =>
          <MatchHistoryRow key={entry.record.id} {...entry} onOpen={() => open(entry)} />)}</div>
        : <p className="fs-match-empty">Finish a practice game to see your cards and score here.</p>}
    </div>}
    {selected && <MatchReview key={selected.record.id} {...selected} api={api} />}
  </ClubDialog>
}
