// Section 18 fixtures: a heavy game with and without the designer's table layout, and a card game with a player-panel order.
import type { BoardView, CardView, CustomView, LegalAction, LinkView, PlayerView, SpaceView, TableView, ZoneView } from '../../../engine/types'
import { crazyEights, NO_STYLE } from './views'

const card = (id: string, label: string, color: string, look: Partial<CardView> = {}): CardView =>
  ({ id, label, color, image: null, outline: 'rect', aspect: 70, rotation: 0, props: {}, ...look })
const disc = { outline: 'round', aspect: 100 } as const
const fuel = (id: string, kind: 'coal' | 'gas') => card(id, kind, kind === 'coal' ? 'dark' : 'gold', disc)
const gen = (id: string, label: string, color: string) => card(id, label, color)
const act = (type: string, label: string, params: LegalAction['params'], paramLabels: LegalAction['paramLabels']): LegalAction =>
  ({ type, label, params, paramLabels })
const player = (id: string, name: string, seat: number, vars: PlayerView['vars']): PlayerView => ({ id, name, seat, team: null, vars })

const TOWNS: [string, number, number][] = [
  ['Ashmere', 8, 18], ['Brindle', 24, 10], ['Cawdry', 40, 14], ['Dunlow', 56, 10], ['Eskerby', 82, 26],
  ['Fennick', 60, 42], ['Garrow', 34, 36], ['Hallowell', 14, 40], ['Inchmoor', 10, 70], ['Jessop', 28, 70],
  ['Kelbrook', 46, 66], ['Larkhill', 66, 70], ['Morrow', 88, 84],
]
const LINKS: [string, string, string][] = [
  ['Ashmere', 'Brindle', '4'], ['Brindle', 'Cawdry', '5'], ['Cawdry', 'Dunlow', '5'], ['Dunlow', 'Eskerby', '4'], ['Cawdry', 'Garrow', '4'],
  ['Garrow', 'Fennick', '5'], ['Fennick', 'Eskerby', '5'], ['Ashmere', 'Hallowell', '5'], ['Hallowell', 'Garrow', '5'], ['Hallowell', 'Inchmoor', '5'],
  ['Inchmoor', 'Jessop', '4'], ['Jessop', 'Kelbrook', '4'], ['Garrow', 'Kelbrook', '6'], ['Kelbrook', 'Larkhill', '4'], ['Fennick', 'Larkhill', '6'], ['Larkhill', 'Morrow', '5'],
]
const slug = (s: string) => s.toLowerCase()

function valley(owners: Record<string, string>): BoardView {
  const spaces: SpaceView[] = TOWNS.map(([name, x, y]) => {
    const o = owners[name]
    return {
      key: `valley@${slug(name)}`, id: slug(name), label: name, x, y, w: 12, h: 14, outline: 'round',
      cards: o ? [card(`sub-${slug(name)}`, o, o === 'Bob' ? 'red' : 'blue', disc)] : [],
    }
  })
  const links: LinkView[] = LINKS.map(([a, b, cost]) => ({ key: null, id: `${slug(a)}-${slug(b)}`, from: slug(a), to: slug(b), kind: 'link', label: cost, color: null, drawn: true, cards: [] }))
  return { key: 'valley', id: 'valley', owner: null, label: 'The valley', aspect: 1.5, spaces, links }
}

function market(id: string, label: string, kind: 'coal' | 'gas', prices: number[], stock: number[]): BoardView {
  const spaces: SpaceView[] = prices.map((p, i) => ({
    key: `${id}@${p}`, id: String(p), label: `${kind} at ${p}`, x: ((i + 0.5) / prices.length) * 100, y: 50, w: 100 / prices.length - 2, h: 80, outline: 'rect',
    cards: Array.from({ length: stock[i] }, (_, n) => fuel(`${id}-${p}-${n}`, kind)),
  }))
  return { key: id, id, owner: null, label, aspect: 4.2, spaces, links: [] }
}

const pile = (id: string, label: string, count: number, display?: ZoneView['display'], cards: CardView[] | null = null, owner: string | null = null): ZoneView =>
  ({ key: owner ? `${id}|${owner}` : id, id, label, owner, layout: 'pile', visibility: cards ? 'top' : 'hidden', display, count, cards })
const row = (id: string, label: string, cards: CardView[], owner: string | null = null, display?: ZoneView['display']): ZoneView =>
  ({ key: owner ? `${id}|${owner}` : id, id, label, owner, layout: 'row', visibility: 'public', display, count: cards.length, cards })

interface Opts { arranged: boolean; salvage?: boolean }

function heavy({ arranged, salvage = false }: Opts): CustomView {
  const disp = <T extends ZoneView['display']>(v: T): T | undefined => (arranged ? v : undefined)
  const none = arranged ? ({ display: 'none' } as const) : {}
  const vars = (money: number, coal: number, gas: number, towns: number, powered: number): PlayerView['vars'] => [
    { id: 'money', label: 'Money', value: money },
    { id: 'coal', label: 'Coal', value: coal },
    { id: 'gas', label: 'Gas', value: gas },
    { id: 'towns', label: 'Towns connected', value: towns, ...none },
    { id: 'powered', label: 'Towns powered last supply', value: powered, ...none },
  ]
  const players = [player('p1', 'Bob', 0, vars(70, 0, 2, 6, 6)), player('p2', 'Jan', 1, vars(91, 2, 4, 10, 6)), player('p3', 'Cara', 2, vars(58, 1, 1, 4, 3))]
  const perPlayer = (id: string, gens: CardView[], store: CardView[], subs: number): ZoneView[] => [
    row('fuelStore', 'Fuel store', store, id),
    row('generators', 'Generators', gens, id),
    pile('substations', 'Unbuilt substations', subs, arranged ? 'count' : undefined, null, id),
  ]
  const salvageCards = [card('sv1', 'Scrap #4', 'plain'), card('sv2', 'Scrap #9', 'plain')]
  const zones: ZoneView[] = [
    row('auction', 'Auction', [gen('g18', '#18 coal 2\u2192\u26A13', 'dark'), gen('g24', '#24 wind \u26A13', 'green'), gen('g27', '#27 gas 2\u2192\u26A14', 'gold')]),
    pile('generatorDeck', 'Generator deck', 22, disp('count')),
    pile('coalSupply', 'Coal supply', 17, disp('count')),
    pile('gasSupply', 'Gas supply', 10, disp('count')),
    pile('depot', 'Fuel depot', 7, disp('count')),
    pile('scrapyard', 'Scrapyard', 2, disp('none'), salvageCards),
    ...perPlayer('p1', [gen('b13', '#13 wind \u26A12', 'green'), gen('b14', '#14 coal 3\u2192\u26A13', 'dark'), gen('b30', '#30 coal 3\u2192\u26A15', 'dark')], [fuel('bg1', 'gas'), fuel('bg2', 'gas')], 8),
    ...perPlayer('p2', [gen('j18', '#12 coal 2\u2192\u26A12', 'dark'), gen('j24', '#31 gas 3\u2192\u26A16', 'gold')], [fuel('jc1', 'coal'), fuel('jc2', 'coal'), fuel('jg1', 'gas'), fuel('jg2', 'gas'), fuel('jg3', 'gas'), fuel('jg4', 'gas')], 4),
    ...perPlayer('p3', [gen('c9', '#9 gas 1\u2192\u26A11', 'gold')], [fuel('cc1', 'coal'), fuel('cg1', 'gas')], 9),
  ]
  const legalActions: LegalAction[] = [
    act('buyFuel', 'Buy coal', { fuel: 'coalMarket-3-0' }, { fuel: 'coal at 3' }),
    act('buyFuel', 'Buy coal', { fuel: 'coalMarket-4-0' }, { fuel: 'coal at 4' }),
    act('buyFuel', 'Buy gas', { fuel: 'gasMarket-5-0' }, { fuel: 'gas at 5' }),
    act('bid', 'Bid', { generator: 'g24' }, { generator: '#24 wind' }),
    act('connect', 'Connect', { town: 'valley@kelbrook' }, { town: 'Kelbrook' }),
    act('pass', 'Pass', {}, {}),
    ...(salvage ? [act('salvage', 'Salvage', { piece: 'sv1' }, { piece: 'Scrap #4' }), act('salvage', 'Salvage', { piece: 'sv2' }, { piece: 'Scrap #9' })] : []),
  ]
  const table: TableView | undefined = arranged
    ? {
        areas: [
          { show: 'status', col: 1, row: 1, w: 8, h: 1 },
          { show: 'supplies', col: 9, row: 1, w: 4, h: 1 },
          { show: 'valley', col: 1, row: 2, w: 7, h: 2 },
          { show: 'markets', col: 8, row: 2, w: 5, h: 1 },
          { show: 'log', col: 8, row: 3, w: 5, h: 1 },
          { show: 'me', col: 1, row: 4, w: 7, h: 1 },
          { show: 'players', col: 8, row: 4, w: 5, h: 1 },
        ],
        phone: ['status', 'valley', 'me', 'markets', 'players', 'log'],
        playerPanel: ['money', 'coal', 'gas', 'substations', 'generators', 'fuelStore'],
        groups: [
          { id: 'markets', label: 'Markets', show: ['coalMarket', 'gasMarket', 'auction'], tabs: true },
          { id: 'supplies', label: 'Supplies', show: ['generatorDeck', 'coalSupply', 'gasSupply', 'depot'], tabs: false },
        ],
      }
    : undefined
  return {
    engine: 1, mode: 'turns', submittedPlayerIds: [], mySubmission: null,
    name: 'Brownout', phase: 'supply', phaseLabel: 'Supply',
    prompt: 'Buy fuel, bid on a generator, connect a town, or pass.',
    currentPlayerId: 'p1', activePlayerIds: ['p1'], status: 'Round 10. Nine connected towns end the game.',
    players,
    globals: [
      { id: 'round', label: 'Round', value: 10 },
      { id: 'endTowns', label: 'Towns that end the game', value: 9, ...none },
      { id: 'coalStock', label: 'Coal in the market', value: 17, ...none },
      { id: 'gasStock', label: 'Gas in the market', value: 10, ...none },
      { id: 'coalPrice', label: 'Coal price (0 when sold out)', value: 1 },
      { id: 'gasPrice', label: 'Gas price (0 when sold out)', value: 3 },
    ],
    boards: [
      valley({ Brindle: 'Bob', Cawdry: 'Jan', Dunlow: 'Jan', Eskerby: 'Jan', Hallowell: 'Jan', Garrow: 'Jan', Kelbrook: 'Jan', Larkhill: 'Bob', Ashmere: 'Bob', Jessop: 'Bob' }),
      market('coalMarket', 'Coal market', 'coal', [1, 2, 3, 4, 5, 6], [3, 3, 3, 3, 3, 2]),
      market('gasMarket', 'Gas market', 'gas', [2, 3, 4, 5, 6, 7], [0, 2, 2, 2, 2, 2]),
    ],
    zones,
    style: NO_STYLE,
    legalActions,
    log: ['Jan buys gas for 2.', 'Bob connects Jessop for 16.', 'Jan connects Morrow for 15.', 'Jan has connected 9 towns. This is the final round!', 'Supply: everyone secretly chooses which generators to run.', 'Jan runs #18 + #24 (lights 6): 6 towns powered, earning 67.'],
    result: null,
    ...(table ? { table } : {}),
  }
}

/** Today's long column: no table block, no display settings. */
export const heavyPlain: CustomView = heavy({ arranged: false })
/** The designer's arrangement: map left, markets as tabs on the right, supplies counted, bookkeeping hidden. */
export const heavyArranged: CustomView = heavy({ arranged: true })
/** The same, with an action that targets the hidden scrapyard. */
export const heavyArrangedSalvage: CustomView = heavy({ arranged: true, salvage: true })
/** Only the gas market can be chosen: its tab must come forward and show the badge. */
export const heavyGasOnly: CustomView = { ...heavyArranged, legalActions: heavyArranged.legalActions.filter(a => a.type === 'buyFuel' && JSON.stringify(a.params).includes('gasMarket')) }
/** A bad layout: out-of-range, overlapping, duplicate and unknown areas. Everything must still be drawn. */
export const heavyBadLayout: CustomView = {
  ...heavyArranged,
  table: {
    areas: [
      { show: 'valley', col: 1, row: 1, w: 8, h: 2 },
      { show: 'markets', col: 5, row: 1, w: 8, h: 1 }, // overlaps the map
      { show: 'me', col: 11, row: 1, w: 6, h: 1 }, // runs off the right edge
      { show: 'nothing-here', col: 1, row: 9, w: 3, h: 1 }, // unknown
      { show: 'valley', col: 1, row: 7, w: 3, h: 1 }, // twice
      { show: 'players', col: 0, row: -2, w: 4, h: 0 }, // nonsense numbers
    ],
    phone: ['ghost', 'players', 'players'],
    playerPanel: ['ghost', 'fuelStore'],
    groups: [{ id: 'markets', label: 'Markets', show: ['coalMarket', 'gasMarket', 'unknown', 'auction'], tabs: true }],
  },
}

/** A card game: hand first, then the counts, in every player's panel. */
export const cardsPanelOrder: CustomView = {
  ...crazyEights,
  players: crazyEights.players.map((p, i) => ({ ...p, vars: [{ id: 'score', label: 'Score', value: [12, 30, 8][i] ?? 0 }, ...p.vars, { id: 'wins', label: 'Rounds won', value: i }] })),
  table: {
    areas: [
      { show: 'status', col: 1, row: 1, w: 12, h: 1 },
      { show: 'discard', col: 1, row: 2, w: 3, h: 1 },
      { show: 'deck', col: 4, row: 2, w: 3, h: 1 },
      { show: 'me', col: 1, row: 3, w: 8, h: 1 },
      { show: 'players', col: 9, row: 2, w: 4, h: 2 },
      { show: 'log', col: 1, row: 4, w: 12, h: 1 },
    ],
    phone: null,
    playerPanel: ['hand', 'cards', 'score', 'wins'],
    groups: [],
  },
}
