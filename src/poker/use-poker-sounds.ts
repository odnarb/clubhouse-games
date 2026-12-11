import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { App as NativeApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import type { PokerView } from '../../shared/poker'
import fold from '../assets/audio/classic-v1/deal.wav?url'
import knock from '../assets/audio/classic-v1/reminder.wav?url'
import menu from '../assets/audio/classic-v1/peg.wav?url'
import turn from '../assets/audio/classic-v1/turn.wav?url'
import deal from '../assets/audio/classic-v1/shuffle.wav?url'
import chips from './assets/chips.wav?url'
import { createBrowserSoundPlayer } from '../fireside/audioPlayer'
import { useTablePreferences } from '../fireside/table-preferences'
import type { SoundLevel } from '../fireside/TableControlSettings'
import { readSetting, writeSetting } from './poker-client'
import { isOlderPokerSoundFrame, pokerSoundEvents, type PokerTableCue } from './poker-sound-events'

const player = createBrowserSoundPlayer({ fold, knock, menu, turn, deal, chips }, () => !document.hidden)
const level: Record<PokerTableCue, number> = { fold: .8, knock: .95, chips: .36, turn: .77, deal: .56 }

export function usePokerSounds(game: PokerView | null, table: string, viewer: string | null, connected: boolean) {
  const [enabled, setEnabled] = useState(() => readSetting<boolean>('sound', true) !== false)
  const { tableVolume, alertVolume } = useTablePreferences()
  const previous = useRef<PokerView | null>(null)
  const timers = useRef<number[]>([])
  const active = useRef(true)
  const skipCatchup = useRef(false)

  function clearPending() {
    timers.current.forEach(window.clearTimeout)
    timers.current = []
  }

  useEffect(() => {
    let nativeActive = true
    let mounted = true
    function visibility() {
      const next = nativeActive && !document.hidden
      if (active.current && !next) { clearPending(); skipCatchup.current = true }
      active.current = next
      player.setActive(next)
    }
    visibility()
    document.addEventListener('visibilitychange', visibility)
    const native = Capacitor.isNativePlatform() ? NativeApp.addListener('appStateChange', state => {
      if (mounted) { nativeActive = state.isActive; visibility() }
    }) : null
    return () => {
      mounted = false
      void native?.then(listener => listener.remove()).catch(() => {})
      document.removeEventListener('visibilitychange', visibility)
      clearPending()
      player.setActive(false)
    }
  }, [])
  useEffect(() => { player.setVolumes(tableVolume / 100, alertVolume / 100) }, [tableVolume, alertVolume])
  useEffect(() => { player.setEnabled(enabled); if (!enabled) clearPending() }, [enabled])
  useEffect(() => {
    previous.current = null
    skipCatchup.current = false
    clearPending()
    player.stop()
  }, [table])
  useEffect(() => {
    if (!game) { previous.current = null; clearPending(); return }
    const old = previous.current
    if (isOlderPokerSoundFrame(old, game)) return
    previous.current = game
    if (!connected || !active.current) {
      clearPending()
      skipCatchup.current = true
      return
    }
    if (skipCatchup.current) { skipCatchup.current = false; return }
    if (!enabled) return
    const cues = pokerSoundEvents(old, game, viewer)
    if (!cues.length) return
    clearPending()
    cues.forEach((cue, i) => {
      const play = () => player.play(cue, level[cue])
      if (i === 0) play()
      else timers.current.push(window.setTimeout(play, 185 * i))
    })
  }, [game, viewer, table, connected, enabled])

  function setSound(value: boolean) {
    setEnabled(value)
    writeSetting('sound', value)
    player.setEnabled(value)
    if (value) { player.unlock(); player.play('menu', .28) }
  }
  function menuClick(event: MouseEvent<HTMLElement>) {
    const control = event.target instanceof Element ? event.target.closest('button, summary, input[type=radio]') : null
    if (!control || control.matches(':disabled') || control.closest('[data-poker-sound-switch]')) return
    player.unlock()
    if (control.matches('[data-poker-command]')) {
      // The player has seen the current table and is acting after a resume.
      skipCatchup.current = false
      return
    }
    player.play('menu', .28)
  }
  function preview(key: SoundLevel) {
    const cue = key === 'tableVolume' ? 'chips' : 'turn'
    player.unlock()
    player.play(cue, level[cue])
  }
  return { enabled, setSound, preview, gestures: { onPointerDownCapture: player.unlock, onKeyDownCapture: player.unlock, onClickCapture: menuClick } }
}
