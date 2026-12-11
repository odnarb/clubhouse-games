export const BOT_DIFFICULTIES = ['easy', 'normal', 'hard', 'pro'] as const
export type BotDifficulty = typeof BOT_DIFFICULTIES[number]

export function isBotDifficulty(value: unknown): value is BotDifficulty {
  return BOT_DIFFICULTIES.some(level => level === value)
}
