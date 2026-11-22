import { lastItem } from '../../last-item'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { other, scoreOf, type GameState, type Player } from '../../game/engine'
import { itemLabel, type ScoreItem } from '../../game/scoring'
import {
  findOpponent,
  inviteToTable,
  leaveTable,
  ME_ID,
  notify,
  presenceOf,
  sendChat,
  toggleSpectators,
  updateSettings,
  type Table,
  type World,
} from '../../online/world'
import { CardChip, PlayingCard, SuitIcon } from '../cards'
import {
  IconBook,
  IconBracket,
  IconChair,
  IconChat,
  IconCheck,
  IconCrown,
  IconEye,
  IconEyeOff,
  IconFlag,
  IconFlame,
  IconHand,
  IconLeave,
  IconLink,
  IconPair,
  IconPalette,
  IconRefresh,
  IconRun,
  IconSearch,
  IconSend,
  IconTrophy,
  IconVolume,
  IconVoice,
  PegGlyph,
} from '../icons'
import { Avatar, Chip, FeltPicker, Field, PRESENCE, RowList, SectionTitle, Sheet, ToggleRow, VISIBILITY } from '../ui'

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

export function ShowPanel({ game, seated, onContinue }: { game: GameState; seated: boolean; onContinue: () => void }) {
  const show = game.show
  if (!show) return null
  const step = show.steps[show.index]
  const owner = game.names[step.owner]
  const title = `${owner === 'You' ? 'Your' : `${owner}’s`} ${step.isCrib ? 'crib' : 'hand'}`
  let running = 0

  return (
    <div className="fs-show-overlay fs-fade absolute inset-0 z-30 flex flex-col justify-end bg-black/45 p-3 backdrop-blur-[2px]">
      <div role="dialog" aria-label={`The show: ${title}`} className="fs-show-panel fs-sheet fs-rise relative flex max-h-full min-h-0 flex-col rounded-[22px] p-4">
        <div data-hint-context className="fs-show-heading flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <p className="fs-label">The show</p>
              <span className="flex items-center gap-1" aria-label={`Count ${show.index + 1} of 3`}>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`h-1.5 rounded-full transition-all ${i === show.index ? 'w-4 bg-brass-hi' : i < show.index ? 'w-1.5 bg-brass-hi/60' : 'w-1.5 bg-ivory/20'}`}
                  />
                ))}
              </span>
            </div>
            <h2 className="font-garamond text-[27px] font-semibold leading-tight">{title}</h2>
          </div>
          <div className="text-right">
            <span className="fs-gilt font-garamond text-[46px] font-bold leading-none">{step.score.total}</span>
            <p className="fs-label">points</p>
          </div>
        </div>
        <div className="fs-show-cards mt-2 flex items-end gap-1.5">
          {step.cards.map((card) => (
            <PlayingCard key={card.id} card={card} width={48} />
          ))}
          <span className="mx-1 h-14 w-px self-center bg-[rgb(241_211_139/0.3)]" />
          <div className="flex flex-col items-center gap-1">
            {game.starter && <PlayingCard card={game.starter} width={48} />}
            <span className="fs-label">Starter</span>
          </div>
        </div>
        <ol className="fs-scroll mt-3 min-h-0 overflow-y-auto">
          {step.score.items.map((item, i) => {
            running += item.points
            return (
              <li
                key={i}
                className="fs-rise flex items-center gap-2.5 border-b border-[rgb(241_211_139/0.12)] py-[6px]"
                style={{ animationDelay: `${150 + i * 110}ms` }}
              >
                <ScoreIcon item={item} />
                <span className="w-[86px] shrink-0 text-[16.5px] font-semibold leading-tight">{itemLabel(item)}</span>
                <span className="flex min-w-0 flex-1 flex-wrap gap-x-1.5 gap-y-0.5">
                  {item.cards.map((card) => (
                    <CardChip key={card.id} card={card} />
                  ))}
                </span>
                <span className="w-7 shrink-0 text-right text-[13px] italic text-ivory/50">+{item.points}</span>
                <span className="fs-gilt w-7 shrink-0 text-right font-garamond text-[19px] font-bold">{running}</span>
              </li>
            )
          })}
          {!step.score.items.length && (
            <li className="flex flex-col items-center gap-2 py-5 text-center text-[17px] italic text-ivory/60">
              <span className="fs-coin opacity-70">19</span>
              Nineteen. Nothing to count.
            </li>
          )}
        </ol>
        {seated ? (
          <button type="button" data-hint-target="continue" className="fs-btn mt-3 w-full" onClick={onContinue}>
            {show.index < 2 ? 'Continue' : 'Next hand'}
          </button>
        ) : (
          <p className="fs-label mt-3 text-center">The count moves on in a moment</p>
        )}
      </div>
    </div>
  )
}

export function GameOverPanel({
  table,
  game,
  seat,
  onRematch,
  onBracket,
  onLeave,
}: {
  table: Table
  game: GameState
  seat: Player | null
  onRematch: () => void
  onBracket: () => void
  onLeave: () => void
}) {
  const winner = game.winner ?? 'you'
  const loserScore = scoreOf(game, other(winner))
  const skunk = loserScore < game.target - 60 ? 'Double skunk' : loserScore < game.target - 30 ? 'Skunk' : null
  const youWon = seat === winner
  const youLost = seat !== null && !youWon
  const title = youWon ? 'You win' : `${game.names[winner]} wins`

  return (
    <div className="fs-game-over fs-fade absolute inset-0 z-40 grid place-items-center bg-[rgb(8_5_3/0.72)] p-6 backdrop-blur-sm">
      <div role="dialog" aria-label={title} className="fs-sheet fs-rise w-full rounded-[26px] px-6 pb-6 pt-7 text-center">
        <span
          className={`mx-auto grid size-16 place-items-center rounded-full ${
            youLost ? 'fs-icon-ring size-16' : 'bg-[radial-gradient(circle_at_35%_30%,#ffefb8,#d6a347_45%,#7d5216_95%)] text-[#3a2408] shadow-[0_0_30px_rgb(241_211_139/0.35)]'
          }`}
        >
          {youLost ? <IconFlag className="size-7" /> : <IconTrophy className="size-8" />}
        </span>
        <p className="fs-label mt-4">{table.tournamentId ? table.name : 'Game over'}</p>
        <h2 data-hint-context className="fs-gilt mt-1.5 font-garamond text-[44px] font-bold leading-none">{title}</h2>
        {skunk && (
          <div className="mt-3 flex justify-center">
            <Chip icon={IconFlame} tone="live">
              {skunk}
            </Chip>
          </div>
        )}
        <div className="mt-5 flex items-center justify-center gap-6">
          {(['you', 'opp'] as Player[]).map((p) => (
            <div key={p} className="flex flex-col items-center">
              <span className="fs-label">{game.names[p]}</span>
              <span className={`font-garamond text-[34px] font-bold leading-tight ${p === winner ? 'fs-gilt' : 'text-ivory/60'}`}>
                {scoreOf(game, p)}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-col gap-2.5">
          {table.tournamentId ? (
            <button type="button" data-hint-target="rematch" className="fs-btn w-full" onClick={onBracket}>
              <IconBracket className="size-4" />
              Back to the bracket
            </button>
          ) : seat ? (
            <button type="button" data-hint-target="rematch" className="fs-btn w-full" onClick={onRematch}>
              <IconRefresh className="size-4" />
              Rematch
            </button>
          ) : null}
          <button type="button" className="fs-btn fs-btn-ghost w-full" onClick={onLeave}>
            {seat ? <IconLeave className="size-4" /> : <IconEyeOff className="size-4" />}
            {seat ? 'Leave the table' : 'Stop watching'}
          </button>
        </div>
      </div>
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
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <Avatar person={person} size={40} presence={presence} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17.5px] font-semibold leading-tight">{person.name}</p>
        <p className="truncate text-[14px] italic text-ivory/55">{PRESENCE[presence].label}</p>
      </div>
      {invited ? (
        <Chip icon={IconCheck} tone="brass">
          Invited
        </Chip>
      ) : (
        <button
          type="button"
          disabled={presence === 'offline'}
          className="fs-btn fs-btn-ghost fs-btn-sm gap-1.5"
          onClick={onInvite}
          aria-label={`Invite ${person.first}`}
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
    await navigator.clipboard.writeText(`Table 121 demo — ${table.name} (${table.id.slice(-6)}). Local practice table; online invites are not connected.`)
    notify({ title: 'Demo table details copied', body: 'Online invitations are not connected in this POC.' })
  } catch {
    notify({ title: 'Could not copy table details', body: 'Invite a demo friend from the list below.' })
  }
}

export function WaitingRoom({ world, table }: { world: World; table: Table }) {
  const me = world.people[ME_ID]
  const pending = table.invited.filter((id) => id !== ME_ID)
  const visibility = VISIBILITY[table.visibility]
  const seatTitle = table.searching ? 'Searching…' : pending.length ? 'Invitation sent' : 'Open seat'
  const seatDetail = table.searching
    ? 'Looking around the lodge'
    : pending.length
      ? pending.map((id) => world.people[id]?.first).join(', ')
      : 'Invite a friend below'

  return (
    <div className="fs-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-5">
      <div className="flex items-center justify-center gap-2">
        <Chip icon={IconFlag}>To {table.target}</Chip>
        <Chip icon={visibility.icon}>{visibility.label}</Chip>
        <Chip icon={table.spectators ? IconEye : IconEyeOff}>{table.spectators ? 'Spectators' : 'No spectators'}</Chip>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="fs-panel flex flex-col items-center px-3 py-4 text-center">
          <Avatar person={me} size={56} presence="online" />
          <p className="mt-2 text-[18px] font-semibold leading-tight">You</p>
          <p className="flex items-center gap-1 text-[14px] italic text-ivory/55">
            <IconChair className="size-3.5" />
            Seated · {me.rating}
          </p>
        </div>
        <div className="flex flex-col items-center rounded-[18px] border border-dashed border-[rgb(241_211_139/0.35)] px-3 py-4 text-center">
          <span
            className={`grid size-[56px] place-items-center rounded-full bg-black/25 text-brass-hi/80 ${pending.length || table.searching ? 'fs-avatar is-thinking' : ''}`}
          >
            {table.searching ? <IconSearch className="size-6" /> : pending.length ? <IconSend className="size-6" /> : <IconChair className="size-6" />}
          </span>
          <p className="mt-2 text-[18px] font-semibold leading-tight">{seatTitle}</p>
          <p className="text-[14px] italic text-ivory/55">{seatDetail}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button type="button" className="fs-btn fs-btn-ghost fs-btn-sm h-10" onClick={() => copyInviteLink(table)}>
          <IconLink className="size-4" />
          Copy details
        </button>
        <button type="button" className="fs-btn fs-btn-sm h-10" disabled={table.searching} onClick={() => findOpponent(table.id)}>
          <IconSearch className="size-4" />
          {table.searching ? 'Searching…' : 'Find a player'}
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
  seat,
  onClose,
  onInvite,
  onGuide,
}: {
  world: World
  table: Table
  seat: Player | null
  onClose: () => void
  onInvite: () => void
  onGuide: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const forfeit = Boolean(seat) && table.status === 'playing'
  const visibility = VISIBILITY[table.visibility]
  return (
    <Sheet title={table.name} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2">
        <Chip icon={IconFlag}>To {table.target}</Chip>
        <Chip icon={visibility.icon}>{visibility.label}</Chip>
        <Chip icon={table.spectators ? IconEye : IconEyeOff}>{table.spectators ? `${table.watchers} watching` : 'No spectators'}</Chip>
      </div>
      <Field label="Table felt" icon={IconPalette}>
        <FeltPicker value={world.settings.felt} onChange={(felt) => updateSettings({ felt })} />
      </Field>
      <div className="mt-4 divide-y divide-[rgb(241_211_139/0.12)] border-y border-[rgb(241_211_139/0.12)]">
        {table.host === ME_ID && !table.tournamentId && (
          <ToggleRow
            icon={IconEye}
            label="Allow spectators"
            hint="Others can watch from the rail. Hands stay hidden."
            checked={table.spectators}
            onChange={() => toggleSpectators(table.id)}
          />
        )}
        <ToggleRow icon={IconHand} label="Guided hints" hint="Brass highlights show where to tap next." checked={world.settings.hints} onChange={(hints) => updateSettings({ hints })} />
        <ToggleRow icon={IconVolume} label="Sound effects" checked={world.settings.sound} onChange={(sound) => updateSettings({ sound })} />
        <ToggleRow
          icon={IconVoice}
          label="Call the count aloud"
          hint="Hear each hand counted at the show."
          checked={world.settings.voice}
          onChange={(voice) => updateSettings({ voice })}
        />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <button type="button" className="fs-btn fs-btn-ghost fs-btn-sm h-10" onClick={onGuide}>
          <IconBook className="size-4" />
          Scoring guide
        </button>
        <button
          type="button"
          className="fs-btn fs-btn-ghost fs-btn-sm h-10"
          disabled={!(seat && table.status === 'playing' && table.spectators)}
          onClick={onInvite}
        >
          <IconEye className="size-4" />
          Invite to watch
        </button>
      </div>
      <button
        type="button"
        className="fs-btn mt-3 w-full"
        onClick={() => {
          if (forfeit && !confirming) return setConfirming(true)
          onClose()
          leaveTable(table.id)
        }}
      >
        <IconLeave className="size-4" />
        {forfeit ? (confirming ? 'Tap again to forfeit' : 'Forfeit and leave') : seat ? 'Leave the table' : 'Stop watching'}
      </button>
      {forfeit && confirming && (
        <p className="mt-2 text-center text-[14px] italic text-ivory/55">Leaving mid-game hands the win to your opponent.</p>
      )}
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

const PHRASES = ['Good luck!', 'Nice hand!', 'Ouch.', 'Well pegged.', 'Good game!', 'Rematch?']

export function ChatSheet({ world, table, onClose }: { world: World; table: Table; onClose: () => void }) {
  const [draft, setDraft] = useState('')
  const latest = useRef<HTMLDivElement>(null)
  useEffect(() => { latest.current?.scrollIntoView({ block: 'nearest' }) }, [lastItem(table.chat)?.id])
  const send = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    sendChat(table.id, trimmed.slice(0, 240))
    setDraft('')
  }
  return (
    <Sheet title="Table talk" icon={IconChat} onClose={onClose} footer={
      <form className="fs-chat-composer" onSubmit={(event) => { event.preventDefault(); send(draft) }}>
        <input className="fs-input" aria-label="Message" placeholder="Message the table…" value={draft} maxLength={240} enterKeyHint="send" onChange={(event) => setDraft(event.target.value)} />
        <button className="fs-btn fs-chat-send" type="submit" disabled={!draft.trim()} aria-label="Send message"><IconSend className="size-5" /></button>
      </form>
    }>
      <p className="text-[15px] italic text-ivory/75">Demo chat · replies come from your practice partner.</p>
      <div className="fs-chat-history" role="log" aria-label="Table messages" aria-live="polite">
        {table.chat.length ? table.chat.map((line) => (
          <div key={line.id} className={`fs-chat-message ${line.from === ME_ID ? 'is-mine' : ''}`}>
            <span className="fs-label">{line.from === ME_ID ? 'You' : world.people[line.from]?.first ?? 'Practice partner'}</span>
            <p>{line.text}</p>
          </div>
        )) : <p className="py-3 text-center text-[16px] italic text-ivory/70">Say hello, or wish your partner good luck.</p>}
        <div ref={latest} />
      </div>
      <div className="fs-chat-phrases">
        {PHRASES.map((phrase) => (
          <button
            key={phrase}
            type="button"
            className="fs-panel flex items-center gap-2 px-3 py-2 text-left text-[16px] font-semibold italic active:bg-white/5"
            onClick={() => send(phrase)}
          >
            <IconChat className="size-4 shrink-0 text-brass-hi/80" />
            {phrase}
          </button>
        ))}
      </div>
    </Sheet>
  )
}

function GuideRow({ icon, title, body, points }: { icon: ReactNode; title: string; body: string; points: string }) {
  return (
    <div className="flex items-start gap-3 py-3">
      <span className="mt-0.5">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[17.5px] font-semibold leading-tight">{title}</p>
        <p className="mt-0.5 text-[14.5px] italic leading-snug text-ivory/60">{body}</p>
      </div>
      <span className="fs-gilt shrink-0 pt-0.5 text-right font-garamond text-[17px] font-bold leading-tight">{points}</span>
    </div>
  )
}

const ring = (node: ReactNode) => <span className="fs-icon-ring size-[26px]">{node}</span>

/** A pocket reference for everything that scores. */
export function ScoringGuide({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Scoring guide" icon={IconBook} onClose={onClose}>
      <SectionTitle icon={IconHand}>During the play</SectionTitle>
      <div className="divide-y divide-[rgb(241_211_139/0.12)]">
        <GuideRow icon={<span className="fs-coin">15</span>} title="Fifteen" body="Your card brings the count to exactly 15." points="2" />
        <GuideRow icon={<span className="fs-coin">31</span>} title="Thirty-one" body="Your card brings the count to exactly 31." points="2" />
        <GuideRow icon={ring(<IconPair className="size-4" />)} title="Pairs" body="Match the last card’s rank. Three of a kind is a pair royal, four is a double pair royal." points="2 · 6 · 12" />
        <GuideRow icon={ring(<IconRun className="size-4" />)} title="Run" body="The last three or more cards make a sequence, in any order." points="1 a card" />
        <GuideRow icon={ring(<IconHand className="size-4" />)} title="The go" body="When neither player can play under 31, the last card laid scores." points="1" />
        <GuideRow icon={ring(<PegGlyph className="h-3.5 w-auto" />)} title="Last card" body="Whoever lays the final card of the hand." points="1" />
      </div>
      <SectionTitle icon={IconPair}>The show</SectionTitle>
      <div className="divide-y divide-[rgb(241_211_139/0.12)]">
        <GuideRow icon={<span className="fs-coin">15</span>} title="Fifteens" body="Every combination of cards, starter included, that adds to 15." points="2 each" />
        <GuideRow icon={ring(<IconPair className="size-4" />)} title="Pairs" body="Every pair of matching ranks." points="2 each" />
        <GuideRow icon={ring(<IconRun className="size-4" />)} title="Runs" body="Three or more in sequence. Double runs count twice." points="1 a card" />
        <GuideRow icon={ring(<SuitIcon suit="H" className="size-3.5" />)} title="Flush" body="Four cards of one suit in hand, five with the starter. The crib needs all five." points="4 · 5" />
        <GuideRow icon={ring(<IconCrown className="h-3 w-4" />)} title="His nobs" body="The jack of the starter’s suit, held in hand or crib." points="1" />
        <GuideRow icon={ring(<IconCrown className="h-3 w-4" />)} title="His heels" body="The starter is a jack: the dealer pegs straight away." points="2" />
      </div>
      <SectionTitle icon={IconFlag}>Winning</SectionTitle>
      <div className="divide-y divide-[rgb(241_211_139/0.12)]">
        <GuideRow icon={ring(<IconFlag className="size-4" />)} title="Game" body="First to 121 wins, the moment the peg goes in, even mid-hand. Short games run to 61." points="121" />
        <GuideRow icon={ring(<IconFlame className="size-4" />)} title="Skunk" body="Win while your opponent is still short of 91 (31 in a short game)." points="×2" />
      </div>
    </Sheet>
  )
}
