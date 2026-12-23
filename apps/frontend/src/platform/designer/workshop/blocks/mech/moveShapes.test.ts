// Every shape a move block can write, one row per setting value and per pair of settings that interact. The text is kept in
// __shapes__/moves.json and must not change by accident (write it with `UPDATE_BUILT=1`); the engine validates and plays each
// (MoveShapesTests.cs).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { GameDefinition, Json } from '../../../../../engine/types'
import { resolveSpaces } from '../../boardEdit/tools'
import { addBlock, blockById } from '../blockModel'
import type { Settings } from '../types'

const FILE = join(dirname(fileURLToPath(import.meta.url)), '../../__shapes__/moves.json')

const game = (more: object): GameDefinition => ({
  schemaVersion: 5, meta: { name: 'Shapes', minPlayers: 2, maxPlayers: 3, teams: 'none' },
  components: [], zones: [], vars: [], functions: [], rules: [], actions: [], setup: '',
  phases: [{ id: 'play', label: 'Play', active: 'current', prompt: '', actions: [] }], view: {}, ...more,
}) as unknown as GameDefinition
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

const dice = (n: number, face = 0) => ({ id: 'die', zone: 'dice', items: Array.from({ length: n }, (_, i) => ({ id: `die${i + 1}`, props: { sides: 6 } })), vars: [{ id: 'face', initial: face }] })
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

const PLAY = { piece: 'cards', from: 'hand', to: 'discard', which: 'choose', match: ['suit', 'rank'], any: 'any', at: 'last', ifCan: false, wildProp: '', wildIs: '', names: '', endsTurn: true }
const BASES: Record<string, GameDefinition> = {
  cards: cardTable, cardsPlay: add(cardTable, 'move', PLAY), tokens: tokenTable, workers: workerTable,
  race: race(), loop: race({ loop: true }), dice2: race({ n: 2 }), started: race({ started: true }), sharedRace: race({ shared: true }), thrown: race({ face: 3 }),
  grid: board('grid'), hex: board('hex'), gridShared: board('grid', true),
}

BASES.gridMoved = add(BASES.grid, 'verb.move', { piece: 'man', board: 'board', offs: [[-1, 0]], mode: 'step', endsTurn: true })

type Row = [name: string, base: string, kind: string, set: Settings]
const draw = (name: string, set: Settings, base = 'cards'): Row => [name, base, 'move', { from: 'deck', to: 'hand', endsTurn: true, ...set }]
const play = (name: string, set: Settings): Row => [name, 'cards', 'move', { ...PLAY, ...set }]
const track = (name: string, set: Settings, base = 'race'): Row => [name, base, 'move', { piece: 'pawn', from: 'supply', to: 'track', which: 'choose', how: 'roll', die: 'die', rollFirst: true, n: 2, past: 'stop', land: 'nothing', endsTurn: true, ...set }]
const paint = (name: string, set: Settings, base = 'grid'): Row => [name, base, 'verb.move', { piece: 'man', board: 'board', offs: [[-1, 0], [-1, 1]], flag: '', flagOffs: [], mode: 'step', onto: 'empty', capture: 'none', must: true, chain: true, taken: 'out', endsTurn: true, mirror: true, ...set }]

export const ROWS: Row[] = [
  draw('draw, ends, passes when empty', {}),
  draw('draw, goes on', { endsTurn: false }),
  draw('draw, goes on, shuffles back', { endsTurn: false, empty: 'discard' }),
  draw('draw, goes on, stops when empty', { endsTurn: false, empty: 'stop' }),
  draw('draw, ends, stops when empty', { empty: 'stop' }),
  draw('draw, ends, shuffles back', { empty: 'discard' }),
  draw('draw up to 3', { many: 'upto', n: 3 }),
  draw('draw up to 3, goes on', { many: 'upto', n: 3, endsTurn: false }),
  draw('draw one they choose', { from: 'market', which: 'choose' }),
  draw('draw one they choose, goes on', { from: 'market', which: 'choose', endsTurn: false }),
  draw('draw all', { from: 'market', which: 'all' }),
  draw('draw only if stuck', { onlyStuck: true }, 'cardsPlay'),
  draw('draw tokens', { from: 'bank', to: 'purse' }, 'tokens'),
  draw('draw, named', { name: 'Hit', endsTurn: false }),
  play('play, match any of the last', {}),
  play('play, match all of the last', { any: 'all' }),
  play('play, follow the first', { match: ['suit'], at: 'first', ifCan: true }),
  play('play, any card', { match: [] }),
  play('play, wild', { wildProp: 'rank', wildIs: '7' }),
  play('play, wild that names', { wildProp: 'rank', wildIs: '7', names: 'suit' }),
  play('play, goes on', { endsTurn: false }),
  draw('draw up to 5', { many: 'fill', n: 5, endsTurn: false }),
  play('play, from a hand to their own place', { to: 'kept', match: [] }),
  ['worker from their supply to a spot', 'workers', 'move', { piece: 'worker', from: 'supply', to: 'forest', which: 'choose' }],
  draw('shared to shared, the top one', { from: 'deck', to: 'discard' }),
  draw('shared to shared, they choose, goes on', { from: 'market', to: 'discard', which: 'choose', endsTurn: false }),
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
  track('track, roll, goes on', { endsTurn: false }),
  track('track, a shared piece', { which: 'top' }, 'sharedRace'),
  paint('paint, step', {}),
  paint('paint, step, takes', { onto: 'foe' }),
  paint('paint, jump, must, keeps going', { capture: 'jump' }),
  paint('paint, jump, free, one', { capture: 'jump', must: false, chain: false }),
  paint('paint, jump, goes on', { capture: 'jump', endsTurn: false }),
  paint('paint, slide', { mode: 'slide' }),
  paint('paint, slide to 2, takes', { mode: 'slide', range: 2, onto: 'foe' }),
  paint('paint, second pattern', { flag: 'king', flagOffs: [[1, 0]] }),
  paint('paint, not mirrored', { mirror: false }),
  paint('paint, a shared piece', {}, 'gridShared'),
  paint('paint, hex step', { offs: ['nw', 'ne'] }, 'hex'),
  paint('paint, hex jump', { offs: ['nw', 'ne', 'w'], capture: 'jump' }, 'hex'),
  ['promote', 'gridMoved', 'verb.promote', { piece: 'man', board: 'board', flag: 'king' }],
]

interface Written { base: string; actions: unknown[]; functions: unknown[]; vars: unknown[]; rules: unknown[] }
function written([, base, kind, set]: Row): Written {
  const r = addBlock(BASES[base], kind, set as Record<string, Json>)
  if ('error' in r) throw new Error(r.error)
  const owns = blockById(r.def, r.blockId ?? '')!.owns
  const of = (list: { id: string }[] | undefined, ids: string[] | undefined): unknown[] => (list ?? []).filter(x => ids?.includes(x.id))
  return { base, actions: of(r.def.actions, owns.actions), functions: of(r.def.functions, owns.functions), vars: of(r.def.vars, owns.vars), rules: of(r.def.rules, owns.rules) }
}
const played = ({ builder: _builder, ...rest }: GameDefinition): unknown => rest

describe('the shapes a move can write', () => {
  it('are the ones kept in __shapes__/moves.json', () => {
    const now = { bases: Object.fromEntries(Object.entries(BASES).map(([k, v]) => [k, played(v)])), rows: Object.fromEntries(ROWS.map(r => [r[0], written(r)])) }
    expect(Object.keys(now.rows)).toHaveLength(ROWS.length)
    if (process.env.UPDATE_BUILT) {
      mkdirSync(dirname(FILE), { recursive: true })
      writeFileSync(FILE, `${JSON.stringify(now, null, 1)}\n`)
    }
    const kept = JSON.parse(readFileSync(FILE, 'utf8')) as typeof now
    expect(JSON.stringify(now.bases)).toBe(JSON.stringify(kept.bases))
    for (const [name, row] of Object.entries(now.rows)) expect(JSON.stringify(row, null, 1), name).toBe(JSON.stringify(kept.rows[name], null, 1))
  })
})
