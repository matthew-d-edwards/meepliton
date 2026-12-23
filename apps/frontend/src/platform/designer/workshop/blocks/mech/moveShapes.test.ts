// Every shape a move, a button and an end can write, one row per setting value and per pair of settings that interact. The text is kept in
// __shapes__/moves.json and ends.json and must not change by accident (write it with `UPDATE_BUILT=1`); the engine validates and plays each
// (MoveShapesTests.cs).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { GameDefinition, Json } from '../../../../../engine/types'
import { resolveSpaces } from '../../boardEdit/tools'
import { addBlock, blockById, blocksOf, changeSettings } from '../blockModel'
import { offered } from '../moveAsk'
import { winAnswers } from './winner'
import { ensureDone } from '../turn'
import type { Settings } from '../types'

const FILE = (name: string): string => join(dirname(fileURLToPath(import.meta.url)), `../../__shapes__/${name}.json`)

const game = (more: object): GameDefinition => ({
  schemaVersion: 5, meta: { name: 'Shapes', minPlayers: 2, maxPlayers: 3, teams: 'none' },
  components: [], zones: [], vars: [], functions: [], rules: [], actions: [], setup: '',
  phases: [{ id: 'play', label: 'Play', active: 'current', prompt: '', actions: [] }], view: {}, ...more,
}) as unknown as GameDefinition
const num = (id: string, initial: number, scope = 'player') => ({ id, scope, initial, label: id[0].toUpperCase() + id.slice(1) })
const zone = (id: string, scope: 'shared' | 'player', visibility = 'public', layout = 'row') => ({ id, scope, visibility, layout })
const add = (def: GameDefinition, kind: string, set: Settings): GameDefinition => {
  const r = addBlock(def, kind, set)
  if ('error' in r) throw new Error(`${kind}: ${r.error}`)
  return r.def
}

const cardTable = game({
  components: [{ id: 'cards', zone: 'deck', product: { suit: ['S', 'H'], rank: ['1', '2', '3', '4', '5', '6', '7'] } }],
  zones: [zone('deck', 'shared', 'hidden', 'pile'), zone('discard', 'shared', 'public', 'pile'), zone('market', 'shared'), zone('hand', 'player', 'owner'), zone('kept', 'player')],
  setup: 'shuffle(deck); move(take(reverse(deck), 1), discard); move(take(reverse(deck), 3), market); foreach (p in players) { move(take(reverse(deck), 3), p.hand); }',
})
const workerTable = game({ components: [{ id: 'worker', zone: 'supply', scope: 'player', count: 2 }], zones: [zone('forest', 'shared'), zone('supply', 'player')] })
const tokenTable = game({ components: [{ id: 'coins', zone: 'bank', count: 9 }], zones: [zone('bank', 'shared', 'public', 'pile'), zone('purse', 'player')] })

function dice(n: number, face = 0) {
  return { id: 'die', zone: 'dice', items: Array.from({ length: n }, (_, i) => ({ id: `die${i + 1}`, props: { sides: 6 } })), vars: [{ id: 'face', initial: face }] }
}
const race = (o: { n?: number; loop?: boolean; started?: boolean; shared?: boolean; face?: number } = {}): GameDefinition => {
  const d = game({
    components: [dice(o.n ?? 1, o.face), o.shared ? { id: 'pawn', zone: 'supply', count: 2 } : { id: 'pawn', zone: 'supply', scope: 'player', count: 2 }],
    zones: [zone('dice', 'shared'), zone('supply', o.shared ? 'shared' : 'player')],
    boards: [{ id: 'track', generate: { kind: 'track', count: 8, perRow: 8, ...(o.loop ? { loop: true } : {}) } }],
  })
  return o.started ? add(d, 'place', { piece: 'pawn', owner: 'each', board: 'track', at: ['0'] }) : d
}

const board = (kind: 'grid' | 'hex', shared = false): GameDefinition => {
  const b = { id: 'board', generate: kind === 'grid' ? { kind, rows: 5, cols: 5 } : { kind, rows: 5, cols: 5 } }
  const d = game({
    components: [{ id: 'man', zone: 'bag', ...(shared ? {} : { scope: 'player' }), count: 3, vars: [{ id: 'king', initial: false }] }],
    zones: [zone('bag', shared ? 'shared' : 'player'), zone('out', 'shared')],
    boards: [b],
  })
  const ids = resolveSpaces(b as never).spaces.filter(s => !s.off).map(s => s.id)
  if (shared) return add(d, 'place', { piece: 'man', owner: 'none', board: 'board', at: ids.slice(0, 3) })
  return add(add(d, 'place', { piece: 'man', owner: 'seat:1', board: 'board', at: ids.slice(-3) }), 'place', { piece: 'man', owner: 'seat:2', board: 'board', at: ids.slice(0, 3) })
}

const PLAY = { piece: 'cards', from: 'hand', to: 'discard', which: 'choose', match: ['suit', 'rank'], any: 'any', at: 'last', ifCan: false, wildProp: '', wildIs: '', names: '', turn: 'ends' }
const BASES: Record<string, GameDefinition> = {
  cards: cardTable, cardsPlay: add(cardTable, 'move', PLAY), tokens: tokenTable, workers: workerTable,
  race: race(), loop: race({ loop: true }), dice2: race({ n: 2 }), started: race({ started: true }), sharedRace: race({ shared: true }), thrown: race({ face: 3 }),
  grid: board('grid'), hex: board('hex'), gridShared: board('grid', true),
}

// Tiles in front of each player and an empty board: what a move from a place onto it writes.
BASES.spot = game({
  components: [{ id: 'tile', zone: 'tiles', scope: 'player', count: 3 }, { id: 'stone', zone: 'bag', count: 4 }], zones: [zone('tiles', 'player'), zone('bag', 'shared', 'public', 'pile')], vars: [num('score', 0), { ...num('points', 0), min: 0 }],
  boards: [{ id: 'board', generate: { kind: 'grid', rows: 5, cols: 5 } }],
})
BASES.gridMoved = add(BASES.grid, 'move', { piece: 'man', from: 'bag', to: 'board', offs: [[-1, 0]], mode: 'step', turn: 'ends' })

BASES.purse = game({ ...workerTable, vars: [num('wood', 1), num('score', 0)], zones: [zone('forest', 'shared'), zone('mine', 'shared'), zone('supply', 'player')] })
BASES.die = game({ components: [dice(1)], zones: [zone('dice', 'shared')], vars: [num('total', 0, 'shared'), { ...num('score', 0), scope: 'player' as const }] })
BASES.ended = add(add(BASES.purse, 'move', { piece: 'worker', from: 'supply', to: 'forest', which: 'choose', also: ['mine'] }), 'press', {})
BASES.finishing = add(ensureDone(BASES.ended), 'end.finished', {})
BASES.donable = add(ensureDone(BASES.die), 'end.finished', {})
BASES.limited = { ...cardTable, rules: [{ id: 'discardLimit', on: 'check', if: 'count(discard) >= 3 and contains([], action)', deny: 'Discard is full.' }] } as GameDefinition
BASES.floored = game({ components: [dice(1)], zones: [zone('dice', 'shared')], vars: [{ ...num('purse', 2), min: 0 }] })
BASES.scored = game({ ...cardTable, vars: [{ ...num('score', 0), scope: 'player' as const }] })
BASES.paid = add(game({ ...cardTable, vars: [{ ...num('score', 0), scope: 'player' as const }] }), 'move', { ...PLAY, also: ['kept'], fx: [{ at: 'kept', value: 'score', how: 'add', n: -1 }] })
BASES.boardRound = add(BASES.grid, 'move', { piece: 'man', from: 'bag', to: 'board', offs: [[-1, 0]], mode: 'step', turn: 'ends' })
BASES.ownRound = add(game({ components: [{ id: 'worker', zone: 'supply', scope: 'player', count: 2 }], zones: [zone('field', 'player'), zone('supply', 'player')] }), 'move', { piece: 'worker', from: 'supply', to: 'field', which: 'choose' })
BASES.rounds = add(BASES.ownRound, 'round', { when: 'nobody', back: true })
BASES.kept = add(BASES.cardsPlay, 'mech.keep', { from: 'deck', to: 'market', prop: '', n: 6, when: 'done' })

/** A board with some spaces painted a kind, and a value to change on arriving. */
const marked = (d: GameDefinition, ids: string[]): GameDefinition => ({ ...d, vars: [num('score', 0)], boards: d.boards!.map(b => ({ ...b, spaces: ids.map(id => ({ id, props: { shade: 'Coin' } })) })) }) as unknown as GameDefinition
BASES.marked = marked(BASES.race, ['2'])
BASES.markedGrid = marked(BASES.grid, ['2,2'])
const gain = (when: object, n = 1) => ({ at: 'track', value: 'score', how: 'add', n, ...when })

/** A row: the block added to the base, then (`change`) its settings changed, as on its card. */
type Row = [name: string, base: string, kind: string, set: Settings, change?: Settings]
const draw = (name: string, set: Settings, base = 'cards'): Row => [name, base, 'move', { from: 'deck', to: 'hand', turn: 'ends', ...set }]
const play = (name: string, set: Settings): Row => [name, 'cards', 'move', { ...PLAY, ...set }]
const track = (name: string, set: Settings, base = 'race'): Row => [name, base, 'move', { piece: 'pawn', from: 'supply', to: 'track', which: 'choose', how: 'roll', die: 'die', rollFirst: true, n: 2, past: 'stop', land: 'nothing', turn: 'ends', ...set }]
const paint = (name: string, set: Settings, base = 'grid'): Row => [name, base, 'move', { piece: 'man', from: 'bag', to: 'board', offs: [[-1, 0], [-1, 1]], flag: '', flagOffs: [], mode: 'step', onto: 'empty', jump: false, must: true, chain: true, taken: 'out', turn: 'ends', mirror: true, ...set }]

export const ROWS: Row[] = [
  draw('draw, ends, passes when empty', {}),
  draw('draw, goes on', { turn: 'on' }),
  draw('draw, goes on, shuffles back', { turn: 'on', empty: 'discard' }),
  draw('draw, goes on, stops when empty', { turn: 'on', empty: 'stop' }),
  draw('draw, ends, stops when empty', { empty: 'stop' }),
  draw('draw, ends, shuffles back', { empty: 'discard' }),
  draw('draw up to 3', { many: 'upto', n: 3 }),
  draw('draw up to 3, goes on', { many: 'upto', n: 3, turn: 'on' }),
  draw('draw one they choose', { from: 'market', which: 'choose' }),
  draw('draw one they choose, goes on', { from: 'market', which: 'choose', turn: 'on' }),
  draw('draw all', { from: 'market', which: 'all' }),
  draw('draw only if stuck', { onlyStuck: true }, 'cardsPlay'),
  draw('draw tokens', { from: 'bank', to: 'purse' }, 'tokens'),
  draw('draw, named', { name: 'Hit', turn: 'on' }),
  play('play, match any of the last', {}),
  play('play, match all of the last', { any: 'all' }),
  play('play, follow the first', { match: ['suit'], at: 'first', ifCan: true }),
  play('play, any card', { match: [] }),
  play('play, wild', { wildProp: 'rank', wildIs: '7' }),
  play('play, wild that names', { wildProp: 'rank', wildIs: '7', names: 'suit' }),
  play('play, goes on', { turn: 'on' }),
  draw('draw up to 5', { many: 'fill', n: 5, turn: 'on' }),
  play('play, from a hand to their own place', { to: 'kept', match: [] }),
  ['worker from their supply to a spot', 'workers', 'move', { piece: 'worker', from: 'supply', to: 'forest', which: 'choose' }],
  draw('shared to shared, the top one', { from: 'deck', to: 'discard' }),
  draw('shared to shared, they choose, goes on', { from: 'market', to: 'discard', which: 'choose', turn: 'on' }),
  track('track, choose, roll', {}),
  track('track, only, roll', { which: 'top' }),
  track('track, choose, exact, must land, blocked', { how: 'exact', past: 'exact', land: 'block' }),
  track('track, only, exact', { which: 'top', how: 'exact' }),
  track('track, choose, up to', { how: 'upto' }),
  track('track, only, up to', { which: 'top', how: 'upto' }),
  track('track, choose, anywhere', { how: 'any' }),
  track('track, only, anywhere', { which: 'top', how: 'any' }),
  track('track, the die is thrown elsewhere, sends back', { land: 'send', rollFirst: false }, 'thrown'),
  track('track, removes, last space not safe', { land: 'remove', safeLast: false }),
  track('track, loop', { land: 'send' }, 'loop'),
  track('track, two dice', {}, 'dice2'),
  track('track, pieces start on it', { land: 'send' }, 'started'),
  track('track, roll, goes on', { turn: 'on' }),
  track('track, a shared piece', { which: 'top' }, 'sharedRace'),
  paint('paint, step', {}),
  paint('paint, step, takes', { onto: 'foe' }),
  paint('paint, jump, must, keeps going', { jump: true }),
  paint('paint, jump, free, one', { jump: true, must: false, chain: false }),
  paint('paint, jump, goes on', { jump: true, turn: 'on' }),
  paint('paint, slide', { mode: 'slide' }),
  paint('paint, slide to 2, takes', { mode: 'slide', range: 2, onto: 'foe' }),
  paint('paint, second pattern', { flag: 'king', flagOffs: [[1, 0]] }),
  paint('paint, not mirrored', { mirror: false }),
  paint('paint, a shared piece', {}, 'gridShared'),
  paint('paint, hex step', { offs: ['nw', 'ne'] }, 'hex'),
  paint('paint, hex jump', { offs: ['nw', 'ne', 'w'], jump: true }, 'hex'),
  track('track, on arriving: always', { fx: [gain({})] }, 'marked'),
  track('track, on arriving: on spaces', { fx: [gain({ on: [3, 6] }, 3)] }, 'marked'),
  track('track, on arriving: on a painted kind', { fx: [gain({ kind: 'shade:Coin' })] }, 'marked'),
  track('track, on arriving: on the last space, up to', { how: 'upto', fx: [gain({ last: true }, 2)] }, 'marked'),
  track('track, on arriving: a cost takes what there is', { fx: [gain({}, -2)] }, 'marked'),
  paint('paint, on arriving: a painted kind, jumps too', { jump: true, fx: [{ at: 'board', value: 'score', how: 'add', n: 1, kind: 'shade:Coin' }] }, 'markedGrid'),
  ['spot, on arriving: a painted kind', 'markedGrid', 'move', { piece: 'man', from: 'bag', to: 'board', turn: 'ends', fx: [{ at: 'board', value: 'score', how: 'add', n: 1, kind: 'shade:Coin' }] }],
  ['promote', 'gridMoved', 'verb.promote', { piece: 'man', board: 'board', flag: 'king' }],
  play('play, two places', { match: [], also: ['kept'] }),
  play('play, wild in a full place', { wildProp: 'rank', wildIs: '7', also: [] }),
  draw('draw, a place changed to the hand', {}).concat([{ from: 'market' }]) as Row,
  draw('draw, the place it goes to changed', { from: 'market', which: 'choose' }).concat([{ to: 'kept' }]) as Row,
  draw('draw up to 3 into a limited place', { from: 'deck', to: 'discard', many: 'upto', n: 3 }, 'limited'),
  play('play, two places that must match', { also: ['kept'] }),
  play('play, wild that names, two places, only if', { to: 'discard', also: ['kept'], wildProp: 'rank', wildIs: '7', names: 'suit', only: [{ when: 'count(discard) > 0', message: 'Nothing there.' }] }),
  draw('draw up to 3, pays on arrival', { many: 'upto', n: 3, fx: [{ at: 'hand', value: 'score', how: 'add', n: 1 }] }, 'scored'),
  draw('draw all into a limited place', { from: 'market', to: 'discard', which: 'all' }, 'limited'),
  draw('draw only if stuck, two places that cost', { onlyStuck: true }, 'paid'),
  ['worker, two spots that change values', 'purse', 'move', { piece: 'worker', from: 'supply', to: 'forest', also: ['mine'], fx: [{ at: 'forest', value: 'wood', how: 'add', n: 2 }, { at: 'mine', value: 'score', how: 'add', n: 1 }] }],
  ['worker, a cost with enough only', 'purse', 'move', { piece: 'worker', from: 'supply', to: 'forest', also: ['mine'], fx: [{ at: 'forest', value: 'wood', how: 'add', n: -1 }] }],
]

const spot = (name: string, set: Settings): Row => [name, 'spot', 'move', { piece: 'tile', from: 'tiles', to: 'board', turn: 'ends', ...set }]
const scores = (each: Record<string, string>, n = 1, value = 'score'): Settings => ({ fx: [{ at: 'board', value, how: 'add', n, each }] })
ROWS.push(
  spot('spot, any empty space', {}),
  spot('spot, any space', { one: false }),
  spot('spot, next to one of their own', { where: 'own' }),
  spot('spot, next to any piece, more than one fits', { where: 'near', one: false }),
  spot('spot, a point for each of their own next to it', scores({ whose: 'own', piece: 'tile', where: 'next' })),
  spot('spot, two for each of any piece around it', scores({ whose: 'any', piece: '', where: 'around' }, 2)),
  spot('spot, lose one for each of another player\u2019s next to it', scores({ whose: 'other', piece: 'tile', where: 'next' }, -1, 'points')),
  spot('spot, a point for each in their place', scores({ whose: 'own', piece: 'tile', where: 'tiles' })),
  spot('spot, a point for each anyone holds', scores({ whose: 'any', piece: 'tile', where: 'tiles' })),
  spot('spot, a point for each in a shared place', scores({ whose: 'any', piece: 'stone', where: 'bag' })),
  ['spot, from a shared pile', 'spot', 'move', { piece: 'stone', from: 'bag', to: 'board', turn: 'ends' }],
)

const press = (name: string, set: Settings, base = 'die'): Row => [name, base, 'press', set]
export const ENDS: Row[] = [
  press('button, a cost', { fx: [{ value: 'wood', how: 'add', n: -1 }, { value: 'score', how: 'add', n: 1 }] }, 'purse'),
  press('button, finished for this round', { turn: 'done' }, 'donable'),
  press('roll, a row if it shows', { die: 'die', fx: [{ value: 'total', how: '$roll', n: 0 }, { shows: 1, value: 'total', how: 'set', n: 0 }] }),
  press('roll, a row if it shows, and stops', { die: 'die', fx: [{ value: 'total', how: '$roll', n: 0 }, { shows: 1, value: '', how: 'end', n: 0 }] }),
  press('roll, several it shows: a 1 loses and ends, 5 or more scores', { die: 'die', fx: [{ value: 'total', how: '$roll', n: 0 }, { shows: 1, value: 'total', how: 'set', n: 0 }, { shows: 1, value: '', how: 'end', n: 0 }, { shows: 5, cmp: 'atLeast', value: 'score', how: 'add', n: 1 }, { shows: 2, cmp: 'atMost', value: 'score', how: 'total', n: 0 }] }),
  press('roll, a cost on what it shows stops at nothing', { die: 'die', fx: [{ shows: 3, cmp: 'atMost', value: 'purse', how: 'add', n: -5 }] }, 'floored'),
  press('two costs on one value', { fx: [{ value: 'wood', how: 'add', n: -1 }, { value: 'wood', how: 'add', n: -1 }] }, 'purse'),
  ['a move that leaves them finished', 'finishing', 'move', { piece: 'worker', from: 'supply', to: 'mine', turn: 'done' }],
  ['end, a place is empty', 'cardsPlay', 'end.empty', { place: 'deck', all: true }],
  ['end, a hand is empty', 'cardsPlay', 'end.empty', { place: 'hand' }],
  ['end, every hand is empty', 'cardsPlay', 'end.empty', { place: 'hand', all: true }],
  ['end, reaches a number', 'ended', 'end.reach', { value: 'score', n: 3 }],
  ['end, after some turns', 'ended', 'end.turns', { n: 6 }],
  ['end, stops drawing', 'kept', 'end.finished', { first: 'market' }],
  ['end, everyone is finished', 'ended', 'end.finished', {}],
  ['end, all pieces there', 'ended', 'end.all', { piece: 'worker', place: 'forest' }],
  ['end, one piece gets there', 'ended', 'end.all', { piece: 'worker', place: 'forest', one: true, all: true }],
  ['end, in a row', 'boardRound', 'end.line', { board: 'board', n: 3 }],
  ['end, a board is full', 'boardRound', 'end.full', { board: 'board' }],
  ['end, nobody can do anything', 'cardsPlay', 'end.nobody', {}],
  ['new round, shared places', 'ended', 'round', { when: 'nobody', back: true }],
  ['new round, a board', 'boardRound', 'round', { when: 'nobody', back: true }],
  ['new round, their own place', 'ownRound', 'round', { when: 'nobody', back: true }],
  ['new round, pieces stay: nothing to do after it', 'ownRound', 'round', { when: 'nobody', back: false }],
  ['new round, everyone is finished', 'finishing', 'round', { when: 'done', back: true }],
  ['end, after round 3', 'rounds', 'end.reach', { value: 'round', n: 3, all: true }],
]

interface Written { base: string; runsOut?: boolean; actions: unknown[]; functions: unknown[]; vars: unknown[]; rules: unknown[] }
function built([, base, kind, set, change]: Row): { def: GameDefinition; id: string } {
  const r = addBlock(BASES[base], kind, set as Record<string, Json>)
  if ('error' in r) throw new Error(r.error)
  const c = change ? changeSettings(r.def, r.blockId ?? '', { ...set, ...change }) : r
  if ('error' in c) throw new Error(c.error)
  return { def: c.def, id: r.blockId ?? '' }
}
/** Rows made by an offer rather than a block. */
const absorbedRow = (): Written => {
  const def = absorbed()
  const [b] = blocksOf(def)
  const of = (list: { id: string }[] | undefined, ids: string[] | undefined): unknown[] => (list ?? []).filter(x => ids?.includes(x.id))
  return { base: 'race', actions: of(def.actions, b.owns.actions), functions: of(def.functions, b.owns.functions), vars: of(def.vars, b.owns.vars), rules: of(def.rules, b.owns.rules) }
}
/** Rows whose game may come to a state with nothing to do: nothing in them ends it or passes the turn. */
const RUNS_OUT = [
  'spot, any empty space', 'spot, any space', 'spot, next to one of their own', 'spot, next to any piece, more than one fits', 'spot, a point for each of their own next to it', 'spot, two for each of any piece around it',
  'spot, lose one for each of another player\u2019s next to it', 'spot, a point for each in their place', 'spot, a point for each anyone holds', 'spot, a point for each in a shared place', 'spot, from a shared pile',
  'two costs on one value', 'a move that leaves them finished',
  'play, two places that must match', 'worker, a cost with enough only', 'play, wild that names, two places, only if', 'draw all into a limited place', 'worker, two spots that change values',
  'button, a cost', 'draw one they choose', 'draw one they choose, goes on', 'draw up to 3', 'draw up to 3, goes on', 'draw up to 3 into a limited place', 'draw up to 5', 'draw, ends, stops when empty', 'draw, goes on',
  'draw, goes on, shuffles back', 'draw, goes on, stops when empty', 'draw, named', 'draw, the place it goes to changed', 'end, a board is full', 'end, a hand is empty', 'end, a place is empty',
  'end, every hand is empty', 'end, in a row', 'end, stops drawing', 'paint, a shared piece', 'paint, hex jump', 'paint, hex step', 'paint, jump, free, one', 'paint, jump, goes on', 'paint, jump, must, keeps going',
  'paint, not mirrored', 'paint, second pattern', 'paint, slide', 'paint, slide to 2, takes', 'paint, step', 'paint, step, takes', 'play, any card', 'play, follow the first',
  'play, from a hand to their own place', 'play, goes on', 'play, match all of the last', 'play, match any of the last', 'play, two places', 'play, wild', 'play, wild in a full place',
  'play, wild that names', 'paint, on arriving: a painted kind, jumps too', 'spot, on arriving: a painted kind', 'promote', 'shared to shared, they choose, goes on', 'track, choose, up to', 'track, only, exact', 'track, only, up to', 'track, on arriving: on the last space, up to', 'track, roll, goes on', 'worker from their supply to a spot',
]
function written(row: Row): Written {
  const { def, id } = built(row)
  const owns = blockById(def, id)!.owns
  const of = (list: { id: string }[] | undefined, ids: string[] | undefined): unknown[] => (list ?? []).filter(x => ids?.includes(x.id))
  return { base: row[1], ...(RUNS_OUT.includes(row[0]) ? { runsOut: true } : {}), actions: of(def.actions, owns.actions), functions: of(def.functions, owns.functions), vars: of(def.vars, owns.vars), rules: of(def.rules, owns.rules) }
}
const played = ({ builder: _builder, ...rest }: GameDefinition): unknown => rest

describe('the shapes a block can write', () => {
  for (const [file, rows] of [['moves', ROWS], ['ends', ENDS]] as const) {
    it(`are the ones kept in __shapes__/${file}.json`, () => {
      const used = new Set(rows.map(r => r[1]))
      const extra = file === 'ends' ? [['a roll taken into a track move, a 1 ends the turn', absorbedRow()] as const] : []
      if (extra.length > 0) used.add('race')
      const now = { bases: Object.fromEntries(Object.entries(BASES).filter(([k]) => used.has(k)).map(([k, v]) => [k, played(v)])), rows: Object.fromEntries([...rows.map(r => [r[0], written(r)] as const), ...extra]) }
      expect(Object.keys(now.rows)).toHaveLength(rows.length + extra.length)
      if (process.env.UPDATE_BUILT) {
        mkdirSync(dirname(FILE(file)), { recursive: true })
        writeFileSync(FILE(file), `${JSON.stringify(now, null, 1)}\n`)
      }
      const kept = JSON.parse(readFileSync(FILE(file), 'utf8')) as typeof now
      expect(JSON.stringify(now.bases)).toBe(JSON.stringify(kept.bases))
      for (const [name, row] of Object.entries(now.rows)) expect(JSON.stringify(row, null, 1), name).toBe(JSON.stringify(kept.rows[name], null, 1))
    })
  }
  it('no two blocks own the same id', () => {
    for (const def of [...Object.values(BASES), ...[...ROWS, ...ENDS].map(r => built(r).def), absorbed()]) {
      for (const list of ['actions', 'functions', 'vars', 'rules'] as const) {
        const ids = blocksOf(def).flatMap(b => b.owns[list] ?? [])
        expect(ids).toEqual([...new Set(ids)])
      }
    }
  })
})

/** A die with "if it shows 1, their turn ends", then a pawn moved by the roll: the two become one Roll. */
function absorbed(): GameDefinition {
  const die = add(BASES.race, 'press', { die: 'die', fx: [{ shows: 1, value: '', how: 'end', n: 0 }] })
  const r = offered({ from: 'supply', to: 'track', piece: 'pawn' }, { turn: 'ends', name: '', finish: '', seen: 'public', limit: null })(die)
  if ('error' in r) throw new Error(r.error)
  return r.def
}

describe('defects the architect found', () => {
  it('the round counter is not a total to beat', () => {
    expect(winAnswers({ ...BASES.rounds, vars: [...BASES.rounds.vars, { ...num('score', 0), scope: 'player' as const }] }).map(a => a.label).join()).not.toContain('beats')
  })
  const action = (def: GameDefinition, id: string) => def.actions.find(a => a.id === id)!
  const of = (r: Row) => built(r).def
  const text = (x: unknown): string => JSON.stringify(x)

  it('1: a card from a hand is always chosen', () => {
    const def = of(draw('', {}).concat([{ piece: 'cards', from: 'hand', to: 'discard' }]) as Row)
    expect(def.actions[0].params?.map(p => p.name)).toContain('card')
  })
  it('2: a wild card does everything the move does', () => {
    const def = of(play('', { to: 'discard', also: ['kept'], wildProp: 'rank', wildIs: '7', names: 'suit', fx: [], only: [{ when: 'count(discard) > 0', message: 'x' }] }))
    const wild = action(def, 'cardsPlayWild')
    expect(wild.params?.map(p => p.name)).toContain('to')
    expect(text(wild.require)).toContain('count(discard) > 0')
  })
  it('3: match only tests the place the card goes to', () => {
    expect(text(of(play('', { also: ['kept'] })).actions[0].require)).toContain('to != discard or ')
  })
  it('4: a new round sends pieces back from their own places, and counts one round at a time', () => {
    const rules = text(of(ENDS.find(r => r[0] === 'new round, their own place')!).rules)
    expect(rules).toContain('p.field')
    expect(rules).toContain('if (not any(order, p => canAct(p)))')
  })
  it('5: an absorbed roll leaves no block without its action', () => {
    const def = absorbed()
    expect(blocksOf(def).map(b => b.kind)).toEqual(['move'])
    expect(def.actions.map(a => a.id)).toEqual(['roll', 'pieceMove'].map(x => x.replace('piece', 'pawn')))
    expect(action(def, 'roll').effect).toContain('not (last(dice).face == 1)')
  })
  it('6: drawing up to a number needs something to draw', () => {
    expect(text(of(draw('', { many: 'upto', n: 3 })).actions[0].require)).toContain('count(deck) > 0')
  })
  it('7: two costs on one value are paid from one sum', () => {
    const fx = [{ at: 'forest', value: 'wood', how: 'add', n: -2 }, { at: 'forest', value: 'wood', how: 'add', n: -2 }]
    expect(text(of(['', 'purse', 'move', { piece: 'worker', from: 'supply', to: 'forest', fx }]).actions[0].require)).toContain('>= 4')
  })
})
