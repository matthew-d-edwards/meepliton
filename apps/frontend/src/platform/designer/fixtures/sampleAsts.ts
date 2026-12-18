// Sample rule ASTs covering every node kind, plus a realistic catalog (spec 1.8 / 1.9).
// Used by the round-trip check (scripts/blocks-roundtrip) and by manual mock servers.
import type { Catalog, Expr, Stmt } from '../../../engine/types'

const e = (name: string): { name: string; kind: 'expr' } => ({ name, kind: 'expr' })
const l = (name: string): { name: string; kind: 'lambda' } => ({ name, kind: 'lambda' })

export const sampleCatalog: Catalog = {
  values: [
    { name: 'me', doc: 'The acting or viewing player.' },
    { name: 'current', doc: 'The player whose turn it is.' },
    { name: 'players', doc: 'All players in seat order.' },
    { name: 'phase', doc: 'The id of the current phase.' },
    { name: 'order', doc: 'The players still taking part, in turn order.' },
  ],
  operators: [
    ...['+', '-', '*', '/', '%', '==', '!=', '<', '<=', '>', '>=', '&&', '||'].map(operator => ({
      operator, kind: 'binary' as const, doc: `Binary ${operator}`,
    })),
    { operator: '!', kind: 'unary', doc: 'Not' },
    { operator: '-', kind: 'unary', doc: 'Negate' },
  ],
  functions: [
    { name: 'count', category: 'Lists', doc: 'Number of items.', params: [e('list')] },
    { name: 'isEmpty', category: 'Lists', doc: 'True when empty.', params: [e('list')] },
    { name: 'first', category: 'Lists', doc: 'First item.', params: [e('list')] },
    { name: 'last', category: 'Lists', doc: 'Last item.', params: [e('list')] },
    { name: 'at', category: 'Lists', doc: 'Item at position.', params: [e('list'), e('index')] },
    { name: 'indexOf', category: 'Lists', doc: 'Position of a value.', params: [e('list'), e('value')] },
    { name: 'contains', category: 'Lists', doc: 'True if the list has the value.', params: [e('list'), e('value')] },
    { name: 'concat', category: 'Lists', doc: 'Join two lists.', params: [e('a'), e('b')] },
    { name: 'reverse', category: 'Lists', doc: 'Reverse a list.', params: [e('list')] },
    { name: 'distinct', category: 'Lists', doc: 'Remove duplicates.', params: [e('list')] },
    { name: 'take', category: 'Lists', doc: 'First n items.', params: [e('list'), e('n')] },
    { name: 'range', category: 'Lists', doc: 'Numbers from a to b.', params: [e('from'), e('to')] },
    { name: 'filter', category: 'Queries', doc: 'Keep matching items.', params: [e('list'), l('where')] },
    { name: 'map', category: 'Queries', doc: 'Transform items.', params: [e('list'), l('to')] },
    { name: 'any', category: 'Queries', doc: 'True if any match.', params: [e('list'), l('where')] },
    { name: 'all', category: 'Queries', doc: 'True if all match.', params: [e('list'), l('where')] },
    { name: 'sum', category: 'Queries', doc: 'Add up a number per item.', params: [e('list'), l('of')] },
    { name: 'maxBy', category: 'Queries', doc: 'Item with the largest value.', params: [e('list'), l('by')] },
    { name: 'minBy', category: 'Queries', doc: 'Item with the smallest value.', params: [e('list'), l('by')] },
    { name: 'sortBy', category: 'Queries', doc: 'Sort by a number.', params: [e('list'), l('by')] },
    { name: 'top', category: 'Zones', doc: 'Top component.', params: [e('zone')] },
    { name: 'bottom', category: 'Zones', doc: 'Bottom component.', params: [e('zone')] },
    { name: 'zoneOf', category: 'Zones', doc: 'Zone a component is in.', params: [e('component')] },
    { name: 'owner', category: 'Zones', doc: 'Player owning the zone.', params: [e('component')] },
    { name: 'next', category: 'Players', doc: 'Next player in seat order.', params: [e('player')] },
    { name: 'prev', category: 'Players', doc: 'Previous player.', params: [e('player')] },
    { name: 'opponents', category: 'Players', doc: 'Everyone else.', params: [e('player')] },
    { name: 'teammates', category: 'Players', doc: 'Teammates.', params: [e('player')] },
    { name: 'min', category: 'Math and text', doc: 'Smaller.', params: [e('a'), e('b')] },
    { name: 'max', category: 'Math and text', doc: 'Larger.', params: [e('a'), e('b')] },
    { name: 'abs', category: 'Math and text', doc: 'Absolute value.', params: [e('n')] },
    { name: 'str', category: 'Math and text', doc: 'Turn into text.', params: [e('value')] },
    { name: 'space', category: 'Boards', doc: 'A space on a board.', params: [e('board'), e('row'), e('col')] },
    { name: 'spaces', category: 'Boards', doc: 'Every space.', params: [e('board')] },
    { name: 'rows', category: 'Boards', doc: 'Number of rows.', params: [e('board')] },
    { name: 'cols', category: 'Boards', doc: 'Number of columns.', params: [e('board')] },
    { name: 'row', category: 'Boards', doc: 'Row of a space.', params: [e('space')] },
    { name: 'col', category: 'Boards', doc: 'Column of a space.', params: [e('space')] },
    { name: 'step', category: 'Boards', doc: 'Space some steps away.', params: [e('space'), e('dRow'), e('dCol')] },
    { name: 'line', category: 'Boards', doc: 'Spaces in a direction.', params: [e('space'), e('dRow'), e('dCol')] },
    { name: 'neighbors', category: 'Boards', doc: 'Orthogonal neighbours.', params: [e('space')] },
    { name: 'around', category: 'Boards', doc: 'Eight surrounding spaces.', params: [e('space')] },
    { name: 'spaceOf', category: 'Boards', doc: 'Space a piece is on.', params: [e('component')] },
    { name: 'seatColor', category: 'Boards', doc: 'Colour for a seat.', params: [e('player')] },
    { name: 'link', category: 'Boards', doc: 'One link of a board, by id.', params: [e('board'), e('id')] },
    { name: 'cells', category: 'Boards', doc: 'The cells of a board, without its corners.', params: [e('board')] },
    { name: 'corners', category: 'Boards', doc: 'The corners of a board.', params: [e('board')] },
    { name: 'links', category: 'Boards', doc: 'Every link of a board.', params: [e('board')] },
    { name: 'beside', category: 'Boards', doc: 'The spaces next to both ends of a link.', params: [e('link')] },
    { name: 'linksWithin', category: 'Boards', doc: 'The links with both ends among some spaces.', params: [e('spaces')] },
    { name: 'linked', category: 'Boards', doc: 'Spaces one link away.', params: [e('space')] },
    { name: 'go', category: 'Boards', doc: 'The space reached along a kind of link.', params: [e('space'), e('kind')] },
    { name: 'ray', category: 'Boards', doc: 'Spaces reached by following a kind of link.', params: [e('space'), e('kind')] },
    { name: 'linksAt', category: 'Boards', doc: 'Links touching a space.', params: [e('space')] },
    { name: 'ends', category: 'Boards', doc: 'The two spaces a link joins.', params: [e('link')] },
    { name: 'distance', category: 'Boards', doc: 'Fewest links between two spaces.', params: [e('a'), e('b')] },
    { name: 'reachable', category: 'Boards', doc: 'Spaces reachable along links that pass a test.', params: [e('start'), l('where')] },
    { name: 'pathCost', category: 'Boards', doc: 'Cheapest total cost of a route.', params: [e('from'), e('to'), l('cost')] },
    { name: 'longestTrail', category: 'Boards', doc: 'Greatest total weight of a continuous route. An optional third test says which spaces a route may pass through.', params: [e('links'), l('weight')] },
    { name: 'random', category: 'Chance', doc: 'Random whole number.', params: [e('min'), e('max')] },
  ],
  commands: [
    { name: 'move', category: 'Components', doc: 'Move to the top of a zone.', params: [e('component'), e('zone')] },
    { name: 'moveToBottom', category: 'Components', doc: 'Move to the bottom.', params: [e('component'), e('zone')] },
    { name: 'moveTop', category: 'Components', doc: 'Move n from the top.', params: [e('from'), e('to'), e('n')] },
    { name: 'moveAll', category: 'Components', doc: 'Move everything.', params: [e('from'), e('to')] },
    { name: 'shuffle', category: 'Components', doc: 'Shuffle a zone.', params: [e('zone')] },
    { name: 'goto', category: 'Flow', doc: 'Switch phase.', params: [e('phase')] },
    { name: 'enter', category: 'Flow', doc: 'Start a stage on top of the current one.', params: [e('phase')] },
    { name: 'leave', category: 'Flow', doc: 'End the stage started with enter.', params: [] },
    { name: 'reveal', category: 'Components', doc: 'Let players see a piece.', params: [e('component'), e('players')] },
    { name: 'hide', category: 'Components', doc: 'Hide a piece from everyone.', params: [e('component')] },
    { name: 'unhide', category: 'Components', doc: 'Undo reveal and hide.', params: [e('component')] },
    { name: 'log', category: 'Flow', doc: 'Add a log line.', params: [e('text')] },
    { name: 'endGame', category: 'Flow', doc: 'End the game.', params: [e('winners')] },
  ],
}

const ref = (name: string): Expr => ({ op: 'ref', name })
const lit = (value: string): Expr => ({ op: 'lit', value })
const get = (target: Expr, prop: string): Expr => ({ op: 'get', target, prop })

export interface Sample { name: string; kind: 'expr' | 'script'; node: Expr | Stmt[] }

export const sampleAsts: Sample[] = [
  { name: 'number', kind: 'expr', node: 42 },
  { name: 'negative number', kind: 'expr', node: -7 },
  { name: 'true', kind: 'expr', node: true },
  { name: 'false', kind: 'expr', node: false },
  { name: 'null', kind: 'expr', node: null },
  { name: 'text literal', kind: 'expr', node: lit('hearts') },
  { name: 'empty text literal', kind: 'expr', node: lit('') },
  { name: 'ref', kind: 'expr', node: ref('trump') },
  { name: 'get', kind: 'expr', node: get(get(ref('me'), 'hand'), 'suit') },
  { name: 'binary every operator', kind: 'expr', node: {
    op: 'binary', operator: '||',
    left: { op: 'binary', operator: '&&', left: { op: 'binary', operator: '==', left: 1, right: 2 }, right: { op: 'binary', operator: '!=', left: 3, right: 4 } },
    right: { op: 'binary', operator: '<=', left: { op: 'binary', operator: '+', left: { op: 'binary', operator: '*', left: 1, right: 2 }, right: { op: 'binary', operator: '%', left: { op: 'binary', operator: '/', left: 9, right: 3 }, right: { op: 'binary', operator: '-', left: 5, right: 1 } } }, right: { op: 'binary', operator: '>=', left: 2, right: { op: 'binary', operator: '>', left: 3, right: { op: 'binary', operator: '<', left: 1, right: 0 } } } },
  } },
  { name: 'unary', kind: 'expr', node: { op: 'unary', operator: '!', operand: { op: 'unary', operator: '-', operand: ref('n') } } },
  { name: 'cond', kind: 'expr', node: { op: 'cond', if: { op: 'call', fn: 'isRed', args: [ref('card')] }, then: lit('red'), else: lit('dark') } },
  { name: 'empty list', kind: 'expr', node: { op: 'list', items: [] } },
  { name: 'one-item list', kind: 'expr', node: { op: 'list', items: [1] } },
  { name: 'five-item list', kind: 'expr', node: { op: 'list', items: [1, lit('a'), true, null, { op: 'list', items: [2, 3] }] } },
  { name: 'call with lambda', kind: 'expr', node: { op: 'call', fn: 'filter', args: [get(ref('me'), 'hand'), { op: 'lambda', param: 'c', body: { op: 'binary', operator: '==', left: get(ref('c'), 'suit'), right: ref('trump') } }] } },
  { name: 'nested lambdas', kind: 'expr', node: { op: 'call', fn: 'any', args: [ref('players'), { op: 'lambda', param: 'p', body: { op: 'call', fn: 'all', args: [get(ref('p'), 'hand'), { op: 'lambda', param: 'c', body: { op: 'binary', operator: '>', left: get(ref('c'), 'rank'), right: 3 } }] } }] } },
  { name: 'user function call', kind: 'expr', node: { op: 'call', fn: 'isRed', args: [{ op: 'call', fn: 'top', args: [ref('discard')] }] } },
  { name: 'node with id and note', kind: 'expr', node: { op: 'binary', operator: '+', id: 'n1', note: 'adds two', left: { op: 'ref', name: 'a', id: 'n2' }, right: 1 } },
  { name: 'empty script', kind: 'script', node: [] },
  { name: 'var and assign', kind: 'script', node: [
    { op: 'var', name: 'n', value: { op: 'call', fn: 'count', args: [get(ref('me'), 'hand')] } },
    { op: 'assign', target: ref('current'), value: { op: 'call', fn: 'next', args: [ref('current')] } },
    { op: 'assign', target: get(ref('me'), 'score'), value: { op: 'binary', operator: '+', left: get(ref('me'), 'score'), right: 1 } },
  ] },
  { name: 'if with foreach and move inside', kind: 'script', node: [
    { op: 'if', cond: { op: 'binary', operator: '>', left: { op: 'call', fn: 'count', args: [ref('deck')] }, right: 0 }, then: [
      { op: 'foreach', var: 'p', in: ref('players'), do: [
        { op: 'do', fn: 'move', args: [{ op: 'call', fn: 'top', args: [ref('deck')] }, get(ref('p'), 'hand')] },
      ] },
    ] },
  ] },
  { name: 'if else if else', kind: 'script', node: [
    { op: 'if', cond: ref('a'), then: [{ op: 'do', fn: 'log', args: [lit('a')] }], else: [
      { op: 'if', cond: ref('b'), then: [{ op: 'do', fn: 'log', args: [lit('b')] }], else: [{ op: 'do', fn: 'log', args: [lit('c')] }] },
    ] },
  ] },
  { name: 'nested foreach', kind: 'script', node: [
    { op: 'foreach', var: 'p', in: ref('players'), do: [
      { op: 'foreach', var: 'c', in: get(ref('p'), 'hand'), do: [{ op: 'do', fn: 'move', args: [ref('c'), ref('discard')] }] },
      { op: 'var', name: 'x', value: 1 },
    ] },
    { op: 'do', fn: 'shuffle', args: [ref('deck')] },
    { op: 'do', fn: 'goto', args: [lit('play')] },
    { op: 'do', fn: 'endGame', args: [{ op: 'list', items: [ref('me')] }] },
  ] },
  { name: 'statements with id and note', kind: 'script', node: [
    { op: 'do', fn: 'log', id: 's1', note: 'say hi', args: [{ op: 'lit', value: 'hi', id: 'e1' }] },
  ] },
]
