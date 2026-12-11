import { useCallback, useEffect, useRef, useState } from 'react'
import type { PokerAction } from '../../shared/poker'
import type { PokerRoomView } from '../../shared/poker-room'
import { ApiFailure, type ClubApi, failureMessage, requestId } from '../mvp/api'
import { pokerConnection } from './poker-client'

type RoomCommand = 'create' | 'join' | 'start' | 'action' | 'next' | 'top-up' | 'stand' | 'sit' | 'leave' | 'close'
type Options = { code?: string; name?: string; bots?: number; action?: PokerAction }

export function usePokerRoom(active: boolean) {
  const [room, setRoom] = useState<PokerRoomView | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState('')
  const [connectionError, setConnectionError] = useState('')
  const [network, setNetwork] = useState({ native: false, origin: '' })
  const client = useRef<ClubApi | null>(null)
  const sequence = useRef(0)
  const inFlight = useRef(false)
  const pending = useRef<{ signature: string; id: string } | null>(null)
  const [retry, setRetry] = useState(0)
  const generation = useRef(0)

  useEffect(() => {
    if (!active) return
    const abort = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const id = ++generation.current
    setReady(false)
    setConnected(false)
    setError('')
    setConnectionError('')
    setBusy(false)
    inFlight.current = false
    const valid = () => !abort.signal.aborted && generation.current === id
    async function poll(api: ClubApi) {
      const issued = sequence.current
      try {
        if (!inFlight.current) {
          const data = await api.request<{ room: PokerRoomView | null }>('/api/poker/current', { signal: abort.signal })
          if (valid() && issued === sequence.current) {
            setRoom(data.room?.status === 'closed' ? null : data.room)
            setReady(true)
            setConnected(true)
            setConnectionError('')
          }
        }
      } catch (e) {
        if (valid() && issued === sequence.current) {
          setConnected(false)
          setReady(true)
          setConnectionError(failureMessage(e))
        }
      } finally {
        if (valid()) timer = setTimeout(() => void poll(api), 1700)
      }
    }
    void pokerConnection().then(({ api, native, origin }) => {
      if (!valid()) return
      client.current = api
      setNetwork({ native, origin })
      if (api) void poll(api)
      else { setReady(true); setRoom(null) }
    }).catch(e => {
      if (valid()) { setConnectionError(failureMessage(e)); setReady(true) }
    })
    return () => { abort.abort(); clearTimeout(timer); client.current = null; generation.current++ }
  }, [active, retry])

  const command = useCallback(async (type: RoomCommand, options: Options = {}) => {
    const api = client.current
    if (!api || inFlight.current) return false
    const code = options.code || room?.code
    const path = type === 'create' ? '/api/poker/rooms' : '/api/poker/rooms/' + encodeURIComponent(code || '') + '/' + type
    const body = type === 'create' || type === 'join' ? { name: options.name } :
      { revision: room?.revision, ...(type === 'start' ? { bots: options.bots } : {}),
        ...(type === 'next' ? { handNumber: room?.game?.handNumber } : {}), ...(type === 'action' ? { action: options.action } : {}) }
    const signature = path + JSON.stringify(body)
    const key = pending.current?.signature === signature ? pending.current.id : requestId()
    pending.current = { signature, id: key }
    const id = generation.current
    inFlight.current = true
    sequence.current++
    setBusy(true)
    setError('')
    try {
      const data = await api.request<PokerRoomView | { ok: true }>(path, {
        method: 'POST', body: { ...body, requestId: key },
      })
      if (generation.current !== id) return false
      setRoom('ok' in data ? null : data)
      setConnected(true)
      setConnectionError('')
      pending.current = null
      return true
    } catch (e) {
      if (generation.current === id) {
        setError(failureMessage(e))
        if (e instanceof ApiFailure && e.status > 0) pending.current = null
      }
      return false
    } finally {
      if (generation.current === id) { sequence.current++; inFlight.current = false; setBusy(false) }
    }
  }, [room])

  return { room, ready, busy, connected, error: error || connectionError, network, command, clearError: () => { setError(''); setConnectionError('') }, reconnect: () => setRetry(n => n + 1) }
}
