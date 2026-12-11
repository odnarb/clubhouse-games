import { useSyncExternalStore } from 'react'

export const CHAT_PHRASES = ['Good luck!', 'Nice hand!', 'Ouch.', 'Well pegged.', 'Good game!', 'Rematch?']
type Mode = 'everyone' | 'phrases' | 'off'
type Saved = { mode?: Mode; muted: { id: string; name: string }[] }
const cache = new Map<string, Saved>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

function saved(key: string): Saved {
  const existing = cache.get(key)
  if (existing) return existing
  let next: Saved = { muted: [] }
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (value && Array.isArray(value.muted)) next = {
      mode: ['everyone', 'phrases', 'off'].includes(value.mode) ? value.mode : undefined,
      muted: value.muted.filter((v: { id?: unknown; name?: unknown } | null) => typeof v?.id === 'string' && typeof v?.name === 'string'),
    }
  } catch { /* Keep the setting for this session when storage is unavailable. */ }
  cache.set(key, next)
  return next
}

export function useTableChatPreferences(actor: string, quick?: boolean) {
  const key = 'table121.chat.' + actor
  const value = useSyncExternalStore(subscribe, () => saved(key))
  const mode: Mode = value.mode ?? (quick ? 'phrases' : 'everyone')
  const update = (next: Saved) => {
    cache.set(key, next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* Use the in-memory value. */ }
    listeners.forEach(notify => notify())
  }
  return {
    mode, selected: value.mode ?? "default", defaultLabel: quick === undefined ? "Table default" : quick ? "Default · Phrases only" : "Default · Everyone", muted: value.muted, filterKey: JSON.stringify([mode, value.muted.map(person => person.id)]),
    visible: (id: string, text: string) => mode !== 'off' && !value.muted.some(m => m.id === id)
      && (mode !== 'phrases' || CHAT_PHRASES.includes(text)),
    setMode: (mode: Mode | "default") => update({ ...value, mode: mode === "default" ? undefined : mode }),
    mute: (id: string, name: string) => update({ ...value, muted: [...value.muted.filter(m => m.id !== id), { id, name }] }),
    unmute: (id: string) => update({ ...value, muted: value.muted.filter(m => m.id !== id) }),
  }
}

export function ChatControls({ prefs }: { prefs: ReturnType<typeof useTableChatPreferences> }) {
  return <div className="fs-chat-controls">
    <label className="fs-label">Chat mode
      <select className="fs-input" value={prefs.selected} onChange={event => prefs.setMode(event.target.value as Mode | "default")}>
        <option value="default">{prefs.defaultLabel}</option>
        <option value="everyone">Everyone</option>
        <option value="phrases">Phrases only</option>
        <option value="off">Off</option>
      </select>
    </label>
    {prefs.muted.length > 0 && <details className="club-table-details">
      <summary>Muted players ({prefs.muted.length})</summary>
      {prefs.muted.map(person => <button type="button" className="club-text-button" key={person.id}
        onClick={() => prefs.unmute(person.id)}>Unmute {person.name}</button>)}
    </details>}
  </div>
}
