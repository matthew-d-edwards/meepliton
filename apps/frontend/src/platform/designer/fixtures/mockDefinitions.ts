// Two example definitions (a card game and a board game) used by the mock-server
// verification of the designer. Shapes follow docs/specs/engine-core-format.md sections 2 and 7.
import type { GameDefinition } from '../../../engine/types'

export const crazyEights: GameDefinition = {
  schemaVersion: 4,
  meta: { name: 'Crazy Eights', description: 'Match the suit or rank; eights are wild.', minPlayers: 2, maxPlayers: 5, teams: 'none' },
  components: [
    { id: 'cards', zone: 'deck', product: { suit: ['clubs', 'diamonds', 'hearts', 'spades'], rank: ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] }, props: { kind: 'card' }, count: 1 },
  ],
  zones: [
    { id: 'deck', label: 'Deck', scope: 'shared', visibility: 'hidden', layout: 'pile' },
    { id: 'discard', label: 'Discard', scope: 'shared', visibility: 'top', layout: 'pile' },
    { id: 'hand', label: 'Hand', scope: 'player', visibility: 'owner', layout: 'fan' },
  ],
  vars: [{ id: 'suit', scope: 'shared', initial: '', label: 'Suit', show: true }],
  functions: [{ id: 'isRed', params: ['c'], body: 'c.suit == "hearts" || c.suit == "diamonds"' }],
  setup: 'shuffle(deck);\nforeach (p in players) {\n  moveTop(deck, p.hand, 5);\n}\nmoveTop(deck, discard, 1);\nsuit = last(discard).suit;',
  phases: [{ id: 'play', label: 'Play', active: 'current', prompt: 'Play a card or draw', actions: ['playCard', 'draw'] }],
  actions: [
    {
      id: 'playCard', label: 'Play',
      params: [{ name: 'card', label: 'Card', from: 'me.hand' }],
      require: [{ when: 'card.rank == "8" || card.suit == suit', message: "That card doesn't match." }],
      effect: [
        { op: 'do', fn: 'move', args: [{ op: 'ref', name: 'card' }, { op: 'ref', name: 'discard' }] },
        {
          op: 'if',
          cond: { op: 'binary', operator: '>', left: { op: 'call', fn: 'count', args: [{ op: 'get', target: { op: 'ref', name: 'me' }, prop: 'hand' }] }, right: 0 },
          then: [
            { op: 'foreach', var: 'p', in: { op: 'ref', name: 'players' }, do: [{ op: 'do', fn: 'log', args: [{ op: 'lit', value: 'played' }] }] },
            { op: 'assign', target: { op: 'ref', name: 'current' }, value: { op: 'call', fn: 'next', args: [{ op: 'ref', name: 'current' }] } },
          ],
          else: [{ op: 'do', fn: 'endGame', args: [{ op: 'list', items: [{ op: 'ref', name: 'me' }] }] }],
        },
      ],
    },
    { id: 'draw', label: 'Draw', params: [], require: [], effect: 'move(last(deck), me.hand);' },
  ],
  view: { card: { label: 'card.rank + " " + card.suit', color: 'isRed(card) ? "red" : "dark"' }, status: '"Suit: " + suit' },
}

export const fourInARow: GameDefinition = {
  schemaVersion: 4,
  meta: { name: 'Four in a Row', description: 'Drop discs; connect four to win.', minPlayers: 2, maxPlayers: 2, teams: 'none' },
  boards: [{ id: 'grid', label: 'Board', generate: { kind: 'grid', rows: 6, cols: 7 } }],
  components: [{ id: 'discs', zone: 'supply', scope: 'player', count: 21, props: { kind: 'disc' } }],
  zones: [{ id: 'supply', label: 'Supply', scope: 'player', visibility: 'hidden', layout: 'pile' }],
  vars: [],
  setup: '',
  phases: [{ id: 'play', label: 'Drop a disc', active: 'current', actions: ['drop'] }],
  actions: [
    {
      id: 'drop', label: 'Drop',
      params: [{ name: 'target', label: 'Column', from: 'filter(spaces(grid), s => s.row == 0 && isEmpty(s))' }],
      require: [],
      effect: 'move(last(me.supply), target);\ncurrent = next(current);',
    },
  ],
  view: { card: { label: '""', color: 'seatColor(card.owner)', outline: '"round"', aspect: '100' } },
}

/** A hand-drawn map: spaces and links, with links that pieces can sit on. */
export const routeMap: GameDefinition = {
  schemaVersion: 4,
  meta: { name: 'Rail Barons', description: 'Claim routes between towns.', minPlayers: 2, maxPlayers: 4, teams: 'none' },
  boards: [{
    id: 'map', label: 'Map', aspect: 1.5, drawLinks: true, linkPlaces: true,
    spaces: [
      { id: 'amber', label: 'Amberton', x: 14, y: 30, w: 8, h: 8, outline: 'round', props: { region: 1 } },
      { id: 'birch', label: 'Birchford', x: 46, y: 18, w: 8, h: 8, outline: 'round', props: { region: 1 } },
      { id: 'cedar', label: 'Cedar Falls', x: 78, y: 40, w: 8, h: 8, outline: 'round', props: { region: 2 } },
      { id: 'dune', label: 'Dunmore', x: 40, y: 74, w: 8, h: 8, outline: 'round', props: { region: 2 } },
    ],
    links: [
      { id: 'amber-birch', from: 'amber', to: 'birch', kind: 'rail', props: { length: 3, color: 'red' } },
      { id: 'birch-cedar', from: 'birch', to: 'cedar', kind: 'rail', props: { length: 4, color: 'blue' } },
      { id: 'amber-dune', from: 'amber', to: 'dune', kind: 'road', oneWay: true, props: { length: 2, color: 'gray' } },
      { id: 'dune-cedar', from: 'dune', to: 'cedar', kind: 'rail', props: { length: 5, color: 'green' } },
    ],
  }],
  components: [
    { id: 'trains', zone: 'depot', scope: 'player', count: 20, props: { kind: 'train' }, vars: [{ id: 'claimed', initial: false }] },
  ],
  zones: [{ id: 'depot', label: 'Depot', scope: 'player', visibility: 'hidden', layout: 'pile' }],
  vars: [{ id: 'points', scope: 'player', initial: 0, label: 'Points', show: true }],
  setup: '',
  phases: [{ id: 'play', label: 'Claim a route', active: 'current', actions: ['claim'] }],
  actions: [{
    id: 'claim', label: 'Claim',
    params: [{ name: 'route', label: 'Route', from: 'filter(links(map), l => isEmpty(l))' }],
    require: [],
    effect: 'move(last(me.depot), route);\nme.points = me.points + route.length;\ncurrent = next(current);',
  }],
  view: { card: { label: '""', color: 'seatColor(card.owner)', outline: '"round"', aspect: '100' }, link: { color: 'link.color' } },
  style: { boards: { map: { showGrid: false } } },
}

/** Secret simultaneous bids, a triggered rule, a standing rule and a reusable step. */
export const sealedBids: GameDefinition = {
  schemaVersion: 4,
  meta: { name: 'Sealed Bids', description: 'Everyone bids at once; the highest bid wins the round.', minPlayers: 2, maxPlayers: 5, teams: 'none' },
  components: [],
  zones: [],
  vars: [
    { id: 'coins', scope: 'player', initial: 10, label: 'Coins', show: true },
    { id: 'wins', scope: 'player', initial: 0, label: 'Rounds won', show: true },
    { id: 'passed', scope: 'player', initial: false, visibility: 'owner' },
    { id: 'rich', scope: 'player', compute: 'player.coins >= 20', visibility: 'hidden' },
  ],
  functions: [],
  procedures: [{ id: 'award', params: ['who', 'n'], body: 'who.wins = who.wins + n;' }],
  rules: [
    { id: 'logWin', on: 'changed', var: 'wins', if: 'new > old', do: 'log("A round was won");' },
    { id: 'firstTo3', on: 'always', if: 'any(players, p => p.wins >= 3)', do: 'endGame(filter(players, p => p.wins >= 3));' },
  ],
  result: { score: 'player.wins' },
  setup: '',
  phases: [{
    id: 'bid', label: 'Sealed bids', prompt: 'Choose your bid', active: 'filter(order, p => not p.passed)',
    mode: 'simultaneous', actions: ['bid'], afterAll: 'award(maxBy(players, p => p.coins), 1);', resolveOrder: 'order',
  }],
  actions: [{ id: 'bid', label: 'Bid 1 coin', params: [], require: [{ when: 'me.coins >= 1', message: 'You have no coins.' }], effect: 'me.coins = me.coins - 1;' }],
}

// ── Sharing mocks (spec section 9) ───────────────────────────────────────────
import type { DefinitionDetail, DefinitionMember, DefinitionSummary } from '../../../engine/types'

export const mockMembers: DefinitionMember[] = [
  { userId: 'u-ada', displayName: 'Ada Lovelace', avatarUrl: null, role: 'editor' },
  { userId: 'u-grace', displayName: 'Grace Hopper', avatarUrl: null, role: 'tester' },
]

function summary(id: string, name: string, o: Partial<DefinitionSummary>): DefinitionSummary {
  return {
    id, name, description: 'A game made in the designer.', minPlayers: 2, maxPlayers: 4,
    isExample: false, isMine: false, isValid: true, updatedAt: '2026-12-01T10:00:00Z',
    visibility: 'private', allowCopy: false, ownerName: 'Me', myRole: 'owner', ...o,
  }
}

export const mockSummaries: DefinitionSummary[] = [
  summary('d-own-priv', 'My secret game', { isMine: true }),
  summary('d-own-pub', 'My public game', { isMine: true, visibility: 'public', allowCopy: true }),
  summary('d-shared-ed', 'Grace\u2019s card game', { ownerName: 'Grace Hopper', myRole: 'editor' }),
  summary('d-shared-te', 'Ada\u2019s race', { ownerName: 'Ada Lovelace', myRole: 'tester' }),
  summary('d-public', 'Linus\u2019s tiles', { ownerName: 'Linus Torvalds', myRole: 'viewer', visibility: 'public', allowCopy: true }),
  summary('d-ex', 'Crazy Eights', { isExample: true, ownerName: null, myRole: 'viewer', visibility: 'public', allowCopy: true }),
]

export function mockDetail(id: string, role: DefinitionDetail['myRole'], extra: Partial<DefinitionDetail> = {}): DefinitionDetail {
  return {
    id, name: crazyEights.meta.name, description: crazyEights.meta.description, isExample: false, isMine: role === 'owner',
    revision: 3, content: crazyEights, visibility: 'private', allowCopy: false, ownerName: 'Me', myRole: role, isValid: true, extends: null, ...extra,
  }
}
