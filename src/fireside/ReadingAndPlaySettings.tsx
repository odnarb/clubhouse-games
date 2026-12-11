import { useState } from 'react'
import { PlayingCard } from './cards'
import { SettingSwitch } from './SettingSwitch'
import { KeepAwakeSetting, MotionChoice, SoundLevels } from './TableControlSettings'
import { ChatControls, useTableChatPreferences } from './table/chat-preferences'
import { sounds } from './audio'
import { updateTablePreferences, useMotionScale, useTablePreferences, type MotionPreference } from './table-preferences'

function MotionSetting({ motion }: { motion: MotionPreference }) {
  const scale = useMotionScale()
  const [replay, setReplay] = useState(0)
  const preview = () => setReplay(value => value + 1)
  return <div className="fs-motion-setting">
    <MotionChoice label="Card & peg motion" onChange={preview} />
    <div className="fs-motion-example">
      <div key={replay} className="fs-motion-sample" data-preview={scale && replay ? 'playing' : undefined} aria-hidden="true">
        <PlayingCard card={{ rank: 1, suit: 'S', id: '1S' }} width={26} />
        <div className="fs-sample-board"><i /><i className="fs-moving-peg" /></div>
      </div>
      {scale ? <button type="button" className="fs-volume-preview" aria-label="Preview card and peg motion" onClick={preview}>Preview</button>
        : <span className="fs-still-preview" role="status">{motion === 'reduced' ? 'Still preview' : 'System reduced motion is on'}</span>}
    </div>
  </div>
}

export function ReadingAndPlaySettings({ soundEnabled, actor }: { soundEnabled: boolean; actor: string }) {
  const settings = useTablePreferences()
  const chat = useTableChatPreferences(actor)
  return <details className="fs-reading-settings">
    <summary>Cards, sound &amp; controls</summary>
    <SettingSwitch title="High-contrast cards" checked={settings.contrastFaces}
      onChange={contrastFaces => updateTablePreferences({ contrastFaces })} />
    <SettingSwitch title="Larger table text" detail="Enlarge score labels and prompts with the board in view."
      checked={settings.biggerText} onChange={biggerText => updateTablePreferences({ biggerText })} />
    <MotionSetting motion={settings.motion} />
    <SettingSwitch title="Confirm pegging plays" detail="Select a card, then tap Play."
      checked={settings.confirmPegging} onChange={confirmPegging => updateTablePreferences({ confirmPegging })} />
    <SettingSwitch title="Count one combination at a time" detail="Step through the show in practice."
      checked={settings.stepPractice} onChange={stepPractice => updateTablePreferences({ stepPractice })} />
    <KeepAwakeSetting />
    <ChatControls prefs={chat} />
    <SettingSwitch title="Chat sounds" detail="Play a sound for new table messages." checked={settings.chatSounds}
      onChange={chatSounds => updateTablePreferences({ chatSounds })} />
    <SoundLevels enabled={soundEnabled} preview={key => { sounds.unlock(); if (key === 'tableVolume') sounds.flip(); else sounds.turn() }} />
  </details>
}
