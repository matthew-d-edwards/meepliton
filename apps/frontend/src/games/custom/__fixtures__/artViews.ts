// Art-led fixtures (section 19). The picture ids are served by harness-art; all of the art is original.
import type { BoardView, CardView, CustomView, ImageRef, LegalAction, PlayerView, SpaceView, StyleView, ZoneView } from '../../../engine/types'
import towns from '../../../../harness-art/towns.json'

const cell = (id: string, col: number, row: number, cols: number, rows: number, gap = 0, margin = 0): ImageRef => ({ id, cell: { col, row, cols, rows, gap, margin } })
const ICON_NAMES = ['coin', 'wood', 'ore', 'heart', 'star', 'sword', 'leaf', 'water']
const icon = (name: string): ImageRef => cell('icons', ICON_NAMES.indexOf(name), 0, 8, 1, 8, 4)
const ICONS = Object.fromEntries(ICON_NAMES.map(n => [n, icon(n)]))

const SUITS = ['sun', 'moon', 'leaf', 'wave']
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const base = (id: string, label: string, look: Partial<CardView>): CardView =>
  ({ id, label, color: 'plain', image: null, outline: 'rect', aspect: 71, rotation: 0, props: {}, ...look })
const deckCard = (suit: number, rank: number, look: Partial<CardView> = {}): CardView =>
  base(`${SUITS[suit]}${rank}`, `${RANKS[rank]} of ${SUITS[suit]}`, { image: cell('deck', rank, suit, 13, 4), face: 'art', ...look })

const player = (id: string, name: string, seat: number, vars: PlayerView['vars'] = []): PlayerView => ({ id, name, seat, team: null, vars })
const act = (type: string, label: string, params: LegalAction['params'], paramLabels: LegalAction['paramLabels']): LegalAction => ({ type, label, params, paramLabels })

const STYLE: StyleView = { theme: {}, backgroundImage: null, cardBackImage: { id: 'back' }, boards: {}, icons: ICONS }

const view = (name: string, over: Partial<CustomView>): CustomView => ({
  engine: 1, mode: 'turns', submittedPlayerIds: [], mySubmission: null, name, phase: 'play', phaseLabel: 'Play', prompt: null,
  currentPlayerId: 'p1', activePlayerIds: ['p1'], status: null,
  players: [player('p1', 'Alice', 0), player('p2', 'Bob', 1)],
  globals: [], zones: [], boards: [], style: STYLE, legalActions: [], log: [], result: null, ...over,
})

const zone = (id: string, label: string, owner: string | null, layout: ZoneView['layout'], visibility: ZoneView['visibility'], cards: CardView[] | null, count = cards?.length ?? 0): ZoneView =>
  ({ key: owner ? `${id}|${owner}` : id, id, label, owner, layout, visibility, count, cards })

const hand = [deckCard(0, 0), deckCard(1, 6), deckCard(2, 9), deckCard(3, 12), deckCard(0, 4), deckCard(2, 2), deckCard(1, 11), deckCard(3, 7)]
const playable = ['sun0', 'leaf9', 'wave12', 'moon11']

/** A card game: full-art hand (fan), discard pile, face-down opponent hands, icons in values and log lines. */
export const artCards: CustomView = view('Four Realms', {
  prompt: 'Play a card, or spend :coin: to draw. :star: counts double.',
  status: 'Trumps: :sun:',
  phaseLabel: 'Your move',
  globals: [{ id: 'pot', label: 'Pot', value: 14, icon: icon('coin') }, { id: 'round', label: 'Round', value: 3 }],
  players: [
    player('p1', 'Alice', 0, [{ id: 'coins', label: 'Coins', value: 6, icon: icon('coin') }, { id: 'wood', label: 'Wood', value: 2, icon: icon('wood') }, { id: 'hearts', label: 'Lives', value: 3, icon: icon('heart') }]),
    player('p2', 'Bob', 1, [{ id: 'coins', label: 'Coins', value: 4, icon: icon('coin') }, { id: 'hearts', label: 'Lives', value: 2, icon: icon('heart') }]),
    player('p3', 'Cara', 2, [{ id: 'coins', label: 'Coins', value: 9, icon: icon('coin') }]),
  ],
  zones: [
    zone('deck', 'Draw pile', null, 'pile', 'hidden', null, 30),
    zone('discard', 'Discard pile', null, 'pile', 'top', [deckCard(2, 5)], 12),
    zone('table', 'On the table', null, 'row', 'public', [deckCard(1, 3, { size: 's' }), deckCard(0, 10, { face: 'framed' }), deckCard(3, 1, { size: 'l' }), deckCard(2, 12, { face: 'plain', image: null, label: 'Plain K of leaf', color: 'green' })]),
    zone('hand', 'Hand', 'p1', 'fan', 'owner', hand),
    zone('hand', 'Hand', 'p2', 'fan', 'owner', null, 7),
    zone('hand', 'Hand', 'p3', 'fan', 'owner', null, 5),
  ],
  legalActions: playable.map(id => act('play', 'Play', { card: id }, { card: hand.find(c => c.id === id)?.label ?? id })),
  log: ['Bob played 9 of wave and took 2 :coin:.', 'Cara spent :wood: to draw.', 'Alice lost a :heart: to Bob (:sword:).', 'Bob played A of sun (:star: bonus).', ':unknown: stays as typed.'],
})

/** One of the hand is chosen (selected, with its choices open). */
export const artCardsSelected: CustomView = {
  ...artCards,
  legalActions: ['sun', 'moon', 'leaf', 'wave'].map(s => act('playWild', 'Play as', { card: 'sun0', suit: s }, { card: 'A of sun', suit: s })),
}

/** A tile board: full-art tiles, rotated, some empty spaces that are legal targets. */
const TILE = (col: number, row: number, rot: number, id: string): CardView =>
  base(id, `Tile ${id}`, { image: cell('tiles', col, row, 4, 2), face: 'art', aspect: 100, rotation: rot })
function tileBoard(): BoardView {
  const rows = 4, cols = 5
  const spaces: SpaceView[] = []
  let n = 0
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const placed = (r * 3 + c * 2) % 5 !== 0 || (r === 1 && c === 2)
    const t = n++
    spaces.push({
      key: `map@${r},${c}`, id: `${r},${c}`, label: `row ${r + 1}, column ${c + 1}`, x: ((c + 0.5) / cols) * 100, y: ((r + 0.5) / rows) * 100, w: 100 / cols, h: 100 / rows, outline: 'rect',
      cards: placed ? [TILE(t % 4, Math.floor((t * 3) / 4) % 2, t % 4, `t${t}`)] : [],
    })
  }
  return { key: 'map', id: 'map', owner: null, label: 'The lands', aspect: cols / rows, spaces, links: [] }
}
const tb = tileBoard()
export const artTiles: CustomView = view('Roadways', {
  prompt: 'Place your tile on a free space.',
  boards: [tb],
  zones: [zone('hand', 'Next tile', 'p1', 'row', 'owner', [TILE(3, 0, 0, 'next')])],
  legalActions: tb.spaces.filter(s => (s.cards ?? []).length === 0).map(s => act('place', 'Place tile', { to: s.key }, { to: s.label })),
  style: { ...STYLE, boards: { map: { image: null, showGrid: true } } },
})

/** A painted board: spaces are invisible until hovered, focused or chosen. */
function islandBoard(aspect: number): BoardView {
  const spaces: SpaceView[] = towns.towns.map((t, i) => ({
    key: `island@${t.id}`, id: t.id, label: t.label, x: t.x, y: t.y, w: 9, h: 13, outline: 'round', cards: i === 0 ? [base('r1', 'Red token', { color: 'red', outline: 'round', aspect: 100 })] : i === 4 ? [base('b1', 'Blue token', { color: 'blue', outline: 'round', aspect: 100 })] : [],
  }))
  return { key: 'island', id: 'island', owner: null, label: 'The island', aspect, spaces, links: [] }
}
const islandStyle = (fit: 'contain' | 'cover', showSpaces: 'hover' | 'never' | 'always' = 'hover'): StyleView => ({
  ...STYLE, boards: { island: { image: { id: 'board' }, showGrid: false, fit, showSpaces, showLinks: false, showLabels: false } },
})
const island = islandBoard(1.6)
export const artPicture: CustomView = view('Isle of Roads', {
  prompt: 'Move your token to a town.',
  boards: [island],
  legalActions: ['mill', 'ford', 'grove'].map(id => act('move', 'Move', { to: `island@${id}` }, { to: towns.towns.find(t => t.id === id)?.label ?? id })),
  style: islandStyle('contain'),
})
export const artPictureCover: CustomView = { ...artPicture, boards: [islandBoard(1)], style: islandStyle('cover') }
export const artPictureAlways: CustomView = { ...artPicture, style: islandStyle('contain', 'always') }

/** A player mat behind a row of cards, over a busy table picture. */
export const artMat: CustomView = view('Mat game', {
  prompt: 'Choose a card for your slot.',
  status: 'The table picture is busy on purpose.',
  globals: [{ id: 'score', label: 'Score', value: 12, icon: icon('star') }],
  zones: [
    zone('mat', 'Your mat', 'p1', 'row', 'owner', [deckCard(0, 1), deckCard(1, 5), deckCard(2, 8), deckCard(3, 10)]),
    zone('empty', 'Nothing here', null, 'row', 'public', [], 0),
  ],
  legalActions: [act('pick', 'Pick', { card: 'moon5' }, { card: '6 of moon' })],
  style: { ...STYLE, backgroundImage: { id: 'table' }, zones: { mat: { image: { id: 'mat' }, fit: 'cover' } } },
})
