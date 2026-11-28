import { DevicePlaySettings, useDeviceMemberId } from '../../display-settings'
import { BotDifficultySetting } from '../BotDifficultySetting'
import { lastItem } from '../../last-item'
import { CHAT_PHRASES, ChatControls, useTableChatPreferences } from './chat-preferences'
import { describeTableRules } from '../../../shared/table-rules'
import { handXp, type MatchCareerReceipt } from '../../../shared/career'
import { VictoryCelebration } from './VictoryCelebration'
import { DEFAULT_TURN_CLOCK } from '../../../shared/turn-clock'
import { ClockAgreement } from './TurnClockControls'
import { TournamentRuleFields } from '../TournamentRuleFields'
import { CountReceipt } from './ManualCountPanel'
import { ScoringDrills } from '../ScoringDrills'
import { CountCards } from './CountCards'
import { useTablePreferences } from '../table-preferences'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { other, type GameState, type Player, type ShowStep } from '../../game/engine'
import { cardName, type Suit } from '../../game/cards'
import { itemLabel, type ScoreItem } from '../../game/scoring'
import {
  findOpponent,
  changeTableClock,
  changeWaitingRules,
  respondTableClock,
  inviteToTable,
  ME_ID,
  mySeat,
  notify,
  presenceOf,
  sendChat,
  toggleSpectators,
  updateSettings,
  type Table,
  type World,
  type Presence,
} from '../../online/world'
import { CardChip, PlayingCard, SuitIcon } from '../cards'
import {
  IconQuestion,
  IconBracket,
  IconChair,
  IconChat,
  IconCheck,
  IconChevronLeft,
  IconClock,
  IconCrown,
  IconEye,
  IconEyeOff,
  IconFlag,
  IconFlame,
  IconHand,
  IconLink,
  IconPair,
  IconRefresh,
  IconRun,
  IconSearch,
  IconSend,
  IconSliders,
  IconTables,
  IconTrophy,
  IconVolume,
  IconVoice,
  IconVibrate,
  PegGlyph,
} from '../icons'
import { Avatar, Chip, practiceAvailability, PRESENCE, RowList, SectionTitle, Sheet, ToggleRow, VISIBILITY, type AvatarPerson } from '../ui'
import { TableThemePicker } from '../TableThemePicker'

/** The icon that stands for a kind of score, used in the show and the scoring guide. */
function ScoreIcon({ item }: { item: ScoreItem }) {
  switch (item.kind) {
    case 'fifteen':
      return <span className="fs-coin">15</span>
    case 'thirty-one':
      return <span className="fs-coin">31</span>
    case 'run':
      return (
        <span className="fs-icon-ring size-[26px]">
          <IconRun className="size-4" />
        </span>
      )
    case 'flush':
      return (
        <span className="fs-icon-ring size-[26px]">
          <SuitIcon suit={item.cards[0].suit} className="size-3.5" />
        </span>
      )
    case 'nobs':
      return (
        <span className="fs-icon-ring size-[26px]">
          <IconCrown className="h-3 w-4" />
        </span>
      )
    default:
      return (
        <span className="fs-icon-ring size-[26px]">
          <IconPair className="size-4" />
        </span>
      )
  }
}

type ReviewOptions = {
  last: number
  visited: number
  select: (index: number) => void
  readyLabel?: string
  readyControls?: ReactNode
}
type ShowPanelProps = {
  index: number
  step: ShowStep
  names: Record<Player, string>
  starter: GameState['starter']
  viewer?: Player | null
  manual: boolean
  receipt: GameState['lastCount']
  onContinue?: () => void
  waitingForOpponent?: boolean
  disabled?: boolean
  watchLabel?: string
  practice?: boolean
}

export function reviewedTitle(step: Pick<ShowStep, 'owner' | 'isCrib'>, names: Record<Player, string>, viewer?: Player | null) {
  return (step.owner === viewer ? 'Your' : names[step.owner] + '’s') + (step.isCrib ? ' crib' : ' hand')
}

export function HandScorePicks({ steps, names, viewer, index, select }: {
  steps: ShowStep[]; names: Record<Player, string>; viewer?: Player | null; index: number; select: (index: number) => void
}) {
  return <div className="fs-review-picks" role="group" aria-label="Choose a score to inspect">
    {steps.map((part, i) => {
      const label = reviewedTitle(part, names, viewer)
      return <button type="button" key={part.owner + ':' + part.isCrib} aria-pressed={i === index}
        aria-label={`${label}, ${part.score.total} points`} title={label} onClick={() => select(i)}>
        <span>{part.isCrib ? 'Crib' : !viewer ? names[part.owner] : part.owner === viewer ? 'Your hand' : 'Their hand'}</span>
        <strong>{part.score.total} <small>pts</small></strong>
      </button>
    })}
  </div>
}

export function HandScoreReview({ steps, names, starter, viewer, manual = false, practice = false, onReady,
  disabled, waitingForOpponent, readyLabel, readyControls, initialReviewComplete = false }: {
  steps: ShowStep[]
  names: Record<Player, string>
  starter: GameState['starter']
  viewer?: Player | null
  manual?: boolean
  practice?: boolean
  onReady?: () => void
  disabled?: boolean
  waitingForOpponent?: boolean
  readyLabel?: string
  readyControls?: ReactNode
  initialReviewComplete?: boolean
}) {
  const last = steps.length - 1
  const [position, setPosition] = useState<{ index: number; visited: number } | null>(null)
  const start = waitingForOpponent || initialReviewComplete ? last : 0
  const index = Math.min(position?.index ?? start, last)
  const visited = waitingForOpponent ? last : Math.max(index, position?.visited ?? start)
  const select = (next: number) => setPosition({ index: next, visited: Math.max(visited, next) })
  const step = steps[index]
  if (!step) return null
  return <ShowPanel index={index} step={step} names={names} starter={starter} viewer={viewer}
    manual={manual} receipt={step.receipt} practice={practice && !!viewer}
    onContinue={index < last ? () => select(index + 1) : onReady} disabled={index === last && disabled}
    waitingForOpponent={waitingForOpponent} review={{ last, visited, select, readyLabel, readyControls }}
    watchLabel="Players are reviewing the hand." />
}

export function ShowPanel({ index, step, names, starter, viewer, manual, receipt, onContinue, waitingForOpponent, disabled, watchLabel, practice = false, review }: ShowPanelProps & { review?: ReviewOptions }) {
  const { stepPractice } = useTablePreferences()
  const [training, setTraining] = useState({ index, count: 1 })
  const visibleCount = training.index === index ? training.count : 1
  const nextCombination = () => setTraining({ index, count: visibleCount + 1 })
  const stepping = practice && !!onContinue && stepPractice
  const shown = stepping ? step.score.items.slice(0, visibleCount) : step.score.items
  const hasMore = shown.length < step.score.items.length
  const bonus = !hasMore && viewer === step.owner && !step.isCrib ? handXp(step.score.total) : 0
  const shownPoints = shown.reduce((sum, item) => sum + item.points, 0)
  const currentItem = shown[shown.length - 1]
  const lastRow = useRef<HTMLLIElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if ((onContinue || review) && !document.querySelector('dialog[open], [aria-modal="true"]')) heading.current?.focus({ preventScroll: true })
  }, [index])
  useEffect(() => {
    if (stepping && visibleCount > 1) lastRow.current?.scrollIntoView({ block: 'nearest' })
  }, [stepping, visibleCount])
  const title = reviewedTitle(step, names, viewer)
  const last = review?.last ?? 2
  const interactive = review ? !!(viewer || review.readyControls) : !!onContinue
  let running = 0

  return (
    <div className="fs-show-overlay fs-fade absolute inset-0 z-30 flex flex-col justify-end bg-black/45 p-3 backdrop-blur-[2px]">
      <div role={interactive ? 'dialog' : 'region'} aria-label={`The show: ${title}`} className="fs-show-panel fs-sheet fs-rise relative flex max-h-full min-h-0 flex-col rounded-[22px] p-4">
        <div data-hint-context className="fs-show-heading flex items-start justify-between gap-3">
          <div>
            <div className="fs-show-progress">
              <span className="fs-label">The show</span>
              <div role="group" aria-label={`Count ${index + 1} of ${last + 1}`} className="fs-show-marks">
                {Array.from({ length: last + 1 }, (_, page) => review
                  ? <button type="button" key={page} aria-current={page === index ? 'step' : undefined}
                      aria-label={`Count ${page + 1}, ${['non-dealer’s hand', 'dealer’s hand', 'crib'][page]}`}
                      disabled={page > review.visited} onClick={() => review.select(page)}><i /></button>
                  : <span key={page} aria-hidden="true" data-current={page === index || undefined}
                      data-visited={page < index || undefined}><i /></span>)}
              </div>
              {bonus > 0 && <span className="fs-count-xp">+{bonus} XP</span>}
            </div>
            <h2 ref={heading} tabIndex={-1} title={title} aria-label={stepping ? title : `${title}, ${step.score.total} points`} className="font-garamond text-[27px] font-semibold leading-tight">{title}</h2>
          </div>
          <div className="text-right">
            <span className="fs-gilt font-garamond text-[46px] font-bold leading-none">{hasMore ? shownPoints : step.score.total}</span>
            <p className="fs-label"><span aria-hidden="true">Pts</span><span className="sr-only">{manual ? step.isCrib ? 'Crib value in points' : 'Hand value in points' : 'Points'}</span></p>
          </div>
        </div>
        <CountCards cards={step.cards} starter={starter} label={title} className="fs-show-cards mt-2" fitReviewHeight={!!review} />
        <ol key={index} data-hint-context aria-label={title + ' scoring combinations'} className="fs-scroll mt-3 min-h-0 overflow-y-auto">
          {receipt && <li className="pb-2"><CountReceipt receipt={receipt} name={player => names[player]} /></li>}
          {shown.map((item, i) => {
            running += item.points
            return (
              <li
                key={i}
                ref={i === shown.length - 1 ? lastRow : undefined}
                className="fs-show-combination fs-rise flex items-center gap-2.5 border-b border-[rgb(241_211_139/0.12)] py-[6px]"
                style={{ animationDelay: review || stepping ? '0ms' : `${150 + i * 110}ms` }}
              >
                <ScoreIcon item={item} />
                <span className="fs-show-item w-[86px] shrink-0 text-[16.5px] font-semibold leading-tight">{itemLabel(item)}</span>
                <span className="fs-show-combination-cards flex min-w-0 flex-1 flex-wrap gap-x-1.5 gap-y-0.5">
                  {item.cards.map((card) => (
                    <CardChip key={card.id} card={card} />
                  ))}
                </span>
                <span className="fs-show-delta w-7 shrink-0 text-right text-[13px] italic text-ivory/50">+{item.points}</span>
                <span className="fs-show-total fs-gilt w-7 shrink-0 text-right font-garamond text-[19px] font-bold">{running}</span>
              </li>
            )
          })}
          {!step.score.items.length && (
            <li className="py-5 text-center text-[17px] italic text-ivory/60">No scoring combinations.</li>
          )}
        </ol>
        {stepping && <span className="sr-only" role="status">{currentItem &&
          `${itemLabel(currentItem)}, ${currentItem.cards.map(cardName).join(', ')}. ${currentItem.points} points, ${shownPoints} so far.`}</span>}
        <div className="fs-review-actions" aria-live="polite">
          {review?.readyControls && index === last ? review.readyControls : onContinue || waitingForOpponent ? (
            <button type="button" data-hint-target="continue" data-waiting={waitingForOpponent || undefined}
              className="fs-btn w-full" onClick={hasMore ? nextCombination : onContinue} disabled={disabled || waitingForOpponent}>
              {waitingForOpponent ? 'Waiting for the other player' : hasMore ? 'Next combination' : index < last ? 'Continue' : review?.readyLabel ?? 'Next hand'}
            </button>
          ) : (
            <p className="fs-label text-center">{watchLabel ?? 'The count moves on in a moment'}</p>
          )}
        </div>
      </div>
    </div>
  )
}

export type TableReturnAction = { label: string; icon: ReactNode }

export function GameOverPanel({
  table,
  game,
  seat,
  onRematch,
  onBracket,
  onReturn,
  returnAction = { label: 'Back to tables', icon: <IconTables /> },
  rematchLabel = 'Rematch',
  rematchRequested = false,
  rematchDisabled = false,
  career,
  practice = false,
  forfeit = false,
  disconnect = false,
  children,
}: {
  table: Pick<Table, 'name' | 'tournamentId'>
  game: Pick<GameState, 'winner' | 'target' | 'lastCount' | 'names'> & { scores: Record<Player, number> }
  seat: Player | null
  returnAction?: TableReturnAction
  rematchLabel?: string
  rematchRequested?: boolean
  rematchDisabled?: boolean
  career?: MatchCareerReceipt | null
  practice?: boolean
  forfeit?: boolean
  disconnect?: boolean
  onRematch?: () => void
  onBracket?: (id: string) => void
  onReturn: () => void
  children?: ReactNode
}) {
  const winner = game.winner ?? 'you'
  const tournamentId = table.tournamentId
  const loserScore = game.scores[other(winner)]
  const skunk = forfeit ? null : loserScore < game.target - 60 ? 'Double skunk' : loserScore < game.target - 30 ? 'Skunk' : null
  const youWon = seat === winner
  const youLost = seat !== null && !youWon
  const title = youLost ? 'You lose' : 'Final score'
  const rematchName = rematchRequested ? 'Rematch requested' : rematchLabel
  const receiptName = (player: Player) => {
    if (seat) return player === seat ? 'You' : 'Opponent'
    return player === winner ? 'Winner' : 'Runner-up'
  }
  const heading = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const [countOpen, setCountOpen] = useState(false)
  useEffect(() => {
    if (!document.querySelector('dialog[open], [aria-modal="true"]')) heading.current?.focus({ preventScroll: true })
  }, [])

  const primary = tournamentId && onBracket
    ? { label: 'Back to the bracket', icon: <IconBracket />, activate: () => onBracket(tournamentId), disabled: false }
    : seat && onRematch
      ? { label: rematchName, icon: rematchRequested ? <IconClock /> : <IconRefresh />, activate: onRematch, disabled: rematchDisabled || rematchRequested }
      : null
  if (youWon) {
    const action = primary ?? { ...returnAction, activate: onReturn, disabled: false }
    return <div className="fs-game-over" role="dialog" aria-labelledby={titleId} data-outcome="win">
      <VictoryCelebration heading={heading} headingId={titleId}
        names={[game.names[winner], game.names[other(winner)]]} scores={[game.scores[winner], loserScore]}
        practice={practice} career={career}
        detail={[table.tournamentId && table.name, disconnect ? 'Reconnect period expired' : forfeit && 'Forfeit', skunk].filter(Boolean).join(' · ')}
        count={game.lastCount && <button type="button" className="fs-victory-last" onClick={() => setCountOpen(true)}>Last count</button>}
        action={<button type="button" className="fs-btn fs-victory-next" data-hint-target={primary ? 'rematch' : undefined}
          disabled={action.disabled} onClick={action.activate}>{action.icon}{action.label}</button>}
      />
      {children}
      {countOpen && game.lastCount && <Sheet title="Last count" onClose={() => setCountOpen(false)}>
        <div className="px-5 py-3"><CountReceipt receipt={game.lastCount} name={receiptName} /></div>
      </Sheet>}
    </div>
  }
  return (
    <div className="fs-game-over" role="dialog" aria-labelledby={titleId} data-outcome={youLost ? 'loss' : 'watched'}>
      <div className="fs-result-body">
        <div className="fs-result-layout">
          <div className="fs-result-heading" data-hint-context>
            <span className="fs-result-medal" aria-hidden="true">
              {youLost ? <IconFlag /> : <IconTrophy />}
            </span>
            <div>
              <h2 ref={heading} id={titleId} tabIndex={-1}>{title}</h2>
              {(table.tournamentId || forfeit || skunk) && <p>
                {[table.tournamentId && table.name, disconnect ? 'Reconnect period expired' : forfeit && 'Forfeit', skunk].filter(Boolean).join(' · ')}
              </p>}
            </div>
          </div>
          <dl className="fs-result-scores" aria-label="Final scores" data-hint-context>
            {([seat ?? 'you', other(seat ?? 'you')] as Player[]).map(p => (
              <div key={p} data-winner={p === winner}>
                <dt>{game.names[p]}{p === winner && <><span className="sr-only">, winner</span><IconTrophy aria-hidden="true" /></>}</dt>
                <dd>{game.scores[p]}</dd>
              </div>
            ))}
          </dl>
          {game.lastCount && <div className="fs-result-receipt" data-hint-context>
            <CountReceipt receipt={game.lastCount} name={receiptName} />
          </div>}
          <div className="fs-result-actions" role="group" aria-label="Match actions">
            {primary && <button type="button" data-hint-target="rematch" className="fs-btn" onClick={primary.activate}
              disabled={primary.disabled} aria-label={primary.label} title={primary.label}>{primary.icon}</button>}
            <button type="button" className="fs-btn fs-btn-ghost" onClick={onReturn}
              aria-label={returnAction.label} title={returnAction.label}>
              {returnAction.icon}
            </button>
          </div>
        </div>
      </div>
      {children}
    </div>
  )
}

function FriendInviteRow({
  world,
  personId,
  invited,
  onInvite,
}: {
  world: World
  personId: string
  invited: boolean
  onInvite: () => void
}) {
  const person = world.people[personId]
  const presence = presenceOf(world, personId)
  return <InvitePlayerRow person={person} presence={presence} detail={practiceAvailability[presence]} invited={invited} disabled={presence === 'offline'} onInvite={onInvite} />
}

export function InvitePlayerRow({ person, presence, detail = PRESENCE[presence].label, invited, disabled, onInvite }: {
  person: AvatarPerson
  presence: Presence
  detail?: string
  invited: boolean
  disabled?: boolean
  onInvite: () => void
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <Avatar person={person} size={40} presence={null} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17.5px] font-semibold leading-tight">{person.name}</p>
        <p className="truncate text-[14px] italic text-ivory/55">{detail}</p>
      </div>
      {invited ? (
        <Chip icon={IconCheck} tone="brass">
          Invited
        </Chip>
      ) : (
        <button
          type="button"
          disabled={disabled}
          className="fs-btn fs-btn-ghost fs-btn-sm gap-1.5"
          onClick={onInvite}
          aria-label={`Invite ${person.name}`}
        >
          <IconSend className="size-3.5" />
          Invite
        </button>
      )}
    </div>
  )
}

async function copyInviteLink(table: Table) {
  try {
    await navigator.clipboard.writeText(`Table 121 · ${table.name} · Offline game to ${table.target}`)
    notify({ title: 'Table details copied' })
  } catch {
    notify({ title: 'Couldn’t copy the table details' })
  }
}

type TableFactsData = Pick<Table, 'target' | 'spectators' | 'visibility' | 'rules'>

export function TableFacts({ table, watchers, centered = false, showRules = true }: { table: TableFactsData; watchers?: number; centered?: boolean; showRules?: boolean }) {
  const visibility = VISIBILITY[table.visibility]
  return <>
    <div className={`flex flex-wrap items-center gap-2 ${centered ? 'justify-center' : ''}`}>
      <Chip icon={IconFlag}>To {table.target}</Chip>
      <Chip icon={visibility.icon}>{visibility.label}</Chip>
      <Chip icon={table.spectators ? IconEye : IconEyeOff}>{!table.spectators ? 'No spectators' : watchers === undefined ? 'Spectators' : `${watchers} watching`}</Chip>
    </div>
    {showRules && table.rules && <p className={`mt-3 text-[15px] text-ivory/85 ${centered ? 'text-center' : ''}`}>
      {describeTableRules(table.rules)}
    </p>}
  </>
}

export function WaitingSeats({ table, host, hostName, hostDetail = 'Seated', seatTitle = 'Open seat', seatDetail, searching, invited }: {
  table: TableFactsData
  host?: AvatarPerson
  hostName: string
  hostDetail?: string
  seatTitle?: string
  seatDetail?: string
  searching?: boolean
  invited?: boolean
}) {
  return <>
      <TableFacts table={table} centered />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="fs-panel flex flex-col items-center px-3 py-4 text-center">
          <Avatar person={host} size={56} presence={null} />
          <p className="mt-2 text-[18px] font-semibold leading-tight">{hostName}</p>
          <p className="flex items-center gap-1 text-[14px] italic text-ivory/55">
            <IconChair className="size-3.5" />
            {hostDetail}
          </p>
        </div>
        <div className="flex flex-col items-center rounded-[18px] border border-dashed border-[rgb(241_211_139/0.35)] px-3 py-4 text-center">
          <span
            className={`fs-open-seat-icon grid size-[56px] place-items-center rounded-full bg-black/25 text-brass-hi/80 ${invited || searching ? 'fs-ring-pulse' : ''}`}
          >
            {searching ? <IconSearch className="size-6" /> : invited ? <IconSend className="size-6" /> : <IconChair className="size-6" />}
          </span>
          <p className="mt-2 text-[18px] font-semibold leading-tight">{seatTitle}</p>
          {seatDetail && <p className="text-[14px] italic text-ivory/55">{seatDetail}</p>}
        </div>
      </div>

  </>
}

export function WaitingRoom({ world, table }: { world: World; table: Table }) {
  const me = world.people[ME_ID]
  const pending = table.invited.filter((id) => id !== ME_ID)
  const seatTitle = table.searching ? 'Finding a practice partner…' : pending.length ? 'Invitation sent' : 'Open seat'
  const seatDetail = table.searching ? undefined : pending.map(id => world.people[id]?.first).filter(Boolean).join(', ')

  return (
    <div className="fs-waiting-room fs-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-5">
      <WaitingSeats table={table} host={me} hostName="You" hostDetail="Seated"
        seatTitle={seatTitle} seatDetail={seatDetail} searching={table.searching} invited={pending.length > 0} />
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button type="button" className="fs-btn fs-btn-ghost fs-btn-sm h-10" onClick={() => copyInviteLink(table)}>
          <IconLink className="size-4" />
          Copy details
        </button>
        <button type="button" className="fs-btn fs-btn-sm h-10" disabled={table.searching} onClick={() => findOpponent(table.id)}>
          <IconSearch className="size-4" />
          {table.searching ? 'Finding a bot…' : 'Play a bot'}
        </button>
      </div>

      <SectionTitle icon={IconSend}>Invite a friend</SectionTitle>
      <RowList>
        {world.friends.map((id) => (
          <FriendInviteRow
            key={id}
            world={world}
            personId={id}
            invited={table.invited.includes(id)}
            onInvite={() => inviteToTable(table.id, id)}
          />
        ))}
      </RowList>
    </div>
  )
}

export function TableMenu({
  world,
  table,
  arrange,
  seat,
  onClose,
  onInvite,
  onBack,
  onExit,
}: {
  world: World
  table: Table
  arrange?: ReactNode
  seat: Player | null
  onClose: () => void
  onInvite: () => void
  onBack?: () => void
  onExit?: () => void
}) {
  const backHintId = useId()
  const editRules = table.status === 'waiting' && !table.quickMatch && !table.tournamentId && table.host === ME_ID
  const backLabel = table.tournamentId ? 'Back to bracket' : 'Back to tables'
  return (
    <Sheet title="Table settings" onClose={onClose}>
      {arrange}
      <TableFacts table={table} watchers={table.watchers} showRules={!editRules} />
      {editRules && <TournamentRuleFields rules={table.rules} onChange={rules => changeWaitingRules(table.id, rules)} />}
      <ClockAgreement value={table.turnClock ?? DEFAULT_TURN_CLOCK} quick={Boolean(table.quickMatch && table.status === 'playing')}
        seat={seat} editable={Boolean(seat && !table.tournamentId && table.status !== 'finished' &&
          (table.quickMatch ? table.status === 'playing' : table.host === ME_ID))}
        proposal={table.clockProposal} name={player => table.game?.names[player] ?? 'Player'}
        onChange={settings => { changeTableClock(table.id, settings) }}
        onRespond={(id, accept) => { respondTableClock(table.id, id, accept) }} />
      <TableThemePicker practiceFelt={world.settings.felt} />
      <div className="mt-4 divide-y divide-[rgb(241_211_139/0.12)] border-y border-[rgb(241_211_139/0.12)]">
        <DevicePlaySettings soundEnabled={world.settings.sound} />
        <BotDifficultySetting />
        {table.host === ME_ID && !table.tournamentId && table.status !== 'finished' && !(table.quickMatch && table.status === 'playing') && (
          <ToggleRow
            icon={IconEye}
            label="Allow spectators"
            hint="Others can watch from the rail. Hands stay hidden."
            checked={table.spectators}
            onChange={() => toggleSpectators(table.id)}
          />
        )}
        {seat && table.status !== 'finished' &&
          <ToggleRow icon={IconHand} label="Guided hints" hint="Brass highlights show where to tap next." checked={world.settings.hints} onChange={(hints) => updateSettings({ hints })} />}
        <ToggleRow icon={IconVolume} label="Sound effects" checked={world.settings.sound} onChange={(sound) => updateSettings({ sound })} />
        <ToggleRow icon={IconVibrate} label="Vibration" checked={world.settings.haptics} onChange={(haptics) => updateSettings({ haptics })} />
        <ToggleRow
          icon={IconVoice}
          label="Read hand scores aloud"
          checked={world.settings.voice}
          onChange={(voice) => updateSettings({ voice })}
        />
      </div>
      {seat && table.status === 'playing' && table.spectators &&
        <button type="button" className="fs-btn fs-btn-ghost fs-btn-sm mt-5 min-h-12" onClick={onInvite}>
          <IconEye className="size-4" /> Invite to watch
        </button>}
      <div className="mt-4 flex flex-col items-start border-t border-brass/20 pt-2">
        {onBack && <button type="button" aria-label={backLabel} aria-describedby={onExit ? backHintId : undefined}
          className="fs-table-return-link" onClick={onBack}>
          <IconChevronLeft />
          <span>{backLabel}</span>
          {onExit && <span id={backHintId} className="sr-only">You keep your seat.</span>}
        </button>}
        {onExit && <button type="button" className="min-h-12 text-[16px] text-ivory/70 underline underline-offset-4"
          onClick={onExit}>
          {table.quickMatch ? (table.status === 'playing' ? 'Forfeit and leave…' : 'Cancel search…')
            : (table.status === 'playing' ? 'Forfeit game…' : 'Close table…')}
        </button>}
      </div>
    </Sheet>
  )
}

export function InviteToWatchSheet({ world, table, onClose }: { world: World; table: Table; onClose: () => void }) {
  const [sent, setSent] = useState<string[]>([])
  return (
    <Sheet title="Invite to watch" icon={IconEye} onClose={onClose}>
      <p className="text-[15px] italic text-ivory/60">Friends join the rail as spectators. They never see your hand.</p>
      <div className="mt-4">
        <RowList>
          {world.friends.map((id) => (
            <FriendInviteRow
              key={id}
              world={world}
              personId={id}
              invited={sent.includes(id)}
              onInvite={() => {
                inviteToTable(table.id, id)
                setSent((current) => [...current, id])
              }}
            />
          ))}
        </RowList>
      </div>
    </Sheet>
  )
}



export function ChatPhrases({ onSend, disabled }: { onSend: (phrase: string) => void; disabled?: boolean }) {
  return (
    <div className="fs-chat-phrases">
        {CHAT_PHRASES.map((phrase) => (
          <button
            key={phrase}
            type="button"
            className="fs-panel flex items-center gap-2 px-3 py-2 text-left text-[16px] font-semibold italic active:bg-white/5"
            disabled={disabled} onClick={() => onSend(phrase)}
          >
            <IconChat className="size-4 shrink-0 text-brass-hi/80" />
            {phrase}
          </button>
        ))}
      </div>
  )
}

export function ChatSheet({ world, table, onClose }: { world: World; table: Table; onClose: () => void }) {
  const [draft, setDraft] = useState('')
  const seat = mySeat(table)
  const prefs = useTableChatPreferences(useDeviceMemberId(), table.quickMatch)
  const canSend = prefs.mode !== 'off' && !(table.status === 'playing' && !seat && (table.tournamentId || table.rules))
  const messages = table.chat.filter(line => prefs.visible(line.from, line.text))
  const latest = useRef<HTMLDivElement>(null)
  useEffect(() => { latest.current?.scrollIntoView({ block: 'nearest' }) }, [lastItem(table.chat)?.id])
  const send = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || !canSend || !prefs.visible(ME_ID, trimmed)) return
    sendChat(table.id, trimmed.slice(0, 240))
    setDraft('')
  }
  return (
    <Sheet title="Table chat" icon={IconChat} onClose={onClose} footer={canSend && prefs.mode === 'everyone' &&
      <form className="fs-chat-composer" onSubmit={(event) => { event.preventDefault(); send(draft) }}>
        <input className="fs-input" aria-label="Message" placeholder="Message the table…" value={draft} maxLength={240} enterKeyHint="send" onChange={(event) => setDraft(event.target.value)} />
        <button className="fs-btn fs-chat-send" type="submit" disabled={!draft.trim()} aria-label="Send message"><IconSend className="size-5" /></button>
      </form>
    }>
      <ChatControls prefs={prefs} />
      <p className="text-[15px] italic text-ivory/75">{!seat && (table.tournamentId || table.rules) && table.status === 'playing'
        ? 'Spectators can read chat during tournament play.' : seat && table.seats[other(seat)]
        ? 'You’re chatting with a lodge bot.' : 'Messages at this offline table stay on this device.'}</p>
      <div className="fs-chat-history" role="log" aria-label="Table messages" aria-live="polite">
        {messages.length ? messages.map((line) => (
          <div key={line.id} className={`fs-chat-message ${line.from === ME_ID ? 'is-mine' : ''}`}>
            <span className="fs-label">{line.from === ME_ID ? 'You' : world.people[line.from]?.first ?? 'Practice partner'}</span>
            {line.from !== ME_ID && <button type="button" className="club-text-button" aria-label={'Mute ' + (world.people[line.from]?.first ?? 'practice partner')}
              onClick={() => prefs.mute(line.from, world.people[line.from]?.first ?? 'Practice partner')}>Mute</button>}
            <p>{line.text}</p>
          </div>
        )) : prefs.mode !== 'off' && <p className="py-3 text-center text-[16px] italic text-ivory/70">No messages yet.</p>}
        <div ref={latest} />
      </div>
      {canSend && <ChatPhrases onSend={send} />}
    </Sheet>
  )
}

function GuideRow({ icon, title, body, points, children }: { icon: ReactNode; title: string; body: string; points: string; children?: ReactNode }) {
  return (
    <div className="fs-guide-row grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 py-3">
      <span className="mt-0.5">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[17.5px] font-semibold leading-tight">{title}</p>
        <p className="fs-guide-description mt-0.5 text-[14.5px] italic leading-snug">{body}</p>
      </div>
      <span className="fs-guide-points shrink-0 pt-0.5 text-right font-garamond text-[17px] font-bold leading-tight">{points}</span>
      {children && <div className="fs-guide-examples">{children}</div>}
    </div>
  )
}

function ExampleCard({ rank, suit }: { rank: number; suit: Suit }) {
  return <PlayingCard card={{ rank, suit, id: `${rank}${suit}` }} width="var(--guide-card-width)" />
}

const ring = (node: ReactNode) => <span className="fs-icon-ring size-[26px]">{node}</span>

export function TableActions({ onBack, onChat, onGuide, onSettings, children, coach }: {
  onBack: () => void
  onChat: () => void
  onGuide: () => void
  onSettings: () => void
  children?: ReactNode
  coach?: ReactNode
}) {
  return <div className="fs-table-actions fs-felt" role="group" aria-label="Table actions">
    <button type="button" className="fs-icon-btn" aria-label="Back" title="Back" onClick={onBack}>
      <IconChevronLeft />
    </button>
    <button type="button" className="fs-icon-btn" aria-label="Table chat" aria-haspopup="dialog" title="Table chat" onClick={onChat}>
      <IconChat />
    </button>
    <div className="fs-table-moves">{children}</div>
    <button type="button" className="fs-icon-btn" aria-label="Table settings" aria-haspopup="dialog" title="Table settings" onClick={onSettings}>
      <IconSliders />
    </button>
    <div className="fs-guide-dock">
      {coach && <div className="fs-coach-dock">{coach}</div>}
      <button type="button" className="fs-icon-btn" aria-label="Scoring guide" aria-haspopup="dialog" title="Scoring guide" onClick={onGuide}>
        <IconQuestion />
      </button>
    </div>
  </div>
}

export function ScoringGuide({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Scoring guide" icon={IconQuestion} onClose={onClose}>
      <ScoringDrills />
      <section className="fs-guide-chapter">
        <SectionTitle icon={IconHand}>During the play</SectionTitle>
        <GuideRow icon={<span className="fs-coin">15</span>} title="Fifteen" body="Bring the count to 15 for two points. Tens, jacks, queens and kings each count as ten." points="2">
          <div className="fs-guide-card-group" role="group" aria-label="Five and ten make fifteen"><ExampleCard rank={5} suit="H" /><ExampleCard rank={10} suit="S" /></div>
          <div className="fs-guide-card-group" role="group" aria-label="Five and jack also make fifteen"><span className="fs-guide-or" aria-hidden="true">or</span><ExampleCard rank={5} suit="H" /><ExampleCard rank={11} suit="C" /></div>
        </GuideRow>
        <GuideRow icon={ring(<IconRun className="size-4" />)} title="Run" body="The last three or more cards form a sequence, in any order. An ace, two and three score three points." points="1 a card">
          <div className="fs-guide-card-group" role="group" aria-label="Run of three"><ExampleCard rank={1} suit="S" /><ExampleCard rank={2} suit="H" /><ExampleCard rank={3} suit="C" /></div>
        </GuideRow>
        <GuideRow icon={<span className="fs-coin">31</span>} title="Thirty-one" body="Your card brings the count to exactly 31." points="2" />
        <GuideRow icon={ring(<IconPair className="size-4" />)} title="Pairs" body="Match the last card’s rank. Three of a kind is a pair royal, four is a double pair royal." points="2 · 6 · 12" />
        <GuideRow icon={ring(<IconHand className="size-4" />)} title="Go" body="The table calls Go when none of your cards fit. If neither player can play, the last to lay a card scores one. An exact 31 scores two." points="1" />
        <GuideRow icon={ring(<PegGlyph className="h-3.5 w-auto" />)} title="Last card" body="The final card of the hand scores one when the count is below 31." points="1" />
      </section>
      <section className="fs-guide-chapter">
        <SectionTitle icon={IconPair}>The show</SectionTitle>
        <GuideRow icon={<span className="fs-coin">15</span>} title="Fifteens" body="Every combination of cards, starter included, that adds to 15." points="2 each" />
        <GuideRow icon={ring(<IconPair className="size-4" />)} title="Pairs" body="Every pair of matching ranks." points="2 each" />
        <GuideRow icon={ring(<IconRun className="size-4" />)} title="Runs" body="Three or more in sequence. Double runs count twice." points="1 a card" />
        <GuideRow icon={ring(<SuitIcon suit="H" className="size-3.5" />)} title="Flush" body="Four cards of one suit in hand, five with the starter. The crib needs all five." points="4 · 5" />
        <GuideRow icon={ring(<IconCrown className="h-3 w-4" />)} title="His nobs" body="The jack of the starter’s suit, held in hand or crib." points="1" />
        <GuideRow icon={ring(<IconCrown className="h-3 w-4" />)} title="His heels" body="A jack turned as the starter is worth two for the dealer. With manual pegging, the dealer declares the points." points="2" />
      </section>
      <section className="fs-guide-chapter">
        <SectionTitle icon={IconFlag}>Winning</SectionTitle>
        <GuideRow icon={ring(<IconFlag className="size-4" />)} title="Game" body="The first player to reach the target wins immediately, even mid-hand." points="61 or 121" />
        <GuideRow icon={ring(<IconFlame className="size-4" />)} title="Skunk" body="Win while your opponent is at least 31 points below the target. A gap of 61 or more is a double skunk." points="31+ behind" />
      </section>
    </Sheet>
  )
}
