import { useSyncExternalStore } from 'react'

export type MotionPreference = 'standard' | 'fast' | 'reduced'
export type TablePreferences = {
  contrastFaces: boolean
  biggerText: boolean
  motion: MotionPreference
  confirmPegging: boolean
  stepPractice: boolean
  keepAwake: boolean
  chatSounds: boolean
  tableVolume: number
  alertVolume: number
}

export const DEFAULT_TABLE_PREFERENCES: TablePreferences = {
  contrastFaces: false, biggerText: false, motion: 'standard', confirmPegging: false,
  stepPractice: false, keepAwake: false, chatSounds: true, tableVolume: 100, alertVolume: 100,
}

const key = 'table121.deviceTablePreferences'
const listeners = new Set<() => void>()
export function parseTablePreferences(input: unknown): TablePreferences {
  const value = input && typeof input === 'object' ? input as Partial<TablePreferences> : {}
  const volume = (n: unknown) => typeof n === 'number' && Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 100
  return {
    contrastFaces: value.contrastFaces === true, biggerText: value.biggerText === true,
    motion: value.motion === 'fast' || value.motion === 'reduced' ? value.motion : 'standard',
    confirmPegging: value.confirmPegging === true, stepPractice: value.stepPractice === true,
    keepAwake: value.keepAwake === true,
    chatSounds: value.chatSounds !== false,
    tableVolume: volume(value.tableVolume), alertVolume: volume(value.alertVolume),
  }
}

function readPreferences() {
  try { return parseTablePreferences(JSON.parse(localStorage.getItem(key) ?? '{}')) }
  catch { return DEFAULT_TABLE_PREFERENCES }
}
let settings = readPreferences()
const notify = () => listeners.forEach(listener => listener())
export const readTablePreferences = () => settings
export function updateTablePreferences(change: Partial<TablePreferences>) {
  settings = parseTablePreferences({ ...settings, ...change })
  try { localStorage.setItem(key, JSON.stringify(settings)) } catch { /* Still applies for this session. */ }
  notify()
}
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) { settings = readPreferences(); notify() }
})
export function subscribeTablePreferences(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function useTablePreferences() {
  return useSyncExternalStore(subscribeTablePreferences, readTablePreferences, () => DEFAULT_TABLE_PREFERENCES)
}

function subscribeMotion(listener: () => void) {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}
export function useMotionScale() {
  const { motion } = useTablePreferences()
  const systemReduced = useSyncExternalStore(subscribeMotion, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, () => false)
  return motion === 'reduced' || systemReduced ? 0 : motion === 'fast' ? .5 : 1
}
