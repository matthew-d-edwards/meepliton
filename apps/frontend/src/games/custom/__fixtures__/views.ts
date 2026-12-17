// Hand-written CustomView projections for exercising the renderer without a backend.
import type { BoardView, CardView, CustomView, LegalAction, PlayerView, SpaceView, StyleView, ZoneView } from '../../../engine/types'

export const FIXTURE_ME = 'p1'

export const NO_STYLE: StyleView = { theme: {}, backgroundImage: null, cardBackImage: null, boards: {} }

const card = (id: string, label: string, color: string, shape: CardView['shape'] = 'card'): CardView =>
  ({ id, label, color, shape, props: {}, image: null })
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
  boards: [],
  style: NO_STYLE,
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
  boards: [],
  style: NO_STYLE,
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

// ── Boards, tiles and dice ───────────────────────────────────────────────────

const spaceKey = (board: string, r: number, c: number) => `${board}@${r},${c}`
const where = (r: number, c: number) => `row ${r + 1}, column ${c + 1}`

/** Builds a board view from a map of "r,c" -> pieces. */
function makeBoard(id: string, label: string, rows: number, cols: number, pieces: Record<string, CardView[]>): BoardView {
  const spaces: SpaceView[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) spaces.push({ key: spaceKey(id, r, c), row: r, col: c, cards: pieces[`${r},${c}`] ?? [] })
  }
  return { id, label, type: 'grid', rows, cols, spaces }
}

const baseView = (name: string, over: Partial<CustomView>): CustomView => ({
  engine: 1, name, phase: 'play', phaseLabel: 'Play', prompt: null,
  currentPlayerId: 'p1', activePlayerIds: ['p1'], status: null,
  players: [player('p1', 'Alice', 0, null), player('p2', 'Bob', 1, null)],
  globals: [], zones: [], boards: [], style: NO_STYLE, legalActions: [], log: [], result: null,
  ...over,
})

const red = (id: string, label = 'Red') => card(id, label, 'red', 'disc')
const blue = (id: string, label = 'Blue') => card(id, label, 'blue', 'disc')

/** Four in a Row mid-game: seven landing spaces to choose from. */
const fourPieces: Record<string, CardView[]> = {}
const fourRows = [
  // [row, col, owner]
  [5, 3, 'r'], [5, 2, 'b'], [5, 4, 'r'], [4, 3, 'b'], [5, 1, 'b'], [4, 2, 'r'], [3, 3, 'r'], [5, 5, 'b'],
] as const
fourRows.forEach(([r, c, o], i) => { fourPieces[`${r},${c}`] = [o === 'r' ? red(`d${i}`, 'Red disc') : blue(`d${i}`, 'Blue disc')] })
const heights = [0, 1, 1, 3, 1, 1, 0] // pieces per column (bottom up)
export const fourInARow: CustomView = baseView('Four in a Row', {
  prompt: 'Choose a column by selecting where your disc lands.',
  status: 'You are red.',
  boards: [makeBoard('grid', 'Board', 6, 7, fourPieces)],
  legalActions: heights.map((h, c) => {
    const r = 5 - h
    return act('drop', 'Drop disc', { to: spaceKey('grid', r, c) }, { to: where(r, c) })
  }),
  log: ['Bob dropped a disc in column 6.', 'Alice dropped a disc in column 4.'],
})

/** Checkers: choose one of three movable pieces, then a destination (one piece has two). */
const man = (id: string, mine: boolean) => card(id, mine ? 'Red man' : 'Blue man', mine ? 'red' : 'blue', 'disc')
const checkerPieces: Record<string, CardView[]> = {}
let pid = 0
for (let r = 0; r < 8; r++) {
  for (let c = 0; c < 8; c++) {
    if ((r + c) % 2 !== 1) continue
    if (r < 3) checkerPieces[`${r},${c}`] = [man(`ck${pid++}`, false)]
    else if (r > 4) checkerPieces[`${r},${c}`] = [man(`ck${pid++}`, true)]
  }
}
checkerPieces['4,3'] = [man('ckx', true)]
checkerPieces['3,6'] = [card('kingB', 'Blue king', 'blue', 'disc')]
delete checkerPieces['2,3']
const pieceAt = (r: number, c: number) => checkerPieces[`${r},${c}`][0].id
export const checkers: CustomView = baseView('Checkers', {
  prompt: 'Select a piece, then where it moves.',
  boards: [makeBoard('grid', 'Board', 8, 8, checkerPieces)],
  legalActions: [
    act('move', 'Move', { piece: 'ckx', to: spaceKey('grid', 3, 2) }, { piece: 'Red man', to: where(3, 2) }),
    act('move', 'Move', { piece: 'ckx', to: spaceKey('grid', 3, 4) }, { piece: 'Red man', to: where(3, 4) }),
    act('move', 'Move', { piece: pieceAt(5, 0), to: spaceKey('grid', 4, 1) }, { piece: 'Red man', to: where(4, 1) }),
    act('move', 'Move', { piece: pieceAt(5, 6), to: spaceKey('grid', 4, 5) }, { piece: 'Red man', to: where(4, 5) }),
  ],
  log: ['Bob moved from row 3, column 4 to row 4, column 3.'],
})

/** Reversi: every legal placement is a space target. */
const rv: Record<string, CardView[]> = {
  '3,3': [card('v0', 'White', 'plain', 'disc')], '3,4': [card('v1', 'Black', 'dark', 'disc')],
  '4,3': [card('v2', 'Black', 'dark', 'disc')], '4,4': [card('v3', 'White', 'plain', 'disc')],
  '3,5': [card('v4', 'Black', 'dark', 'disc')], '2,4': [card('v5', 'White', 'plain', 'disc')],
}
export const reversi: CustomView = baseView('Reversi', {
  prompt: 'Place a disc to flank your opponent.',
  status: 'Black 4, White 3',
  boards: [makeBoard('grid', 'Board', 8, 8, rv)],
  legalActions: [[1, 4], [2, 3], [2, 5], [3, 6]].map(([r, c]) => act('place', 'Place disc', { to: spaceKey('grid', r, c) }, { to: where(r, c) })),
  log: ['Bob placed a disc at row 3, column 6.'],
})

/** Dominoes: a hand of tiles, a played line, a choice of end for tiles that fit both. */
const dom = (id: string, label: string) => card(id, label, 'plain', 'tile')
export const dominoes: CustomView = baseView('Dominoes', {
  prompt: 'Play a tile that matches an open end, or draw.',
  status: 'Open ends: 3 and 5',
  players: [player('p1', 'Alice', 0, null), player('p2', 'Bob', 1, null, [{ id: 'tiles', label: 'Tiles', value: 5 }])],
  zones: [
    { key: 'boneyard', id: 'boneyard', label: 'Boneyard', owner: null, layout: 'pile', visibility: 'hidden', count: 9, cards: null },
    { key: 'line', id: 'line', label: 'Line of play', owner: null, layout: 'row', visibility: 'public', count: 5, cards: [
      dom('t1', '3|6'), dom('t2', '6|6'), dom('t3', '6|1'), dom('t4', '1|4'), dom('t5', '4|5'),
    ] },
    { key: 'hand|p1', id: 'hand', label: 'Hand', owner: 'p1', layout: 'row', visibility: 'owner', count: 5, cards: [
      dom('t6', '3|5'), dom('t7', '5|0'), dom('t8', '2|2'), dom('t9', '3|1'), dom('t10', '0|0'),
    ] },
    { key: 'hand|p2', id: 'hand', label: 'Hand', owner: 'p2', layout: 'row', visibility: 'owner', count: 5, cards: null },
  ],
  legalActions: [
    act('play', 'Play tile', { tile: 't6', end: 'left' }, { tile: '3|5', end: 'left end' }),
    act('play', 'Play tile', { tile: 't6', end: 'right' }, { tile: '3|5', end: 'right end' }),
    act('play', 'Play tile', { tile: 't7', end: 'right' }, { tile: '5|0', end: 'right end' }),
    act('play', 'Play tile', { tile: 't9', end: 'left' }, { tile: '3|1', end: 'left end' }),
    act('draw', 'Draw from boneyard'),
  ],
  log: ['Bob played 4|5.'],
})

/** Pig: no zones, no boards. Just values and two buttons. */
export const pig: CustomView = baseView('Pig', {
  prompt: 'Roll again to build your turn total, or hold to bank it.',
  status: 'First to 100 wins.',
  players: [
    player('p1', 'Alice', 0, null, [{ id: 'score', label: 'Score', value: 42 }]),
    player('p2', 'Bob', 1, null, [{ id: 'score', label: 'Score', value: 57 }]),
  ],
  globals: [{ id: 'last', label: 'Last roll', value: 4 }, { id: 'turn', label: 'Turn total', value: 13 }],
  legalActions: [act('roll', 'Roll'), act('hold', 'Hold')],
  log: ['Alice rolled a 6.', 'Alice rolled a 3.', 'Alice rolled a 4.'],
})

// ── Themed and illustrated variants ──────────────────────────────────────────

/** Asset ids used by the themed fixtures. One of them ("broken") is expected to fail to load. */
export const ART = { felt: 'felt', back: 'back', board: 'board', red: 'red-disc', yellow: 'yellow-disc', broken: 'broken', king: 'king' } as const

const withArt = (c: CardView, image: string | null): CardView => ({ ...c, image })

/** Crazy Eights on a green-felt serif table with a custom card back and cream faces. */
export const crazyEightsFelt: CustomView = {
  ...crazyEights,
  style: {
    theme: {
      background: '#0b3d2e', surface: '#124c3a', text: '#f5f0e1', accent: '#e0b040',
      cardFace: '#fdfaf0', cardText: '#1a1a1a', cardBack: '#7a1f2b', font: 'serif',
    },
    backgroundImage: null, cardBackImage: null, boards: {},
  },
}

/** Same table with a felt texture image behind it and a card-back image. */
export const crazyEightsFeltArt: CustomView = {
  ...crazyEightsFelt,
  style: { ...crazyEightsFelt.style, backgroundImage: ART.felt, cardBackImage: ART.back },
}

const fourArt = (id: string, red: boolean, broken = false): CardView =>
  withArt(red ? card(id, 'Red disc', 'red', 'disc') : card(id, 'Yellow disc', 'blue', 'disc'), broken ? ART.broken : red ? ART.red : ART.yellow)
const fourArtPieces: Record<string, CardView[]> = {}
fourRows.forEach(([r, c, o], i) => { fourArtPieces[`${r},${c}`] = [fourArt(`a${i}`, o === 'r', i === 7)] })
const lightWood = { background: '#e8d3a8', surface: '#d9bd8a', text: '#2b1d0e', accent: '#8a3b12', font: 'sans' as const }

/** Four in a Row on a light wooden board image; one piece image fails and falls back to text. */
export const fourInARowWood: CustomView = {
  ...fourInARow,
  boards: [makeBoard('grid', 'Board', 6, 7, fourArtPieces)],
  style: { theme: lightWood, backgroundImage: null, cardBackImage: null, boards: { grid: { image: ART.board, showGrid: true } } },
}

/** Reversi with a board image and no grid lines. */
export const reversiBare: CustomView = {
  ...reversi,
  boards: [makeBoard('grid', 'Board', 8, 8, Object.fromEntries(Object.entries(rv).map(([k, v]) => [k, v.map(c => withArt(c, c.color === 'dark' ? ART.red : ART.yellow))])))],
  style: { theme: { ...lightWood, font: 'mono' }, backgroundImage: null, cardBackImage: null, boards: { grid: { image: ART.board, showGrid: false } } },
}

/** A board image that cannot load: the plain grid must come back. */
export const reversiBrokenBoard: CustomView = {
  ...reversi,
  style: { theme: {}, backgroundImage: null, cardBackImage: null, boards: { grid: { image: ART.broken, showGrid: false } } },
}
