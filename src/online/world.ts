import { createContext, useContext, useSyncExternalStore } from 'react'
import { lastItem } from '../last-item'
import { botGameSteps, nextAutoStep, type Seats } from '../game/autoplay'
import type { BotDifficulty } from '../game/bot-difficulty'
import { getBotDifficulty } from './bot-preference'
import { shuffle } from '../game/cards'
import { personalScorecard, type HandLedger } from '../game/scorecard'
import { recordPracticeTurn, type PracticeHand } from './practice-review'
import { createGame, forcedGoAction, gameReducer, other, scoreOf, type GameAction, type GameState, type Player } from '../game/engine'
import { settleShowForReview } from '../game/score-review'
import { ME_ID, PEOPLE, PRACTICE_GUEST, type Person, type Presence } from './people'
import { defaultTableName } from '../../shared/table-name'
import { createWorldPersistence, loadWorld } from './persistence'
import { defaultTournamentName, nextTournamentRound, openingTournamentPairs, tournamentMatchName, tournamentRoundName, tournamentTableName, type TournamentElimination } from '../../shared/tournament-bracket'
import { DEFAULT_TOURNAMENT_RULES, isTournamentRules, sameTournamentRules, type TournamentRules } from '../../shared/table-rules'
import { DEFAULT_TURN_CLOCK, isTurnClockSettings, type TurnClockSettings } from '../../shared/turn-clock'
import { nextTurnDeadlines } from '../../shared/turn-deadlines'
import { isActiveTable } from '../../shared/active-table'
import { availableFinish, creditHand, GAME_XP, newlyCountedHands, recordMatchHand, type BestHand, type BoardFinish } from '../../shared/career'

/*
 * A simulated online service for the prototype. It owns players, friendships, tables,
 * invitations and tournaments, and drives every bot seat on a timer. The UI only talks to
 * the exported actions, so a real backend can replace this module without screen changes.
 */

export { ME_ID }
export type { Person, Presence }

export type FeltTheme = 'green' | 'red' | 'blue'
export type Tab = 'lodge' | 'tables' | 'tourneys' | 'friends' | 'you'
export type Screen = { kind: 'table'; id: string } | { kind: 'tourney'; id: string }
export type Visibility = 'public' | 'friends' | 'private'
export type GameLength = 61 | 121

export type ChatLine = { id: number; from: string; text: string; at: number }

export type Table = {
  autoGo?: boolean
  rules?: TournamentRules
  turnClock?: TurnClockSettings
  quickMatch?: boolean
  turnDeadlines?: Partial<Record<Player, number>>
  clockProposal?: { id: string; by: Player; settings: TurnClockSettings } | null
  practiceHands?: PracticeHand[]
  id: string
  name: string
  host: string
  directInviteeId?: string
  /** Person ids by engine seat. When you sit down you always take the bottom seat, 'you'. */
  seats: Record<Player, string | null>
  target: GameLength
  visibility: Visibility
  spectators: boolean
  watchers: number
  status: 'waiting' | 'playing' | 'finished' | 'superseded'
  endReason?: 'completed' | 'forfeit' | null
  game: GameState | null
  gameNo: number
  tournamentId: string | null
  /** Multiplier on bot thinking time. */
  pace: number
  invited: string[]
  searching: boolean
  chat: ChatLine[]
}

export type Match = {
  id: string
  a: string
  b: string
  tableId: string
  winner: string | null
  score: [number, number] | null
}

export type Tournament = {
  elimination?: TournamentElimination
  autoGo?: boolean
  rules?: TournamentRules
  id: string
  name: string
  format: 'sit-and-go' | 'knockout'
  size: 4 | 8
  target: GameLength
  spectators: boolean
  hostedByMe: boolean
  entrants: string[]
  invited: string[]
  status: 'registering' | 'running' | 'complete'
  /** Persist the intention to fill open seats so a restart can resume the local timers. */
  filling?: boolean
  rounds: Match[][]
  champion: string | null
  blurb: string
}

export type Invite = { id: string; from: string; tableId: string }

export type NoticeAction = { label: string; kind: 'open-table' | 'accept-invite' | 'open-tourney'; target: string }
export type Notice = { id: number; title: string; body?: string; person?: string; action?: NoticeAction }

export type Settings = {
  boardFinish?: BoardFinish
  felt: FeltTheme
  hints: boolean
  sound: boolean
  haptics: boolean
  voice: boolean
  allowWatch: boolean
  showOnline: boolean
}

export type GameRecord = {
  practiceHands?: PracticeHand[]
  scorecard?: HandLedger[]
  completedAt?: string
  reason?: 'completed' | 'forfeit'
  id: string
  opponent: string
  you: number
  them: number
  won: boolean
  skunk: boolean
  when: string
  event?: string
}

export type World = {
  practiceXp?: number
  practiceBestHand?: BestHand | null
  /** Personal practice counters no longer include the original illustrative record. */
  practiceProgressVersion: 1
  people: Record<string, Person>
  friends: string[]
  incoming: string[]
  outgoing: string[]
  tables: Record<string, Table>
  tournaments: Record<string, Tournament>
  invites: Invite[]
  notices: Notice[]
  settings: Settings
  stats: { played: number; won: number; skunks: number }
  history: GameRecord[]
  nav: { tab: Tab; stack: Screen[]; tablesView?: 'live' }
}

// ---------------------------------------------------------------- store plumbing

let serial = 1
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${serial++}`
const BOTS: Seats = { you: 'bot', opp: 'bot' }

let world: World = loadWorld(seedWorld)
// Older installations used the same fictional profile for every practice player.
const restoredSelf = world.people[ME_ID]
if (restoredSelf.name === 'Alex Rivers' && restoredSelf.handle === '@alexr' && restoredSelf.place === 'Bayfield, WI')
  world.people[ME_ID] = PRACTICE_GUEST
world.nav.stack = world.nav.stack.filter(screen => {
  if (screen.kind !== 'table') return true
  const table = world.tables[screen.id]
  return table && table.status !== 'superseded' && (mySeat(table) !== null || canWatchTable(world, table))
})
// Asset URLs can change between APK builds; use the current bundled portraits.
for (const person of PEOPLE) {
  if (world.people[person.id]) world.people[person.id] = { ...world.people[person.id], avatar: person.avatar }
}
// Chat/notice ids are numeric; restored ids must not collide with the new session.
serial = 1 + Math.max(0, ...Object.values(world.tables).flatMap((table) => table.chat.map((line) => line.id)))
let saveStatus: 'saved' | 'pending' | 'error' = 'saved'
const saveStatusListeners = new Set<() => void>()
const persistence = createWorldPersistence(() => world, undefined, 300, (status) => {
  saveStatus = status
  saveStatusListeners.forEach((listener) => listener())
})
export const getLocalSaveStatus = () => saveStatus
export function useLocalSaveStatus() {
  return useSyncExternalStore((listener) => {
    saveStatusListeners.add(listener)
    return () => { saveStatusListeners.delete(listener) }
  }, getLocalSaveStatus, getLocalSaveStatus)
}
/** Called before the native app backgrounds, and by the web lifecycle below. */
export const flushWorld = () => persistence.flush()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const snapshot = () => world

/** Lets design previews render screens against a frozen world instead of the live one. */
export const WorldOverride = createContext<World | null>(null)

export function useWorld() {
  const live = useSyncExternalStore(subscribe, snapshot, snapshot)
  return useContext(WorldOverride) ?? live
}
export const getWorld = snapshot

function commit(patch: Partial<World>) {
  world = { ...world, ...patch }
  persistence.schedule()
  listeners.forEach((listener) => listener())
}
const putTable = (table: Table) => commit({ tables: { ...world.tables, [table.id]: table } })
const putTourney = (tournament: Tournament) =>
  commit({ tournaments: { ...world.tournaments, [tournament.id]: tournament } })
function dropTable(id: string) {
  const tables = { ...world.tables }
  delete tables[id]
  commit({ tables })
}

const timers = new Set<number>()
function later(ms: number, fn: () => void) {
  const timer = window.setTimeout(() => {
    timers.delete(timer)
    fn()
  }, ms)
  timers.add(timer)
}

// ---------------------------------------------------------------- derived helpers

export const firstName = (w: World, id: string | null) =>
  id === ME_ID ? 'You' : id ? (w.people[id]?.first ?? 'Guest') : 'Open seat'

export function mySeat(table: Table): Player | null {
  if (table.seats.you === ME_ID) return 'you'
  if (table.seats.opp === ME_ID) return 'opp'
  return null
}

export function activePersonalTables(w: World) {
  return Object.values(w.tables).filter(table => isActiveTable(table) && mySeat(table) !== null)
}

export function canWatchTable(w: World, table: Table) {
  return !mySeat(table) && (table.status === 'playing' || table.status === 'finished') && !!table.seats.you && !!table.seats.opp
    && table.spectators && (table.visibility === 'public' || (table.visibility === 'friends' && w.friends.includes(table.host)))
}

export function presenceOf(w: World, id: string): Presence {
  const seated = Object.values(w.tables).some(
    (t) => t.status === 'playing' && (t.seats.you === id || t.seats.opp === id),
  )
  return seated ? 'playing' : (w.people[id]?.presence ?? 'offline')
}

export const tableFor = (w: World, id: string) =>
  Object.values(w.tables).find((t) => t.status === 'playing' && (t.seats.you === id || t.seats.opp === id))

/** True when a table you sit at is waiting on you. */
export function needsMe(table: Table) {
  const seat = mySeat(table)
  const game = table.game
  if (!seat || !game || table.status !== 'playing') return false
  if (game.pendingCount) return seat === (game.pendingCount.stage === 'declare' ? game.pendingCount.owner : other(game.pendingCount.owner))
  if (game.phase === 'discard') return !game.discarded[seat]
  if (game.phase === 'pegging') return !game.peg.done && game.peg.turn === seat
  return game.phase === 'show'
}

export function roundName(t: Tournament, round: number) {
  return tournamentRoundName(t.size, t.elimination, round)
}

function withGame(table: Table, people: Record<string, Person> = world.people): Table {
  const name = (id: string | null) => (id === ME_ID ? 'You' : (id && people[id]?.first) || 'Guest')
  const game = createGame({ names: { you: name(table.seats.you), opp: name(table.seats.opp) }, target: table.target,
    rules: table.rules, competitive: !!(table.rules || table.tournamentId) })
  return {
    ...table,
    autoGo: true,
    status: 'playing',
    endReason: null,
    searching: false,
    invited: [],
    gameNo: table.gameNo + 1,
    practiceHands: [],
    clockProposal: null,
    turnDeadlines: nextTurnDeadlines(null, game, undefined, table.turnClock?.seconds ?? 0, Date.now()),
    game,
  }
}

// ---------------------------------------------------------------- the clock

const pending = new Map<string, { due: number; game: GameState; action: GameAction; difficulty: BotDifficulty }>()
const advancingBrackets = new Set<string>()
let lastDrift = 0

const seatsFor = (t: Table): Seats => ({
  you: t.seats.you === ME_ID ? 'human' : 'bot',
  opp: t.seats.opp === ME_ID ? 'human' : 'bot',
})

/** Schedules and plays bot moves at every live table, and lets spectator counts drift. */
function tick() {
  const now = Date.now()
  for (const table of Object.values(world.tables)) {
    const game = table.game
    if (table.status !== 'playing' || !game) {
      pending.delete(table.id)
      continue
    }
    const autoShow = !mySeat(table)
    if (autoShow && table.tournamentId && advancingBrackets.has(table.tournamentId)) continue
    const difficulty = getBotDifficulty()
    const entry = pending.get(table.id)
    if (!entry || entry.game !== game || entry.difficulty !== difficulty) {
      const step = nextAutoStep(game, seatsFor(table), autoShow, difficulty, !!(table.rules || table.tournamentId))
      if (step) pending.set(table.id, { due: now + step.delay * table.pace, game, action: step.action, difficulty })
      else pending.delete(table.id)
      continue
    }
    if (now < entry.due) continue
    pending.delete(table.id)
    applyTableMove(table, entry.action)
  }

  if (now - lastDrift > 9000) {
    lastDrift = now
    const drifted = Object.values(world.tables).filter(
      (t) => t.status === 'playing' && t.spectators && !mySeat(t) && Math.random() < 0.5,
    )
    if (drifted.length) {
      const tables = { ...world.tables }
      const viewing = world.nav.stack[world.nav.stack.length - 1]
      for (const t of drifted) {
        const minimum = viewing?.kind === 'table' && viewing.id === t.id ? 1 : 0
        tables[t.id] = { ...t, watchers: Math.max(minimum, t.watchers + (Math.random() < 0.55 ? 1 : -1)) }
      }
      commit({ tables })
    }
  }
}

let clock = 0
let activeViews = 0
function flushWhenHidden() {
  if (document.visibilityState === 'hidden') flushWorld()
}
function flushWhenInactive(event: Event) {
  if ((event as CustomEvent<boolean>).detail === false) flushWorld()
}
export function startWorld() {
  if (++activeViews === 1) {
    window.addEventListener('pagehide', flushWorld)
    window.addEventListener('table121:app-active', flushWhenInactive)
    document.addEventListener('visibilitychange', flushWhenHidden)
    clock = window.setInterval(tick, 250)
    resumePendingWork()
    tick()
    scheduleStory()
    flushWorld()
  }
  return () => {
    if (--activeViews === 0) stopWorld()
  }
}

function stopWorld() {
  window.clearInterval(clock)
  clock = 0
  timers.forEach((timer) => window.clearTimeout(timer))
  timers.clear()
  pending.clear()
  window.removeEventListener('pagehide', flushWorld)
  window.removeEventListener('table121:app-active', flushWhenInactive)
  document.removeEventListener('visibilitychange', flushWhenHidden)
  flushWorld()
}

/** Timers are session-only: recreate their intent from the restored data. */
function resumePendingWork() {
  for (const table of Object.values(world.tables)) {
    if (table.clockProposal) scheduleClockAgreement(table)
    if (table.status === 'playing' && table.game) {
      const forced = forcedGoAction(table.game)
      if (forced) applyTableMove(table, forced)
      else if (table.game.phase === 'show' && !table.game.pendingCount && table.game.show && table.game.show.index < 2)
        applyTableMove(table, { type: 'show-next' })
      if (table.host === ME_ID)
        for (const personId of table.invited) later(1800, () => respondToWatchInvite(table.id, personId))
    }
    if (table.status === 'waiting') {
      if (table.searching) {
        putTable({ ...table, searching: false })
        findOpponent(table.id)
      }
      for (const personId of table.invited) {
        if (personId !== ME_ID) later(1800, () => respondToInvite(table.id, personId))
      }
    } else if (table.status === 'finished' && !mySeat(table) && !table.tournamentId) {
      scheduleRematch(table.id)
    }
  }
  for (const id of world.outgoing) later(2600, () => acceptDemoFriendRequest(id))
  for (const tournament of Object.values(world.tournaments)) {
    if (tournament.status !== 'registering') continue
    tournament.invited.forEach((personId, index) =>
      later(1500 + index * 900, () => respondToTourneyInvite(tournament.id, personId)))
    if (tournament.filling || (!tournament.hostedByMe && tournament.entrants.includes(ME_ID))) {
      fillTourney(tournament.id)
    } else maybeStart(tournament.id)
  }
}

function scheduleStory() {
  later(38000, inviteFromMargaret)
}

if (import.meta.hot) import.meta.hot.dispose(stopWorld)

// ---------------------------------------------------------------- gameplay

/** The player-facing dispatcher never controls a table observed from the rail. */
export function act(tableId: string, action: GameAction) {
  const table = world.tables[tableId]
  return table && mySeat(table) ? applyTableMove(table, action) : false
}

function applyTableMove(table: Table, action: GameAction) {
  if (!table.game || table.status !== 'playing') return false
  const moved = gameReducer(table.game, action)
  if (moved === table.game) return false
  const game = settleShowForReview(moved)
  const seat = mySeat(table)
  // Only a human seat needs time to review before the next deal.
  const autoConfirms: Player[] = seat ? [other(seat)] : ['you', 'opp']
  const turnDeadlines = nextTurnDeadlines(table.game, game, table.turnDeadlines,
    table.turnClock?.seconds ?? 0, Date.now(), autoConfirms, autoConfirms)
  const updated = { ...table, game, turnDeadlines }
  if (seat && !table.tournamentId && !table.rules)
    updated.practiceHands = recordPracticeTurn(table.practiceHands ?? [], table.game, game, action, seat)
  const shown = seat && newlyCountedHands(table.game, game).find(step => step.owner === seat)
  if (seat && shown) recordMatchHand(game, seat, shown.hand)
  const progress = practiceProgress(shown ? shown.hand : null)
  if (game.phase === 'game-over') finishTable(updated, 'completed', progress)
  else commit({ tables: { ...world.tables, [table.id]: updated }, ...progress })
  return true
}

function practiceProgress(hand: BestHand | null = null) {
  const prior = { careerXp: world.practiceXp ?? 0, bestHand: world.practiceBestHand ?? null }
  const progress = hand ? creditHand(prior, hand) : prior
  return { practiceXp: progress.careerXp, practiceBestHand: progress.bestHand }
}

function finishTable(table: Table, reason: 'completed' | 'forfeit' = 'completed', progress = practiceProgress()) {
  const game = table.game
  const current = world.tables[table.id]
  if (!game || !current || current.gameNo !== table.gameNo || current.status !== 'playing') return
  const seat = mySeat(table)
  let stats = world.stats
  let history = world.history
  if (seat && game.winner) {
    const won = game.winner === seat
    const skunked = reason === 'completed' && scoreOf(game, other(game.winner)) < game.target - 30
    stats = {
      played: stats.played + 1,
      won: stats.won + (won ? 1 : 0),
      skunks: stats.skunks + (won && skunked ? 1 : 0),
    }
    const opponent = table.seats[other(seat)]
    if (opponent) {
      const record: GameRecord = {
        ...(table.practiceHands?.length ? { practiceHands: table.practiceHands } : {}),
        completedAt: new Date().toISOString(),
        reason,
        ...(game.scorecard?.length ? { scorecard: personalScorecard(game.scorecard, seat) } : {}),
        id: newId('record'),
        opponent,
        you: scoreOf(game, seat),
        them: scoreOf(game, other(seat)),
        won,
        skunk: skunked,
        when: 'Just now',
        event: table.tournamentId ? world.tournaments[table.tournamentId]?.name : undefined,
      }
      history = [record, ...history].slice(0, 8)
    }
  }
  const practiceXp = progress.practiceXp + (seat && game.winner && reason === 'completed' ? GAME_XP : 0)
  commit({ tables: { ...world.tables, [table.id]: { ...table, status: 'finished', endReason: reason, clockProposal: null, turnDeadlines: {} } }, stats, history, ...progress, practiceXp })

  if (table.tournamentId) reportMatch(table.tournamentId, table.id)
  else if (!seat) scheduleRematch(table.id)
}

function scheduleRematch(tableId: string) {
  // Lobby tables between other players deal a fresh game after a short break.
  later(14000, () => {
    const current = world.tables[tableId]
    if (current?.status === 'finished' && !mySeat(current)) putTable(withGame(current))
  })
}

export function rematch(tableId: string) {
  const table = world.tables[tableId]
  if (table?.status !== 'finished' || !mySeat(table) || table.tournamentId) return
  if (table.quickMatch && activePersonalTables(world).some(t => t.quickMatch)) {
    quickMatch()
    return
  }
  putTable(withGame(table))
}

// ---------------------------------------------------------------- tables

type TableOptions = { name: string; target: GameLength; visibility: Visibility; spectators: boolean; invite: string[]; directInviteeId?: string; rules?: TournamentRules; autoGo?: boolean; turnClock?: TurnClockSettings }

export function createTable(options: TableOptions, quick = false) {
  const table: Table = {
    id: newId('table'),
    name: options.name.trim() || defaultTableName(world.people[ME_ID].handle, world.people[ME_ID].name),
    rules: options.rules,
    autoGo: true,
    quickMatch: quick,
    ...(options.directInviteeId && { directInviteeId: options.directInviteeId }),
    turnClock: isTurnClockSettings(options.turnClock) ? options.turnClock : DEFAULT_TURN_CLOCK,
    host: ME_ID,
    seats: { you: ME_ID, opp: null },
    target: options.target,
    visibility: options.visibility,
    spectators: options.spectators,
    watchers: 0,
    status: 'waiting',
    game: null,
    gameNo: 0,
    tournamentId: null,
    pace: 1,
    invited: [],
    searching: false,
    chat: [],
  }
  putTable(table)
  options.invite.forEach((personId) => inviteToTable(table.id, personId))
  return table.id
}

export function quickMatch() {
  const current = activePersonalTables(world).find(t => t.quickMatch)
  const id = current?.id ?? createTable({ name: 'Quick match', target: 121, visibility: 'public', spectators: true, invite: [] }, true)
  findOpponent(id)
  openScreen({ kind: 'table', id })
}

/** Opens a fresh table for you and a friend and sends them the invitation. */
export function playWith(personId: string) {
  if (!world.people[personId] || personId === ME_ID) return
  const top = world.nav.stack[world.nav.stack.length - 1]
  if (top?.kind === 'table' && world.tables[top.id]?.directInviteeId === personId) return
  const id = createTable({ name: '', target: 121, visibility: 'private', spectators: world.settings.allowWatch,
    invite: [personId], directInviteeId: personId })
  openScreen({ kind: 'table', id })
}

/** Sit at an open seat someone else is holding. */
export function joinTable(tableId: string) {
  const table = world.tables[tableId]
  if (!table || table.status !== 'waiting' || table.seats.you) return
  putTable(withGame({ ...table, seats: { ...table.seats, you: ME_ID } }))
  openScreen({ kind: 'table', id: tableId })
}

export function findOpponent(tableId: string) {
  const table = world.tables[tableId]
  if (!table || table.status !== 'waiting' || table.seats.opp || table.searching) return
  putTable({ ...table, searching: true })
  later(1800 + Math.random() * 1600, () => {
    const current = world.tables[tableId]
    if (!current || current.status !== 'waiting' || current.seats.opp) return
    const pool = Object.values(world.people).filter(
      (p) => p.id !== ME_ID && !world.friends.includes(p.id) && presenceOf(world, p.id) === 'online',
    )
    const pick = pool[Math.floor(Math.random() * pool.length)] ?? world.people.eli
    putTable(withGame({ ...current, seats: { ...current.seats, opp: pick.id } }))
    notify({ title: `${pick.first} sat down`, body: `${pick.place} · rated ${pick.rating}`, person: pick.id })
  })
}

export function inviteToTable(tableId: string, personId: string) {
  const table = world.tables[tableId]
  const person = world.people[personId]
  if (!table || !person || table.host !== ME_ID || Object.values(table.seats).includes(personId)) return
  if (!(table.status === 'waiting' && !table.seats.opp) && !(table.status === 'playing' && table.spectators)) return
  const tables = { ...world.tables }
  for (const old of Object.values(tables)) {
    if (old.id === tableId || old.host !== ME_ID) continue
    const invited = old.invited.filter(id => id !== personId)
    if (old.status === 'waiting' && old.directInviteeId === personId && !invited.length) delete tables[old.id]
    else if (old.invited.length !== invited.length) tables[old.id] = { ...old, invited }
  }
  const pending = table.invited.includes(personId)
  tables[tableId] = pending ? table : { ...table, invited: [...table.invited, personId] }
  commit({ tables })
  if (pending) return
  if (table.status === 'waiting') {
    later(1800 + Math.random() * 2400, () => respondToInvite(tableId, personId))
    return
  }
  notify({ title: `Invitation sent to ${person.first}`, body: 'They can watch from the rail.', person: personId })
  later(2600 + Math.random() * 1800, () => respondToWatchInvite(tableId, personId))
}

function respondToWatchInvite(tableId: string, personId: string) {
  const current = world.tables[tableId]
  if (!current || !current.invited.includes(personId)) return
  const joined = current.status === 'playing' && current.spectators && presenceOf(world, personId) === 'online'
  putTable({ ...current, invited: current.invited.filter(id => id !== personId), watchers: current.watchers + (joined ? 1 : 0) })
  if (joined) notify({ title: `${world.people[personId].first} is watching your table`, person: personId })
}

function respondToInvite(tableId: string, personId: string) {
  const table = world.tables[tableId]
  if (!table || table.status !== 'waiting' || !table.invited.includes(personId)) return
  const person = world.people[personId]
  const presence = presenceOf(world, personId)
  const invited = table.invited.filter((id) => id !== personId)
  if (table.seats.opp || presence !== 'online') {
    putTable({ ...table, invited })
    const reason = table.seats.opp
      ? 'The seat was already taken.'
      : presence === 'playing'
        ? 'They’re in the middle of a game.'
        : presence === 'away'
          ? 'They’ve stepped away from the fire.'
          : 'They’re offline tonight.'
    notify({ title: `${person.first} can’t join`, body: reason, person: personId })
    return
  }
  putTable(withGame({ ...table, invited, seats: { ...table.seats, opp: personId } }))
  notify({ title: `${person.first} joined ${table.name}`, body: 'Cards are being dealt.', person: personId })
}

export function toggleSpectators(tableId: string) {
  const table = world.tables[tableId]
  if (!table || table.host !== ME_ID || (table.quickMatch && table.status === 'playing')) return
  putTable({ ...table, spectators: !table.spectators, watchers: table.spectators ? 0 : table.watchers })
}

function applyTableClock(table: Table, settings: TurnClockSettings) {
  const seat = mySeat(table)
  const autoConfirms: Player[] = seat ? [other(seat)] : ['you', 'opp']
  const deadlines = nextTurnDeadlines(table.game, table.game,
    table.turnClock?.seconds === settings.seconds ? table.turnDeadlines : undefined,
    settings.seconds, Date.now(), autoConfirms, autoConfirms)
  putTable({ ...table, turnClock: settings, turnDeadlines: deadlines, clockProposal: null })
}

export function changeTableClock(id: string, settings: TurnClockSettings) {
  const table = world.tables[id]
  const seat = table && mySeat(table)
  if (!seat || !isTurnClockSettings(settings) || table.tournamentId || !isActiveTable(table) || table.clockProposal) return false
  if (table.quickMatch) {
    if (table.status !== 'playing') return false
    const active = table.turnClock ?? DEFAULT_TURN_CLOCK
    if (active.seconds === settings.seconds && active.bell === settings.bell) return false
    const proposed = { ...table, clockProposal: { id: newId('clock'), by: seat, settings } }
    putTable(proposed)
    scheduleClockAgreement(proposed)
  } else {
    if (table.host !== ME_ID) return false
    applyTableClock(table, settings)
  }
  return true
}

export function changeWaitingRules(id: string, rules?: TournamentRules) {
  const table = world.tables[id]
  if (!table || table.host !== ME_ID || table.status !== 'waiting' || table.quickMatch || table.tournamentId) return false
  putTable({ ...table, rules })
  return true
}

function scheduleClockAgreement(table: Table) {
  const proposal = table.clockProposal
  // Let the human review an incoming proposal. Only the bot can answer on its own.
  if (!proposal || proposal.by !== mySeat(table) || !table.seats[other(proposal.by)]) return
  later(2400, () => resolveClockProposal(table.id, proposal.id, other(proposal.by), true))
}

function resolveClockProposal(id: string, proposalId: string, actor: Player, accept: boolean) {
  const table = world.tables[id]
  const proposal = table?.clockProposal
  if (!proposal || proposal.id !== proposalId || !table.quickMatch || table.status !== 'playing') return false
  if (accept && proposal.by === actor) return false
  if (accept) applyTableClock(table, proposal.settings)
  else putTable({ ...table, clockProposal: null })
  return true
}

export function respondTableClock(id: string, proposalId: string, accept: boolean) {
  const table = world.tables[id]
  const seat = table && mySeat(table)
  return seat ? resolveClockProposal(id, proposalId, seat, accept) : false
}

export function closeWaitingTable(tableId: string) {
  const table = world.tables[tableId]
  if (!table || table.status !== 'waiting' || table.host !== ME_ID) return false
  dropTable(tableId)
  return true
}

/** A confirmation opened during one game can never concede a later rematch. */
export function forfeitGame(tableId: string, gameNo: number) {
  const table = world.tables[tableId]
  const seat = table ? mySeat(table) : null
  if (!seat || table.status !== 'playing' || !table.game || table.gameNo !== gameNo) return false
  finishTable({ ...table, game: { ...table.game, pendingCount: null, phase: 'game-over', winner: other(seat) } }, 'forfeit')
  return true
}

const REPLIES: Record<string, string[]> = {
  'Good luck!': ['You too, dear.', 'May the cut be kind.'],
  'Nice hand!': ['Why, thank you.', 'Lucky starter.'],
  'Ouch.': ['That one stung.', 'Happens to the best of us.'],
  'Well pegged.': ['I’ve had some practice.', 'Thank you kindly.'],
  'Good game!': ['Good game. Rematch?', 'Thanks for the game!'],
}

export function sendChat(tableId: string, text: string) {
  const table = world.tables[tableId]
  if (!table || (table.status === 'playing' && (table.tournamentId || table.rules) && !mySeat(table))) return
  const line = (from: string, said: string): ChatLine => ({ id: serial++, from, text: said, at: Date.now() })
  putTable({ ...table, chat: [...table.chat.slice(-12), line(ME_ID, text)] })
  const seat = mySeat(table)
  const otherId = seat ? table.seats[other(seat)] : null
  if (!otherId || Math.random() < 0.2) return
  later(1300 + Math.random() * 1200, () => {
    const current = world.tables[tableId]
    if (!current) return
    const options = REPLIES[text] ?? ['Ha!', 'Indeed.']
    const reply = options[Math.floor(Math.random() * options.length)]
    putTable({ ...current, chat: [...current.chat.slice(-12), line(otherId, reply)] })
  })
}

// ---------------------------------------------------------------- invitations to you

function inviteFromMargaret() {
  if (presenceOf(world, 'margaret') !== 'online' || world.invites.some((i) => i.from === 'margaret')) return
  const table: Table = {
    id: newId('table'),
    name: 'Margaret’s Parlor',
    host: 'margaret',
    seats: { you: null, opp: 'margaret' },
    target: 121,
    visibility: 'private',
    spectators: true,
    watchers: 0,
    status: 'waiting',
    game: null,
    gameNo: 0,
    tournamentId: null,
    pace: 1,
    invited: [ME_ID],
    searching: false,
    chat: [],
  }
  const invite: Invite = { id: newId('invite'), from: 'margaret', tableId: table.id }
  commit({ tables: { ...world.tables, [table.id]: table }, invites: [...world.invites, invite] })
  notify({
    title: 'Margaret invited you to play',
    body: `${table.name} · game to 121`,
    person: 'margaret',
    action: { label: 'Join', kind: 'accept-invite', target: invite.id },
  })
}

export function acceptInvite(inviteId: string) {
  const invite = world.invites.find((i) => i.id === inviteId)
  if (!invite) return
  commit({ invites: world.invites.filter((i) => i.id !== inviteId) })
  const table = world.tables[invite.tableId]
  if (!table || table.status !== 'waiting') {
    notify({ title: 'That table has closed' })
    return
  }
  putTable(withGame({ ...table, invited: [], seats: { ...table.seats, you: ME_ID } }))
  openScreen({ kind: 'table', id: table.id })
}

export function declineInvite(inviteId: string) {
  const invite = world.invites.find((i) => i.id === inviteId)
  if (!invite) return
  commit({ invites: world.invites.filter((i) => i.id !== inviteId) })
  dropTable(invite.tableId)
}

// ---------------------------------------------------------------- friends

export function requestFriend(id: string) {
  if (!world.people[id] || id === ME_ID || world.friends.includes(id) || world.outgoing.includes(id)) return
  commit({ outgoing: [...world.outgoing, id] })
  later(2600 + Math.random() * 2400, () => acceptDemoFriendRequest(id))
}

function acceptDemoFriendRequest(id: string) {
  if (!world.outgoing.includes(id) || !world.people[id]) return
  commit({ outgoing: world.outgoing.filter((x) => x !== id), friends: [...new Set([...world.friends, id])] })
  notify({ title: `${world.people[id].first} accepted your request`, body: 'Invite them to a table any time.', person: id })
}

export function acceptFriend(id: string) {
  if (!world.people[id] || id === ME_ID || world.friends.includes(id)) return
  commit({ incoming: world.incoming.filter((x) => x !== id), friends: [...world.friends, id] })
  notify({ title: `You and ${world.people[id].first} are friends`, person: id })
}

export function declineFriend(id: string) {
  commit({ incoming: world.incoming.filter((x) => x !== id) })
}

// ---------------------------------------------------------------- tournaments

export function joinTourney(id: string) {
  const t = world.tournaments[id]
  if (!t || t.status !== 'registering' || t.entrants.includes(ME_ID)) return
  putTourney({ ...t, entrants: [...t.entrants, ME_ID] })
  notify({ title: 'You’re registered', body: `${t.name} · ${t.entrants.length + 1} of ${t.size} seats taken` })
  if (t.hostedByMe) maybeStart(id)
  else fillTourney(id, 1600)
}

export function leaveTourney(id: string) {
  const t = world.tournaments[id]
  if (!t || t.status !== 'registering' || t.hostedByMe) return
  putTourney({ ...t, entrants: t.entrants.filter((p) => p !== ME_ID) })
}

export function cancelPracticeTournament(id: string): boolean {
  const tournament = world.tournaments[id]
  if (!tournament?.hostedByMe || tournament.status !== 'registering') return false
  const tournaments = { ...world.tournaments }
  delete tournaments[id]
  commit({
    tournaments,
    nav: { ...world.nav, stack: world.nav.stack.filter(screen => !(screen.kind === 'tourney' && screen.id === id)) },
    notices: world.notices.filter(notice => !(notice.action?.kind === 'open-tourney' && notice.action.target === id)),
  })
  return true
}

/** Seats players from the lodge one by one until the bracket is full, then starts it. */
export function fillTourney(id: string, delay = 600) {
  const tournament = world.tournaments[id]
  if (!tournament || tournament.status !== 'registering') return
  if (!tournament.filling) putTourney({ ...tournament, filling: true })
  later(delay, () => {
    const t = world.tournaments[id]
    if (!t || t.status !== 'registering') return
    if (t.entrants.length >= t.size) return startTourney(id)
    const pool = Object.keys(world.people).filter((p) => p !== ME_ID && !t.entrants.includes(p) && !t.invited.includes(p))
    if (!pool.length) {
      putTourney({ ...t, filling: false })
      return
    }
    const pick = pool[Math.floor(Math.random() * pool.length)]
    putTourney({ ...t, entrants: [...t.entrants, pick] })
    fillTourney(id, 550 + Math.random() * 700)
  })
}

function maybeStart(id: string) {
  const t = world.tournaments[id]
  if (t?.status === 'registering' && t.entrants.length >= t.size) later(1200, () => startTourney(id))
}

type TourneyOptions = { name: string; format: Tournament['format']; elimination?: TournamentElimination; target: GameLength; spectators: boolean; invite: string[]; rules?: TournamentRules; autoGo?: boolean }

export function hostTourney(options: TourneyOptions) {
  const id = newId('tourney')
  const size = options.format === 'knockout' ? 8 : 4
  putTourney({
    id,
    name: options.name.trim() || defaultTournamentName(world.people[ME_ID].handle),
    elimination: options.elimination ?? 'single',
    rules: options.rules ?? DEFAULT_TOURNAMENT_RULES,
    autoGo: true,
    format: options.format,
    size,
    target: options.target,
    spectators: options.spectators,
    hostedByMe: true,
    entrants: [ME_ID],
    invited: options.invite.slice(0, size - 1),
    status: 'registering',
    rounds: [],
    champion: null,
    blurb: 'Hosted by you. Friends join as they accept; fill any open seats from the lodge.',
  })
  options.invite.slice(0, size - 1).forEach((personId, i) =>
    later(1500 + i * 900 + Math.random() * 1200, () => respondToTourneyInvite(id, personId)),
  )
  return id
}

export function changeTourneyRules(id: string, rules: TournamentRules): boolean {
  const t = world.tournaments[id]
  if (!t?.hostedByMe || t.status !== 'registering' || !isTournamentRules(rules)) return false
  if (!sameTournamentRules(t.rules, rules)) putTourney({ ...t, rules })
  return true
}

function respondToTourneyInvite(id: string, personId: string) {
  const t = world.tournaments[id]
  if (!t || t.status !== 'registering' || !t.invited.includes(personId)) return
  const person = world.people[personId]
  const invited = t.invited.filter((x) => x !== personId)
  if (!person || person.presence === 'offline' || t.entrants.length >= t.size) {
    putTourney({ ...t, invited })
    if (person) notify({ title: `${person.first} can’t make it`, body: 'They’re offline tonight.', person: personId })
    return
  }
  putTourney({ ...t, invited, entrants: [...new Set([...t.entrants, personId])] })
  notify({ title: `${person.first} joined ${t.name}`, person: personId })
  maybeStart(id)
}

function startTourney(id: string) {
  const t = world.tournaments[id]
  if (!t || t.status !== 'registering' || t.entrants.length !== t.size) return
  const running: Tournament = { ...t, status: 'running', invited: [], filling: false, rounds: [] }
  const matches = openingTournamentPairs(shuffle(t.entrants)).map(([a, b], index) => createMatch(running, a, b, 0, index))
  putTourney({ ...running, rounds: [matches] })
  if (!announceMyMatch(running, matches, 0)) {
    notify({ title: `${t.name} has begun`, action: { label: 'Bracket', kind: 'open-tourney', target: id } })
  }
}

function createMatch(t: Tournament, a: string, b: string, round: number, matchIndex: number): Match {
  const mine = a === ME_ID || b === ME_ID
  const [you, opp] = b === ME_ID ? [b, a] : [a, b]
  const table = withGame({
    id: newId('table'),
    name: tournamentTableName(t.name, tournamentMatchName(t.size, t.elimination, round, matchIndex)),
    rules: t.rules,
    host: a,
    seats: { you, opp },
    target: t.target,
    visibility: 'public',
    spectators: t.spectators,
    watchers: mine ? 0 : 2 + Math.floor(Math.random() * 9),
    status: 'waiting',
    game: null,
    gameNo: 0,
    tournamentId: t.id,
    pace: mine ? 1 : 0.5,
    invited: [],
    searching: false,
    chat: [],
  })
  putTable(table)
  return { id: newId('match'), a, b, tableId: table.id, winner: null, score: null }
}

function announceMyMatch(t: Tournament, matches: Match[], round: number) {
  const mine = matches.find((m) => m.a === ME_ID || m.b === ME_ID)
  if (!mine) return false
  const opponent = mine.a === ME_ID ? mine.b : mine.a
  const stage = tournamentMatchName(t.size, t.elimination, round, matches.indexOf(mine))
  notify({
    title: round === 0 ? `${t.name} has begun` : `Your ${stage.toLowerCase()} is ready`,
    body: `${stage} vs ${firstName(world, opponent)}`,
    person: opponent,
    action: { label: 'Play', kind: 'open-table', target: mine.tableId },
  })
  return true
}

function reportMatch(tourneyId: string, tableId: string) {
  const t = world.tournaments[tourneyId]
  const table = world.tables[tableId]
  const game = table?.game
  if (t?.status !== 'running' || !game?.winner) return
  const current = t.rounds[t.rounds.length - 1]
  if (!current?.some(m => m.tableId === tableId && !m.winner)) return
  const winner = table.seats[game.winner]
  const seatOf = (id: string): Player => (table.seats.you === id ? 'you' : 'opp')
  const rounds = t.rounds.map((round) =>
    round.map((m): Match =>
      m.tableId === tableId ? { ...m, winner, score: [scoreOf(game, seatOf(m.a)), scoreOf(game, seatOf(m.b))] } : m,
    ),
  )
  putTourney(advance({ ...t, rounds }))
}

function advance(t: Tournament): Tournament {
  const next = nextTournamentRound(t.size, t.elimination, t.entrants, t.rounds)
  if (next.status === 'waiting') return t
  if (next.status === 'complete') {
    const champion = next.champion
    notify({
      title: champion === ME_ID ? `You won ${t.name}!` : `${firstName(world, champion)} won ${t.name}`,
      body: champion === ME_ID ? 'Champion of the lodge. Well pegged.' : 'The bracket is complete.',
      person: champion,
      action: { label: 'Bracket', kind: 'open-tourney', target: t.id },
    })
    return { ...t, status: 'complete', champion }
  }
  const round = t.rounds.length
  const matches = next.pairs.map(([a, b], index) => createMatch(t, a, b, round, index))
  announceMyMatch(t, matches, round)
  return { ...t, rounds: [...t.rounds, matches] }
}

/** Finishes every match that doesn't involve you, round after round, until you're needed. */
export async function skipAhead(tourneyId: string) {
  if (advancingBrackets.has(tourneyId)) return
  advancingBrackets.add(tourneyId)
  try {
    let deadline = performance.now() + 8
    for (;;) {
      const t = world.tournaments[tourneyId]
      if (!t || t.status !== 'running') return
      const match = lastItem(t.rounds)?.find(m => !m.winner && m.a !== ME_ID && m.b !== ME_ID)
      if (!match) return
      const table = world.tables[match.tableId]
      if (!table?.game || table.status !== 'playing' || mySeat(table)) return
      let game = table.game
      for (const next of botGameSteps(game, getBotDifficulty(), true)) {
        game = next
        if (performance.now() >= deadline) {
          await new Promise<void>(resolve => window.setTimeout(resolve, 0))
          if (world.tables[table.id]?.game !== table.game) return
          deadline = performance.now() + 8
        }
      }
      if (game.phase !== 'game-over') return
      finishTable({ ...world.tables[table.id], game })
    }
  } finally {
    advancingBrackets.delete(tourneyId)
  }
}

// ---------------------------------------------------------------- notices, navigation, settings

let noticeSerial = 1
export function notify(notice: Omit<Notice, 'id'>) {
  commit({ notices: [...world.notices.slice(-3), { ...notice, id: noticeSerial++ }] })
}

export function dismissNotice(id: number) {
  commit({ notices: world.notices.filter((n) => n.id !== id) })
}

export function runNotice(notice: Notice) {
  dismissNotice(notice.id)
  const action = notice.action
  if (!action) return
  if (action.kind === 'open-table') openScreen({ kind: 'table', id: action.target })
  else if (action.kind === 'open-tourney') openScreen({ kind: 'tourney', id: action.target })
  else acceptInvite(action.target)
}

/** Spectators count as watchers while a table is open in front of them. */
function stopWatching(screens: Screen[]) {
  const tables = { ...world.tables }
  let changed = false
  for (const screen of screens) {
    const t = screen.kind === 'table' ? tables[screen.id] : undefined
    if (t && !mySeat(t) && t.watchers > 0) {
      tables[t.id] = { ...t, watchers: t.watchers - 1 }
      changed = true
    }
  }
  if (changed) commit({ tables })
}

export function openTab(tab: Tab, tablesView?: 'live') {
  stopWatching(world.nav.stack)
  commit({ nav: tablesView === 'live' && tab === 'tables' ? { tab, stack: [], tablesView } : { tab, stack: [] } })
}

export function openScreen(screen: Screen) {
  const table = screen.kind === 'table' ? world.tables[screen.id] : undefined
  if (screen.kind === 'table' && (!table || table.status === 'superseded' || (!mySeat(table) && !canWatchTable(world, table)))) return
  const top = world.nav.stack[world.nav.stack.length - 1]
  if (top?.kind === screen.kind && top.id === screen.id) return
  if (top?.kind === 'table') stopWatching([top])
  const stack = world.nav.stack.filter((s) => s.kind !== 'table' && !(s.kind === screen.kind && s.id === screen.id))
  commit({ nav: { ...world.nav, stack: [...stack, screen] } })
  if (table && !mySeat(table) && table.spectators) putTable({ ...table, watchers: table.watchers + 1 })
}

export function watchTable(id: string) {
  const table = world.tables[id]
  if (!table || table.status !== 'playing' || !canWatchTable(world, table)) return false
  openScreen({ kind: 'table', id })
  return true
}

/** Enter a public two-bot game, even when the last offline session was at a personal table. */
export function watchBotGame() {
  const publicGames = Object.values(world.tables).filter(table => table.visibility === 'public' && canWatchTable(world, table))
  let table = publicGames.find(t => t.status === 'playing')
  if (!table) {
    const occupied = new Set(Object.values(world.tables)
      .filter(isActiveTable).flatMap(t => [t.seats.you, t.seats.opp]))
    const finished = publicGames.find(t => t.status === 'finished' && !t.tournamentId
      && !occupied.has(t.seats.you) && !occupied.has(t.seats.opp))
    let people = world.people
    if (finished) table = withGame(finished)
    else {
      // Dedicated exhibition identities make this fallback independent of every player's existing seat.
      const guests: Person[] = ['Alder', 'Juniper'].map(first => ({
        id: newId('exhibition-bot'), name: first, first, handle: '@' + first.toLowerCase(), place: 'The lodge', rating: 0, presence: 'online',
      }))
      people = { ...people, ...Object.fromEntries(guests.map(p => [p.id, p])) }
      table = withGame(lodgeTable(newId('exhibition'), 'The exhibition table', { you: guests[0].id, opp: guests[1].id }, 61), people)
    }
    commit({ people, tables: { ...world.tables, [table.id]: table } })
  }
  openTab('tables')
  watchTable(table.id)
}

export function goBack() {
  const stack = world.nav.stack
  stopWatching(stack.slice(-1))
  commit({ nav: { ...world.nav, stack: stack.slice(0, -1) } })
}

export function updateSettings(patch: Partial<Settings>) {
  if (patch.boardFinish !== undefined && availableFinish(patch.boardFinish, world.practiceXp) !== patch.boardFinish) return
  commit({ settings: { ...world.settings, ...patch } })
}

export function syncPracticeMember(member: { displayName: string; handle: string } | null) {
  const next = member ? {
    ...PRACTICE_GUEST,
    name: member.displayName,
    first: member.displayName.trim().split(/\s+/)[0],
    handle: '@' + member.handle,
  } : PRACTICE_GUEST
  const previous = world.people[ME_ID]
  if (previous.name === next.name && previous.handle === next.handle) return
  commit({ people: { ...world.people, [ME_ID]: next } })
  flushWorld()
}

export function resetDemo() {
  timers.forEach((timer) => window.clearTimeout(timer))
  timers.clear()
  pending.clear()
  const settings = world.settings, self = world.people[ME_ID]
  world = { ...seedWorld(), settings: { ...settings, boardFinish: 'room' } }
  world.people[ME_ID] = self
  // Reset must reach disk before an immediate native close or error-boundary reload.
  flushWorld()
  listeners.forEach((listener) => listener())
  if (clock) scheduleStory()
}

// ---------------------------------------------------------------- seed

function fastForward(game: GameState, progress: number) {
  let state = game
  for (let i = 0; i < 5000 && state.phase !== 'game-over'; i++) {
    const high = Math.max(scoreOf(state, 'you'), scoreOf(state, 'opp'))
    if (high >= progress && state.phase === 'discard') break
    const step = nextAutoStep(state, BOTS, true)
    if (!step) break
    state = gameReducer(state, step.action)
  }
  return state
}

function lodgeTable(
  id: string, name: string, seats: Table['seats'], target: GameLength, extra: Partial<Table> = {},
): Table {
  return {
    id,
    name,
    host: (seats.you ?? seats.opp) as string,
    autoGo: true,
    seats,
    target,
    visibility: 'public',
    spectators: true,
    watchers: 0,
    status: 'waiting',
    game: null,
    gameNo: 0,
    tournamentId: null,
    pace: 0.9,
    invited: [],
    searching: false,
    chat: [],
    ...extra,
  }
}
function seedWorld(): World {
  const people = Object.fromEntries(PEOPLE.map((p) => [p.id, p]))
  const live = (t: Table, progress: number): Table => {
    const started = withGame(t, people)
    return { ...started, game: started.game && fastForward(started.game, progress) }
  }

  const tables = [
    live(lodgeTable('porch-light', 'Porch Light', { you: 'hazel', opp: 'gus' }, 121, { watchers: 14 }), 64),
    live(lodgeTable('back-room', 'The Back Room', { you: 'theo', opp: 'priya' }, 121, { spectators: false }), 40),
    live(lodgeTable('sunday-regulars', 'Sunday Regulars', { you: 'ruth', opp: 'nora' }, 61, { visibility: 'friends', watchers: 3 }), 24),
    lodgeTable('lakeside', 'Lakeside', { you: null, opp: 'eli' }, 121),
    lodgeTable('quick-61', 'Quick 61 · all welcome', { you: null, opp: 'june' }, 61),
  ]

  const tournaments: Tournament[] = [
    {
      id: 'fireside-friday',
      autoGo: true,
      rules: DEFAULT_TOURNAMENT_RULES,
      name: 'Fireside Friday',
      format: 'knockout',
      size: 8,
      target: 121,
      spectators: true,
      hostedByMe: false,
      entrants: ['walt', 'hazel', 'gus', 'priya', 'clem', 'dot'],
      invited: [],
      status: 'registering',
      rounds: [],
      champion: null,
      blurb: 'Eight seats by the fire. Knockout bracket, full games to 121.',
    },
    {
      id: 'sit-and-go',
      autoGo: true,
      rules: DEFAULT_TOURNAMENT_RULES,
      name: 'Sit & Go 61',
      format: 'sit-and-go',
      size: 4,
      target: 61,
      spectators: true,
      hostedByMe: false,
      entrants: ['nora', 'arlo'],
      invited: [],
      status: 'registering',
      rounds: [],
      champion: null,
      blurb: 'Four players, short games to 61. Starts the moment the last seat fills.',
    },
  ]

  return {
    practiceProgressVersion: 1,
    practiceXp: 0,
    practiceBestHand: null,
    people,
    friends: ['margaret', 'hazel', 'walt', 'june', 'theo', 'ruth'],
    incoming: ['priya'],
    outgoing: [],
    tables: Object.fromEntries(tables.map((t) => [t.id, t])),
    tournaments: Object.fromEntries(tournaments.map((t) => [t.id, t])),
    invites: [],
    notices: [],
    settings: { felt: 'green', hints: true, sound: true, haptics: true, voice: false, allowWatch: true, showOnline: true },
    stats: { played: 0, won: 0, skunks: 0 },
    history: [],
    nav: { tab: 'lodge', stack: [] },
  }
}
