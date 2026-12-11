import { Capacitor } from '@capacitor/core'
import { ClubApi } from '../mvp/api'
import { privateLanOrigin } from '../mvp/config'
import { initializeLocalConnection, localConnectionState } from '../mvp/local-server'
import { newWifiPlayerCode, readWifiPlayer, writeWifiPlayer } from '../mvp/wifi-player'
import { DEVICE_THEME_KEY } from '../fireside/device-theme'
import { isTableFelt, type TableFelt } from '../../shared/table-styles'
import { PRACTICE_PLAYER_ID, type PracticePoker } from '../../shared/poker-practice'

const prefix = 'brasswick.v1.'
export { PRACTICE_PLAYER_ID as PRACTICE_ID }

export function readSetting<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(prefix + key)
    return item === null ? fallback : JSON.parse(item) as T
  } catch { return fallback }
}

export function writeSetting(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value))
    return true
  } catch { return false }
}

export function readPractice(): PracticePoker | null {
  const game = readSetting<PracticePoker | null>('practice', null)
  if (!game || !Array.isArray(game.seats)) return null
  return game.seats.some(s => s.id === PRACTICE_PLAYER_ID || (game.watching && s.id === 'practice-house')) ? game : null
}

export function preferredRoom(): TableFelt {
  const pokerFelt = readSetting('felt', '')
  if (isTableFelt(pokerFelt)) return pokerFelt
  try {
    const shared = JSON.parse(localStorage.getItem(DEVICE_THEME_KEY) || 'null')?.felt
    if (isTableFelt(shared)) return shared
  } catch { /* Use the poker room's default when the shared preference is unavailable. */ }
  return 'red'
}

export async function pokerConnection(): Promise<{ api: ClubApi | null; origin: string; native: boolean }> {
  await initializeLocalConnection()
  const native = Capacitor.isNativePlatform()
  const local = localConnectionState()
  const origin = native ? local.origin : window.location.origin
  if (native && (!local.available || !origin)) return { api: null, origin: '', native }
  if (!native && !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) && !privateLanOrigin(origin)) {
    throw new Error('Open the PC’s local Wi-Fi address to play with other devices.')
  }
  const host = native ? origin : undefined
  let credential = readWifiPlayer(host)
  if (!credential) {
    credential = newWifiPlayerCode()
    writeWifiPlayer(credential, host)
  }
  return { api: new ClubApi(origin, async () => 'dev:' + credential), origin, native }
}
