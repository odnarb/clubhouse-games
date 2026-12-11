import { createContext, useContext } from 'react'
import { clubGames, gamePaths, type ClubGame } from './game-entry'
import { IconChevronRight } from './fireside/icons'

export const GameNavigation = createContext<(game: ClubGame) => void>(game => location.assign(gamePaths[game]))

export function GameSwitch({ to }: { to: ClubGame }) {
  const navigate = useContext(GameNavigation)
  const { icon, name } = clubGames[to]
  return <button type="button" className="ch-game-switch" data-game={to} onClick={() => navigate(to)}>
    <img src={icon} alt="" width={32} height={32} />
    <span>{to === 'cribbage' ? 'Table 121 Cribbage' : name}</span>
    <IconChevronRight aria-hidden="true" />
  </button>
}
