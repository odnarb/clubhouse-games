import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { ClubGame, GameEntry } from './game-entry'

type WindowFlag = (options: { enabled: boolean }) => Promise<void>
type Shortcut = { game: ClubGame }

export const gameWindow = registerPlugin<{
  gameEntry(): Promise<{ entry: GameEntry }>
  openGame(options: { entry: GameEntry }): Promise<void>
  addListener(name: 'gameEntryChanged', callback: (event: { entry: GameEntry }) => void): Promise<PluginListenerHandle>
  setPlaying(options: { enabled: boolean; pokerTable?: boolean }): Promise<void>
  setKeepAwake: WindowFlag
  setPrivateHandoff: WindowFlag
  gameShortcutAvailable(options: Shortcut): Promise<{ available: boolean }>
  pinGameShortcut(options: Shortcut): Promise<{ requested: boolean }>
}>('Table121Window')
