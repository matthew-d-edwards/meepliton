// Hand-written CustomView projections for exercising the renderer without a backend.
import type { BoardView, CardView, CustomView, LegalAction, LinkView, PartView, PlayerView, SpaceView, ZoneView } from '../../../engine/types'

type StyleView = CustomView['style']

export const FIXTURE_ME = 'p1'

export const NO_STYLE: StyleView = { theme: {}, backgroundImage: null, cardBackImage: null, boards: {} }

/** A piece look is data: outline, aspect (x100), rotation, colour, image, label. Defaults to a playing card. */
const card = (id: string, label: string, color: string, look: Partial<CardView> = {}): CardView =>
  ({ id, label, color, image: null, outline: 'rect', aspect: 70, rotation: 0, props: {}, ...look })
const disc = { outline: 'round', aspect: 100 } as const

const TURNS = { mode: 'turns', submittedPlayerIds: [] as string[], mySubmission: null } as const
const SUITS = ['clubs', 'diamonds', 'hearts', 'spades']

const player = (id: string, name: string, seat: number, team: number | null, vars: PlayerView['vars'] = []): PlayerView =>
  ({ id, name, seat, team, vars })

const act = (type: string, label: string, params: LegalAction['params'] = {}, paramLabels: LegalAction['paramLabels'] = {}, input?: LegalAction['input']): LegalAction =>
  (input ? { type, label, params, paramLabels, input } : { type, label, params, paramLabels })

/** Crazy Eights mid-game: I hold two eights (suit choice), a playable 7 of hearts and a dead card. */
export const crazyEights: CustomView = {
  engine: 1,
  ...TURNS,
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
    ...['s8', 'c8'].flatMap(c => SUITS.map(s => act('playEight', 'Play an 8', { card: c, suit: s }, { card: c === 's8' ? '8 of spades' : '8 of clubs', suit: s }, { drag: { piece: 'card', place: 'discard' } }))),
    act('playCard', 'Play', { card: 'h3' }, { card: '3 of hearts' }, { drag: { piece: 'card', place: 'discard' }, gesture: { kind: 'doubleClick', piece: 'card' } }),
    act('playCard', 'Play', { card: 'hk' }, { card: 'K of hearts' }, { drag: { piece: 'card', place: 'discard' }, gesture: { kind: 'doubleClick', piece: 'card' } }),
    act('draw', 'Draw', {}, {}, { key: 'd' }),
    act('pass', 'Pass', {}, {}, { key: 'p' }),
  ],
  log: ['Bob played 9 of hearts.', 'Cara drew a card.', 'Bob played 7 of hearts.'],
  result: null,
}

/** Euchre: four players in two teams, a trick in progress. */
export const euchre: CustomView = {
  engine: 1,
  ...TURNS,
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
  result: { winners: ['p1', 'p3'], scores: null },
}

// ── Boards: spaces and links, however they were made ─────────────────────────

const SQRT3 = Math.sqrt(3)
const r1 = (n: number) => Math.round(n * 100) / 100

const baseView = (name: string, over: Partial<CustomView>): CustomView => ({
  engine: 1, ...TURNS, name, phase: 'play', phaseLabel: 'Play', prompt: null,
  currentPlayerId: 'p1', activePlayerIds: ['p1'], status: null,
  players: [player('p1', 'Alice', 0, null), player('p2', 'Bob', 1, null)],
  globals: [], zones: [], boards: [], style: NO_STYLE, legalActions: [], log: [], result: null,
  ...over,
})

const space = (board: string, id: string, label: string, x: number, y: number, w: number, h: number, cards: CardView[] = [], outline: SpaceView['outline'] = 'rect'): SpaceView =>
  ({ key: `${board}@${id}`, id, label, x: r1(x), y: r1(y), w: r1(w), h: r1(h), outline, cards })

/** What a generated grid writes: "r,c" spaces, row 0 at the top, no drawn links. */
function gridBoard(id: string, label: string, rows: number, cols: number, pieces: Record<string, CardView[]>): BoardView {
  const spaces: SpaceView[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      spaces.push(space(id, `${r},${c}`, `row ${r + 1}, column ${c + 1}`, ((c + 0.5) / cols) * 100, ((r + 0.5) / rows) * 100, 100 / cols, 100 / rows, pieces[`${r},${c}`] ?? []))
    }
  }
  return { key: id, id, owner: null, label, aspect: cols / rows, spaces, links: [] }
}

/** What a generated hex map writes: pointy-top, odd rows shifted right, hex outlines. */
function hexBoard(id: string, label: string, rows: number, cols: number, pieces: Record<string, CardView[]>): BoardView {
  const width = cols * SQRT3 + SQRT3 / 2
  const height = (rows - 1) * 1.5 + 2
  const spaces: SpaceView[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = c * SQRT3 + SQRT3 / 2 + (r % 2 === 1 ? SQRT3 / 2 : 0)
      spaces.push(space(id, `${r},${c}`, `row ${r + 1}, column ${c + 1}`, (cx / width) * 100, ((r * 1.5 + 1) / height) * 100, (SQRT3 / width) * 100, (2 / height) * 100, pieces[`${r},${c}`] ?? [], 'hex'))
    }
  }
  return { key: id, id, owner: null, label, aspect: r1(width / height), spaces, links: [] }
}

const where = (r: number, c: number) => `row ${r + 1}, column ${c + 1}`
const at = (board: string, r: number, c: number) => `${board}@${r},${c}`

const red = (id: string, label = 'Red') => card(id, label, 'red', disc)
const blue = (id: string, label = 'Blue') => card(id, label, 'blue', disc)

/** A generated grid, drop game: landing spaces are targets. */
const fourPieces: Record<string, CardView[]> = {}
const fourRows = [
  [5, 3, 'r'], [5, 2, 'b'], [5, 4, 'r'], [4, 3, 'b'], [5, 1, 'b'], [4, 2, 'r'], [3, 3, 'r'], [5, 5, 'b'],
] as const
fourRows.forEach(([r, c, o], i) => { fourPieces[`${r},${c}`] = [o === 'r' ? red(`d${i}`, 'Red disc') : blue(`d${i}`, 'Blue disc')] })
const heights = [0, 1, 1, 3, 1, 1, 0]
export const fourInARow: CustomView = baseView('Four in a Row', {
  prompt: 'Choose a column by selecting where your disc lands.',
  status: 'You are red.',
  boards: [gridBoard('grid', 'Board', 6, 7, fourPieces)],
  legalActions: heights.map((h, c) => {
    const r = 5 - h
    return act('drop', 'Drop disc', { to: at('grid', r, c) }, { to: where(r, c) })
  }),
  log: ['Bob dropped a disc in column 6.', 'Alice dropped a disc in column 4.'],
})

/** Generated grid, piece then destination (one piece has two destinations). */
const man = (id: string, mine: boolean) => card(id, mine ? 'Red man' : 'Blue man', mine ? 'red' : 'blue', disc)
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
checkerPieces['3,6'] = [card('kingB', 'Blue king', 'blue', disc)]
delete checkerPieces['2,3']
const pieceAt = (r: number, c: number) => checkerPieces[`${r},${c}`][0].id
export const checkers: CustomView = baseView('Checkers', {
  prompt: 'Select a piece, then where it moves.',
  boards: [gridBoard('grid', 'Board', 8, 8, checkerPieces)],
  legalActions: [
    act('move', 'Move', { piece: 'ckx', to: at('grid', 3, 2) }, { piece: 'Red man', to: where(3, 2) }),
    act('move', 'Move', { piece: 'ckx', to: at('grid', 3, 4) }, { piece: 'Red man', to: where(3, 4) }),
    act('move', 'Move', { piece: pieceAt(5, 0), to: at('grid', 4, 1) }, { piece: 'Red man', to: where(4, 1) }),
    act('move', 'Move', { piece: pieceAt(5, 6), to: at('grid', 4, 5) }, { piece: 'Red man', to: where(4, 5) }),
  ],
  log: ['Bob moved from row 3, column 4 to row 4, column 3.'],
})

/** Generated grid, plain placement targets. */
const rv: Record<string, CardView[]> = {
  '3,3': [card('v0', 'White', 'plain', disc)], '3,4': [card('v1', 'Black', 'dark', disc)],
  '4,3': [card('v2', 'Black', 'dark', disc)], '4,4': [card('v3', 'White', 'plain', disc)],
  '3,5': [card('v4', 'Black', 'dark', disc)], '2,4': [card('v5', 'White', 'plain', disc)],
}
export const reversi: CustomView = baseView('Reversi', {
  prompt: 'Place a disc to flank your opponent.',
  status: 'Black 4, White 3',
  boards: [gridBoard('grid', 'Board', 8, 8, rv)],
  legalActions: [[1, 4], [2, 3], [2, 5], [3, 6]].map(([r, c]) => act('place', 'Place disc', { to: at('grid', r, c) }, { to: where(r, c) })),
  log: ['Bob placed a disc at row 3, column 6.'],
})

/** Generated hex map: pieces of both sides, some empty hexes to expand into. */
const hexPieces: Record<string, CardView[]> = {
  '1,1': [red('hx1', 'Red camp')], '1,2': [red('hx2', 'Red camp')], '2,1': [red('hx3', 'Red camp')],
  '3,4': [blue('hx4', 'Blue camp')], '2,4': [blue('hx5', 'Blue camp')], '3,3': [blue('hx6', 'Blue camp')],
  '0,3': [card('hx7', 'Reef', 'gray', { outline: 'round', aspect: 100 })],
}
export const hexMap: CustomView = baseView('Hex territory', {
  prompt: 'Claim a hex next to your camps.',
  boards: [hexBoard('hex', 'Territory', 5, 6, hexPieces)],
  legalActions: [[0, 1], [0, 2], [1, 3], [2, 2], [3, 1], [3, 2]].map(([r, c]) => act('claim', 'Claim hex', { to: at('hex', r, c) }, { to: where(r, c) })),
  log: ['Bob claimed row 4, column 4.'],
})

/** A looped track: spaces around a ring, two pieces sharing one space (stack badge). */
function loopTrack(count: number, pieces: Record<number, CardView[]>): BoardView {
  const spaces: SpaceView[] = []
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2
    spaces.push(space('track', String(i), `step ${i + 1}`, 50 + 41 * Math.cos(a), 50 + 38 * Math.sin(a), 12, 12 * 1.4, pieces[i] ?? [], 'round'))
  }
  return { key: 'track', id: 'track', owner: null, label: 'Track', aspect: 1.4, spaces, links: [] }
}
export const track: CustomView = baseView('Race track', {
  prompt: 'Move a runner ahead.',
  boards: [loopTrack(12, {
    0: [red('tr1', 'R1'), blue('tr2', 'B1')], 3: [red('tr3', 'R2')], 7: [blue('tr4', 'B2')],
  })],
  legalActions: [
    act('advance', 'Advance', { piece: 'tr3', to: 'track@4' }, { piece: 'R2', to: 'step 5' }),
    act('advance', 'Advance', { piece: 'tr3', to: 'track@5' }, { piece: 'R2', to: 'step 6' }),
    act('advance', 'Advance', { piece: 'tr1', to: 'track@1' }, { piece: 'R1', to: 'step 2' }),
    act('advance', 'Advance', { piece: 'tr1', to: 'track@2' }, { piece: 'R1', to: 'step 3' }),
  ],
  log: ['Bob rolled a 4.'],
})

/** A hand-placed map with drawn links that are places: claimed, open, and one double route. */
const train = (id: string, color: string) => card(id, '', color, { aspect: 300 })
function routeMap(claimed: Record<string, CardView[]>): BoardView {
  const city = (id: string, label: string, x: number, y: number) => space('map', id, label, x, y, 8, 8 * 1.5, [], 'round')
  const spaces = [
    city('amber', 'Amberton', 12, 22), city('birch', 'Birchwood', 42, 14), city('cedar', 'Cedar Falls', 78, 24),
    city('dune', 'Dunmore', 22, 70), city('elm', 'Elmsford', 58, 62), city('fir', 'Firth', 88, 80),
  ]
  const route = (id: string, from: string, to: string, color: string, label: string): LinkView =>
    ({ key: `map@~${id}`, id, from, to, kind: 'rail', label, color, drawn: true, cards: claimed[id] ?? [] })
  const links: LinkView[] = [
    route('amber-birch-r', 'amber', 'birch', 'red', '3'),
    route('amber-birch-b', 'amber', 'birch', 'blue', '3'),
    route('birch-cedar', 'birch', 'cedar', 'green', '4'),
    route('amber-dune', 'amber', 'dune', 'gold', '5'),
    route('birch-elm', 'birch', 'elm', 'gray', '2'),
    route('dune-elm', 'dune', 'elm', '#c06020', '4'),
    route('cedar-fir', 'cedar', 'fir', 'red', '6'),
    route('elm-fir', 'elm', 'fir', 'blue', '3'),
  ]
  return { key: 'map', id: 'map', owner: null, label: 'Map', aspect: 1.5, spaces, links }
}
export const routeMapView: CustomView = baseView('Rail map', {
  prompt: 'Claim a route.',
  boards: [routeMap({ 'birch-cedar': [train('w1', 'green'), train('w2', 'green')], 'dune-elm': [train('w3', 'dark')] })],
  legalActions: [
    act('claim', 'Claim route', { route: 'map@~amber-birch-r' }, { route: 'Amberton \u2013 Birchwood' }),
    act('claim', 'Claim route', { route: 'map@~amber-birch-b' }, { route: 'Amberton \u2013 Birchwood' }),
    act('claim', 'Claim route', { route: 'map@~birch-elm' }, { route: 'Birchwood \u2013 Elmsford' }),
    act('claim', 'Claim route', { route: 'map@~amber-dune' }, { route: 'Amberton \u2013 Dunmore' }),
  ],
  log: ['Bob claimed Birchwood \u2013 Cedar Falls.'],
})

/** A tile hand (aspect 200) and tiles on a generated grid, one turned a quarter. */
const dom = (id: string, label: string, rotation = 0) => card(id, label, 'plain', { aspect: 200, rotation })
export const tileHand: CustomView = baseView('Tile table', {
  prompt: 'Place a tile on an empty space.',
  status: 'Tiles left: 9',
  players: [player('p1', 'Alice', 0, null), player('p2', 'Bob', 1, null, [{ id: 'tiles', label: 'Tiles', value: 5 }])],
  boards: [gridBoard('table', 'Table', 3, 4, {
    '1,1': [dom('t1', '3|6')], '1,2': [dom('t2', '6|6')], '0,2': [dom('t3', '6|1', 1)], '2,2': [dom('t4', '1|4', 3)],
  })],
  zones: [
    { key: 'hand|p1', id: 'hand', label: 'Hand', owner: 'p1', layout: 'row', visibility: 'owner', count: 5, cards: [
      dom('t6', '3|5'), dom('t7', '5|0'), dom('t8', '2|2'), dom('t9', '3|1'), dom('t10', '0|0'),
    ] },
    { key: 'hand|p2', id: 'hand', label: 'Hand', owner: 'p2', layout: 'row', visibility: 'owner', count: 5, cards: null },
  ],
  legalActions: [
    ...['t6', 't9'].flatMap(t => [[1, 0], [1, 3]].map(([r, c]) => act('place', 'Place tile', { tile: t, to: at('table', r, c) }, { tile: t === 't6' ? '3|5' : '3|1', to: where(r, c) }))),
    act('draw', 'Draw a tile'),
  ],
  log: ['Bob placed 1|4.'],
})

/** Simultaneous round: I have locked in a choice, Bob too, Cara is still choosing. */
const pickAct = (c: string, label: string) => act('choose', 'Choose', { card: c }, { card: label })
export const simultaneousView: CustomView = baseView('Sealed bids', {
  phase: 'bid', phaseLabel: 'Round 2: choose a card', prompt: 'Pick one card to play this round. All choices are revealed together.',
  mode: 'simultaneous', currentPlayerId: null, activePlayerIds: ['p1', 'p2', 'p3'], submittedPlayerIds: ['p1', 'p2'],
  mySubmission: pickAct('c7', '7 of clubs'),
  players: [player('p1', 'Alice', 0, null), player('p2', 'Bob', 1, null), player('p3', 'Cara', 2, null)],
  zones: [{ key: 'hand|p1', id: 'hand', label: 'Hand', owner: 'p1', layout: 'fan', visibility: 'owner', count: 3, cards: [
    card('c7', '7 of clubs', 'dark'), card('h9', '9 of hearts', 'red'), card('sk', 'K of spades', 'dark'),
  ] }],
  legalActions: [pickAct('c7', '7 of clubs'), pickAct('h9', '9 of hearts'), pickAct('sk', 'K of spades')],
  log: ['Round 1: Cara won the round with 9 of spades.'],
})

/** Turns mode where several players may act (all of them). */
export const anyoneCanAct: CustomView = { ...euchreBidding, activePlayerIds: ['p1', 'p2', 'p3', 'p4'], currentPlayerId: null }

/** Finished game with scores (tie for second). */
export const finishedScores: CustomView = {
  ...simultaneousView,
  mode: 'turns', submittedPlayerIds: [], mySubmission: null, activePlayerIds: [], legalActions: [], phaseLabel: 'Finished',
  result: { winners: ['p2'], scores: { p1: 21, p2: 34, p3: 21 } },
}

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

const withArt = (c: CardView, image: string | null): CardView => ({ ...c, image: image ? { id: image } : null })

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
  style: { ...crazyEightsFelt.style, backgroundImage: { id: ART.felt }, cardBackImage: { id: ART.back } },
}

const fourArt = (id: string, isRed: boolean, broken = false): CardView =>
  withArt(isRed ? card(id, 'Red disc', 'red', disc) : card(id, 'Yellow disc', 'blue', disc), broken ? ART.broken : isRed ? ART.red : ART.yellow)
const fourArtPieces: Record<string, CardView[]> = {}
fourRows.forEach(([r, c, o], i) => { fourArtPieces[`${r},${c}`] = [fourArt(`a${i}`, o === 'r', i === 7)] })
const lightWood = { background: '#e8d3a8', surface: '#d9bd8a', text: '#2b1d0e', accent: '#8a3b12', font: 'sans' as const }

/** Four in a Row on a light wooden board image; one piece image fails and falls back to text. */
export const fourInARowWood: CustomView = {
  ...fourInARow,
  boards: [gridBoard('grid', 'Board', 6, 7, fourArtPieces)],
  style: { theme: lightWood, backgroundImage: null, cardBackImage: null, boards: { grid: { image: { id: ART.board }, showGrid: true } } },
}

/** Reversi with a board image and no grid lines. */
export const reversiBare: CustomView = {
  ...reversi,
  boards: [gridBoard('grid', 'Board', 8, 8, Object.fromEntries(Object.entries(rv).map(([k, v]) => [k, v.map(c => withArt(c, c.color === 'dark' ? ART.red : ART.yellow))])))],
  style: { theme: { ...lightWood, font: 'mono' }, backgroundImage: null, cardBackImage: null, boards: { grid: { image: { id: ART.board }, showGrid: false } } },
}

/** A board image that cannot load: the plain board must come back. */
export const reversiBrokenBoard: CustomView = {
  ...reversi,
  style: { theme: {}, backgroundImage: null, cardBackImage: null, boards: { grid: { image: { id: ART.broken }, showGrid: false } } },
}

// ── Parts, pieces on pieces, stacks, richer choices, clocks ─────────────────
// Original content only. Names and shapes are invented for these tests.

const zoneOf = (key: string, label: string, owner: string | null, layout: ZoneView['layout'], cards: CardView[] | null, visibility: ZoneView['visibility'] = 'public'): ZoneView =>
  ({ key, id: key.split('|')[0], label, owner, layout, visibility, count: cards?.length ?? 0, cards })
const part = (value: string, label = value, image: string | null = null): PartView => ({ value, label, image: image ? { id: image } : null })
const withParts = (c: CardView, parts: CardView['parts']): CardView => ({ ...c, parts })

/** Two 8-part cards that share exactly one part ("sun"). Anyone can call the match: a race. */
const SYMBOLS_A = ['sun', 'key', 'leaf', 'wave', 'star', 'cup', 'bolt', 'moon']
const SYMBOLS_B = ['sun', 'drum', 'kite', 'fern', 'owl', 'pearl', 'lamp', 'bell']
const symbolCard = (id: string, label: string, symbols: string[], round = true): CardView =>
  withParts(card(id, label, 'plain', round ? disc : {}), symbols.map(s => part(s, s)))
export const symbolRace: CustomView = baseView('Symbol race', {
  prompt: 'Find the one symbol both cards share, then call it.',
  activePlayerIds: ['p1', 'p2', 'p3'], currentPlayerId: null,
  players: [player('p1', 'Alice', 0, null), player('p2', 'Bob', 1, null), player('p3', 'Cara', 2, null)],
  zones: [
    zoneOf('centre|', 'Centre card', null, 'row', [symbolCard('cardB', 'Centre card', SYMBOLS_B)]),
    zoneOf('hand|p1', 'Your card', 'p1', 'row', [symbolCard('cardA', 'Your card', SYMBOLS_A)], 'owner'),
  ],
  legalActions: [...new Set([...SYMBOLS_A, ...SYMBOLS_B])].map(s => act('callMatch', 'Call match', { symbol: s }, { symbol: s })),
  log: ['Bob called "key" - not a match.'],
})

/** Twelve parts on a rectangular card, and two on another (the range the layout has to hold). */
export const manyParts: CustomView = baseView('Part counts', {
  prompt: 'Faces with 2 to 12 parts.',
  zones: [zoneOf('table|', 'Table', null, 'row', [
    withParts(card('c2', 'Pair', 'plain'), [part('a', 'Ant'), part('b', 'Bee')]),
    withParts(card('c5', 'Five', 'gold'), ['One', 'Two', 'Three', 'Four', 'Five'].map(x => part(x.toLowerCase(), x))),
    withParts(card('c12', 'Twelve', 'plain'), 'ABCDEFGHIJKL'.split('').map(x => part(x, `Sym ${x}`))),
    withParts(card('r9', 'Round nine', 'blue', disc), 'abcdefghi'.split('').map(x => part(x, x.toUpperCase()))),
  ])],
})

/** Image parts that cannot load fall back to their label; so does a face image. */
export const brokenImages: CustomView = baseView('Missing art', {
  zones: [zoneOf('table|', 'Table', null, 'row', [
    withArt(card('k1', 'Lantern', 'plain'), 'missing-art-1'),
    withParts(card('k2', 'Mixed', 'plain', disc), ['rose', 'fern', 'owl', 'bell'].map(x => part(x, x, `missing-${x}`))),
  ])],
})

/** Colours that must keep 4.5:1 text on them, palette and hex. */
export const paletteFaces: CustomView = baseView('Colours', {
  zones: [zoneOf('table|', 'Faces', null, 'row', [
    ...['red', 'blue', 'green', 'gold', 'dark', 'plain', 'gray'].map(c => card(`pal-${c}`, c.toUpperCase(), c)),
    ...['#777777', '#808080', '#ff7a00', '#2a6fdb', '#3c9a4a', '#a0a0ff', '#592d8c', '#ffd24a'].map(h => card(`hex-${h}`, h, h)),
  ])],
})

/** An organisation as pieces on pieces: a boss with three reports, each with their own, one with a third level. */
const person = (id: string, label: string, on: CardView[] = []): CardView => ({ ...card(id, label, 'plain', { aspect: 120 }), on: on.length > 0 ? on : undefined })
const OFFICE = person('boss', 'Morgan (boss)', [
  person('ana', 'Ana', [person('ana1', 'Ari'), person('ana2', 'Ash', [person('ana2a', 'Ayo')])]),
  person('ben', 'Ben', [person('ben1', 'Bo'), person('ben2', 'Bea')]),
  person('cy', 'Cy', [person('cy1', 'Cleo'), person('cy2', 'Cam')]),
])
export const orgTree: CustomView = baseView('Reporting lines', {
  prompt: 'Move someone to report to someone else.',
  zones: [zoneOf('office|', 'Office', null, 'row', [OFFICE, person('temp', 'Temp (unassigned)')])],
  legalActions: [['ana1', 'Ari'], ['ben1', 'Bo'], ['cy1', 'Cleo'], ['temp', 'Temp']].flatMap(([p, n]) =>
    [['ana', 'Ana'], ['ben', 'Ben'], ['cy', 'Cy'], ['temp', 'Temp']].filter(([t]) => t !== p).map(([t, tn]) =>
      act('reassign', 'Reassign', { person: p, to: `on@${t}` }, { person: n, to: tn }))),
})

/** A chain nine pieces long (depth 8): deeper levels collapse behind a count. */
const chain = (n: number, i = 1): CardView => ({ ...card(`n${i}`, `Level ${i}`, i % 2 ? 'gold' : 'blue', { aspect: 120 }), on: i < n ? [chain(n, i + 1)] : undefined })
export const deepChain: CustomView = baseView('Deep chain', {
  zones: [zoneOf('chain|', 'Chain', null, 'row', [chain(9)])],
  legalActions: [act('pick', 'Choose', { piece: 'n9' }, { piece: 'Level 9' }), act('pick', 'Choose', { piece: 'n5' }, { piece: 'Level 5' })],
})

const token = (id: string, color: string) => card(id, '', color, { outline: 'round', aspect: 100 })
const tile = (id: string, label: string, on: CardView[] = []): CardView => ({ ...card(id, label, 'plain', { aspect: 100 }), on: on.length > 0 ? on : undefined })
/** A tile carrying three tokens, another carrying one, a tall stack, on a 3x3 grid. */
export const tileTokens: CustomView = baseView('Tiles and tokens', {
  prompt: 'Put a token on a tile, or take one off.',
  boards: [gridBoard('b', 'Table', 3, 3, {
    '1,1': [tile('t1', 'Stone tile', [token('k1', 'red'), token('k2', 'blue'), token('k3', 'gold')])],
    '0,2': [tile('t2', 'Reed tile', [token('k4', 'green')])],
    '2,0': [card('s1', 'S1', 'dark', disc), card('s2', 'S2', 'red', disc), card('s3', 'S3', 'blue', disc), card('s4', 'S4', 'green', disc), card('s5', 'S5', 'gold', disc), card('s6', 'S6', 'dark', disc), card('s7', 'S7', 'red', disc)],
  })],
  zones: [zoneOf('hand|p1', 'Tokens', 'p1', 'row', [token('k9', 'blue'), token('k10', 'red')], 'owner')],
  legalActions: [
    act('addToken', 'Place token', { token: 'k9', to: 'on@t1' }, { token: 'blue token', to: 'on Stone tile' }),
    act('addToken', 'Place token', { token: 'k9', to: 'on@t2' }, { token: 'blue token', to: 'on Reed tile' }),
    ...['k1', 'k2', 'k3', 's3', 's7', 's1'].map(p => act('takePiece', 'Take', { piece: p }, { piece: p })),
  ],
})

/** A dense 15 x 15 grid: spaces never shrink below 44px, so the board scrolls sideways. */
export const denseBoard: CustomView = baseView('Dense grid', {
  prompt: 'Pick a space.',
  boards: [gridBoard('g', 'Grid', 15, 15, { '7,7': [red('d1', 'Red disc')], '3,4': [blue('d2', 'Blue disc')] })],
  legalActions: [act('mark', 'Mark', { to: 'g@7,8' }, { to: 'row 8, column 9' }), act('mark', 'Mark', { to: 'g@0,0' }, { to: 'row 1, column 1' })],
})

const handCard = (id: string, label: string, color: string) => card(id, label, color)
const choices = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))
/** One action each needing pickMany, order, a number and text. */
export const richInputs: CustomView = baseView('Rich choices', {
  prompt: 'Each button asks for something different.',
  zones: [zoneOf('hand|p1', 'Hand', 'p1', 'fan', [
    handCard('h1', 'Two of spades', 'dark'), handCard('h2', 'Five of hearts', 'red'), handCard('h3', 'Nine of clubs', 'dark'),
    handCard('h4', 'Jack of hearts', 'red'), handCard('h5', 'Ace of diamonds', 'red'),
  ], 'owner')],
  legalActions: [
    { type: 'discard', label: 'Discard cards', params: {}, paramLabels: {}, inputs: [{ name: 'cards', label: 'Cards to discard', kind: 'pickMany', min: 2, max: 3, candidates: choices({ h1: 'Two of spades', h2: 'Five of hearts', h3: 'Nine of clubs', h4: 'Jack of hearts', h5: 'Ace of diamonds' }) }] },
    { type: 'pickColors', label: 'Pick colours', params: {}, paramLabels: {}, inputs: [{ name: 'colors', label: 'Colours', kind: 'pickMany', min: 1, max: 2, candidates: choices({ amber: 'Amber', teal: 'Teal', plum: 'Plum', slate: 'Slate' }) }] },
    { type: 'lineUp', label: 'Line up cards', params: {}, paramLabels: {}, inputs: [{ name: 'order', label: 'Order, first to last', kind: 'order', min: 2, max: 4, candidates: choices({ h1: 'Two of spades', h2: 'Five of hearts', h3: 'Nine of clubs', h4: 'Jack of hearts' }) }] },
    { type: 'rank', label: 'Rank the routes', params: {}, paramLabels: {}, inputs: [{ name: 'routes', label: 'Routes, best first', kind: 'order', min: 1, max: 3, candidates: choices({ north: 'North pass', coast: 'Coast road', river: 'River path' }) }] },
    { type: 'bid', label: 'Place a bid', params: {}, paramLabels: {}, inputs: [{ name: 'amount', label: 'Bid', kind: 'number', min: 1, max: 20 }] },
    { type: 'nameIt', label: 'Name the camp', params: {}, paramLabels: {}, inputs: [{ name: 'name', label: 'Camp name', kind: 'text', maxLength: 12 }] },
  ],
})

/** A view with both a phase clock and a named timer. Times are relative to when the fixture is made. */
export function withClocks(base: CustomView, phaseSeconds: number | null, timerSeconds: number | null): CustomView {
  const at = (s: number) => new Date(Date.now() + s * 1000).toISOString()
  return {
    ...base,
    phaseDueAt: phaseSeconds === null ? null : at(phaseSeconds),
    timers: timerSeconds === null ? [] : [{ name: 'bomb', label: 'Fuse', dueAt: at(timerSeconds) }],
  }
}
export const clockView = (phase = 90, timer = 25): CustomView => withClocks(symbolRace, phase, timer)

/** A two-tone 8x8 board: light and dark squares given as colours of the spaces, a numbered corner, a picture-less look. */
const twoTonePieces: Record<string, CardView[]> = {
  '0,1': [card('t0', 'Dark piece', 'dark', disc)], '1,0': [card('t1', 'Dark piece', 'dark', disc)],
  '6,1': [card('t2', 'Light piece', 'plain', disc)], '7,0': [card('t3', 'Light piece', 'gray', disc)],
  '4,3': [card('t4', 'Gold piece', 'gold', disc)],
}
export const twoTone: CustomView = baseView('Two-tone board', {
  prompt: 'Move a piece.',
  boards: [(() => {
    const b = gridBoard('grid', 'Board', 8, 8, twoTonePieces)
    b.spaces = b.spaces.map(s => {
      const [r, c] = s.id.split(',').map(Number)
      return { ...s, color: (r + c) % 2 === 0 ? '#f0d9b5' : '#b58863', label: r === 7 && c === 0 ? 'a1' : s.label }
    })
    return b
  })()],
})
