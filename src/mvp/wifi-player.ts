// Preserve the storage keys used by installed APKs and existing browser sessions.
const playerKey = 'table121.dev.player'
const deviceKey = 'table121.dev.devicePlayer'
export const validWifiPlayer = (value: string) => /^[a-zA-Z0-9_-]{1,40}$/.test(value)

export function readWifiPlayer(host?: string): string {
  if (host) {
    const value = localStorage.getItem(playerKey + ':' + host) ?? ''
    return validWifiPlayer(value) ? value : ''
  }
  const session = sessionStorage.getItem(playerKey)
  if (session && validWifiPlayer(session)) {
    // Older browser builds kept this credential only for the life of the tab.
    try {
      if (!localStorage.getItem(deviceKey)) localStorage.setItem(deviceKey, session)
    } catch { /* The tab still has its credential. */ }
    return session
  }
  const device = localStorage.getItem(deviceKey)
  return device && validWifiPlayer(device) ? device : ''
}

export function writeWifiPlayer(value: string, host?: string, previous?: string) {
  if (value && !validWifiPlayer(value)) throw new Error('Invalid Wi-Fi player code.')
  const storage = host ? localStorage : sessionStorage
  const key = host ? playerKey + ':' + host : playerKey
  if (value) storage.setItem(key, value)
  else storage.removeItem(key)
  if (!host) {
    if (value) localStorage.setItem(deviceKey, value)
    else if (localStorage.getItem(deviceKey) === previous) localStorage.removeItem(deviceKey)
  }
}

export function newWifiPlayerCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return 'wifi_' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}
