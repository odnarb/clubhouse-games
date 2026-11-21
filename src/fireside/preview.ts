import { createContext } from 'react'
import type { Bubble, Toast } from './table/parts'

/** Initial UI state for a table screen shown as a static design preview. */
export type ScreenPreset = {
  selected?: string[]
  toast?: Toast
  bubble?: Bubble
  sheet?: 'menu' | 'chat' | 'invite' | 'guide'
}

export const ScreenPresetContext = createContext<ScreenPreset | null>(null)
