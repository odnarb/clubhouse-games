// Both the animated deal and the turn clock reserve this interval before the first discard.
export const FIRST_CARD_MS = 330
export const CARD_INTERVAL_MS = 76
export const CARD_FLIGHT_MS = 200
export const DEAL_DURATION_MS = FIRST_CARD_MS + 11 * CARD_INTERVAL_MS + CARD_FLIGHT_MS + 90
