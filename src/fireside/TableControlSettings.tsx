import { SettingSwitch } from './SettingSwitch'
import { updateTablePreferences, useTablePreferences, type MotionPreference } from './table-preferences'

export function KeepAwakeSetting() {
  const { keepAwake } = useTablePreferences()
  return <SettingSwitch title="Keep screen awake at my table" checked={keepAwake}
    onChange={value => updateTablePreferences({ keepAwake: value })} />
}

export function MotionChoice({ label, onChange }: { label: string; onChange?: () => void }) {
  const { motion } = useTablePreferences()
  return <label className="fs-motion-choice">{label}
    <select value={motion} onChange={event => {
      updateTablePreferences({ motion: event.target.value as MotionPreference })
      onChange?.()
    }}>
      <option value="standard">Standard</option><option value="fast">Fast</option><option value="reduced">Reduced</option>
    </select>
  </label>
}

export type SoundLevel = 'tableVolume' | 'alertVolume'
export function SoundLevels({ enabled, preview }: { enabled: boolean; preview: (key: SoundLevel) => void }) {
  const settings = useTablePreferences()
  return <>{(['tableVolume','alertVolume'] as const).map(key => {
    const label = key === 'tableVolume' ? 'Table sounds' : 'Alerts'
    return <div key={key} className="fs-volume-control">
      <label>{label}<span>{settings[key]}%</span>
        <input type="range" min="0" max="100" step="5" value={settings[key]} aria-label={label} aria-valuetext={settings[key] + ' percent'}
          onChange={e => updateTablePreferences({ [key]: Number(e.target.value) })} />
      </label>
      <button type="button" className="fs-volume-preview" disabled={!enabled || settings[key] === 0}
        aria-label={'Preview ' + label.toLowerCase()} onClick={() => preview(key)}>Preview</button>
    </div>
  })}</>
}
