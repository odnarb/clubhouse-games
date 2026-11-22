import { useState } from 'react'
import { ME_ID, resetDemo, updateSettings, useWorld } from '../../online/world'
import {
  IconBook,
  IconEye,
  IconFlame,
  IconHand,
  IconHistory,
  IconLive,
  IconPalette,
  IconPercent,
  IconRefresh,
  IconShield,
  IconStar,
  IconTables,
  IconTrophy,
  IconVibrate,
  IconVoice,
  IconVolume,
} from '../icons'
import { ScoringGuide } from '../table/panels'
import { HandScorecard } from '../HandScorecard'
import { PracticeDecisions } from '../PracticeDecisions'
import { AppBar, Avatar, Chip, FeltPicker, NavRow, RowList, SectionTitle, ToggleRow, type Icon } from '../ui'

export function ProfileScreen() {
  const world = useWorld()
  const [guide, setGuide] = useState(false)
  const me = world.people[ME_ID]
  const { played, won, skunks } = world.stats
  const stats: [Icon, string, string | number][] = [
    [IconTables, 'Games', played],
    [IconTrophy, 'Wins', won],
    [IconPercent, 'Win rate', `${Math.round((won / Math.max(1, played)) * 100)}%`],
    [IconFlame, 'Skunks', skunks],
  ]
  const set = updateSettings

  return (
    <div className="pb-10">
      <AppBar kicker="Your demo seat" title="Profile" />
      <div className="px-5">
        <div className="fs-felt-panel mt-3 flex items-center gap-4 p-4">
          <Avatar person={me} size={72} presence="online" />
          <div className="min-w-0">
            <p className="truncate font-garamond text-[27px] font-semibold leading-tight">{me.name}</p>
            <p className="truncate text-[15px] italic text-ivory/65">
              {me.handle} · {me.place}
            </p>
            <div className="mt-1.5">
              <Chip icon={IconStar} tone="brass">
                Offline practice
              </Chip>
            </div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {stats.map(([Glyph, label, value]) => (
            <div key={label} className="fs-panel flex flex-col items-center px-1 py-3 text-center">
              <Glyph className="size-4 text-brass-hi/80" />
              <p className="fs-gilt mt-1.5 font-garamond text-[24px] font-bold leading-none">{value}</p>
              <p className="fs-label mt-1.5 text-[8px]">{label}</p>
            </div>
          ))}
        </div>

        <p className="mt-3 text-center text-[14px] italic text-ivory/70">Your completed practice games on this device.</p>
        <SectionTitle icon={IconHistory}>Recent games</SectionTitle>
        {!world.history.length && <p className="mb-4 text-[16px] text-ivory/75">Finish a practice game to start your record.</p>}
        <RowList>
          {world.history.map((record) => {
            const opponent = world.people[record.opponent]
            const date = record.completedAt ? new Date(record.completedAt).toLocaleDateString() : record.when === 'Just now' ? 'Earlier practice' : record.when
            return (
              <article key={record.id}><div className="flex items-center gap-3 px-4 py-2.5">
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full font-cinzel text-[11px] font-bold ${
                    record.won ? 'bg-[linear-gradient(180deg,#f6dc9c,#b98431)] text-[#2b1806]' : 'bg-black/30 text-ivory/55 ring-1 ring-ivory/15'
                  }`}
                  aria-label={record.won ? 'Won' : 'Lost'}
                >
                  {record.won ? 'W' : 'L'}
                </span>
                <Avatar person={opponent} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[17px] font-semibold leading-tight">vs {opponent?.first}</p>
                  <p className="truncate text-[13.5px] italic text-ivory/55">{record.event && `${record.event} · `}{date}{record.reason === 'forfeit' && ' · Forfeit'}</p>
                </div>
                {record.skunk && <Chip icon={IconFlame}>Skunk</Chip>}
                <span className={`font-garamond text-[18px] font-bold ${record.won ? 'fs-gilt' : 'text-ivory/60'}`}>
                  {record.you}–{record.them}
                </span>
              </div>{record.scorecard && <HandScorecard rows={record.scorecard} />}
              {!!record.practiceHands?.length && <PracticeDecisions hands={record.practiceHands} />}</article>
            )
          })}
        </RowList>

        <SectionTitle icon={IconPalette}>Table felt</SectionTitle>
        <FeltPicker value={world.settings.felt} onChange={(felt) => set({ felt })} />

        <SectionTitle icon={IconVolume}>At the table</SectionTitle>
        <div className="fs-panel divide-y divide-[rgb(241_211_139/0.12)] px-4">
          <ToggleRow icon={IconHand} label="Guided hints" hint="Brass highlights show where to tap next." checked={world.settings.hints} onChange={(hints) => set({ hints })} />
          <ToggleRow icon={IconVolume} label="Sound effects" hint="Cards, pegs and quiet turn reminders." checked={world.settings.sound} onChange={(sound) => set({ sound })} />
          <ToggleRow icon={IconVibrate} label="Haptics" hint="A gentle tap as pegs move, on supported phones." checked={world.settings.haptics} onChange={(haptics) => set({ haptics })} />
          <ToggleRow icon={IconVoice} label="Call the count aloud" hint="Hear each hand counted at the show." checked={world.settings.voice} onChange={(voice) => set({ voice })} />
        </div>

        <SectionTitle icon={IconShield}>Privacy</SectionTitle>
        <div className="fs-panel divide-y divide-[rgb(241_211_139/0.12)] px-4">
          <ToggleRow icon={IconEye} label="Friends can watch me" hint="Lets friends join the rail at your tables." checked={world.settings.allowWatch} onChange={(allowWatch) => set({ allowWatch })} />
          <ToggleRow icon={IconLive} label="Show when I’m online" hint="Friends see you by the fire." checked={world.settings.showOnline} onChange={(showOnline) => set({ showOnline })} />
        </div>

        <SectionTitle icon={IconBook}>Help & prototype</SectionTitle>
        <div className="fs-panel divide-y divide-[rgb(241_211_139/0.12)] overflow-hidden">
          <NavRow icon={IconBook} label="Scoring guide" hint="Fifteens, runs, nobs and the rest." onClick={() => setGuide(true)} />
          <NavRow icon={IconRefresh} label="Reset the demo" hint="Clears games and local chat; keeps preferences." onClick={() => { if (window.confirm('Reset saved games, friends and local chat? Your preferences will be kept.')) resetDemo() }} />
        </div>
        <p className="mt-4 text-center text-[14px] italic leading-snug text-ivory/45">
          Table121 · Offline practice. Opponent profiles and social activity are simulated. Your game results and settings are saved on this device.
        </p>
      </div>
      {guide && <ScoringGuide onClose={() => setGuide(false)} />}
    </div>
  )
}
