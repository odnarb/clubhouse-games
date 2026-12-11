import { ProfileCard, ProfileStats, ProfileTabs } from './ProfileCard'
import { CareerPanel } from '../CareerPanel'
import { availableFinish } from '../../../shared/career'
import { secondaryHandle } from '../../member-labels'
import { useEffect, useState } from 'react'
import { OfflineModeSetting } from '../../play-mode'
import { LocalServerSettings } from '../../mvp/LocalServerSettings'
import { GameHomeShortcut } from '../../GameHomeShortcut'
import { DevicePlaySettings } from '../../display-settings'
import { BotDifficultySetting } from '../BotDifficultySetting'
import { ME_ID, resetDemo, updateSettings, useWorld } from '../../online/world'
import {
  IconBook,
  IconEye,
  IconHand,
  IconHistory,
  IconLodge,
  IconRefresh,
  IconShield,
  IconStar,
  IconVibrate,
  IconVoice,
  IconVolume,
} from '../icons'
import { ScoringGuide } from '../table/panels'
import { MatchArchive } from '../MatchArchive'
import { MatchHistoryRow, type ArchiveEntry } from '../MatchHistoryRow'
import { AppBar, Chip, NavRow, RowList, SectionTitle, TextAction, ToggleRow } from '../ui'
import { TableThemePicker } from '../TableThemePicker'

export function ProfileScreen() {
  const world = useWorld()
  const [guide, setGuide] = useState(false)
  const [archive, setArchive] = useState<ArchiveEntry | 'all' | null>(null)
  const [section, setSection] = useState<'overview' | 'settings'>('overview')
  useEffect(() => {
    if (section !== 'settings' || guide) return
    const back = (event: Event) => {
      if (event.defaultPrevented) return
      event.preventDefault()
      setSection('overview')
    }
    window.addEventListener('table121:back', back)
    return () => window.removeEventListener('table121:back', back)
  }, [section, guide])
  const me = world.people[ME_ID]
  const set = updateSettings
  const matches = world.history.map(record => ({
    record, opponentName: world.people[record.opponent]?.name ?? 'Practice opponent',
  }))

  return (
    <div className="fs-profile-screen pb-10" data-profile-view={section}>
      <AppBar title="Profile" />
      <div className="px-5">
        <ProfileCard person={me} detail={secondaryHandle({ displayName: me.name, handle: me.handle })} online={false}
          badge={<Chip icon={IconStar} tone="brass">Offline</Chip>} />
        <ProfileTabs value={section} onChange={setSection} />
        {section === 'overview' ? <>
        <ProfileStats stats={world.stats} />
        <CareerPanel practice xp={world.practiceXp ?? 0} bestHand={world.practiceBestHand} finish={availableFinish(world.settings.boardFinish, world.practiceXp)}
          onChoose={boardFinish => updateSettings({ boardFinish })} />
        <SectionTitle icon={IconHistory} action={<TextAction onClick={() => setArchive('all')}>Match history</TextAction>}>Recent games</SectionTitle>
        {!world.history.length && <p className="mb-4 text-[16px] text-ivory/75">Finish a practice game to start your record.</p>}
        <RowList>
          {matches.slice(0, 5).map(entry => <MatchHistoryRow key={entry.record.id} {...entry} onOpen={() => setArchive(entry)} />)}
        </RowList>

        </> : <>
        <SectionTitle icon={IconLodge}>Play settings</SectionTitle>
        <div className="fs-panel divide-y divide-brass/20 px-4"><OfflineModeSetting /><DevicePlaySettings soundEnabled={world.settings.sound} /><BotDifficultySetting /></div>
        <TableThemePicker practiceFelt={world.settings.felt} />

        <SectionTitle icon={IconVolume}>At the table</SectionTitle>
        <div className="fs-panel divide-y divide-[rgb(241_211_139/0.12)] px-4">
          <ToggleRow icon={IconHand} label="Guided hints" hint="Brass highlights show where to tap next." checked={world.settings.hints} onChange={(hints) => set({ hints })} />
          <ToggleRow icon={IconVolume} label="Sound effects" checked={world.settings.sound} onChange={(sound) => set({ sound })} />
          <ToggleRow icon={IconVibrate} label="Vibration" checked={world.settings.haptics} onChange={(haptics) => set({ haptics })} />
          <ToggleRow icon={IconVoice} label="Read hand scores aloud" checked={world.settings.voice} onChange={(voice) => set({ voice })} />
        </div>

        <SectionTitle icon={IconShield}>Privacy</SectionTitle>
        <div className="fs-panel divide-y divide-[rgb(241_211_139/0.12)] px-4">
          <ToggleRow icon={IconEye} label="Allow spectators by default" checked={world.settings.allowWatch} onChange={(allowWatch) => set({ allowWatch })} />
        </div>

        <SectionTitle icon={IconBook}>Help</SectionTitle>
        <div className="fs-panel divide-y divide-[rgb(241_211_139/0.12)] overflow-hidden">
          <NavRow icon={IconBook} label="Scoring guide" onClick={() => setGuide(true)} />
          <NavRow icon={IconRefresh} label="Reset offline games" onClick={() => { if (window.confirm('Clear all offline games, friends and chat on this device? Your settings will be kept.')) resetDemo() }} />
        </div>
        <GameHomeShortcut game="cribbage" />
        <LocalServerSettings />
        </>}
      </div>
      {guide && <ScoringGuide onClose={() => setGuide(false)} />}
      {archive && <MatchArchive practice={matches} initialMatch={archive === 'all' ? undefined : archive} onClose={() => setArchive(null)} />}
    </div>
  )
}
