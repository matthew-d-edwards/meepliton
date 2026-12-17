// Hand-written CustomView projections for exercising the renderer without a backend.
import type { CardView, CustomView, LegalAction, PlayerView, ZoneView } from '../../../engine/types'

export const FIXTURE_ME = 'p1'

const card = (id: string, label: string, color: string): CardView => ({ id, label, color, props: {} })
const SUITS = ['clubs', 'diamonds', 'hearts', 'spades']

const player = (id: string, name: string, seat: number, team: number | null, vars: PlayerView['vars'] = []): PlayerView =>
  ({ id, name, seat, team, vars })

const act = (type: string, label: string, params: LegalAction['params'] = {}, paramLabels: LegalAction['paramLabels'] = {}): LegalAction =>
  ({ type, label, params, paramLabels })

/** Crazy Eights mid-game: I hold two eights (suit choice), a playable 7 of hearts and a dead card. */
export const crazyEights: CustomView = {
  engine: 1,
  name: 'Crazy Eights',
  phase: 'play',
  phaseLabel: 'Play',
  prompt: 'Play a card that matches the suit or rank, or draw.',
  currentPlayerId: 'p1',
  activePlayerIds: ['p1'],
  status: 'Active suit: hearts',
  players: [
    player('p1', 'Alice', 0, null),
    player('p2', 'Bob', 1, null, [{ id: 'cards', label: 'Cards', value: 4 }]),
    player('p3', 'Cara', 2, null, [{ id: 'cards', label: 'Cards', value: 6 }]),
  ],
  globals: [],
  zones: [
    { key: 'deck', id: 'deck', label: 'Deck', owner: null, layout: 'pile', visibility: 'hidden', count: 24, cards: null },
    { key: 'discard', id: 'discard', label: 'Discard', owner: null, layout: 'pile', visibility: 'top', count: 5, cards: [card('h7', '7 of hearts', 'red')] },
    { key: 'hand|p1', id: 'hand', label: 'Hand', owner: 'p1', layout: 'fan', visibility: 'owner', count: 5, cards: [
      card('s8', '8 of spades', 'dark'), card('c8', '8 of clubs', 'dark'), card('h3', '3 of hearts', 'red'),
      card('hk', 'K of hearts', 'red'), card('d2', '2 of diamonds', 'red'),
    ] },
    { key: 'hand|p2', id: 'hand', label: 'Hand', owner: 'p2', layout: 'fan', visibility: 'owner', count: 4, cards: null },
    { key: 'hand|p3', id: 'hand', label: 'Hand', owner: 'p3', layout: 'fan', visibility: 'owner', count: 6, cards: null },
  ] satisfies ZoneView[],
  legalActions: [
    ...['s8', 'c8'].flatMap(c => SUITS.map(s => act('playEight', 'Play an 8', { card: c, suit: s }, { card: c === 's8' ? '8 of spades' : '8 of clubs', suit: s }))),
    act('playCard', 'Play', { card: 'h3' }, { card: '3 of hearts' }),
    act('playCard', 'Play', { card: 'hk' }, { card: 'K of hearts' }),
    act('draw', 'Draw'),
    act('pass', 'Pass'),
  ],
  log: ['Bob played 9 of hearts.', 'Cara drew a card.', 'Bob played 7 of hearts.'],
  result: null,
}

/** Euchre: four players in two teams, a trick in progress. */
export const euchre: CustomView = {
  engine: 1,
  name: 'Euchre',
  phase: 'tricks',
  phaseLabel: 'Playing tricks',
  prompt: 'Follow suit if you can.',
  currentPlayerId: 'p1',
  activePlayerIds: ['p1'],
  status: 'Trump: hearts. Tricks: Team A 1, Team B 0.',
  players: [
    player('p1', 'Alice', 0, 0, [{ id: 'tricks', label: 'Tricks', value: 1 }]),
    player('p2', 'Bob', 1, 1, [{ id: 'tricks', label: 'Tricks', value: 0 }]),
    player('p3', 'Cara', 2, 0, [{ id: 'tricks', label: 'Tricks', value: 0 }]),
    player('p4', 'Dev', 3, 1, [{ id: 'tricks', label: 'Tricks', value: 0 }]),
  ],
  globals: [{ id: 'teamA', label: 'Team A score', value: 3 }, { id: 'teamB', label: 'Team B score', value: 5 }],
  zones: [
    { key: 'upcard', id: 'upcard', label: 'Upcard', owner: null, layout: 'pile', visibility: 'public', count: 1, cards: [card('hj', 'J of hearts', 'red')] },
    { key: 'kitty', id: 'kitty', label: 'Kitty', owner: null, layout: 'pile', visibility: 'hidden', count: 3, cards: null },
    { key: 'hand|p1', id: 'hand', label: 'Hand', owner: 'p1', layout: 'fan', visibility: 'owner', count: 4, cards: [
      card('sa', 'A of spades', 'dark'), card('s9', '9 of spades', 'dark'), card('hq', 'Q of hearts', 'red'), card('dk', 'K of diamonds', 'red'),
    ] },
    { key: 'hand|p2', id: 'hand', label: 'Hand', owner: 'p2', layout: 'fan', visibility: 'owner', count: 4, cards: null },
    { key: 'hand|p3', id: 'hand', label: 'Hand', owner: 'p3', layout: 'fan', visibility: 'owner', count: 4, cards: null },
    { key: 'hand|p4', id: 'hand', label: 'Hand', owner: 'p4', layout: 'fan', visibility: 'owner', count: 4, cards: null },
    { key: 'played|p1', id: 'played', label: 'Played', owner: 'p1', layout: 'row', visibility: 'public', count: 0, cards: [] },
    { key: 'played|p2', id: 'played', label: 'Played', owner: 'p2', layout: 'row', visibility: 'public', count: 1, cards: [card('s10', '10 of spades', 'dark')] },
    { key: 'played|p3', id: 'played', label: 'Played', owner: 'p3', layout: 'row', visibility: 'public', count: 1, cards: [card('sk', 'K of spades', 'dark')] },
    { key: 'played|p4', id: 'played', label: 'Played', owner: 'p4', layout: 'row', visibility: 'public', count: 1, cards: [card('sj', 'J of spades', 'dark')] },
  ] satisfies ZoneView[],
  legalActions: [
    act('playCard', 'Play', { card: 'sa' }, { card: 'A of spades' }),
    act('playCard', 'Play', { card: 's9' }, { card: '9 of spades' }),
  ],
  log: ['Dev led J of spades.', 'Bob played 10 of spades.', 'Cara played K of spades.'],
  result: null,
}

/** Euchre bidding: bare actions plus a parameterised action with no card parameter. */
export const euchreBidding: CustomView = {
  ...euchre,
  phase: 'bid2',
  phaseLabel: 'Name trump',
  prompt: null,
  zones: euchre.zones.map(z => z.id === 'played' ? { ...z, count: 0, cards: [] } : z),
  legalActions: [
    act('pass', 'Pass'),
    ...['clubs', 'diamonds', 'spades'].map(s => act('nameTrump', 'Name trump', { suit: s }, { suit: s })),
  ],
}

export const finished: CustomView = {
  ...euchre,
  activePlayerIds: [],
  currentPlayerId: null,
  legalActions: [],
  result: { winners: ['p1', 'p3'] },
}
