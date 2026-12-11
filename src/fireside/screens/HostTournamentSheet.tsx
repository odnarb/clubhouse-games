import { useId, type ReactNode } from 'react'
import type { TournamentRules } from '../../../shared/table-rules'
import type { TournamentElimination } from '../../../shared/tournament-bracket'
import { IconBracket, IconEye, IconFlag, IconTrophy } from '../icons'
import { TournamentRuleFields } from '../TournamentRuleFields'
import { Field, Segmented, Sheet, ToggleRow } from '../ui'

export function HostTournamentSheet({ name, onName, maxName = 40, minName = 3, players, elimination, onElimination, target, onTarget, spectators,
  onSpectators, rules, onRules, onClose, onSubmit, busy = false, children, error }: {
  name: string
  onName: (name: string) => void
  maxName?: number
  minName?: number
  players: ReactNode
  elimination: TournamentElimination
  onElimination: (value: TournamentElimination) => void
  target: 61 | 121
  onTarget: (target: 61 | 121) => void
  spectators: boolean
  onSpectators: (value: boolean) => void
  rules: TournamentRules
  onRules: (rules: TournamentRules) => void
  onClose: () => void
  onSubmit: () => void
  busy?: boolean
  children?: ReactNode
  error?: ReactNode
}) {
  const form = useId()
  return <Sheet title="Host a tournament" icon={IconTrophy} onClose={onClose} footer={
    <button type="submit" form={form} disabled={busy || name.trim().length < minName} className="fs-btn fs-tournament-submit w-full">
      <IconTrophy className="size-4" />{busy ? 'Opening…' : 'Open registration'}
    </button>
  }>
    <form id={form} className="fs-tournament-form" onSubmit={event => { event.preventDefault(); if (!busy) onSubmit() }}>
      {error}
      <Field label="Name" icon={IconTrophy}>
        <input className="fs-input" data-setting-field value={name} onChange={event => onName(event.target.value)} maxLength={maxName}
          minLength={minName} required aria-label="Tournament name" />
      </Field>
      {players}
      <Field label="Elimination" icon={IconBracket}>
        <Segmented label="Elimination format" value={elimination} onChange={onElimination}
          options={[{ value: 'single', label: 'Single', ariaLabel: 'Single elimination' }, { value: 'double', label: 'Double', ariaLabel: 'Double elimination' }]} />
        <p className="tour-field-note">
          {elimination === 'double' ? 'Keep playing after your first loss. A second loss ends your run.'
            : 'One loss ends your run.'}
        </p>
      </Field>
      <Field label="Games to" icon={IconFlag}>
        <Segmented label="Games to" value={target} onChange={onTarget}
          options={[{ value: 61, label: '61 pts', ariaLabel: '61 points' }, { value: 121, label: '121 pts', ariaLabel: '121 points' }]} />
      </Field>
      <div className="mt-3 border-y border-[rgb(241_211_139/0.12)]">
        <ToggleRow icon={IconEye} label="Allow spectators" hint="Others can watch from the rail. Hands stay hidden."
          checked={spectators} onChange={onSpectators} />
      </div>
      <TournamentRuleFields bracket rules={rules} onChange={onRules} />
      {children}
    </form>
  </Sheet>
}
