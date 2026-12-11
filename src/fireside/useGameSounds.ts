import { useEffect, useRef, useState } from 'react'
import { sounds } from './audio'
import { useMotionScale, useTablePreferences } from './table-preferences'
import { hasNewIncoming, isOlderSoundSnapshot, planGameSounds, type GameSoundSnapshot } from './gameSoundEvents'

type GuardOptions = { enabled: boolean; source: unknown; remote?: boolean }

/** Resume must not turn a recovered server snapshot into a backlog of alerts. */
function useSoundGuard({ enabled, source, remote = false }: GuardOptions) {
  const sourceRef = useRef(source)
  sourceRef.current = source
  const resumed = useRef(false)
  const pausedSource = useRef<unknown>(null)
  const nativeActive = useRef(true)
  const [epoch, setEpoch] = useState(0)
  useEffect(() => {
    const reset = () => {
      resumed.current = remote
      pausedSource.current = sourceRef.current
      setEpoch(value => value + 1)
    }
    const native = (event: Event) => {
      nativeActive.current = (event as CustomEvent<boolean>).detail
      reset()
    }
    document.addEventListener('visibilitychange', reset)
    window.addEventListener('online', reset)
    window.addEventListener('offline', reset)
    window.addEventListener('table121:app-active', native)
    return () => {
      document.removeEventListener('visibilitychange', reset)
      window.removeEventListener('online', reset)
      window.removeEventListener('offline', reset)
      window.removeEventListener('table121:app-active', native)
    }
  }, [remote])
  const active = enabled && !document.hidden && nativeActive.current && (!remote || navigator.onLine)
  const baselineOnly = () => {
    if (!active) {
      resumed.current = true
      pausedSource.current = source
      return true
    }
    if (resumed.current) {
      if (!remote || source !== pausedSource.current) resumed.current = false
      return true
    }
    return false
  }
  return { epoch, baselineOnly }
}

export function useGameSounds(snapshot: GameSoundSnapshot | null, options: GuardOptions) {
  const motionScale = useMotionScale()
  const previous = useRef<GameSoundSnapshot | null>(null)
  const latest = useRef(snapshot)
  latest.current = snapshot
  const guard = useSoundGuard(options)

  useEffect(() => {
    const next = latest.current
    if (!next) { previous.current = null; return }
    const before = previous.current
    // A late/stale result must not rewind the event cursor.
    if (isOlderSoundSnapshot(before, next)) return
    const baseline = guard.baselineOnly()
    previous.current = next
    if (baseline) return
    const timers = planGameSounds(before, next).map(({ cue, delay }) =>
      window.setTimeout(() => sounds[cue](), delay * motionScale),
    )
    return () => timers.forEach(window.clearTimeout)
  }, [options.source, options.enabled, guard.epoch, motionScale])
}

/** IDs must already exclude messages sent by the local member. */
export function useIncomingMessageSounds(scope: string, incomingIds: readonly string[] | null, options: GuardOptions) {
  const previous = useRef<{ scope: string; ids: Set<string> } | null>(null)
  const { chatSounds } = useTablePreferences()
  const guard = useSoundGuard(options)
  useEffect(() => {
    if (!incomingIds) { previous.current = null; return }
    const prior = previous.current?.scope === scope ? previous.current.ids : null
    previous.current = { scope, ids: new Set(incomingIds) }
    if (!guard.baselineOnly() && chatSounds && hasNewIncoming(prior, incomingIds)) sounds.message()
  }, [scope, options.source, options.enabled, guard.epoch, chatSounds])
}
