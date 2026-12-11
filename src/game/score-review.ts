import { gameReducer, type GameState, type ShowStep } from './engine'

/** Finish counting in cribbage order, stopping at a declaration, a win, or the next-deal barrier. */
export function settleShowForReview(game: GameState): GameState {
  while (game.phase === 'show' && game.show && !game.pendingCount && game.show.index < 2)
    game = gameReducer(game, { type: 'show-next' })
  return game
}

export function reviewedShowCount(game: GameState): number {
  if (!game.show || (game.phase !== 'show' && game.phase !== 'game-over')) return 0
  return game.show.index + (game.pendingCount ? 0 : 1)
}

/** Only completed counts are public. A manual table can still be declaring the following hand. */
export function reviewedShowSteps(game: GameState): ShowStep[] {
  const steps = game.show?.steps.slice(0, reviewedShowCount(game)) ?? []
  const last = steps[steps.length - 1]
  const receipt = game.lastCount
  // Show steps in older saves relied on the game's latest receipt.
  if (last && !last.receipt && receipt?.owner === last.owner && receipt.source === (last.isCrib ? 'crib' : 'hand'))
    steps[steps.length - 1] = { ...last, receipt }
  return steps
}
