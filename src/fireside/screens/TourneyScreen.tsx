import { useState } from 'react'
import { scoreOf } from '../../game/engine'
import { describeTableRules } from '../../../shared/table-rules'
import { tournamentMatchName } from '../../../shared/tournament-bracket'
import { TournamentHeading } from './TournamentHeading'
import { TournamentBracketViewport } from './TournamentBracketViewport'
import { TournamentRoundList } from './TournamentRoundList'
import { TournamentSettingsEditor } from './TournamentSettingsEditor'
import {
  fillTourney,
  cancelPracticeTournament,
  canWatchTable,
  changeTourneyRules,
  firstName,
  goBack,
  joinTourney,
  leaveTourney,
  ME_ID,
  openScreen,
  roundName,
  skipAhead,
  useWorld,
  watchTable,
  type Match,
  type Tournament,
  type World,
} from '../../online/world'
import {
  IconBracket,
  IconChair,
  IconCheck,
  IconCrown,
  IconEye,
  IconFastForward,
  IconFlag,
  IconFriends,
  IconHourglass,
  IconLeave,
  IconLock,
  IconPlay,
  IconTrophy,
} from '../icons'
import { Avatar, Chip, LiveDot } from '../ui'

function MatchCard({ world, tourney, match }: { world: World; tourney: Tournament; match: Match }) {
  const table = world.tables[match.tableId]
  const game = table?.game
  const live = !match.winner && table?.status === 'playing'
  const mine = match.a === ME_ID || match.b === ME_ID
  const score = (id: string) => {
    if (match.score) return id === match.a ? match.score[0] : match.score[1]
    if (!game || !table) return 0
    return scoreOf(game, table.seats.you === id ? 'you' : 'opp')
  }
  return (
    <div className={`fs-match-card fs-panel w-full overflow-hidden ${mine ? 'ring-1 ring-[rgb(241_211_139/0.6)]' : ''}`}>
      {[match.a, match.b].map((id) => {
        const person = world.people[id]
        const won = match.winner === id
        const lost = Boolean(match.winner) && !won
        return (
          <div key={id} className={`flex h-[34px] items-center gap-2 px-3 ${lost ? 'text-ivory/80' : ''}`}>
            <Avatar person={person} size={24} />
            <span className={`min-w-0 flex-1 truncate text-[15.5px] font-semibold ${won ? 'text-brass-hi' : ''}`}>
              {id === ME_ID ? 'You' : person?.first}
            </span>
            {won && <IconCheck className="size-3.5 text-brass-hi" />}
            <span className={`w-8 text-right font-garamond text-[17px] font-bold ${won ? 'text-brass-hi' : 'text-ivory/80'}`}>{score(id)}</span>
          </div>
        )
      })}
      <div className="fs-match-status flex min-h-7 items-center justify-between border-t border-[rgb(241_211_139/0.12)] px-3">
        {live ? (
          <>
            <span className="fs-caps flex items-center gap-1.5 text-[8.5px] text-[#f3a491]">
              <LiveDot />
              Live
            </span>
            {mine ? (
              <button type="button" className="fs-caps flex items-center gap-1 text-[9px] text-brass-hi" onClick={() => openScreen({ kind: 'table', id: match.tableId })}>
                <IconPlay className="size-3" />
                Play
              </button>
            ) : table && tourney.spectators && canWatchTable(world, table) ? (
              <button type="button" className="fs-caps flex items-center gap-1 text-[9px] text-brass-hi" onClick={() => watchTable(match.tableId)}>
                <IconEye className="size-3" />
                Watch
              </button>
            ) : (
              <span className="fs-caps flex items-center gap-1 text-[8px] text-ivory/80">
                <IconLock className="size-3" />
                Private
              </span>
            )}
          </>
        ) : (
          <span className="fs-caps flex items-center gap-1.5 text-[8.5px] text-ivory/80">
            <IconFlag className="size-3" />
            Final
          </span>
        )}
      </div>
    </div>
  )
}

function Placeholder({ label = 'To be decided' }: { label?: string }) {
  return (
    <div className="fs-match-placeholder w-full rounded-[18px] border border-dashed border-[rgb(241_211_139/0.22)]">
      {[0, 1].map((i) => (
        <div key={i} className="flex h-[34px] items-center gap-2 px-3 text-ivory/80">
          <span className="size-[24px] rounded-full border border-dashed border-[rgb(241_211_139/0.25)]" />
          <span className="text-[14.5px] italic">{label}</span>
        </div>
      ))}
      <div className="fs-caps flex h-[28px] items-center gap-1.5 border-t border-dashed border-[rgb(241_211_139/0.15)] px-3 text-[8.5px] text-ivory/80">
        <IconHourglass className="size-3" />
        Up next
      </div>
    </div>
  )
}

function Registration({ world, tourney }: { world: World; tourney: Tournament }) {
  const joined = tourney.entrants.includes(ME_ID)
  const seats = Array.from({ length: tourney.size }, (_, i) => tourney.entrants[i] ?? null)
  const invited = [...tourney.invited]
  return (
    <>
      <p className="text-[16px] italic leading-snug text-ivory/70">{tourney.blurb}</p>
      <div className="fs-panel mt-4 grid grid-cols-4 gap-x-2 gap-y-4 px-3 py-4">
        {seats.map((id, i) => {
          const person = id ? world.people[id] : undefined
          const pending = !id ? invited.shift() : undefined
          return (
            <div key={id ?? `seat-${i}`} className="flex flex-col items-center gap-1.5">
              {person ? (
                <Avatar person={person} size={52} className="fs-pop" />
              ) : (
                <span
                  className={`grid size-[52px] place-items-center rounded-full border border-dashed border-[rgb(241_211_139/0.35)] text-brass-hi/80 ${pending ? 'fs-ring-pulse' : ''}`}
                >
                  <IconChair className="size-5" />
                </span>
              )}
              <span className="w-full truncate text-center text-[14.5px] font-semibold leading-none">
                {person ? (person.id === ME_ID ? 'You' : person.first) : pending ? `${firstName(world, pending)}?` : 'Open'}
              </span>
            </div>
          )
        })}
      </div>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[15px] italic text-ivory/60">
        <IconHourglass className="size-4 text-brass-hi/80" />
        {tourney.entrants.length} of {tourney.size} seats taken. The bracket opens when the last player joins.
      </p>
      <div className="mt-4 flex flex-col gap-2.5">
        {tourney.hostedByMe && <TournamentSettingsEditor rules={tourney.rules}
          onSave={({ rules }) => {
            if (!changeTourneyRules(tourney.id, rules)) throw new Error('Tournament registration has closed.')
          }} />}
        {!joined && (
          <button type="button" className="fs-btn w-full" onClick={() => joinTourney(tourney.id)}>
            <IconChair className="size-4" />
            Join tournament
          </button>
        )}
        {tourney.hostedByMe && (
          <button type="button" className="fs-btn w-full" onClick={() => fillTourney(tourney.id, 200)}>
            <IconFriends className="size-4" />
            Fill open seats from the lodge
          </button>
        )}
        {joined && !tourney.hostedByMe && (
          <button type="button" className="fs-btn fs-btn-ghost w-full" onClick={() => leaveTourney(tourney.id)}>
            <IconLeave className="size-4" />
            Give up my seat
          </button>
        )}
        {tourney.hostedByMe && <button type="button" className="fs-text-action self-center underline underline-offset-4" onClick={() => {
          if (window.confirm(`Cancel “${tourney.name}”? Registration will close for everyone.`)) cancelPracticeTournament(tourney.id)
        }}>Cancel tournament</button>}
      </div>
    </>
  )
}

function Bracket({ world, tourney }: { world: World; tourney: Tournament }) {
  const [advancing, setAdvancing] = useState(false)
  const totalRounds = tourney.size === 8 ? 3 : 2
  const current = tourney.rounds[tourney.rounds.length - 1] ?? []
  const myMatch = current.find((m) => m.a === ME_ID || m.b === ME_ID)
  const double = tourney.elimination === 'double'
  const losses = tourney.rounds.flat().filter(m =>
    m.winner && m.winner !== ME_ID && (m.a === ME_ID || m.b === ME_ID)).length
  const stillIn = tourney.entrants.includes(ME_ID) && losses < (double ? 2 : 1)
  const othersPlaying = current.some((m) => !m.winner && m.a !== ME_ID && m.b !== ME_ID)
  const waitingOnOthers = tourney.status === 'running' && othersPlaying && (!myMatch || Boolean(myMatch.winner))
  const champion = tourney.champion ? world.people[tourney.champion] : undefined
  const height = `calc(${tourney.size / 2} * var(--tourney-slot-height, 136px))`

  const headline =
    tourney.status === 'complete'
      ? null
      : myMatch && !myMatch.winner
        ? `Your ${tournamentMatchName(tourney.size, tourney.elimination, tourney.rounds.length - 1, current.indexOf(myMatch)).toLowerCase()} is live`
        : stillIn
          ? losses === 1 ? 'One loss. You’re still in the tournament.' : 'Waiting for your next match.'
          : tourney.entrants.includes(ME_ID)
            ? 'You’re on the rail now. Enjoy the rest of the bracket.'
            : 'Matches are underway'

  return (
    <>
      {champion && (
        <div className="fs-felt-panel fs-rise mt-1 flex items-center gap-4 p-4">
          <div className="relative">
            <Avatar person={champion} size={60} />
            <IconCrown className="absolute -top-3 left-1/2 h-4 w-6 -translate-x-1/2 text-brass-hi drop-shadow" />
          </div>
          <div className="min-w-0">
            <p className="fs-caps text-[9px] text-brass-hi">Champion</p>
            <p className="truncate font-garamond text-[26px] font-semibold leading-tight">
              {champion.id === ME_ID ? 'You took the cup' : champion.name}
            </p>
          </div>
        </div>
      )}
      {headline && (
        <p className="mt-1 flex items-center gap-2 text-[16.5px] italic text-ivory/75">
          {myMatch && !myMatch.winner ? <LiveDot /> : <IconHourglass className="size-4 text-brass-hi/80" />}
          {headline}
        </p>
      )}

      {double ? <div className="fs-tourney-bracket mt-4" role="region" aria-label="Tournament bracket by round">
        <TournamentRoundList size={tourney.size} elimination="double" rounds={tourney.rounds}
          renderMatch={match => <MatchCard world={world} tourney={tourney} match={match} />} />
      </div> : <TournamentBracketViewport>
          {Array.from({ length: totalRounds }, (_, r) => {
            const count = tourney.size / 2 ** (r + 1)
            const matches = tourney.rounds[r]
            const name = roundName(tourney, r)
            const last = r === totalRounds - 1
            return (
              <div key={r} className="flex w-[236px] flex-col">
                <p className="fs-caps mb-1 flex items-center gap-1.5 px-4 text-[9.5px] text-brass-hi/80">
                  {last ? <IconCrown className="h-2.5 w-3.5" /> : <IconBracket className="size-3.5" />}
                  {last ? name : `${name}s`}
                </p>
                <div className="flex flex-col" style={{ height }}>
                  {Array.from({ length: count }, (_, i) => (
                    <div key={i} className={`fs-bracket-slot has-out ${last ? '' : i % 2 === 0 ? 'is-upper' : 'is-lower'}`}>
                      {r > 0 && <span className="fs-bracket-in" />}
                      {matches?.[i] ? <MatchCard world={world} tourney={tourney} match={matches[i]} /> : <Placeholder />}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
          <div className="flex w-[150px] flex-col">
            <p className="fs-caps mb-1 flex items-center gap-1.5 px-4 text-[9.5px] text-brass-hi/80">
              <IconTrophy className="size-3.5" />
              Champion
            </p>
            <div className="flex flex-col" style={{ height }}>
              <div className="fs-bracket-slot">
                <span className="fs-bracket-in" />
                <div
                  className={`flex w-full flex-col items-center gap-2 rounded-[18px] px-3 py-4 text-center ${champion ? 'fs-felt-panel' : 'border border-dashed border-[rgb(241_211_139/0.25)]'}`}
                >
                  {champion ? (
                    <Avatar person={champion} size={44} />
                  ) : (
                    <span className="fs-icon-ring size-11">
                      <IconTrophy className="size-5" />
                    </span>
                  )}
                  <span className={`text-[15px] font-semibold leading-tight ${champion ? '' : 'italic text-ivory/80'}`}>
                    {champion ? (champion.id === ME_ID ? 'You' : champion.first) : 'The cup'}
                  </span>
                </div>
              </div>
            </div>
          </div>
      </TournamentBracketViewport>}

      {waitingOnOthers && (
        <button type="button" className="fs-btn fs-btn-ghost mt-4 w-full" disabled={advancing} aria-busy={advancing}
          onClick={async () => {
            setAdvancing(true)
            try { await skipAhead(tourney.id) } finally { setAdvancing(false) }
          }}>
          <IconFastForward className="size-4" />
          {advancing ? 'Finishing matches…' : 'Skip ahead'}
        </button>
      )}
    </>
  )
}

export function TourneyScreen({ id }: { id: string }) {
  const world = useWorld()
  const tourney = world.tournaments[id]
  if (!tourney) {
    return (
      <div className="px-6 pt-24 text-center">
        <p className="font-garamond text-[24px] font-semibold">Tournament not found</p>
        <button type="button" className="fs-btn mt-4" onClick={goBack}>
          Back
        </button>
      </div>
    )
  }
  return (
    <div className="fs-offline-tourney pb-10">
      <TournamentHeading name={tourney.name} elimination={tourney.elimination} onBack={goBack} />
      <div className="px-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Chip icon={IconFriends}>{tourney.size} players</Chip>
          <Chip icon={IconFlag}>To {tourney.target}</Chip>
          <Chip icon={tourney.spectators ? IconEye : IconLock}>{tourney.spectators ? 'Spectators' : 'Private'}</Chip>
        </div>
        {tourney.rules && <p className="mb-4 text-base text-ivory/75">{describeTableRules(tourney.rules)}</p>}
        {tourney.status === 'registering' ? <Registration world={world} tourney={tourney} /> : <Bracket world={world} tourney={tourney} />}
      </div>
    </div>
  )
}
