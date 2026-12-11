import { sounds } from '../audio'

/** User-initiated only. React may replay state updaters, so play the cue before setting state. */
export function toggleCribCard(selected: string[], id: string): string[] {
  const removing = selected.includes(id)
  if (!removing && selected.length >= 2) return selected
  sounds.handleCard()
  return removing ? selected.filter(cardId => cardId !== id) : [...selected, id]
}
