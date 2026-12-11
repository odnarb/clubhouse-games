import { useState } from 'react'
import { BOARD_FINISHES, boardFinishes, careerLevel, GAME_XP, GOOD_HAND_POINTS, GREAT_HAND_POINTS, GOOD_HAND_XP, GREAT_HAND_XP, levelFloor, type BestHand, type BoardFinish } from '../../shared/career'
import { failureMessage } from '../mvp/api'
import { Board } from './Board'
import { PlayingCard } from './cards'
import { BoardFinishContext, finishWoods } from './board-finishes'
import { IconCheck, IconLock } from './icons'
import walnut from '../assets/fireside/walnut.webp'

const previewPegs = { you: { a: 10, b: 13 }, opp: { a: 8, b: 11 } }

export function CareerPanel({ xp, finish, bestHand, practice, onChoose }: {
  xp: number; finish: BoardFinish; bestHand?: BestHand | null; practice?: boolean; onChoose: (finish: BoardFinish) => Promise<void> | void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const level = careerLevel(xp)
  const start = levelFloor(level), next = levelFloor(level + 1)
  const nextReward = boardFinishes.map(id => BOARD_FINISHES[id]).find(board => board.level > level)
  const select = async (choice: BoardFinish) => {
    if (busy || choice === finish) return
    setBusy(true)
    setError('')
    try { await onChoose(choice) }
    catch (failure) { setError(failureMessage(failure)) }
    finally { setBusy(false) }
  }
  return <section className="fs-career fs-panel" aria-label={practice ? 'Practice level' : 'Clubhouse level'}>
    <header><h3>{practice ? 'Practice' : 'Clubhouse'} level {level}</h3><span>{xp.toLocaleString()} XP</span></header>
    <progress aria-label={`Progress to level ${level + 1}`} max={next - start} value={xp - start} />
    <p>{(next - xp).toLocaleString()} XP to level {level + 1}{nextReward?.level === level + 1 && <> · {nextReward.name}</>}</p>
    <section className="fs-career-hand" aria-label={practice ? 'Best practice hand' : 'Best clubhouse hand'}>
      <div className="fs-career-hand-title"><h4>Best hand</h4>{bestHand && <strong>{bestHand.points} {bestHand.points === 1 ? 'point' : 'points'}</strong>}</div>
      {bestHand ? <div className="fs-career-hand-cards">
        <div role="group" aria-label="Kept cards">
          <span className="fs-career-card-label">Hand</span>
          <div className="fs-career-kept">{bestHand.cards.map(card => <PlayingCard key={card.id} card={card} width="var(--best-card-width)" />)}</div>
        </div>
        <div role="group" aria-label="Starter card" className="fs-career-starter">
          <span className="fs-career-card-label">Starter</span>
          <PlayingCard card={bestHand.starter} width="var(--best-card-width)" />
        </div>
      </div> : <p>Your first scored hand will appear here.</p>}
    </section>
    <details>
      <summary>XP and board rewards</summary>
      <p>Finish a game for {GAME_XP} XP. A good hand ({GOOD_HAND_POINTS}–{GREAT_HAND_POINTS - 1} points) earns {GOOD_HAND_XP} XP. A great hand ({GREAT_HAND_POINTS}+ points) earns {GREAT_HAND_XP} XP.</p>
      <p>{practice ? 'Practice XP and board unlocks stay on this device.' : 'Clubhouse XP and board unlocks follow your online account.'}</p>
      {nextReward && nextReward.level > level + 1 && <p>{nextReward.name} unlocks at level {nextReward.level}.</p>}
      <div className="fs-career-board" aria-hidden="true">
        <BoardFinishContext.Provider value={finish}><Board pegs={previewPegs} target={121} /></BoardFinishContext.Provider>
      </div>
      <div className="fs-career-choices" role="group" aria-label="Choose a board finish">
        {boardFinishes.map(id => {
          const board = BOARD_FINISHES[id], locked = board.level > level, equipped = id === finish
          return <button type="button" key={id} data-setting-choice aria-pressed={equipped} disabled={locked || busy}
            onClick={() => void select(id)}>
            <span aria-hidden className="fs-wood-swatch" style={{backgroundImage: `url("${id === 'room' ? walnut : finishWoods[id]}")`}} />
            <span>{board.name}</span>
            <small>{locked ? <><IconLock aria-hidden /> Lv. {board.level}</> : equipped ? <><IconCheck aria-hidden /> Equipped</> : 'Equip'}</small>
          </button>
        })}
      </div>
      {error && <p role="alert">{error}</p>}
    </details>
  </section>
}
