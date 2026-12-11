import { Capacitor } from '@capacitor/core'
import { useEffect } from 'react'
import { useTablePreferences } from './fireside/table-preferences'

import { gameWindow } from './game-window'

export const protectSharedHand = (enabled: boolean) => gameWindow.setPrivateHandoff({ enabled })

export function useKeepTableAwake(seatedAtActiveTable: boolean) {
  const { keepAwake } = useTablePreferences()
  useEffect(() => {
    if (!keepAwake || !seatedAtActiveTable) return
    if (Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('Table121Window')) {
      void gameWindow.setKeepAwake({ enabled: true }).catch(() => {})
      return () => { void gameWindow.setKeepAwake({ enabled: false }).catch(() => {}) }
    }
    if (!navigator.wakeLock) return
    let generation = 0
    let lock: WakeLockSentinel | undefined
    const sync = () => {
      const request = ++generation
      void lock?.release().catch(() => {})
      lock = undefined
      if (!document.hidden) void navigator.wakeLock.request('screen').then(result => {
        if (generation === request) lock = result
        else void result.release().catch(() => {})
      }).catch(() => {})
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      generation++
      document.removeEventListener('visibilitychange', sync)
      void lock?.release().catch(() => {})
    }
  }, [keepAwake, seatedAtActiveTable])
}

/** Keep system navigation available in the clubhouse and in table dialogs. */
export function useGameNavigation(playing: boolean, pokerTable?: boolean) {
  useEffect(() => {
    if ((!playing && pokerTable === undefined) || Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('Table121Window')) return
    void gameWindow.setPlaying({ enabled: playing, pokerTable })
    if (playing) return () => { void gameWindow.setPlaying({ enabled: false }) }
  }, [playing, pokerTable])
}

/** Table sheets handle Back in window capture. The table gets the next turn, before the shell. */
export function useTableBack(requestExit: (() => void) | null) {
  useEffect(() => {
    if (!requestExit) return
    const back = (event: Event) => {
      if (event.defaultPrevented || document.querySelector('dialog[open], [aria-modal="true"]')) return
      event.preventDefault()
      requestExit()
    }
    document.addEventListener('table121:back', back)
    return () => document.removeEventListener('table121:back', back)
  }, [requestExit])
}
