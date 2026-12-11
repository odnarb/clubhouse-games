import { cardValue, type Card } from '../game/cards'
import { scoreOf, type GameState, type Player } from '../game/engine'
import type { Tournament, World } from './world'
import { nextTournamentRound } from '../../shared/tournament-bracket'
import { isTournamentRules } from '../../shared/table-rules'
import { isTurnClockSettings } from '../../shared/turn-clock'
import { isActiveTable } from '../../shared/active-table'
import { availableFinish, creditArchivedHands, recordedGameXp, type CareerProgress } from '../../shared/career'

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
const dealtCards = (value: unknown) => cards(value) && value.length === 6 && unique(value.map(c => c.id))
const discardCards = (value: unknown) => cards(value) && (value.length === 0 || value.length === 2) && unique(value.map(c => c.id))
const handCards = (value: unknown) => value === undefined || (record(value)
  && (value.starter === null || card(value.starter))
  && (value.dealt === undefined || dealtCards(value.dealt))
  && (value.discarded === undefined || discardCards(value.discarded))
  && list(value.plays, play => record(play) && player(play.by) && (play.card === null || card(play.card)) && integer(play.count, 0, 31), 16)
  && list(value.shown, show => record(show) && player(show.owner) && bool(show.isCrib) && cards(show.cards) && show.cards.length === 4, 3))
const scorecard = (value: unknown, inGame = false) => value === undefined || list(value, row => record(row)
  && integer(row.number, 1) && player(row.dealer) && points(row.you) && points(row.opp) && handCards(row.cards)
  && (row.pockets === undefined || (inGame && pair(row.pockets, p => record(p) && dealtCards(p.dealt) && discardCards(p.discarded)))), 300)
const practiceHands = (value: unknown) => value === undefined || list(value, row => record(row)
  && integer(row.number, 1) && bool(row.ownCrib) && cards(row.kept) && row.kept.length === 4
  && cards(row.discarded) && row.discarded.length === 2 && (row.starter === null || card(row.starter))
  && list(row.turns, turn => record(turn) && integer(turn.count, 0, 31) && (turn.card === null || card(turn.card)), 12), 300)
const card = (value: unknown): value is Card => record(value) && integer(value.rank, 1, 13)
  && oneOf(value.suit, ['S', 'H', 'D', 'C']) && value.id === `${value.rank}${value.suit}`
const cards = (value: unknown): value is Card[] => list(value, card, 52)
const unique = (values: string[]) => new Set(values).size === values.length
const validBestHand = (value: unknown) => record(value) && integer(value.points, 0, 29)
  && card(value.starter) && cards(value.cards) && value.cards.length === 4
  && unique([...value.cards, value.starter].map(c => c.id))
function validMatchHands(value: unknown, hand: number) {
  return record(value) && Object.entries(value).every(([seat, tally]) =>
    player(seat) && record(tally) && validBestHand(tally.bestHand)
    && integer(tally.goodHands, 0, hand) && integer(tally.greatHands, 0, hand)
    && tally.goodHands + tally.greatHands <= hand)
}
const has = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key)
const validRules = (value: unknown) => value === undefined || isTournamentRules(value)

function validPendingCount(game: Record<string, any>) {
  const count = game.pendingCount
  if (count == null) return true
  if (!isTournamentRules(game.rules) || game.rules.manualCounting === false || !record(count) || !player(count.owner) || !integer(count.total, 0, 29)) return false
  if (count.stage === 'declare') {
    if (count.declared !== null) return false
  } else if (count.stage !== 'muggins' || !game.rules.muggins || !integer(count.declared, 0, 29)) return false
  if (count.source === 'hand' || count.source === 'crib') {
    const step = game.show?.steps?.[game.show.index]
    return game.phase === 'show' && step?.owner === count.owner
      && step.isCrib === (count.source === 'crib') && step.score.total === count.total
  }
  return game.phase === 'pegging' && game.rules.manualPegging
    && (count.source === 'heels'
      ? game.starter?.rank === 11 && game.dealer === count.owner && count.total === 2
      : (count.source === 'play' || (count.source === 'go' && count.total === 1)) && game.peg.lastBy === count.owner)
}

function validCountReceipt(receipt: unknown) {
  if (receipt == null) return true
  return record(receipt) && player(receipt.owner) && oneOf(receipt.source, ['hand', 'crib', 'play', 'go', 'heels'])
    && integer(receipt.declared, 0, 29) && integer(receipt.credited, 0, receipt.declared)
    && (receipt.claim === null || integer(receipt.claim, 0, 29)) && integer(receipt.claimCredit, 0, receipt.claim ?? 0)
}

/** Reject partial or impossible games before they can reach the reducer or board UI. */
export function validGame(value: unknown): value is GameState {
  if (!record(value) || !oneOf(value.phase, ['discard', 'cut', 'pegging', 'show', 'game-over'])
    || !pair(value.names, text) || !oneOf(value.target, [61, 121]) || !integer(value.hand, 1)
    || !player(value.dealer) || !cards(value.deck) || !pair(value.hands, cards) || !cards(value.crib)
    || !pair(value.discarded, bool) || !(value.starter === null || card(value.starter))
    || !pair(value.pegs, (p) => record(p) && integer(p.a, -1, value.target) && integer(p.b, -1, value.target))
    || !nullablePlayer(value.winner) || !integer(value.nextEventId) || !scorecard(value.scorecard, true) || !validRules(value.rules)
    || (value.autoGo !== undefined && !bool(value.autoGo))
    || !list(value.events, (e) => record(e) && integer(e.id) && player(e.player) && text(e.label)
      && (e.play === undefined || e.kind === 'card' && record(e.play) && card(e.play.card) && integer(e.play.count, 1, 31))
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
      && validCountReceipt(s.receipt) && (s.receipt == null || s.receipt.owner === s.owner && s.receipt.source === (s.isCrib ? 'crib' : 'hand'))
      && record(s.score) && integer(s.score.total, 0, 29) && list(s.score.items, (i) =>
        record(i) && integer(i.points, 1, 12) && cards(i.cards)
        && oneOf(i.kind, ['fifteen', 'thirty-one', 'pair', 'pair-royal', 'double-pair-royal', 'run', 'flush', 'nobs']), 30)
      && s.score.items.reduce((sum: number, i: { points: number }) => sum + i.points, 0) === s.score.total, 3)
      || value.show.steps.length !== 3
      || (value.show.readySeat !== undefined && (!player(value.show.readySeat) || value.phase !== 'show' || value.show.index !== 2 || value.pendingCount))) return false
  }
  if (!validPendingCount(value) || !validCountReceipt(value.lastCount)) return false
  if (value.phase === 'game-over') return player(value.winner)
  if (value.winner !== null) return false
  if (value.phase === 'discard') return value.starter === null && !(value.discarded.you && value.discarded.opp)
  if (!value.discarded.you || !value.discarded.opp) return false
  if (value.phase === 'cut') return value.starter === null
  if (!value.starter) return false
  return value.phase !== 'show' || (peg.done && value.show !== null)
}

function validTournamentDraw(t: Tournament) {
  if (t.status === 'registering') return t.rounds.length === 0 && t.champion === null
  if (!t.rounds.length) return false
  const seeds = t.rounds[0].flatMap(match => [match.a, match.b])
  if (seeds.length !== t.size || !unique(seeds) || !seeds.every(id => t.entrants.includes(id))) return false
  for (let i = 0; i < t.rounds.length; i++) {
    const next = nextTournamentRound(t.size, t.elimination, seeds, t.rounds.slice(0, i))
    const round = t.rounds[i]
    if (next.status !== 'play' || round.length !== next.pairs.length ||
      !next.pairs.every(([a, b], j) => a === round[j].a && b === round[j].b)) return false
  }
  const next = nextTournamentRound(t.size, t.elimination, seeds, t.rounds)
  return t.status === 'complete' ? next.status === 'complete' && t.champion === next.champion
    : next.status === 'waiting' && t.champion === null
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
    && oneOf(t.visibility, ['public', 'friends', 'private']) && bool(t.spectators) && integer(t.watchers) && validRules(t.rules)
    && (t.turnClock === undefined || isTurnClockSettings(t.turnClock))
    && (t.autoGo === undefined || bool(t.autoGo))
    && (t.quickMatch === undefined || bool(t.quickMatch))
    && (t.directInviteeId === undefined || person(t.directInviteeId))
    && (t.status !== 'superseded' || (t.quickMatch === true && t.host === 'me' && t.tournamentId === null))
    && (t.endReason == null || (t.status === 'finished' && oneOf(t.endReason, ['completed', 'forfeit'])))
    && (t.turnDeadlines === undefined || (record(t.turnDeadlines) &&
      Object.entries(t.turnDeadlines).every(([seat, deadline]) => player(seat) && integer(deadline))))
    && (t.clockProposal == null || (t.quickMatch === true && t.status === 'playing' && record(t.clockProposal)
      && text(t.clockProposal.id) && player(t.clockProposal.by) && isTurnClockSettings(t.clockProposal.settings)))
    && integer(t.gameNo) && practiceHands(t.practiceHands) && (t.tournamentId === null || tourneyId(t.tournamentId))
    && typeof t.pace === 'number' && t.pace > 0 && t.pace <= 10 && people(t.invited) && bool(t.searching)
    && list(t.chat, (line) => record(line) && integer(line.id) && person(line.from) && text(line.text) && integer(line.at), 100)
    && (t.game === null ? t.status === 'waiting' || t.status === 'superseded' : validGame(t.game) && t.game.target === t.target
      && t.rules?.muggins === t.game.rules?.muggins && t.rules?.manualPegging === t.game.rules?.manualPegging
      && t.rules?.manualCounting === t.game.rules?.manualCounting
      && person(t.seats.you) && person(t.seats.opp) && t.seats.you !== t.seats.opp
      && (t.game.phase === 'game-over' ? t.status === 'finished' : t.status === 'playing' || t.status === 'superseded')))) return false
  if (!Object.entries(value.tournaments).every(([id, t]) => record(t) && t.id === id && text(t.name)
    && oneOf(t.format, ['sit-and-go', 'knockout']) && oneOf(t.size, [4, 8]) && target(t.target)
    && (t.elimination === undefined || oneOf(t.elimination, ['single', 'double']))
    && bool(t.spectators) && validRules(t.rules) && bool(t.hostedByMe) && people(t.entrants) && t.entrants.length <= t.size && people(t.invited)
    && (t.autoGo === undefined || bool(t.autoGo))
    && (t.filling === undefined || bool(t.filling)) && oneOf(t.status, ['registering', 'running', 'complete'])
    && (t.champion === null || person(t.champion)) && text(t.blurb)
    && list(t.rounds, (round) => list(round, (m) => record(m) && text(m.id) && person(m.a) && person(m.b)
      && tableId(m.tableId) && (m.winner === null || m.winner === m.a || m.winner === m.b)
      && (m.score === null || (list(m.score, (n) => integer(n, 0, 121), 2) && m.score.length === 2)), 4), 7)
    && validTournamentDraw(t as Tournament))) return false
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
        if (!integer(restored.practiceXp))
          restored.practiceXp = restored.history.reduce((xp, game) => xp + recordedGameXp(game), 0)
        if (restored.practiceBestHand === undefined) {
          const progress = [...restored.history].reverse().reduce<CareerProgress>(creditArchivedHands,
            { careerXp: restored.practiceXp, bestHand: null })
          restored.practiceXp = progress.careerXp
          restored.practiceBestHand = progress.bestHand
        } else if (restored.practiceBestHand !== null && !validBestHand(restored.practiceBestHand)) restored.practiceBestHand = null
        if (restored.settings.boardFinish !== undefined)
          restored.settings.boardFinish = availableFinish(restored.settings.boardFinish, restored.practiceXp)
        // Toasts belong to the previous session.
        restored.notices = []
        for (const tournament of Object.values(restored.tournaments)) tournament.autoGo = true
        for (const table of Object.values(restored.tables)) {
          if (table.game?.matchHands !== undefined && !validMatchHands(table.game.matchHands, table.game.hand))
            delete table.game.matchHands
          table.autoGo = true
          if (table.game) table.game.autoGo = true
          // Earlier saves ended below the target only when a player forfeited.
          if (table.status === 'finished' && table.endReason == null && table.game?.winner) {
            table.endReason = scoreOf(table.game, table.game.winner) < table.target ? 'forfeit' : 'completed'
          }
          // Older practice saves identified a quick match by its generated table defaults.
          if (table.quickMatch === undefined && table.host === 'me' && table.name === 'Quick match'
            && table.visibility === 'public' && table.target === 121 && !table.tournamentId && !table.rules) table.quickMatch = true
          if (table.status !== 'waiting') {
            table.searching = false
            if (table.host !== 'me' || table.status !== 'playing' || !table.spectators) table.invited = []
          } else if (table.seats.opp) table.searching = false
        }
        // Earlier releases started a new personal quick table on every tap. Keep its saved
        // cards intact when retiring a duplicate; only an explicit forfeit earns a loss.
        const quicks = Object.values(restored.tables).filter(t => t.quickMatch && t.host === 'me' && !t.tournamentId && isActiveTable(t))
        const current = restored.nav.stack[restored.nav.stack.length - 1]
        const retained = quicks.find(t => current?.kind === 'table' && t.id === current.id) ?? quicks[quicks.length - 1]
        for (const table of quicks) {
          if (table === retained) continue
          table.status = 'superseded'
          table.searching = false
          table.invited = []
          table.clockProposal = null
          table.turnDeadlines = {}
        }
        // Older saves recorded pending guests on each table, without invitation timestamps.
        // A restored guest can answer only the newest-created active table that invited them.
        const invited = new Set<string>()
        for (const table of Object.values(restored.tables).reverse()) {
          if (table.host !== 'me' || !isActiveTable(table)) continue
          table.invited = table.invited.filter(id => !invited.has(id) && !Object.values(table.seats).includes(id))
          for (const id of table.invited) invited.add(id)
        }
        restored.nav.stack = restored.nav.stack.filter(screen => screen.kind === 'table'
          ? has(restored.tables, screen.id) && restored.tables[screen.id].status !== 'superseded'
          : has(restored.tournaments, screen.id))
        restored.invites = restored.invites.filter(invite => restored.tables[invite.tableId].status === 'waiting')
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
