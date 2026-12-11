import { useState } from 'react'
import { DEFAULT_TOURNAMENT_RULES } from '../../../shared/table-rules'
import { defaultTournamentName, type TournamentElimination } from '../../../shared/tournament-bracket'
import { HostTournamentSheet } from './HostTournamentSheet'
import { hostTourney, ME_ID, openScreen, presenceOf, useWorld, type GameLength, type Tournament } from '../../online/world'
import { IconBolt, IconBracket, IconCheck, IconLock, IconPlus, IconSend } from '../icons'
import { AppBar, Avatar, Field, practiceAvailability, RowList, Segmented, TourneyCard } from '../ui'

function HostTourneySheet({ onClose }: { onClose: () => void }) {
  const world = useWorld()
  const [name, setName] = useState(() => defaultTournamentName(world.people[ME_ID].handle))
  const [format, setFormat] = useState<Tournament['format']>('sit-and-go')
  const [elimination, setElimination] = useState<TournamentElimination>('single')
  const [target, setTarget] = useState<GameLength>(61)
  const [spectators, setSpectators] = useState(true)
  const [rules, setRules] = useState(DEFAULT_TOURNAMENT_RULES)
  const [invite, setInvite] = useState<string[]>([])
  const seats = format === 'knockout' ? 7 : 3

  const toggle = (id: string) =>
    setInvite((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : current.length < seats ? [...current, id] : current,
    )
  const host = () => {
    const id = hostTourney({ name, format, elimination, target, spectators, invite, rules })
    onClose()
    openScreen({ kind: 'tourney', id })
  }

  return (
    <HostTournamentSheet name={name} onName={setName} target={target} onTarget={setTarget}
      elimination={elimination} onElimination={setElimination}
      spectators={spectators} onSpectators={setSpectators} rules={rules} onRules={setRules}
      onClose={onClose} onSubmit={host} players={
      <Field label="Players" icon={IconBracket}>
        <Segmented
          label="Players"
          value={format}
          options={[
            { value: 'sit-and-go', label: '4 players' },
            { value: 'knockout', label: '8 players' },
          ]}
          onChange={(value) => {
            setFormat(value)
            setTarget(value === 'knockout' ? 121 : 61)
            setInvite((current) => current.slice(0, value === 'knockout' ? 7 : 3))
          }}
        />
      </Field>
      }>
      <Field label={`Invite friends · ${invite.length} of ${seats}`} icon={IconSend}>
        <RowList>
          {world.friends.map((id) => {
            const person = world.people[id]
            const presence = presenceOf(world, id)
            const on = invite.includes(id)
            return (
              <button
                key={id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(id)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left"
              >
                <Avatar person={person} size={38} presence={presence} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] font-semibold leading-tight">{person.name}</span>
                  <span className="fs-invite-presence block text-[13.5px] italic text-ivory/80">{practiceAvailability[presence]}</span>
                </span>
                <span
                  className={`grid size-6 place-items-center rounded-full border ${
                    on ? 'border-transparent bg-[linear-gradient(180deg,#f6dc9c,#b98431)] text-[#2b1806]' : 'border-[rgb(241_211_139/0.4)]'
                  }`}
                >
                  {on && <IconCheck className="size-4" />}
                </span>
              </button>
            )
          })}
        </RowList>
      </Field>
    </HostTournamentSheet>
  )
}

const ORDER: Record<Tournament['status'], number> = { running: 0, registering: 1, complete: 2 }

export function TourneysScreen() {
  const world = useWorld()
  const [hosting, setHosting] = useState(false)
  const tournaments = Object.values(world.tournaments).sort((a, b) => ORDER[a.status] - ORDER[b.status])

  return (
    <div className="fs-tourney-list pb-8">
      <AppBar
        title="Tournaments"
        right={
          <button type="button" className="fs-btn fs-btn-sm" onClick={() => setHosting(true)}>
            <IconPlus className="size-4" />
            Host
          </button>
        }
      />
      <div className="space-y-4 px-5 pt-3">
        {tournaments.map((tourney) => (
          <TourneyCard key={tourney.id} world={world} tourney={tourney} />
        ))}
        <div className="fs-panel p-4">
          <p className="fs-caps text-[9px] text-brass-hi/80">Formats</p>
          <dl className="mt-3 space-y-3.5">
            {[
              { icon: IconBolt, title: 'Sit & Go', body: 'Four players, short games to 61. Starts the moment the last seat fills.' },
              { icon: IconBracket, title: 'Single or double elimination', body: 'Choose whether one loss or two ends a player’s run.' },
              { icon: IconLock, title: 'Private bracket', body: 'Host four or eight players, with or without spectators.' },
            ].map(({ icon: Glyph, title, body }) => (
              <div key={title} className="flex gap-3">
                <span className="fs-icon-ring">
                  <Glyph className="size-[18px]" />
                </span>
                <div>
                  <dt className="text-[17px] font-semibold leading-tight">{title}</dt>
                  <dd className="text-[15px] italic leading-snug text-ivory/85">{body}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {hosting && <HostTourneySheet onClose={() => setHosting(false)} />}
    </div>
  )
}
