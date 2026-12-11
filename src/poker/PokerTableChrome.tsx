import { useState } from 'react'
import { IconExpand } from '../components/icons'
import {
  IconChat, IconClock, IconCrown, IconFriends, IconSend,
  IconSliders, IconTables, IconTrophy,
} from '../fireside/icons'
import { avatarInitials } from '../member-labels'
import { ClubDialog } from '../mvp/ui'
import { POKER_BIG_BLIND, POKER_SMALL_BLIND } from '../../shared/poker'
import portrait from '../assets/fireside/theo.webp'
import chip from './assets/spade-chip.png'

function GiftIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
    <path d="M4 9h16v4H4zM6 13h12v8H6zM12 9v12M12 9c-6.5.3-7.2-5-4.1-5C10.1 4 12 9 12 9Zm0 0s1.9-5 4.1-5c3.1 0 2.4 5.3-4.1 5Z" />
  </svg>
}

function MailIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
    <rect x="3.5" y="5.5" width="17" height="13" rx="1.6" /><path d="m4.4 7 7.6 6 7.6-6" />
  </svg>
}

function CoinIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
    <circle cx="12" cy="12" r="8.6" /><circle cx="12" cy="12" r="6.4" strokeWidth=".8" />
    <path d="m12 7 3 5-3 5-3-5Z" fill="currentColor" stroke="none" />
  </svg>
}

const previews = {
  Events: 'Scheduled poker events will appear here.',
  Leagues: 'League standings and season results will appear here.',
  Rewards: 'Your poker rewards will appear here.',
  VIP: 'This is where the club will show VIP benefits.',
  'Club coins': 'This is a preview of the club currency display. Games use the play chips at your seat.',
  Gifts: 'This is where you’ll choose a gift for another player.',
  Friends: 'Your poker friends and table invitations will appear here.',
  Messages: 'This is where you’ll find private messages from other players.',
  'Table chat': 'This is where players at this table will be able to chat.',
  'Bonus wheel': 'This is a preview of the club’s bonus wheel.',
}
type Preview = keyof typeof previews
const social = [
  { title: 'VIP', icon: IconCrown }, { title: 'Club coins', icon: CoinIcon },
  { title: 'Gifts', icon: GiftIcon }, { title: 'Friends', icon: IconFriends }, { title: 'Messages', icon: MailIcon },
] as const
const navigation = [
  { title: 'Play', icon: IconTables }, { title: 'Events', icon: IconClock },
  { title: 'Leagues', icon: IconTrophy }, { title: 'Rewards', icon: GiftIcon },
] as const

type Props = {
  playerName: string
  stack: number | null
  roomName: string
  roomCode?: string
  settings: () => void
  focus: () => void
}

export function PokerTableChrome({ playerName, stack, roomName, roomCode, settings, focus }: Props) {
  const [view, setView] = useState<Preview | 'Play' | 'Your profile' | 'Club menu' | null>(null)
  const chips = stack?.toLocaleString('en-US')

  return <>
    <header className="bw-club-hud" aria-label="Poker clubhouse">
      <div className="bw-club-wordmark">
        <img src={chip} alt="" /><div><strong>Brasswick Poker</strong><small>{roomName}</small></div>
      </div>
      <button type="button" className="bw-club-profile" aria-label="Your profile" onClick={() => setView('Your profile')}>
        {roomCode ? <i aria-hidden>{avatarInitials(playerName)}</i> : <img src={portrait} alt="" />}
        <span><strong>{playerName}</strong><small>Level &amp; XP</small></span>
      </button>
      <div className="bw-club-stack">
        <img src={chip} alt="" />
        <span><small>{chips === undefined ? 'At the rail' : 'Table stack'}</small><b>{chips ?? 'Watching'}</b></span>
      </div>
      <div className="bw-club-tools">
        {social.map(({ title, icon: Icon }) => <button type="button" key={title} className="bw-club-tool bw-club-social"
          data-tool={title} title={title} aria-label={title} onClick={() => setView(title)}>
          <Icon />{(title === 'VIP' || title === 'Club coins') && <span>{title}</span>}
        </button>)}
        <button type="button" className="bw-club-tool bw-club-overflow" title="Club menu" aria-label="Club menu" onClick={() => setView('Club menu')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <button type="button" className="bw-club-tool" title="Table settings" aria-label="Table settings" onClick={settings}><IconSliders /></button>
        <button type="button" className="bw-club-tool" title="Focus mode" aria-label="Focus mode" onClick={focus}><IconExpand /></button>
      </div>
    </header>
    <nav className="bw-club-rail" aria-label="Poker navigation">
      {navigation.map(({ title, icon: Icon }) => <button type="button" key={title} title={title} aria-label={title}
        aria-current={title === 'Play' ? 'page' : undefined} onClick={() => setView(title)}>
        <Icon /><span>{title}</span>
      </button>)}
    </nav>
    <button type="button" className="bw-club-bonus" aria-label="Bonus wheel" onClick={() => setView('Bonus wheel')}>
      <span className="bw-club-wheel" aria-hidden><IconCrown /></span><strong>Bonus wheel</strong>
    </button>
    <button type="button" className="bw-club-chat" aria-label="Table chat" onClick={() => setView('Table chat')}>
      <span className="bw-club-chat-heading"><IconChat /><strong>Table chat</strong></span>
      <span className="bw-club-chat-entry">Chat preview<IconSend /></span>
    </button>
    {view && <ClubDialog title={view === 'Play' ? 'This table' : view} className="bw-club-preview" onClose={() => setView(null)}>
      {view === 'Play' ? <><h3>{roomName}</h3><p>No-limit Texas Hold’em · {POKER_SMALL_BLIND} / {POKER_BIG_BLIND} blinds</p>
        {roomCode && <p>Room code <strong>{roomCode}</strong></p>}</> :
        view === 'Your profile' ? <><h3>{playerName}</h3><p>{chips === undefined ? 'Watching from the rail.' : chips + ' play chips at this table.'}</p>
          <p>Your poker level and XP will appear here when progression opens.</p></> :
        view === 'Club menu' ? <div className="bw-club-menu-list">{social.map(({ title, icon: Icon }) =>
          <button type="button" key={title} onClick={() => setView(title)}><Icon />{title}</button>)}</div> :
          <p>{previews[view]}</p>}
    </ClubDialog>}
  </>
}
