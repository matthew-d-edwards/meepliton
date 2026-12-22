import { describe, expect, it } from 'vitest'
import type { GameDefinition } from '../../../../engine/types'
import { setPerPlayer } from '../sheet/pieceFlags'
import { neverOnBoard, placeOn, placementsOf, settlePlacing, sharesStart, startOn, startOnSoleBoard, startOns } from './placing'

const base = (): GameDefinition => ({
  engine: 1, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [],
  zones: [{ id: 'table', label: 'Table', scope: 'shared', visibility: 'public', layout: 'pile' }],
  boards: [{ id: 'b', label: 'Board', generate: { kind: 'grid', rows: 3, cols: 3 } }],
  components: [{ id: 'tokens', zone: 'table', count: 3 }, { id: 'mine', zone: 'table', scope: 'player', count: 2 }],
  phases: [], actions: [], rules: [],
} as unknown as GameDefinition)

describe('a piece that starts in a place of its own', () => {
  it('is in a place for each player when the piece is one for each player', () => {
    const def = base()
    expect(sharesStart(def, 'mine')).toBe(true)
    const r = placeOn(def, { piece: 'mine', owner: 'seat:1', board: 'b', ids: ['0,0'] })
    if ('error' in r) throw new Error(r.error)
    const home = r.def.components.find(c => c.id === 'mine')!.zone
    expect(home).not.toBe('table')
    expect(r.def.zones.find(z => z.id === home)?.scope).toBe('player')
  })

  it('stays a shared place for a shared piece', () => {
    const r = placeOn(base(), { piece: 'tokens', owner: 'none', board: 'b', ids: ['0,0'] })
    if ('error' in r) throw new Error(r.error)
    const home = r.def.components.find(c => c.id === 'tokens')!.zone
    expect(r.def.zones.find(z => z.id === home)?.scope).toBe('shared')
  })
})

describe('a piece that starts on a corner or a side', () => {
  it('is found with space() for a corner and link() for a side, in separate steps', () => {
    const r = placeOn(base(), { piece: 'tokens', owner: 'none', board: 'b', ids: ['v0,0', 'v0,0-v0,1'] })
    if ('error' in r) throw new Error(r.error)
    const text = JSON.stringify(r.def.setup)
    expect(text).toContain('"fn":"space"')
    expect(text).toContain('"fn":"link"')
    expect(Array.isArray(r.def.setup) ? r.def.setup.length : 0).toBe(2)
  })
  it('writes the same single step as before when no side is placed', () => {
    const r = placeOn(base(), { piece: 'tokens', owner: 'none', board: 'b', ids: ['0,0', 'v0,0'] })
    if ('error' in r) throw new Error(r.error)
    expect(JSON.stringify(r.def.setup)).not.toContain('"fn":"link"')
    expect(Array.isArray(r.def.setup) ? r.def.setup.length : 0).toBe(1)
  })
})

describe('a board each player has', () => {
  const mats = (): GameDefinition => ({ ...base(), boards: [{ id: 'mat', label: 'Mat', scope: 'player', generate: { kind: 'grid', rows: 2, cols: 2 } }] } as unknown as GameDefinition)
  it('takes a seat\'s pieces onto that seat\'s own copy', () => {
    const r = placeOn(mats(), { piece: 'mine', owner: 'each', board: 'mat', ids: ['0,0'] })
    if ('error' in r) throw new Error(r.error)
    const text = JSON.stringify(r.def.setup)
    expect(text).toContain('"prop":"mat"')
  })
  it('does not take a shared piece', () => {
    expect('error' in placeOn(mats(), { piece: 'tokens', owner: 'none', board: 'mat', ids: ['0,0'] })).toBe(true)
  })
})

describe('pieces starting on a board', () => {
  const race = (): GameDefinition => ({
    ...base(), boards: [{ id: 'track', label: 'Track', generate: { kind: 'track', count: 10 } }],
    components: [{ id: 'piece', zone: 'table', scope: 'player', count: 1 }, { id: 'die', zone: 'table', count: 1, props: { sides: 6 } }],
    actions: [{ id: 'go', label: 'Go', effect: 'for p in filter(flatten(spaces(track)), p => p.owner == me) { move(p, space(track, "3")) }' }],
  } as unknown as GameDefinition)

  it('offers each piece the first space of each board, never a die', () => {
    expect(startOns(race()).map(s => `${s.piece}@${s.board}:${s.space}`)).toEqual(['piece@track:0'])
  })

  it('puts a new per-player piece on the only board, and stops offering it', () => {
    const d = startOnSoleBoard(race(), 'piece')
    expect(placementsOf(d).map(p => `${p.piece}@${p.board}:${p.at}`)).toEqual(['piece@track:0'])
    expect(startOns(d)).toEqual([])
  })

  it('leaves a game with two boards alone', () => {
    const d = { ...race(), boards: [...race().boards!, { id: 'b2', label: 'B2', generate: { kind: 'track', count: 4 } }] } as GameDefinition
    expect(startOnSoleBoard(d, 'piece')).toBe(d)
  })

  it('says when a move uses your pieces on a board that no piece ever gets onto, and the fix clears it', () => {
    const d = race()
    expect(neverOnBoard(d)).toEqual([{ piece: 'piece', board: 'track', space: '0' }])
    const r = startOn(d, neverOnBoard(d)[0])
    if ('error' in r) throw new Error(r.error)
    expect(neverOnBoard(r.def)).toEqual([])
  })
})

describe('a piece whose kind changes after it was put on a board', () => {
  it('has its spaces follow it, so the start never takes from the place it left', () => {
    const put = placeOn(base(), { piece: 'tokens', owner: 'none', board: 'b', ids: ['0,0'] })
    if ('error' in put) throw new Error(put.error)
    const each = settlePlacing(setPerPlayer(put.def, 'tokens', true), 'tokens')
    const p = placementsOf(each).filter(x => x.piece === 'tokens')
    expect(p.map(x => x.owner)).toEqual(['each'])
    const zone = each.components.find(c => c.id === 'tokens')!.zone
    expect(JSON.stringify(each.setup)).toContain(`"prop":"${zone}"`)
    const back = settlePlacing(setPerPlayer(each, 'tokens', false), 'tokens')
    expect(placementsOf(back).map(x => x.owner)).toEqual(['none'])
  })
})

describe('a start that no longer matches its piece', () => {
  it('is a problem with a fix, and the fix makes it match', async () => {
    const { ownProblems, applyFix } = await import('../problemWords')
    const put = placeOn(base(), { piece: 'tokens', owner: 'none', board: 'b', ids: ['0,0'] })
    if ('error' in put) throw new Error(put.error)
    const stale = setPerPlayer(put.def, 'tokens', true)
    const p = ownProblems(stale).find(x => x.code === 'start-out-of-date')
    expect(p?.fix?.kind).toBe('settle')
    const fixed = applyFix(stale, p!)
    expect(fixed && ownProblems(fixed.def).some(x => x.code === 'start-out-of-date')).toBe(false)
    expect(ownProblems(put.def).some(x => x.code === 'start-out-of-date')).toBe(false)
  })
})
