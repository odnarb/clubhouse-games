import { isBotDifficulty, type BotDifficulty } from '../game/bot-difficulty'

const key = 'table121.botDifficulty'
const listeners = new Set<() => void>()
let difficulty: BotDifficulty = 'normal'
try {
  const saved = localStorage.getItem(key)
  if (isBotDifficulty(saved)) difficulty = saved
} catch { /* Practice remains available without storage. */ }

export const getBotDifficulty = () => difficulty
export function subscribeBotDifficulty(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function setBotDifficulty(value: BotDifficulty) {
  if (difficulty === value || !isBotDifficulty(value)) return
  difficulty = value
  try { localStorage.setItem(key, value) } catch { /* Keep the selection in memory. */ }
  listeners.forEach(listener => listener())
}
