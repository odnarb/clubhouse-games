import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { clubGames, type ClubGame } from './game-entry'
import { gameWindow } from './game-window'

export function GameHomeShortcut({ game }: { game: ClubGame }) {
  const [available, setAvailable] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return
    let active = true
    const refresh = async () => {
      if (document.hidden) return
      const status = await gameWindow.gameShortcutAvailable({ game }).catch(() => ({ available: false }))
      if (active) setAvailable(status.available)
    }
    void refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [game])

  async function pin() {
    setError(false)
    setPending(true)
    try {
      const { requested } = await gameWindow.pinGameShortcut({ game })
      const { available } = await gameWindow.gameShortcutAvailable({ game })
      setAvailable(available)
      setError(!requested && available)
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  if (!available) return null
  return <>
    <button type="button" className="fs-btn fs-btn-ghost" disabled={pending} onClick={() => void pin()}>Add {clubGames[game].name} to Home screen</button>
    {error && <p role="alert">Your launcher couldn’t add the shortcut. Try again.</p>}
  </>
}
