import { useCallback, useEffect, useRef, useState } from 'react'
import { actPoker, newPokerGame, topUpPoker, POKER_BUY_IN, type PokerAction } from '../../shared/poker'
import { standPractice, sitPractice, nextPracticeHand, stepPracticeBot, viewPractice, type PracticePoker } from '../../shared/poker-practice'
import { TABLE_STYLES, type TableFelt } from '../../shared/table-styles'
import { IconChevronLeft, IconEye, IconFriends, IconLeave, IconSliders, IconTables } from '../fireside/icons'
import { RoomDesignPicker } from '../fireside/RoomDesignPicker'
import { SettingSwitch } from '../fireside/SettingSwitch'
import { KeepAwakeSetting, MotionChoice, SoundLevels } from '../fireside/TableControlSettings'
import { GameSwitch } from '../GameSwitch'
import { ClubDialog } from '../mvp/ui'
import { useGameNavigation, useKeepTableAwake } from '../use-game-navigation'
import { failureMessage } from '../mvp/api'
import { saveLocalServer } from '../mvp/local-server'
import { PokerTable, type TablePanel } from './PokerTable'
import { GameHomeShortcut } from '../GameHomeShortcut'
import { UpdateAlertSettings } from '../mvp/club-alerts'
import { PRACTICE_ID, preferredRoom, readPractice, readSetting, writeSetting } from './poker-client'
import { usePokerRoom } from './use-poker-room'
import { usePokerSounds } from './use-poker-sounds'

type Screen = 'lobby' | 'offline' | 'wifi'
const bots = ['Miles', 'June', 'Ruth', 'Eli', 'Tess']

export default function PokerApp({ onExit }: { onExit: () => void }) {
  const [screen, setScreen] = useState<Screen>(() => {
    try { return sessionStorage.getItem('brasswick.connecting') === 'wifi' ? 'wifi' : 'lobby' }
    catch { return 'lobby' }
  })
  const [practice, setPractice] = useState(readPractice)
  const [felt, setFelt] = useState<TableFelt>(preferredRoom)
  const [name, setName] = useState(() => readSetting('name', ''))
  const [code, setCode] = useState('')
  const [address, setAddress] = useState('')
  const [serverPending, setServerPending] = useState(false)
  const [botCount, setBotCount] = useState(0)
  const [panel, setPanel] = useState<TablePanel>(null)
  const [confirm, setConfirm] = useState<'stand' | 'leave' | 'close' | null>(null)
  const [error, setError] = useState('')
  const [settings, setSettings] = useState(false)
  const wifi = usePokerRoom(screen === 'wifi')
  const room = wifi.room
  const isHost = !!room && room.viewerId === room.hostId
  const id = screen === 'wifi' ? room?.viewerId || '' : PRACTICE_ID
  const game = screen === 'wifi' ? room?.game : screen === 'offline' && practice ? viewPractice(practice) : null
  const watching = screen === 'wifi' ? room?.viewerRole === 'spectator' : !!practice?.watching
  const seatRequested = screen === 'wifi'
    ? !!room?.spectators?.find(s => s.id === id)?.seatRequested : !!practice?.watching?.seatRequested
  const canSit = watching && !seatRequested && (screen === 'offline' || room?.canTakeSeat === true)
  const hero = !watching && game ? game.seats.find(s => s.id === id) : undefined
  const activeHand = game && game.street !== 'finished' && hero?.inHand && !hero.folded
  const networkBusy = screen === 'wifi' && (wifi.busy || !wifi.connected)
  const humanCount = room?.players.filter(s => !s.bot).length ?? 0
  const selectedBots = Math.min(botCount, 6 - humanCount)
  const hasSpectators = Boolean(room?.spectators?.length)
  const canDealFirst = humanCount >= 2 || (hasSpectators && humanCount + selectedBots >= 2)
  const tidyName = name.trim()
  const [editingHost, setEditingHost] = useState(false)
  const atTable = !!game && !editingHost
  const sound = usePokerSounds(editingHost ? null : game ?? null, screen === 'wifi' ? 'wifi:' + (room?.code ?? '') : screen,
    watching ? null : id, screen !== 'wifi' || wifi.connected)
  useGameNavigation(atTable && !settings && (!panel || panel === 'raise') && !confirm, atTable)
  useKeepTableAwake(!!hero && !editingHost)
  const lastSaved = useRef(practice)
  const back = useCallback(() => {
    if (confirm) setConfirm(null)
    else if (editingHost) setEditingHost(false)
    else if (settings) setSettings(false)
    else if (panel) setPanel(null)
    else if (screen !== 'lobby') { setScreen('lobby'); setError('') }
    else onExit()
  }, [confirm, editingHost, settings, panel, screen, onExit])
  useEffect(() => {
    function onBack(e: Event) { e.preventDefault(); back() }
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onBack(e) }
    document.addEventListener('table121:back', onBack)
    window.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('table121:back', onBack); window.removeEventListener('keydown', onKey) }
  }, [back])
  useEffect(() => {
    if (practice !== lastSaved.current) {
      if (!writeSetting('practice', practice)) setError('Device storage is full. Keep this game open to finish the hand.')
      lastSaved.current = practice
    }
  }, [practice])
  useEffect(() => {
    if (screen !== 'offline' || !practice || !practice.seats.find(s => s.id === practice.actorId)?.bot) return
    const timer = window.setTimeout(() => {
      setPractice(current => current === practice ? stepPracticeBot(current) : current)
    }, 480)
    return () => clearTimeout(timer)
  }, [practice, screen])
  useEffect(() => {
    if (screen !== 'offline' || !practice?.watching || practice.street !== 'finished' || panel || settings || confirm) return
    const timer = window.setTimeout(() => {
      setPractice(current => current === practice ? nextPracticeHand(current) : current)
    }, 8000)
    return () => clearTimeout(timer)
  }, [practice, screen, panel, settings, confirm])
  useEffect(() => { if (wifi.network.origin) setAddress(wifi.network.origin) }, [wifi.network.origin])
  useEffect(() => { if (screen === 'wifi' && !room?.game) setPanel(null) }, [screen, room?.game])
  useEffect(() => { try { sessionStorage.removeItem('brasswick.connecting') } catch { /* Optional return route. */ } }, [])

  function enter(to: Screen) {
    setError('')
    wifi.clearError()
    setPanel(null)
    setSettings(false)
    setConfirm(null)
    if (to === 'offline' && !practice) {
      setPractice(newPokerGame([{ id: PRACTICE_ID, name: 'You' }, ...bots.map((n, i) => ({ id: 'bot-' + i, name: n, bot: true }))]))
    }
    setScreen(to)
  }
  function offlineCommand(update: (old: PracticePoker) => PracticePoker) {
    if (!practice) return
    try { setPractice(update(practice)); setError('') } catch (e) { setError(failureMessage(e)) }
  }
  function act(action: PokerAction) {
    if (watching) return
    if (screen === 'wifi') void wifi.command('action', { action })
    else offlineCommand(g => actPoker(g, id, action))
  }
  function next() {
    setPanel(null)
    if (screen === 'wifi') { void wifi.command('next'); return }
    if (hero?.stack === 0) { setSettings(true); setError('Add free chips before dealing the next hand.'); return }
    offlineCommand(nextPracticeHand)
  }
  async function changeSeat(stand: boolean) {
    const ok = screen === 'wifi' ? await wifi.command(stand ? 'stand' : 'sit') : true
    if (!ok) return
    if (screen === 'offline') offlineCommand(stand ? standPractice : sitPractice)
    setConfirm(null)
    setSettings(false)
    setPanel(null)
  }
  function stand() {
    if (activeHand) setConfirm('stand')
    else void changeSeat(true)
  }
  async function leave() {
    if (screen === 'wifi' && !await wifi.command(confirm === 'close' ? 'close' : 'leave')) return
    if (screen === 'offline') setPractice(null)
    returnLobby()
  }
  function topUp() {
    if (screen === 'wifi') void wifi.command('top-up').then(ok => { if (ok) setSettings(false) })
    else { offlineCommand(g => topUpPoker(g, id)); setSettings(false) }
  }
  async function chooseServer() {
    setServerPending(true); setError('')
    try {
      await saveLocalServer(address, undefined, () => {
        try { sessionStorage.setItem('brasswick.connecting', 'wifi') } catch { /* The lobby also opens Wi-Fi tables. */ }
      })
    }
    catch (e) { setError(failureMessage(e)); setServerPending(false) }
  }
  function pickRoom(value: TableFelt) { setFelt(value); writeSetting('felt', value) }
  function join(create: boolean) {
    if (!tidyName) { setError('Choose the name other players will see.'); return }
    setError(''); writeSetting('name', tidyName)
    void wifi.command(create ? 'create' : 'join', { name: tidyName, ...(create ? {} : { code: code.trim().toUpperCase() }) })
  }
  function returnLobby() { enter('lobby'); setEditingHost(false) }
  const notice = error || (screen === 'wifi' && wifi.error)
  const settingsTitle = game || (screen === 'wifi' && room) ? 'Table settings' : 'Room settings'
  return <main className="bw-app" data-felt={felt} aria-label="Brasswick Poker" {...sound.gestures}>
    {atTable ? <PokerTable id={id} game={game} roomCode={room && screen === 'wifi' ? room.code : undefined} felt={felt}
      busy={networkBusy} panel={panel} setPanel={setPanel} settings={() => setSettings(true)}
      watching={watching} seatRequested={seatRequested} canSit={canSit} sit={() => void changeSeat(false)} leave={() => setConfirm('leave')}
      act={act} next={next} canDeal={screen === 'offline' || isHost} /> :
      <div className="bw-lounge" data-view={screen}><header className="bw-lounge-hero">
        <nav className="bw-lounge-nav" aria-label="Poker navigation">
          <button className="bw-home" onClick={back}>{screen === 'lobby' ? <><img src="/clubhouse-launch.webp" alt="" />ClubHouse</>
            : <><IconChevronLeft />{editingHost ? 'Back' : 'Poker lobby'}</>}</button>
          {!editingHost && <button className="bw-home bw-settings-trigger" aria-label={settingsTitle} title={settingsTitle} onClick={() => setSettings(true)}><IconSliders /></button>}
        </nav>
        <div className="bw-lounge-brand"><img src="/brasswick-launch.webp" alt="" width={84} height={84} /><div><h1>Brasswick Poker</h1><p>{TABLE_STYLES[felt].name}</p></div></div>
      </header><section className="bw-lounge-menu">
        {screen === 'lobby' ? <><GameSwitch to="cribbage" /><div className="bw-lounge-heading"><h2>Take a seat</h2><p>No-limit Hold’em · 5 / 10 blinds</p></div>
          <div className="bw-mode-choices">
            <button onClick={() => enter('offline')} aria-label={practice ? 'Resume offline table' : 'Play offline'}>
              <span className="bw-mode-icon"><IconTables /></span>
              <span><strong>{practice ? 'Resume offline table' : 'Play offline'}</strong><small>{practice ? 'Continue with the bots' : 'Practice with bots'}</small></span>
            </button>
            <button onClick={() => enter('wifi')} aria-label="Play on Wi-Fi"><span className="bw-mode-icon"><IconFriends /></span>
              <span><strong>Play on Wi-Fi</strong><small>Create or join a table</small></span>
            </button>
          </div></> :
          !wifi.ready ? <><h2>Wi-Fi tables</h2><p role="status">Finding your clubhouse…</p></> :
          editingHost || (wifi.network.native && !wifi.network.origin) ? <><h2>Connect to your PC</h2><p>Use the address shown on the computer hosting your game.</p>
            <label>Host address<input value={address} onChange={e => setAddress(e.target.value)} placeholder="http://192.168.1.20:5173" autoCapitalize="none" autoCorrect="off" inputMode="url" /></label>
            <button className="bw-gold" disabled={serverPending || !address.trim()} onClick={() => void chooseServer()}>{serverPending ? 'Connecting…' : 'Connect'}</button></> :
          room ? <><h2>Waiting room</h2>
            <div className="bw-invite-code"><strong className="bw-code" aria-label={'Room code ' + room.code}>{room.code}</strong><p>Share this code with players on the same Wi-Fi.</p></div>
            <ul className="bw-players" aria-label="Seated players">{room.players.map(s => <li key={s.id}>
              <span className="bw-player-mark" aria-hidden="true">{Array.from(s.name)[0]}</span>
              <span className="bw-player-name">{s.name}</span>{(s.id === room.hostId || s.id === room.viewerId) && <small>{s.id === room.hostId ? 'Host' : 'You'}</small>}
            </li>)}</ul>
            {!!room.spectators?.length && <p className="bw-spectator-list">Watching · {room.spectators.map(s => s.id === id ? 'You' : s.name).join(', ')}</p>}
            {watching && <button disabled={!canSit || networkBusy} onClick={() => void changeSeat(false)}>{canSit ? 'Take a seat' : 'Table full'}</button>}
            {isHost ? <><label className="bw-inline">Bot seats<select value={selectedBots} onChange={e => setBotCount(Number(e.target.value))}>{Array.from({length: 7-humanCount}, (_, n) => <option key={n} value={n}>{n}</option>)}</select></label>
              <button className="bw-gold" disabled={networkBusy || !canDealFirst} onClick={() => void wifi.command('start', { bots: selectedBots })}>{canDealFirst ? 'Deal first hand' : hasSpectators ? 'Add players or bots to deal' : 'Waiting for a second player'}</button></> :
              <p role="status">The host will deal when everyone is ready.</p>}</> :
          <><div className="bw-section-head"><h2>Wi-Fi tables</h2>{wifi.network.native && <button className="bw-link" onClick={() => setEditingHost(true)}>Change PC</button>}</div>
            <label>Your nickname<input value={name} onChange={e => setName(e.target.value)} maxLength={24} placeholder="Nickname" autoComplete="nickname" /></label>
            <button className="bw-gold" disabled={!wifi.connected || wifi.busy || !tidyName} onClick={() => join(true)}>Create table</button>
            <form className="bw-join" onSubmit={e => { e.preventDefault(); join(false) }}><label>Room code<input value={code} maxLength={6} onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="Enter code" autoCapitalize="characters" autoCorrect="off" /></label>
              <button type="submit" disabled={!wifi.connected || wifi.busy || !tidyName || !code.trim()}>Join table</button></form>
            {!wifi.connected && <button onClick={wifi.reconnect}>Reconnect</button>}</>}
      </section></div>}
    {settings && <ClubDialog className="bw-settings" role="dialog" title={settingsTitle} onClose={() => setSettings(false)}>
        {(game || screen === 'wifi' && room) && <div className="bw-seat-options">
          {!watching && <button disabled={networkBusy} onClick={stand}><IconEye />Stand up and watch</button>}
          <button className="bw-secondary" disabled={networkBusy} onClick={() => setConfirm('leave')}><IconLeave />Leave table</button>
        </div>}
        <RoomDesignPicker current={felt} onSelect={pickRoom} />
        <details className="fs-reading-settings bw-play-preferences">
          <summary>Sound &amp; controls</summary>
          <div data-poker-sound-switch><SettingSwitch title="Poker sounds" checked={sound.enabled} onChange={sound.setSound} />
            <SoundLevels enabled={sound.enabled} preview={sound.preview} /></div>
          <MotionChoice label="Chip motion" />
          <KeepAwakeSetting />
        </details>
        {screen === 'lobby' && <><GameHomeShortcut game="poker" /><UpdateAlertSettings /></>}
        {game && hero && <div className="bw-setting-row"><div><b>Free chip top-up</b><p>{game.street !== 'finished' ? 'Available between hands.' : hero.stack >= POKER_BUY_IN ? 'Your stack is full.' : 'Restore your stack to ' + POKER_BUY_IN.toLocaleString() + ' play chips.'}</p></div>
          <button onClick={topUp} disabled={game.street !== 'finished' || hero.stack >= POKER_BUY_IN || (screen === 'wifi' && (wifi.busy || !wifi.connected))}>Top up</button></div>}
        {game && <button onClick={() => { setSettings(false); setPanel('chips') }}>Chip count</button>}
        {screen === 'wifi' && wifi.network.native && <button onClick={() => { setSettings(false); setEditingHost(true) }}>Change PC</button>}
        {screen !== 'lobby' && <button onClick={returnLobby}>{(game || room && screen === 'wifi') && !watching
          ? 'Return to lobby and keep seat' : 'Return to lobby'}</button>}
        {screen === 'wifi' && room && isHost && <div className="bw-table-leave"><button onClick={() => setConfirm('close')}>Close table</button></div>}
        {notice && !confirm && <p role="alert">{notice}</p>}
      </ClubDialog>}
    {confirm && <ClubDialog className="bw-confirmation" role="alertdialog" title={confirm === 'stand' ? 'Stand up and watch?' : confirm === 'close' ? 'Close this table?' : 'Leave this table?'} onClose={() => setConfirm(null)}
      footer={<div className="bw-confirm-actions"><button disabled={screen === 'wifi' && wifi.busy} onClick={() => setConfirm(null)}>Cancel</button>
        <button className={confirm === 'stand' ? 'bw-gold' : undefined} disabled={networkBusy} onClick={() => confirm === 'stand' ? void changeSeat(true) : void leave()}>{confirm === 'stand' ? 'Stand up and watch' : confirm === 'close' ? 'Close table' : 'Leave table'}</button></div>}>
      <p>{confirm === 'stand'
        ? hero?.stack === 0 ? 'Your all-in hand stays in play. You can watch the showdown from the rail.' : 'Your hand will fold. You can keep watching and take a seat for a later hand.'
        : confirm === 'close' ? 'The table will close for everyone.' : screen === 'offline' ? 'This ends your offline table and clears this game’s chips.' : 'You’ll return to the poker lobby.'}</p>
      {notice && <p role="alert">{notice}</p>}
    </ClubDialog>}
    {notice && !settings && !confirm && <div className="bw-notice" role="alert"><span>{notice}</span><button aria-label="Dismiss message" onClick={() => { setError(''); wifi.clearError() }}>×</button></div>}
  </main>
}
