import { useEffect, useRef } from 'react'
import { sounds } from './audio'
import { NotificationCursor } from './notificationCursor'

export function useNotificationSound(scope: string, ids: readonly string[] | undefined, connected = true) {
  const cursor = useRef(new NotificationCursor())
  const nativeActive = useRef(true)
  useEffect(() => {
    const visibility = () => { if (document.hidden) cursor.current.baseline() }
    const native = (event: Event) => {
      nativeActive.current = Boolean((event as CustomEvent<boolean>).detail)
      if (!nativeActive.current) cursor.current.baseline()
    }
    const reconnect = () => cursor.current.baseline()
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('table121:app-active', native)
    window.addEventListener('online', reconnect)
    window.addEventListener('offline', reconnect)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('table121:app-active', native)
      window.removeEventListener('online', reconnect)
      window.removeEventListener('offline', reconnect)
    }
  }, [])
  useEffect(() => {
    const active = connected && nativeActive.current && !document.hidden
    if (!connected) cursor.current.baseline()
    if (cursor.current.update(scope, ids, active)) sounds.message()
  }, [scope, ids, connected])
}
