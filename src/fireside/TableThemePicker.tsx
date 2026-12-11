import { useContext } from 'react'
import type { Me } from '../../shared/protocol'
import { canUseFelt, type TableFelt } from '../../shared/table-styles'
import { useDeviceTheme } from '../display-settings'
import { updateSettings, WorldOverride, type FeltTheme } from '../online/world'
import { guestTheme } from './device-theme'
import { RoomDesignPicker } from './RoomDesignPicker'

export function TableThemePicker({ practiceFelt = 'green', onAccountChange, disabled, guest = false }: {
  practiceFelt?: FeltTheme
  onAccountChange?: (felt: TableFelt) => Promise<Me | null>
  disabled?: boolean
  guest?: boolean
}) {
  const device = useDeviceTheme()
  const preview = useContext(WorldOverride)
  const theme = device && !preview ? (guest ? guestTheme(device.theme) : device.theme) : null
  const current = theme?.felt ?? practiceFelt
  async function select(felt: TableFelt) {
    if (disabled || felt === current) return
    if (!theme || !device) {
      if (felt === 'green' || felt === 'red' || felt === 'blue') updateSettings({ felt })
      return
    }
    if (!canUseFelt(theme.tier, felt)) return
    if (onAccountChange) {
      const saved = await onAccountChange(felt)
      if (!saved || saved.member.id !== device.getTheme().memberId) return
      device.saveTheme({ felt: saved.settings.felt, chosen: false, tier: saved.membership.tier, memberId: saved.member.id })
    } else {
      device.saveTheme({ ...theme, felt, chosen: true })
    }
  }
  return <RoomDesignPicker current={current} onSelect={select} disabled={disabled}
    access={{ tier: theme?.tier ?? 'free', coreOnly: !theme }} />
}
