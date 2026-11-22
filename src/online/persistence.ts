import { cardValue, type Card } from '../game/cards'
import type { GameState, Player } from '../game/engine'
import type { World } from './world'

/** A local, offline demo snapshot. Additive settings migrate below; incompatible shapes need a new version. */
export const WORLD_STORAGE_KEY = 'table121.world'
export const WORLD_STORAGE_VERSION = 1
export type SnapshotStorage = Pick<Storage, 'getItem' | 'setItem'>

const record = (value: unknown): value is Record<string, any> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string'
const bool = (value: unknown): value is boolean => typeof value === 'boolean'
const integer = (value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
const oneOf = (value: unknown, values: readonly unknown[]) => values.includes(value)
const list = (value: unknown, check: (item: any) => boolean, max = 10000): value is any[] =>
  Array.isArray(value) && value.length <= max && value.every(check)
const player = (value: unknown): value is Player => value === 'you' || value === 'opp'
const pair = (value: unknown, check: (item: any) => boolean) => record(value) && check(value.you) && check(value.opp)
const nullablePlayer = (value: unknown) => value === null || player(value)
const points = (value: unknown) => record(value) && ['pegging', 'hand', 'crib', 'heels'].every(key => integer(value[key], 0, 121))
const scorecard = (value: unknown) => value === undefined || list(value, row => record(row)
  && integer(row.number, 1) && player(row.dealer) && points(row.you) && points(row.opp), 300)
const practiceHands = (value: unknown) => value === undefined || list(value, row => record(row)
  && integer(row.number, 1) && bool(row.ownCrib) && cards(row.kept) && row.kept.length === 4
  && cards(row.discarded) && row.discarded.length === 2 && (row.starter === null || card(row.starter))
  && list(row.turns, turn => record(turn) && integer(turn.count, 0, 31) && (turn.card === null || card(turn.card)), 12), 300)
const card = (value: unknown): value is Card => record(value) && integer(value.rank, 1, 13)
  && oneOf(value.suit, ['S', 'H', 'D', 'C']) && value.id === `${value.rank}${value.suit}`
const cards = (value: unknown): value is Card[] => list(value, card, 52)
const unique = (values: string[]) => new Set(values).size === values.length
const has = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key)

/** Reject partial or impossible games before they can reach the reducer or board UI. */
function validGame(value: unknown): value is GameState {
  if (!record(value) || !oneOf(value.phase, ['discard', 'cut', 'pegging', 'show', 'game-over'])
    || !pair(value.names, text) || !oneOf(value.target, [61, 121]) || !integer(value.hand, 1)
    || !player(value.dealer) || !cards(value.deck) || !pair(value.hands, cards) || !cards(value.crib)
    || !pair(value.discarded, bool) || !(value.starter === null || card(value.starter))
    || !pair(value.pegs, (p) => record(p) && integer(p.a, -1, value.target) && integer(p.b, -1, value.target))
    || !nullablePlayer(value.winner) || !integer(value.nextEventId) || !scorecard(value.scorecard)
    || !list(value.events, (e) => record(e) && integer(e.id) && player(e.player) && text(e.label)
      && integer(e.points) && oneOf(e.kind, ['info', 'card', 'peg', 'say-go', 'go', 'last', 'heels', 'show']), 100)) return false

  const physical: Card[] = [...value.deck, ...value.hands.you, ...value.hands.opp, ...value.crib,
    ...(value.starter ? [value.starter] : [])]
  if (physical.length !== 52 || !unique(physical.map((c) => c.id))
    || value.deck.length !== (value.starter ? 39 : 40)
    || value.hands.you.length !== (value.discarded.you ? 4 : 6)
    || value.hands.opp.length !== (value.discarded.opp ? 4 : 6)
    || value.crib.length !== 2 * (Number(value.discarded.you) + Number(value.discarded.opp))) return false

  const peg = value.peg
  const played = (p: any) => record(p) && card(p.card) && player(p.by)
    && value.hands[p.by].some((c: Card) => c.id === p.card.id)
  if (!record(peg) || !integer(peg.count, 0, 31) || !player(peg.turn) || !bool(peg.done)
    || !nullablePlayer(peg.goBy) || !nullablePlayer(peg.lastBy)
    || !list(peg.sequence, played, 8) || !list(peg.previous, played, 8) || !pair(peg.remaining, cards)
    || peg.sequence.reduce((sum: number, p: { card: Card }) => sum + cardValue(p.card), 0) !== peg.count
    || !unique(peg.sequence.map((p: { card: Card }) => p.card.id))) return false
  for (const seat of ['you', 'opp'] as const) {
    if (!unique(peg.remaining[seat].map((c: Card) => c.id))
      || !peg.remaining[seat].every((c: Card) => value.hands[seat].some((h: Card) => h.id === c.id))
      || peg.sequence.some((p: { card: Card }) => peg.remaining[seat].some((c: Card) => c.id === p.card.id))) return false
  }
  if (value.show !== null) {
    if (!record(value.show) || !integer(value.show.index, 0, 2) || !list(value.show.steps, (s) =>
      record(s) && player(s.owner) && bool(s.isCrib) && cards(s.cards) && s.cards.length === 4
      && record(s.score) && integer(s.score.total, 0, 29) && list(s.score.items, (i) =>
        record(i) && integer(i.points, 1, 12) && cards(i.cards)
        && oneOf(i.kind, ['fifteen', 'thirty-one', 'pair', 'pair-royal', 'double-pair-royal', 'run', 'flush', 'nobs']), 30)
      && s.score.items.reduce((sum: number, i: { points: number }) => sum + i.points, 0) === s.score.total, 3)
      || value.show.steps.length !== 3) return false
  }
  if (value.phase === 'game-over') return player(value.winner)
  if (value.winner !== null) return false
  if (value.phase === 'discard') return value.starter === null && !(value.discarded.you && value.discarded.opp)
  if (!value.discarded.you || !value.discarded.opp) return false
  if (value.phase === 'cut') return value.starter === null
  if (!value.starter) return false
  return value.phase !== 'show' || (peg.done && value.show !== null)
}

function validWorld(value: unknown): value is World {
  if (!record(value) || !(value.practiceProgressVersion === undefined || value.practiceProgressVersion === 1)
    || !record(value.people) || !record(value.people.me)
    || !Object.entries(value.people).every(([id, p]) => record(p) && p.id === id
      && ['name', 'first', 'handle', 'place'].every((key) => text(p[key]))
      && (p.avatar === undefined || text(p.avatar)) && integer(p.rating)
      && oneOf(p.presence, ['online', 'playing', 'away', 'offline']))) return false
  const person = (id: unknown) => text(id) && has(value.people, id)
  const people = (ids: unknown) => list(ids, person) && unique(ids)
  const target = (n: unknown) => n === 61 || n === 121
  if (!people(value.friends) || !people(value.incoming) || !people(value.outgoing)
    || !record(value.tables) || !record(value.tournaments)
    || !record(value.settings) || !oneOf(value.settings.felt, ['green', 'red', 'blue'])
    || !['hints', 'sound', 'haptics', 'voice', 'allowWatch', 'showOnline'].every((key) => bool(value.settings[key]))
    || !record(value.stats) || !['played', 'won', 'skunks'].every((key) => integer(value.stats[key]))
    || value.stats.won > value.stats.played || value.stats.skunks > value.stats.won
    || !list(value.history, (h) => record(h) && text(h.id) && person(h.opponent) && integer(h.you, 0, 121)
      && integer(h.them, 0, 121) && bool(h.won) && bool(h.skunk) && text(h.when)
      && practiceHands(h.practiceHands) && scorecard(h.scorecard) && (h.completedAt === undefined || (text(h.completedAt) && Number.isFinite(Date.parse(h.completedAt))))
      && (h.reason === undefined || oneOf(h.reason, ['completed', 'forfeit'])) && (h.event === undefined || text(h.event)), 100)) return false
  const tableId = (id: unknown) => text(id) && has(value.tables, id)
  const tourneyId = (id: unknown) => text(id) && has(value.tournaments, id)
  if (!Object.entries(value.tables).every(([id, t]) => record(t) && t.id === id && text(t.name)
    && person(t.host) && pair(t.seats, (seat) => seat === null || person(seat)) && target(t.target)
    && oneOf(t.visibility, ['public', 'friends', 'private']) && bool(t.spectators) && integer(t.watchers)
    && integer(t.gameNo) && practiceHands(t.practiceHands) && (t.tournamentId === null || tourneyId(t.tournamentId))
    && typeof t.pace === 'number' && t.pace > 0 && t.pace <= 10 && people(t.invited) && bool(t.searching)
    && list(t.chat, (line) => record(line) && integer(line.id) && person(line.from) && text(line.text) && integer(line.at), 100)
    && (t.status === 'waiting' ? t.game === null : validGame(t.game) && t.game.target === t.target
      && person(t.seats.you) && person(t.seats.opp) && t.seats.you !== t.seats.opp
      && ((t.status === 'playing' && t.game.phase !== 'game-over') || (t.status === 'finished' && t.game.phase === 'game-over'))))) return false
  if (!Object.entries(value.tournaments).every(([id, t]) => record(t) && t.id === id && text(t.name)
    && oneOf(t.format, ['sit-and-go', 'knockout']) && oneOf(t.size, [4, 8]) && target(t.target)
    && bool(t.spectators) && bool(t.hostedByMe) && people(t.entrants) && t.entrants.length <= t.size && people(t.invited)
    && (t.filling === undefined || bool(t.filling)) && oneOf(t.status, ['registering', 'running', 'complete'])
    && (t.champion === null || person(t.champion)) && text(t.blurb)
    && list(t.rounds, (round) => list(round, (m) => record(m) && text(m.id) && person(m.a) && person(m.b)
      && tableId(m.tableId) && (m.winner === null || m.winner === m.a || m.winner === m.b)
      && (m.score === null || (list(m.score, (n) => integer(n, 0, 121), 2) && m.score.length === 2)), 4), 3)
    && (t.status === 'registering' ? t.rounds.length === 0 : t.rounds.length > 0 && t.rounds.every((r: unknown[]) => r.length > 0))
    && (t.status !== 'complete' || person(t.champion)))) return false
  if (!list(value.invites, (i) => record(i) && text(i.id) && person(i.from) && tableId(i.tableId), 100)
    || !Array.isArray(value.notices) || !record(value.nav) || !oneOf(value.nav.tab, ['lodge', 'tables', 'tourneys', 'friends', 'you'])
    || !list(value.nav.stack, (s) => record(s) && text(s.id) && oneOf(s.kind, ['table', 'tourney']), 20)) return false
  return true
}

function localStorageOrNull(): SnapshotStorage | null {
  try { return globalThis.localStorage ?? null } catch { return null }
}

/** Storage can be unavailable or full; gameplay must remain usable in either case. */
export function saveWorld(world: World, storage: SnapshotStorage | null = localStorageOrNull()): boolean {
  if (!storage) return false
  try {
    storage.setItem(WORLD_STORAGE_KEY, JSON.stringify({ version: WORLD_STORAGE_VERSION, savedAt: Date.now(), world }))
    return true
  } catch { return false }
}

export function loadWorld(fresh: () => World, storage: SnapshotStorage | null = localStorageOrNull()): World {
  try {
    const raw = storage?.getItem(WORLD_STORAGE_KEY)
    if (raw) {
      const data: unknown = JSON.parse(raw)
      // Earlier v1 saves predate guided hints. Preserve their game and preferences;
      // only an absent setting gets the default, never a malformed existing value.
      if (record(data) && data.version === WORLD_STORAGE_VERSION && record(data.world)
        && record(data.world.settings) && !has(data.world.settings, 'hints')) data.world.settings.hints = true
      if (record(data) && data.version === WORLD_STORAGE_VERSION && integer(data.savedAt) && validWorld(data.world)) {
        const restored = data.world
        if (restored.practiceProgressVersion === undefined) {
          // Every pre-personal-progress build started at 27 games / 15 wins / 3 skunks.
          // Remove that known sample baseline once, preserving accumulated real results.
          const played = Math.max(0, restored.stats.played - 27)
          const won = Math.min(played, Math.max(0, restored.stats.won - 15))
          restored.stats = { played, won, skunks: Math.min(won, Math.max(0, restored.stats.skunks - 3)) }
          restored.history = restored.history.filter(record => !['r1', 'r2', 'r3', 'r4'].includes(record.id))
          restored.practiceProgressVersion = 1
        }
        // Toasts belong to the previous session; navigation may point at a table since removed.
        restored.notices = []
        restored.nav.stack = restored.nav.stack.filter((screen) =>
          has(screen.kind === 'table' ? restored.tables : restored.tournaments, screen.id))
        restored.invites = restored.invites.filter((invite) => restored.tables[invite.tableId].status === 'waiting')
        for (const table of Object.values(restored.tables)) {
          if (table.status !== 'waiting') {
            table.searching = false
            table.invited = []
          } else if (table.seats.opp) table.searching = false
        }
        return restored
      }
    }
  } catch { /* A missing, incompatible, or corrupted snapshot starts a fresh local demo. */ }
  return fresh()
}

/** Trailing debounce avoids serializing every UI update; lifecycle events call flush synchronously. */
export function createWorldPersistence(
  snapshot: () => World,
  storage: SnapshotStorage | null | undefined = undefined,
  delay = 300,
  onStatus: (status: 'saved' | 'pending' | 'error') => void = () => {},
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let status: 'saved' | 'pending' | 'error' = 'saved'
  const setStatus = (next: typeof status) => {
    if (status === next) return
    status = next
    onStatus(status)
  }
  const flush = () => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    const saved = saveWorld(snapshot(), storage)
    setStatus(saved ? 'saved' : 'error')
    return saved
  }
  return {
    schedule() {
      if (timer !== undefined) clearTimeout(timer)
      if (status !== 'error') setStatus('pending')
      timer = setTimeout(flush, delay)
    },
    flush,
  }
}
