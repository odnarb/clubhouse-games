import assert from 'node:assert/strict'
import test from 'node:test'
import { newWifiPlayerCode, readWifiPlayer, writeWifiPlayer } from '../src/mvp/wifi-player'

function testStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
}

test('both games reuse legacy credentials and keep Wi-Fi hosts and browser players separate', () => {
  const device = testStorage()
  const tab = testStorage()
  const previous = ['sessionStorage', 'localStorage'].map(key => Object.getOwnPropertyDescriptor(globalThis, key))
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: tab })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: device })
  try {
    const host = 'http://192.168.1.5:5173'
    const code = newWifiPlayerCode()
    assert.match(code, /^wifi_[a-f0-9]{32}$/)
    device.setItem('table121.dev.player:' + host, code)
    assert.equal(readWifiPlayer(host), code)
    assert.equal(readWifiPlayer('http://192.168.1.6:5173'), '')
    assert.equal(readWifiPlayer(), '')
    tab.setItem('table121.dev.player', 'old_tab')
    assert.equal(readWifiPlayer(), 'old_tab')
    assert.equal(device.getItem('table121.dev.devicePlayer'), 'old_tab')
    tab.removeItem('table121.dev.player')
    assert.equal(readWifiPlayer(), 'old_tab')
    writeWifiPlayer('new_tab')
    device.setItem('table121.dev.devicePlayer', 'different_tab')
    writeWifiPlayer('', undefined, 'new_tab')
    assert.equal(readWifiPlayer(), 'different_tab')
    writeWifiPlayer('', host, code)
    assert.equal(readWifiPlayer(host), '')
    assert.equal(readWifiPlayer(), 'different_tab')
  } finally {
    for (const [i, key] of ['sessionStorage', 'localStorage'].entries()) {
      if (previous[i]) Object.defineProperty(globalThis, key, previous[i]!)
      else Reflect.deleteProperty(globalThis, key)
    }
  }
})
