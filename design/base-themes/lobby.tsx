import { IconChat, IconChevronRight, IconEye, IconFriends, IconLodge, IconPlus, IconTables, IconTrophy, IconUser } from '../../src/fireside/icons'
import eli from '../../src/assets/fireside/eli.webp'
import june from '../../src/assets/fireside/june.webp'
import hazel from '../../src/assets/fireside/hazel.webp'
import gus from '../../src/assets/fireside/gus.webp'
import './lobby.css'

type Theme = 'midnight' | 'prairie' | 'celadon'
const seats = [
  { name: 'Lakeside', host: 'Eli Navarro', target: 121, photo: eli },
  { name: 'Quick 61', host: 'June Park', target: 61, photo: june },
]
const tabs = [
  { title: 'Lodge', icon: IconLodge }, { title: 'Tables', icon: IconTables },
  { title: 'Tourneys', icon: IconTrophy }, { title: 'Friends', icon: IconFriends }, { title: 'You', icon: IconUser },
]

function Rail({ theme }: { theme: Theme }) {
  const pattern = {
    midnight: 'M0 10h9l3-3h15l3 3h11m-30 0 3-3m14 3-3-3M0 13h41',
    prairie: 'M0 13h42M5 13v-4l4-4v8m4 0V8l5-5v10m4 0V7l4-4v10m4 0V9l4-4v8',
    celadon: 'M0 8h8l4-5h13l4 5-4 5H12L8 8m21 0h13',
  }
  return <div className="lobby-rail" aria-hidden="true"><svg width="100%" height="16">
    <defs><pattern id={'lobby-' + theme + '-rail'} width="42" height="16" patternUnits="userSpaceOnUse"><path d={pattern[theme]} fill="none" stroke="currentColor" strokeWidth=".9" /></pattern></defs>
    <rect width="100%" height="16" fill={'url(#lobby-' + theme + '-rail)'} />
  </svg></div>
}

export function Lobby({ theme, name }: { theme: Theme; name: string }) {
  return (
    <main className={'lobby ' + theme} aria-label="Table discovery design study">
      <header className="lobby-room">
        <div className="lobby-mast"><span className="lobby-brand">Table 121</span><span className="lobby-chat"><IconChat />Chat</span></div>
        <div className="lobby-room-title"><h1>{name}</h1></div>
        <Rail theme={theme} />
      </header>
      <section className="lobby-directory" aria-labelledby="lobby-tables-heading">
        <div className="lobby-directory-head"><h2 id="lobby-tables-heading">Open tables</h2><span className="lobby-create"><IconPlus />Create table</span></div>
        <ul className="lobby-seats">{seats.map(seat => (
          <li key={seat.name} className="lobby-seat">
            <img className="lobby-avatar" src={seat.photo} alt="" />
            <div className="lobby-row-text"><h3>{seat.name}</h3><p>{seat.host} · {seat.target} points</p></div>
            <span className="lobby-join">Join<IconChevronRight /></span>
          </li>
        ))}</ul>
        <div className="lobby-watchlist">
          <h2>Playing now</h2>
          <div className="lobby-watching">
            <span className="lobby-pair"><img src={hazel} alt="" /><img src={gus} alt="" /></span>
            <div className="lobby-row-text"><h3>Porch Light</h3><p>Hazel &amp; Gus · 121 points</p></div>
            <span className="lobby-watch"><IconEye />Watch</span>
          </div>
        </div>
      </section>
      <nav className="lobby-nav" aria-label="Clubhouse sections">{tabs.map(({title, icon: Icon}) => (
        <span key={title} aria-current={title === 'Tables' ? 'page' : undefined}><Icon />{title}</span>
      ))}</nav>
    </main>
  )
}
