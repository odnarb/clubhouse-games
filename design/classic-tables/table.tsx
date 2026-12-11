import { useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { PlayingCard } from '../../src/fireside/cards'
import '../../src/fireside/fireside.css'
import { cardName, cardValue, rankLabel, type Card } from '../../src/game/cards'

type Theme = 'railcar' | 'fireside'
type Pegs = { you: [number, number]; rosa: [number, number] }

declare global {
  interface Window {
    drawBoard: (theme: Theme, pegs: Pegs, instance?: string) => string
  }
}

const theme: Theme = new URLSearchParams(location.search).get('theme') === 'fireside' ? 'fireside' : 'railcar'
const rooms = { railcar: 'Observation Car', fireside: 'Fireside Library' }
const suitMarks = { S: '♠', H: '♥', C: '♣', D: '♦' }
const hand: Card[] = [
  { id: '1S', rank: 1, suit: 'S' },
  { id: '3D', rank: 3, suit: 'D' },
  { id: '6C', rank: 6, suit: 'C' },
  { id: '13H', rank: 13, suit: 'H' },
]
const starter: Card = { id: '9C', rank: 9, suit: 'C' }
const openingPlay: Card = { id: '7H', rank: 7, suit: 'H' }
const pegs: Pegs = { you: [39, 42], rosa: [36, 38] }
const board = window.drawBoard(theme, pegs)
const inspectedBoard = window.drawBoard(theme, pegs, 'inspection')

function Icon({ name }: { name: 'back' | 'chat' | 'forward' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {name === 'chat' ? <path d="M20 14.5a3 3 0 0 1-3 3H9l-5 3v-13a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3Z" /> :
        <path d={name === 'back' ? 'm13 5-7 7 7 7M6 12h14' : 'm12 6 6 6-6 6M5 12h13'} />}
    </svg>
  )
}

function ClassicTable() {
  const [selected, setSelected] = useState(hand[1])
  const [played, setPlayed] = useState<Card | null>(null)
  const [messages, setMessages] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const tablesDialog = useRef<HTMLDialogElement>(null)
  const chatDialog = useRef<HTMLDialogElement>(null)
  const boardDialog = useRef<HTMLDialogElement>(null)

  function playOrReset() {
    if (played) {
      setPlayed(null)
      setSelected(hand[1])
    } else {
      setPlayed(selected)
    }
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = draft.trim()
    if (!message) return
    setMessages(previous => [...previous, message])
    setDraft('')
  }

  return (
    <>
      <main className={'table ' + theme}>
        <section className="room-side" aria-label="Room and scores">
          <div className="scene">
            <header className="topbar">
              <button type="button" className="icon-btn" aria-label="Back to tables" onClick={() => tablesDialog.current?.showModal()}><Icon name="back" /></button>
              <span className="wordmark">Table 121</span>
              <button type="button" className="icon-btn" aria-label="Open table chat" onClick={() => chatDialog.current?.showModal()}><Icon name="chat" /></button>
            </header>
            <div className="room-name"><h1>{rooms[theme]}</h1><p>Practice with Rosa</p></div>
          </div>
          <div className="scorebar" aria-label="Scores">
            <span className="player"><span className="pin you" aria-hidden="true" /><span className="player-name">You</span><strong>{pegs.you[1]}</strong></span>
            <span className="target">First to 121</span>
            <span className="player"><span className="pin rosa" aria-hidden="true" /><span className="player-name">Rosa</span><strong>{pegs.rosa[1]}</strong></span>
          </div>
          <button type="button" className="board-wrap" aria-label="Inspect board" aria-haspopup="dialog" aria-controls="board-dialog" onClick={() => boardDialog.current?.showModal()}>
            <div className="board-image" aria-hidden="true" dangerouslySetInnerHTML={{ __html: board }} />
            <span className="inspect-label">
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <circle cx="8.2" cy="8.2" r="5.2" /><path d="m12 12 4.5 4.5" />
              </svg>
              Inspect board
            </span>
          </button>
        </section>
        <section className="game-side" aria-label="Practice hand">
          <div className="trick">
            <div className="station"><span>Starter</span><PlayingCard card={starter} width={54} /></div>
            <div className="station count"><span>Count</span><strong aria-live="polite">{7 + (played ? cardValue(played) : 0)}</strong></div>
            <div className="station"><span>Last play</span><PlayingCard card={played ?? openingPlay} width={54} /></div>
          </div>
          <div className="hand-area">
            <div className="turnline"><h2 aria-live="polite">{played ? 'Rosa’s turn' : 'Your play'}</h2><span className="crib-note">Your crib</span></div>
            <div className="hand" aria-label="Your hand">
              {hand.filter(card => card !== played).map(card => (
                <button type="button" className="hand-card" key={card.id} data-selected={!played && card === selected} disabled={!!played}
                  aria-label={'Select ' + cardName(card)} aria-pressed={!played && card === selected} onClick={() => setSelected(card)}>
                  <PlayingCard card={card} width={80} />
                </button>
              ))}
            </div>
          </div>
          <div className="actions"><button type="button" className="play" onClick={playOrReset} aria-label={played ? 'Replay turn' : 'Play ' + cardName(selected)}>
            <span>{played ? 'Replay turn' : 'Play ' + rankLabel(selected.rank) + suitMarks[selected.suit]}</span><Icon name="forward" />
          </button></div>
        </section>
      </main>
      <dialog ref={boardDialog} id="board-dialog" className={'table-dialog board-dialog ' + theme} aria-labelledby="board-title">
        <h2 id="board-title">Score board</h2>
        <p>First circuit · first to 121</p>
        <div className="board-detail-scroll" role="region" aria-label="Detailed cribbage board" tabIndex={0} dangerouslySetInnerHTML={{ __html: inspectedBoard }} />
        <div className="board-readout">
          <p><span className="pin you" aria-hidden="true" />You <strong>{pegs.you[1]}</strong> <span>Previous {pegs.you[0]}</span></p>
          <p><span className="pin rosa" aria-hidden="true" />Rosa <strong>{pegs.rosa[1]}</strong> <span>Previous {pegs.rosa[0]}</span></p>
        </div>
        <form method="dialog"><button>Back to game</button></form>
      </dialog>
      <dialog ref={tablesDialog} className={'table-dialog ' + theme} aria-labelledby="tables-title">
        <h2 id="tables-title">Tables</h2><p>Choose a practice room in this local design study.</p>
        <nav aria-label="Practice rooms">{(['railcar', 'fireside'] as const).map(key => (
          <a key={key} href={'?theme=' + key} aria-current={key === theme ? 'page' : undefined}>{rooms[key]}</a>
        ))}</nav>
        <form method="dialog"><button>Back to game</button></form>
      </dialog>
      <dialog ref={chatDialog} className={'table-dialog ' + theme} aria-labelledby="chat-title">
        <h2 id="chat-title">Table chat</h2><p>Messages stay in this preview.</p>
        <ol className="chat-log" aria-live="polite" aria-label="Chat messages">{messages.map((message, index) => <li key={index}><strong>You</strong> {message}</li>)}</ol>
        <form onSubmit={sendMessage}><label htmlFor="table-message">Message</label><input id="table-message" value={draft} maxLength={240} onChange={event => setDraft(event.target.value)} /><button type="submit" disabled={!draft.trim()}>Send</button></form>
        <form method="dialog"><button>Back to game</button></form>
      </dialog>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<ClassicTable />)
