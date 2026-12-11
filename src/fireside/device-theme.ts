import { canUseFelt, isTableFelt, type TableFelt } from '../../shared/table-styles'
import type { MembershipPlanTier } from '../../shared/membership-plans'

export const DEVICE_THEME_KEY = 'table121.tableTheme'
export type DeviceTheme = { felt: TableFelt; chosen: boolean; tier: MembershipPlanTier; memberId: string | null }

export function guestTheme(device: DeviceTheme): DeviceTheme {
  const eligible = canUseFelt('free', device.felt)
  return { felt: eligible ? device.felt : 'green', chosen: eligible && device.chosen, tier: 'free', memberId: null }
}

/** A non-default felt in the older practice save was chosen by the player. */
export function readTheme(stored: string | null, practiceFelt: TableFelt): DeviceTheme {
  try {
    const saved = stored && JSON.parse(stored)
    if (saved && isTableFelt(saved.felt) && typeof saved.chosen === 'boolean') {
      const memberId = typeof saved.memberId === 'string' && saved.memberId.length ? saved.memberId : null
      const legacyClub = saved.clubStyles === true || (saved.memberId === null && saved.tier === 'club')
      const tier = memberId && ['free', 'club', 'plus', 'pro'].includes(saved.tier)
        ? saved.tier as MembershipPlanTier : legacyClub ? 'club' : 'free'
      if (canUseFelt(tier, saved.felt)) return { felt: saved.felt, chosen: saved.chosen, tier, memberId }
    }
  } catch { /* Recover from a partial or outdated setting. */ }
  const felt = canUseFelt('free', practiceFelt) ? practiceFelt : 'green'
  return { felt, chosen: felt !== 'green', tier: 'free', memberId: null }
}

export function memberTheme(device: DeviceTheme, savedFelt: TableFelt, tier: MembershipPlanTier, memberId: string): DeviceTheme {
  const sameMember = !device.memberId || device.memberId === memberId
  const chosen = sameMember && device.chosen && canUseFelt(tier, device.felt) && device.felt !== savedFelt
  const accountFelt = canUseFelt(tier, savedFelt) ? savedFelt : 'green'
  return { felt: chosen ? device.felt : accountFelt, chosen, tier, memberId }
}
