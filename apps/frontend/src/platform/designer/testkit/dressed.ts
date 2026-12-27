// The looks of the pinned games, given with the commands the editor's look controls call: a theme, each kind's shape and face,
// and the game's pictures by name. The pictures themselves are drawn by tools/art/studio/make.cjs and uploaded by push.cjs,
// which also writes the real id of each over the placeholder here.
import type { BoardStyleDef, PieceSize, ThemeDef } from '../../../engine/types'
import { addAsset, FIXED, OWNER, ROW, setBoardLook, setDescription, setLook, setPictures, setPlaceLook, setSpaceShown, setTheme, type ShapeName, type Shown } from '../studio/model/looks'
import { placeSpace, updateProperty, type Def } from '../studio/model/objects'

const PLACEHOLDER = '00000000-0000-0000-0000-000000000000'
interface Dress {
  says: string
  theme: ThemeDef
  pictures: string[]
  back?: string
  kinds?: Record<string, { shape?: ShapeName; size?: PieceSize; shows?: Shown[]; back?: string }>
  boards?: Record<string, BoardStyleDef>
  /** The picture the whole table lies on. */
  table?: string
  /** A number of the game or a player, drawn as a die, a track or tokens, or with a picture beside it. */
  values?: Record<string, { as?: 'die' | 'track' | 'tokens'; icon?: string }>
  /** A place in a tray, or without its name. */
  places?: Record<string, { frame?: boolean; title?: boolean; image?: string }>
  /** A drawn board's spaces: what each is called and where it stands, and what is not written on them or is a picture. */
  spaces?: Record<string, { named?: [string, number, number][]; shown?: Record<string, 'picture' | 'none'> }>
}
const TRAYS = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, { frame: true }]))
const COINS = { as: 'tokens', icon: 'coin' } as const
const TRACK = { as: 'track' } as const
const theme = (background: string, surface: string, text: string, accent: string, cardFace: string, cardBack: string, font: ThemeDef['font'], pattern: ThemeDef['pattern'], backPattern: ThemeDef['backPattern'] = 'diamonds'): ThemeDef =>
  ({ background, surface, text, accent, cardFace, cardBack, font, pattern, backPattern })
const names = (...list: string[]) => list.map(n => n.toLowerCase())
const numbered = (stem: string, n: number) => Array.from({ length: n }, (_, i) => `${stem}-${i + 1}`)
const badge = (at: Shown['at'], of: string, name?: string): Shown[] => [{ at, as: 'badge', of }, ...(name ? [{ at, as: 'text', of: FIXED, text: name } as Shown] : [])]
const OWN: Shown = { at: 'face', as: 'color', of: OWNER }

export const DRESS: Record<string, Dress> = {
  'coin-or-power': {
    says: 'Spend coins on what the market shows, or use its power.',
    theme: theme('#4a221b', '#63302a', '#fbeee0', '#ffc15e', '#fff4e3', '#1e3d59', 'poster', 'wood'),
    pictures: names('back', 'Acorn', 'Bell', 'Candle', 'Drum', 'Ember', 'Flask', 'Gear', 'Harp', 'Ink', 'Jar', 'Kite', 'Lamp'), back: 'back',
    kinds: { item: { size: 'xl', shows: [{ at: 'top', as: 'text', of: 'name' }, { at: 'center', as: 'image', of: 'name' }, { at: 'center', as: 'text', of: 'power' }, ...badge('bottom-left', 'cost', 'Cost'), ...badge('bottom-right', 'coins', 'Coins')] } },
    values: { points: TRACK },
  },
  relay: {
    says: 'Pass on a token that follows the last colour to keep your streak.',
    theme: theme('#16425b', '#0f3247', '#eaf4f8', '#ffb454', '#f7fbfd', '#d9513c', 'rounded', 'linen', 'dots'),
    pictures: ['back', 'red', 'blue', 'green'], back: 'back',
    kinds: { token: { shape: 'token', size: 'l', shows: [{ at: 'face', as: 'color', of: 'colour' }, { at: 'center', as: 'image', of: 'colour' }, ...badge('bottom-right', 'value')] } },
    values: { score: TRACK },
  },
  'gem-dash': {
    says: 'Race across the cave floor and pocket the gems.',
    theme: theme('#2a2140', '#3a2f57', '#f1ecfb', '#7fe0cf', '#f8f5ff', '#3a2f57', 'poster', 'slate', 'stripes'),
    pictures: ['gem', 'field'],
    kinds: { pawn: { shape: 'pawn', size: 'l' }, gem: { shape: 'token', shows: [{ at: 'face', as: 'image', of: FIXED, picture: 'gem' }, ...badge('bottom-right', 'value')] } },
    boards: { field: { image: 'field', showGrid: false } },
    values: { score: { as: 'tokens', icon: 'gem' } },
  },
  tally: {
    says: 'Draw towards the best total you dare, and watch the reds.',
    theme: theme('#2b3340', '#39424f', '#eef1f5', '#7fd1c7', '#f3f5f7', '#c2553f', 'slab', 'slate', 'stripes'),
    pictures: ['back', ...numbered('card', 16)], back: 'back',
    kinds: { card2: { size: 'l', shows: [{ at: 'face', as: 'image', of: ROW }] } },
    values: { score: TRACK },
  },
  harvest: {
    says: 'Plant the garden, then gather what grew.',
    theme: theme('#3f6b3a', '#345a30', '#fff7df', '#f5d463', '#fff9e8', '#8a5a2b', 'slab', 'felt', 'weave'),
    pictures: names('back', 'garden', 'Wheat', 'Barley', 'Corn', 'Bean', 'Squash', 'Pea', 'Oat', 'Rye', 'Leek', 'Carrot'), back: 'back',
    kinds: { crop: { shape: 'tile', size: 'l', shows: [{ at: 'center', as: 'image', of: 'name' }, { at: 'bottom', as: 'text', of: 'name' }, ...badge('top-right', 'worth')] } },
    boards: { garden: { image: 'garden', showGrid: false } },
    values: { score: TRACK },
  },
  hop: {
    says: 'Jump your stones over theirs until one side is gone.',
    theme: theme('#5c3a1e', '#734a28', '#fff1d6', '#ffd166', '#fff7ea', '#7a4a24', 'rounded', 'wood'),
    pictures: ['mat'],
    kinds: { stone: { shape: 'token' } },
    boards: { mat: { image: 'mat', showGrid: false } },
  },
  lead: {
    says: 'Follow the colour that was led; the best card takes the trick.',
    theme: theme('#1f5a41', '#17442f', '#f4efe0', '#f0c75e', '#fbf7ec', '#8c2f39', 'classic', 'felt'),
    pictures: ['back', 'red', 'blue', 'green'], back: 'back',
    kinds: { card2: { size: 'l', shows: [...badge('top-left', 'rank'), { at: 'center', as: 'image', of: 'colour' }, { at: 'bottom', as: 'text', of: 'colour' }, ...badge('bottom-right', 'rank')] } },
    values: { score: TRACK },
  },
  keeper: {
    says: 'Carry off what you can while the keeper guards one.',
    theme: theme('#1f2a33', '#2c3a45', '#eef1f5', '#7fd1c7', '#f3f5f7', '#39424f', 'poster', 'slate'),
    pictures: ['table', 'hoard'], table: 'table',
    kinds: { token: { shape: 'die', size: 'l', shows: [{ at: 'center', as: 'symbols', of: 'weight' }] } },
    places: { pool: { image: 'hoard' }, shelf: { frame: true } },
  },
  offer: {
    says: 'Bid for curios at the stand; the dearest shelf wins.',
    theme: theme('#e9dcc0', '#f6eddb', '#3a2a18', '#8a3b1c', '#fffaf0', '#5b3a29', 'classic', 'paper', 'weave'),
    pictures: names('back', 'coin', 'Lamp', 'Vase', 'Clock', 'Chair', 'Globe', 'Chest', 'Mirror', 'Harp'), back: 'back',
    kinds: { item: { size: 'l', shows: [{ at: 'top', as: 'text', of: 'name' }, { at: 'center', as: 'image', of: 'name' }, ...badge('bottom-right', 'worth', 'Worth')] } },
    places: TRAYS('stand', 'shelf'), values: { coins: COINS },
  },
  ring: {
    says: 'Go round the ring and collect what each stop pays.',
    theme: theme('#984a29', '#7c381e', '#fff5ea', '#ffe08a', '#fff7ee', '#2f4858', 'rounded', 'linen'),
    pictures: ['board', 'coin', 'loop-1', 'loop-2', 'loop-3'],
    kinds: { marker: { shape: 'pawn', size: 'l' } },
    boards: { loop: { image: 'board', showGrid: false, title: false } },
    spaces: { loop: { shown: { gain: 'picture' } } },
    values: { coins: COINS },
  },
  reveal: {
    says: 'Everyone picks a chip in secret; the highest shown scores.',
    theme: theme('#3b1f1a', '#532a22', '#fbeee0', '#ffb347', '#fff4e3', '#1e3d59', 'poster', 'felt', 'dots'),
    pictures: ['back', ...numbered('chip', 5)], back: 'back',
    kinds: { chip: { shape: 'token', size: 'xl', shows: [OWN, { at: 'center', as: 'image', of: 'power' }] } },
    values: { score: TRACK },
    places: TRAYS('rack', 'used'),
  },
  swap: {
    says: 'Trade goods across the table to build the best set.',
    theme: theme('#cfe3c3', '#eef6e8', '#243320', '#7a2e52', '#ffffff', '#7a2e52', 'rounded', 'plain', 'weave'),
    pictures: ['back', 'red', 'green', 'blue'], back: 'back',
    kinds: { good: { shape: 'block', size: 'l', shows: [{ at: 'face', as: 'color', of: 'kind2' }, { at: 'center', as: 'image', of: 'kind2' }] } },
  },
  mill: {
    says: 'Roll for the price of grain and buy the best plots.',
    theme: theme('#f3ead7', '#fffaf0', '#33401f', '#b3401f', '#fffdf6', '#4f7a3a', 'slab', 'paper', 'weave'),
    pictures: ['back', 'grain', 'coin', ...numbered('plot', 6)], back: 'back',
    kinds: { plot: { shape: 'tile', size: 'l', shows: [{ at: 'face', as: 'image', of: 'number' }] } },
    values: { die: { as: 'die' }, grain: { as: 'tokens', icon: 'grain' }, price: { icon: 'coin' } },
    places: TRAYS('lots'),
  },
  reach: {
    says: 'Drive your cart along the roads and claim the towns.',
    theme: theme('#1d4466', '#27557d', '#f6eddb', '#f5d463', '#fffaf0', '#2f5d8a', 'classic', 'plain'),
    pictures: ['map', 'coin'],
    kinds: { cart: { shape: 'pawn', size: 'l' } },
    boards: { map: { image: 'map', showGrid: false, title: false } },
    spaces: { map: { named: [['Ashby', 47, 13], ['Brook', 76, 17], ['Carrow', 88, 44], ['Dell', 83, 73], ['Elmstead', 61, 87], ['Ford', 35, 86], ['Glen', 14, 71], ['Holt', 12, 41], ['Ivel', 24, 17]] } },
    values: { coins: COINS },
  },
  rounds: {
    says: 'Three rounds of bidding for goods at the market.',
    theme: theme('#23262e', '#30343f', '#f3f5f7', '#f5d463', '#f7f3e8', '#7a2e52', 'poster', 'diamonds', 'stripes'),
    pictures: ['back', 'coin', ...numbered('good', 4)], back: 'back',
    kinds: { good: { shape: 'wide', size: 'l', shows: [{ at: 'face', as: 'image', of: 'worth' }] } },
    values: { coins: COINS, score: TRACK },
    places: TRAYS('market'),
  },
  patch: {
    says: 'Lay roads and fields, and post workers where they score.',
    theme: theme('#3c6e34', '#325c2c', '#fffdf6', '#ffe08a', '#fffdf6', '#4f7a3a', 'hand', 'felt', 'weave'),
    pictures: ['back', 'land', ...numbered('tile', 21)], back: 'back',
    kinds: { tile: { shape: 'tile', size: 'l', shows: [{ at: 'face', as: 'image', of: ROW }] }, worker: { shape: 'pawn' } },
    boards: { land: { image: 'land', showGrid: false } },
    values: { score: TRACK },
  },
  pairs: {
    says: 'Partners gather matching cards before the other pair does.',
    theme: theme('#2a2140', '#3a2f57', '#f1ecfb', '#f6a5c0', '#f8f5ff', '#e0683f', 'classic', 'plain', 'stripes'),
    pictures: ['back', ...numbered('card', 6)], back: 'back',
    kinds: { card2: { size: 'l', shows: [{ at: 'face', as: 'image', of: 'value' }] } },
    values: { teamScore: TRACK },
  },
  trail: {
    says: 'Play step cards from your own deck to lap the path.',
    theme: theme('#4d6a2c', '#405a24', '#fffdf0', '#ffd166', '#fffdf0', '#7a5230', 'hand', 'linen', 'dots'),
    pictures: ['back', 'board', ...numbered('card', 5)], back: 'back',
    kinds: { marker: { shape: 'pawn', size: 'l' }, card2: { shape: 'card', size: 'l', shows: [{ at: 'face', as: 'image', of: 'steps' }] } },
    boards: { path: { image: 'board', showGrid: false, showLabels: false, title: false } },
    values: { score: TRACK },
  },
  snatch: {
    says: 'Be first to grab the tile that matches.',
    theme: theme('#1f2d5a', '#2a3a70', '#eef1ff', '#f5c542', '#f7f8ff', '#1f2d5a', 'rounded', 'dots', 'dots'),
    pictures: ['back', 'sun', 'moon', 'star'], back: 'back',
    kinds: { tile: { shape: 'tile', size: 'xl', shows: [{ at: 'center', as: 'image', of: 'shape' }, { at: 'bottom', as: 'text', of: 'shape' }] } },
  },
  plots: {
    says: 'Sow your own plot from the stall; rich soil pays double.',
    theme: theme('#6b4a2b', '#7a5734', '#fff7e6', '#b8f08a', '#fffaf0', '#4f7a3a', 'slab', 'linen', 'weave'),
    pictures: ['back', 'corn', 'bean', 'root', 'plot'], back: 'back',
    kinds: { seed: { shape: 'token', size: 'l', shows: [{ at: 'center', as: 'image', of: 'sort' }] }, post: { shape: 'pawn' } },
    boards: { plot: { image: 'plot', showGrid: false } },
    values: { score: TRACK },
  },
  lines: {
    says: 'Ride the lines between ports and chain your deliveries.',
    theme: theme('#123347', '#1b4660', '#eaf4f8', '#ffb454', '#f7fbfd', '#16425b', 'poster', 'plain'),
    pictures: ['map', 'coin', 'map-1', 'map-2'],
    kinds: { rider: { shape: 'pawn', size: 'l' } },
    boards: { map: { image: 'map', showGrid: false, title: false } },
    spaces: { map: { named: [['Harbour', 46, 14], ['Mill', 76, 13], ['Anchor', 89, 41], ['Beacon', 80, 72], ['Ferry', 52, 86], ['Dunes', 24, 83], ['Cove', 12, 54], ['Wharf', 21, 26]], shown: { prize: 'picture' } } },
    values: { coins: COINS },
  },
  spread: {
    says: 'Grow the land tile by tile and hold the largest stretch.',
    theme: theme('#2f5c44', '#274d39', '#fffdf6', '#ffd98a', '#fffdf6', '#7a5230', 'hand', 'felt'),
    pictures: ['back', 'meadow', ...numbered('tile', 25)], back: 'back',
    kinds: { tile: { shape: 'tile', size: 'l', shows: [{ at: 'face', as: 'image', of: ROW }] } },
    boards: { land: { image: 'meadow', fit: 'tile', shape: 'outline' } },
  },
}

/** A pinned game with its look: what its designer would have set on the game, its kinds and its boards. */
export function dressed(name: string, def: Def): Def {
  const d = DRESS[name]
  if (!d) return def
  let next = setDescription(def, d.says)
  for (const picture of ['cover', ...d.pictures]) next = addAsset(next, { name: picture, id: PLACEHOLDER }).def
  next = setTheme(next, d.theme)
  next = setPictures(next, { cover: 'cover', ...(d.back ? { cardBackImage: d.back } : {}), ...(d.table ? { backgroundImage: d.table } : {}) })
  for (const [kind, look] of Object.entries(d.kinds ?? {})) next = setLook(next, { kind, ...look })
  for (const [id, look] of Object.entries(d.boards ?? {})) next = setBoardLook(next, { id, ...look })
  for (const [id, look] of Object.entries(d.places ?? {})) next = setPlaceLook(next, { id, ...look })
  for (const [id, to] of Object.entries(d.values ?? {})) next = updateProperty(next, { id, ...to })
  for (const [board, look] of Object.entries(d.spaces ?? {})) {
    const ids = next.boards?.find(b => b.id === board)?.spaces?.map(s => s.id) ?? []
    look.named?.forEach(([name, x, y], i) => { next = placeSpace(next, { id: board, space: ids[i]!, name, x, y }) })
    for (const [prop, as] of Object.entries(look.shown ?? {})) next = setSpaceShown(next, { board, prop, as })
  }
  return next
}
