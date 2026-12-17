// Two example definitions (a card game and a board game) used by the mock-server
// verification of the designer. Shapes follow docs/specs/engine-core-format.md sections 2 and 7.
import type { GameDefinition } from '../../../engine/types'

export const crazyEights: GameDefinition = {
  schemaVersion: 1,
  meta: { name: 'Crazy Eights', description: 'Match the suit or rank; eights are wild.', minPlayers: 2, maxPlayers: 5, teams: 'none' },
  components: [
    { id: 'cards', zone: 'deck', product: { suit: ['clubs', 'diamonds', 'hearts', 'spades'], rank: ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] }, props: { kind: 'card' }, count: 1 },
  ],
  zones: [
    { id: 'deck', label: 'Deck', scope: 'shared', visibility: 'hidden', layout: 'pile' },
    { id: 'discard', label: 'Discard', scope: 'shared', visibility: 'top', layout: 'pile' },
    { id: 'hand', label: 'Hand', scope: 'player', visibility: 'owner', layout: 'fan' },
  ],
  vars: [{ id: 'suit', scope: 'global', initial: '', label: 'Suit', show: true }],
  functions: [{ id: 'isRed', params: ['c'], body: 'c.suit == "hearts" || c.suit == "diamonds"' }],
  setup: 'shuffle(deck);\nforeach (p in players) {\n  moveTop(deck, p.hand, 5);\n}\nmoveTop(deck, discard, 1);\nsuit = top(discard).suit;',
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
    { id: 'draw', label: 'Draw', params: [], require: [], effect: 'move(top(deck), me.hand);' },
  ],
  view: { card: { label: 'card.rank + " " + card.suit', color: 'isRed(card) ? "red" : "dark"' }, status: '"Suit: " + suit' },
}

export const fourInARow: GameDefinition = {
  schemaVersion: 1,
  meta: { name: 'Four in a Row', description: 'Drop discs; connect four to win.', minPlayers: 2, maxPlayers: 2, teams: 'none' },
  boards: [{ id: 'grid', label: 'Board', type: 'grid', rows: 6, cols: 7 }],
  components: [{ id: 'discs', zone: 'supply', perPlayer: true, count: 21, props: { kind: 'disc' } }],
  zones: [{ id: 'supply', label: 'Supply', scope: 'player', visibility: 'hidden', layout: 'pile' }],
  vars: [],
  setup: '',
  phases: [{ id: 'play', label: 'Drop a disc', active: 'current', actions: ['drop'] }],
  actions: [
    {
      id: 'drop', label: 'Drop',
      params: [{ name: 'target', label: 'Column', from: 'filter(spaces(grid), s => row(s) == 0 && isEmpty(s))' }],
      require: [],
      effect: 'move(top(me.supply), target);\ncurrent = next(current);',
    },
  ],
  view: { card: { label: '""', color: 'seatColor(card.owner)', shape: '"disc"' } },
}
