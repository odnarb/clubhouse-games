import { createRoot } from 'react-dom/client'
import { PlayingCard, SuitIcon } from '../../src/fireside/cards'
import type { Card } from '../../src/game/cards'
import '../../src/fireside/fireside.css'
import { CardBack, ScoreBoard } from './pieces'
import { Lobby } from './lobby'
import './frame.css'

type Theme = 'midnight' | 'prairie' | 'celadon'
const names: Record<Theme,string> = {
  midnight: 'Midnight Marquetry', prairie: 'Prairie Card Room', celadon: 'Celadon & Honey',
}
const query = new URLSearchParams(location.search)
const key = query.get('theme')
const theme: Theme = key === 'prairie' || key === 'celadon' ? key : 'midnight'
document.body.dataset.theme = theme
const hand: Card[] = [
  {id:'1S',rank:1,suit:'S'},{id:'3D',rank:3,suit:'D'},{id:'6C',rank:6,suit:'C'},{id:'13H',rank:13,suit:'H'},
]

function Mark({kind}:{kind:'back'|'chat'|'arrow'|'inspect'|'hint'}) {
  const paths = {
    back:'M13 5l-7 7 7 7M6 12h14', chat:'M4 5.5h16v11H10l-5.5 4v-4H4z',
    arrow:'M4 12h15m-6-6 6 6-6 6',
    inspect:'M15.4 15.4 21 21M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
    hint:'M9 18h6m-5 3h4m-5-6c0-2.1-3-3-3-6a6 6 0 1 1 12 0c0 3-3 4-3 6z',
  }
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]}/></svg>
}
function RoomHeader(){
  return <header className="bt-room">
    <div className="bt-top"><span className="bt-icon"><Mark kind="back"/></span><span className="bt-wordmark">Table 121</span><span className="bt-icon"><Mark kind="chat"/></span></div>
    <div className="bt-title"><h1>{names[theme]}</h1><p>Practice with Rosa</p></div>
  </header>
}
function Score({name,score}:{name:'You'|'Rosa',score:number}){
  return <div className={'bt-player bt-'+name.toLowerCase()}><span><i/>{name}</span><strong>{score}</strong></div>
}
function ScoreRail(){
  return <section className="bt-rail" aria-label="Scores and cribbage board">
    <div className="bt-scores"><Score name="You" score={42}/><span className="bt-target">First to 121</span><Score name="Rosa" score={38}/></div>
    <div className="bt-board-h"><ScoreBoard theme={theme}/></div>
    <div className="bt-board-v"><ScoreBoard theme={theme} vertical/></div>
    <span className="bt-inspect"><Mark kind="inspect"/>Inspect board</span>
  </section>
}
function Game(){
  return <main className="bt-game">
    <RoomHeader/><ScoreRail/>
    <section className="bt-baize" aria-label="Practice hand">
      <div className="bt-trick">
        <div className="bt-station"><span>Starter</span><div className="bt-deck"><div className="bt-deck-back"><CardBack theme={theme}/></div><PlayingCard card={{id:'9C',rank:9,suit:'C'}} width={58}/></div></div>
        <div className="bt-count"><span>Count</span><strong>7</strong></div>
        <div className="bt-station"><span>Last play</span><div className="bt-last"><PlayingCard card={{id:'7H',rank:7,suit:'H'}} width={58}/></div></div>
      </div>
      <div className="bt-hand-area">
        <div className="bt-turn"><h2>Your play</h2><span>Your crib</span></div>
        <div className="bt-hand">{hand.map((card,i)=><div className={'bt-held'+(i===1?' bt-chosen':'')} key={card.id}><PlayingCard card={card} width={85}/></div>)}</div>
      </div>
      <div className="bt-actions"><div className="bt-hint"><Mark kind="hint"/><span>Hint</span></div><div className="bt-play"><span>Play 3<SuitIcon suit="D"/></span><Mark kind="arrow"/></div></div>
    </section>
  </main>
}
function BackStudy(){
  return <main className="bt-back-study"><div className="bt-proof-back"><CardBack theme={theme}/></div></main>
}
const view=query.get('view')
createRoot(document.getElementById('root')!).render(view==='back'? <BackStudy/> : view==='lobby'? <Lobby theme={theme} name={names[theme]}/> : <Game/>)
