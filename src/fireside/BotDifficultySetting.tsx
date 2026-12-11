import { useId, useSyncExternalStore } from 'react'
import { BOT_DIFFICULTIES } from '../game/bot-difficulty'
import { getBotDifficulty, setBotDifficulty, subscribeBotDifficulty } from '../online/bot-preference'

const labels = { easy: 'Easy', normal: 'Normal', hard: 'Hard', pro: 'Pro' }
const strategy = {
  easy: 'Chooses among legal plays at random.',
  normal: 'Weighs the kept hand and looks for points while pegging.',
  hard: 'Estimates crib points and considers possible replies.',
  pro: 'Samples more possible cribs and looks a play further ahead.',
}

export function BotDifficultySetting() {
  const id = useId()
  const level = useSyncExternalStore(subscribeBotDifficulty, getBotDifficulty)
  return (
    <div className="fs-bot-difficulty">
      <label htmlFor={id}>Bot difficulty</label>
      <input id={id} type="range" min={0} max={3} step={1} value={BOT_DIFFICULTIES.indexOf(level)}
        aria-valuetext={labels[level]} aria-describedby={id + '-strategy'}
        onChange={event => setBotDifficulty(BOT_DIFFICULTIES[event.currentTarget.valueAsNumber])} />
      <div className="fs-bot-levels">
        {BOT_DIFFICULTIES.map(value => <button key={value} type="button" data-setting-choice aria-pressed={level === value}
          onClick={() => setBotDifficulty(value)}>{labels[value]}</button>)}
      </div>
      <p id={id + '-strategy'} className="fs-bot-explanation">{strategy[level]} All four levels use the same shuffle.</p>
      <details className="fs-deal-method">
        <summary>How the cards are shuffled</summary>
        <p className="fs-bot-explanation">Casual games start with a randomized pack. For later hands, the cards are gathered back into the same pack. Each deal gets three to five riffle shuffles and a cut.</p>
        <p className="fs-bot-explanation">Tournament and rated games start every hand with a freshly randomized pack, followed by four or five riffles and a cut.</p>
      </details>
    </div>
  )
}
