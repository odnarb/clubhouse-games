import { chooseDiscard } from '../game/ai'
import { nextAutoStep, type Seats } from '../game/autoplay'
import { createGame, gameReducer, scoreOf, type GameEvent, type GameState, type Player } from '../game/engine'
import { ME_ID, type Match, type Notice, type Table, type Tournament, type World } from '../online/world'
import type { ScreenPreset } from './preview'

/*
 * Frozen example states for the screens board. Games are played out by bots until they reach
 * a moment worth showing (mid-play, the show, a win), then held still.
 */

export type Frame = { id: string; title: string; note: string; world: World; preset?: ScreenPreset }
export type FrameSet = { flow: Frame[]; social: Frame[]; play: Frame }

const BOTS: Seats = { you: 'bot', opp: 'bot' }
const VS_MARGARET: Record<Player, string> = { you: 'You', opp: 'Margaret' }

function playUntil(game: GameState, done: (g: GameState) => boolean) {
  let state = game
  for (let i = 0; i < 3000 && !done(state) && state.phase !== 'game-over'; i++) {
    const step = nextAutoStep(state, BOTS, true)
    if (!step) break
    state = gameReducer(state, step.action)
  }
  return state
}

function findGame(done: (g: GameState) => boolean, names = VS_MARGARET, tries = 8) {
  let state = playUntil(createGame({ names }), done)
  for (let i = 1; i < tries && !done(state); i++) state = playUntil(createGame({ names }), done)
  return state
}

function makeTable(id: string, name: string, game: GameState | null, extra: Partial<Table> = {}): Table {
  return {
    id,
    name,
    host: ME_ID,
    seats: { you: ME_ID, opp: 'margaret' },
    target: 121,
    visibility: 'friends',
    spectators: true,
    watchers: 4,
    status: !game ? 'waiting' : game.phase === 'game-over' ? 'finished' : 'playing',
    game,
    gameNo: 1,
    tournamentId: null,
    pace: 1,
    invited: [],
    searching: false,
    chat: [],
    ...extra,
  }
}

const toastOf = (game: GameState, event: GameEvent | undefined) =>
  event && { id: event.id, who: event.kind === 'info' ? null : game.names[event.player], text: event.label, points: event.points }

export function buildFrames(base: World): FrameSet {
  const view = (nav: World['nav'], tables: Table[] = [], extra: Partial<World> = {}): World => ({
    ...base,
    tables: { ...base.tables, ...Object.fromEntries(tables.map((t) => [t.id, t])) },
    notices: [],
    nav,
    ...extra,
  })
  const atTable = (id: string): World['nav'] => ({ tab: 'tables', stack: [{ kind: 'table', id }] })

  // Laying away: a fresh deal where Margaret has already sent two cards to the crib.
  let deal = createGame({ names: VS_MARGARET })
  deal = gameReducer(deal, {
    type: 'discard',
    player: 'opp',
    cardIds: chooseDiscard(deal.hands.opp, deal.dealer === 'opp').map((c) => c.id),
  })
  const layAway = makeTable('g-lay', 'Margaret’s Parlor', deal)

  // The play: your turn, a few cards on the felt.
  const midPlay = findGame(
    (g) =>
      g.phase === 'pegging' &&
      !g.peg.done &&
      g.peg.turn === 'you' &&
      g.peg.sequence.length >= 2 &&
      g.peg.remaining.you.length >= 2 &&
      scoreOf(g, 'you') >= 30,
  )
  const playing = makeTable('g-play', 'Margaret’s Parlor', midPlay, { watchers: 7 })
  const lastScore = [...midPlay.events].reverse().find((e) => e.kind === 'peg' || e.kind === 'go' || e.kind === 'say-go')

  const show = findGame(
    (g) => g.phase === 'show' && g.show?.index === 2 && g.show.steps[0].owner === 'you' && g.show.steps[0].score.total >= 8,
  )
  const counting = makeTable('g-show', 'Margaret’s Parlor', show)

  const won = findGame((g) => g.phase === 'game-over' && g.winner === 'you', VS_MARGARET, 6)
  const finished = makeTable('g-over', 'Margaret’s Parlor', won)

  const waiting = makeTable('g-wait', 'Alex & Walt', null, { seats: { you: ME_ID, opp: null }, invited: ['walt'] })

  const spectated = findGame(
    (g) => g.phase === 'pegging' && !g.peg.done && g.peg.sequence.length >= 3 && scoreOf(g, 'opp') > 50,
    { you: 'Hazel', opp: 'Gus' },
  )
  const watching = makeTable('g-watch', 'Porch Light', spectated, {
    host: 'hazel',
    seats: { you: 'hazel', opp: 'gus' },
    visibility: 'public',
    watchers: 15,
  })

  // Tournament: your quarterfinal is live, two matches are done, one is still being played.
  const quarter = findGame((g) => g.phase === 'pegging' && !g.peg.done && scoreOf(g, 'you') > 40, { you: 'You', opp: 'Hazel' })
  const quarterTable = makeTable('g-qf', 'Fireside Friday · Quarterfinal', quarter, {
    seats: { you: ME_ID, opp: 'hazel' },
    tournamentId: 'g-cup',
    visibility: 'public',
    watchers: 11,
  })
  const other = findGame((g) => g.phase === 'pegging' && scoreOf(g, 'opp') > 60, { you: 'Gus', opp: 'Nora' })
  const otherTable = makeTable('g-qf4', 'Fireside Friday · Quarterfinal', other, {
    host: 'gus',
    seats: { you: 'gus', opp: 'nora' },
    tournamentId: 'g-cup',
    visibility: 'public',
  })
  const result = (id: string, a: string, b: string, scoreA: number, scoreB: number): Match => ({
    id,
    a,
    b,
    tableId: 'none',
    winner: scoreA > scoreB ? a : b,
    score: [scoreA, scoreB],
  })
  const cup: Tournament = {
    id: 'g-cup',
    name: 'Fireside Friday',
    format: 'knockout',
    size: 8,
    target: 121,
    spectators: true,
    hostedByMe: false,
    entrants: [ME_ID, 'hazel', 'walt', 'clem', 'priya', 'dot', 'gus', 'nora'],
    invited: [],
    status: 'running',
    champion: null,
    blurb: 'Eight seats by the fire. Knockout bracket, full games to 121.',
    rounds: [
      [
        { id: 'm1', a: ME_ID, b: 'hazel', tableId: 'g-qf', winner: null, score: null },
        result('m2', 'walt', 'clem', 121, 98),
        result('m3', 'priya', 'dot', 87, 121),
        { id: 'm4', a: 'gus', b: 'nora', tableId: 'g-qf4', winner: null, score: null },
      ],
    ],
  }

  const invite: Notice = {
    id: 1,
    title: 'Margaret invited you to play',
    body: 'Margaret’s Parlor · game to 121',
    person: 'margaret',
    action: { label: 'Join', kind: 'accept-invite', target: 'none' },
  }

  const play: Frame = {
    id: 'play',
    title: 'The play',
    note: 'Lay cards toward 31. Fifteens, pairs and runs peg the moment they land.',
    world: view(atTable('g-play'), [playing]),
    preset: {
      toast: toastOf(midPlay, lastScore),
      bubble: { id: 1, seat: 'opp', text: 'Your play, dear.' },
    },
  }

  return {
    play,
    flow: [
      {
        id: 'lodge',
        title: 'The Lodge',
        note: 'Home: quick match, friends by the fire, live tables and tonight’s tournament.',
        world: view({ tab: 'lodge', stack: [] }, [playing], { notices: [invite] }),
      },
      {
        id: 'tables',
        title: 'Tables',
        note: 'Open seats to take, live games to watch, and your own tables.',
        world: view({ tab: 'tables', stack: [] }),
      },
      {
        id: 'waiting',
        title: 'Waiting room',
        note: 'Your table is open. Invite a friend, or let the lodge find a player.',
        world: view(atTable('g-wait'), [waiting]),
      },
      {
        id: 'lay-away',
        title: 'Laying away',
        note: 'Choose two cards for the crib. Whose crib it is sits right on the felt.',
        world: view(atTable('g-lay'), [layAway]),
        preset: {
          selected: chooseDiscard(deal.hands.you, deal.dealer === 'you').map((c) => c.id),
          toast: toastOf(deal, deal.events.find((e) => e.kind === 'info')),
        },
      },
      play,
      {
        id: 'show',
        title: 'The show',
        note: 'Hands count themselves, line by line, the way you’d say it aloud.',
        world: view(atTable('g-show'), [counting]),
      },
      {
        id: 'game-over',
        title: 'Game over',
        note: 'Skunks are called out. Rematch, or head back to the lodge.',
        world: view(atTable('g-over'), [finished]),
      },
    ],
    social: [
      {
        id: 'watching',
        title: 'Watching from the rail',
        note: 'Spectators follow the board and the play, never the players’ hands.',
        world: view(atTable('g-watch'), [watching]),
      },
      {
        id: 'bracket',
        title: 'Tournament bracket',
        note: 'Knockout rounds update live. Play your match, or watch the others.',
        world: view({ tab: 'tourneys', stack: [{ kind: 'tourney', id: 'g-cup' }] }, [quarterTable, otherTable], {
          tournaments: { ...base.tournaments, 'g-cup': cup },
        }),
      },
      {
        id: 'friends',
        title: 'Friends',
        note: 'Requests, presence and one-tap invites. Watch friends who allow it.',
        world: view({ tab: 'friends', stack: [] }),
      },
      {
        id: 'profile',
        title: 'Profile',
        note: 'Your record, the felt theme and table preferences.',
        world: view({ tab: 'you', stack: [] }),
      },
      {
        id: 'scoring-guide',
        title: 'Scoring guide',
        note: 'A pocket reference for every way to peg, one tap from any table.',
        world: view(atTable('g-play'), [playing]),
        preset: { sheet: 'guide' },
      },
      {
        id: 'table-menu',
        title: 'Table settings',
        note: 'Change the felt mid-game, turn spectators on or off, invite friends to watch.',
        world: view(atTable('g-play'), [playing]),
        preset: { sheet: 'menu' },
      },
    ],
  }
}
