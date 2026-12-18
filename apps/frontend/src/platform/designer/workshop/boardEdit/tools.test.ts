import { describe, expect, it } from 'vitest'
import type { BoardDef, GameDefinition } from '../../../../engine/types'
import { previewGenerator } from '../../boardGen'
import { OFF_BRUSH, ERASE_BRUSH, paintBoard, resolveSpaces, setCornersAndSides, withCorners, withSides, fits } from './tools'

const hex = (extra: object = {}): BoardDef => ({ id: 'b', generate: { kind: 'hex', rows: 5, cols: 5, ...extra } } as BoardDef)

describe('corners and sides in the preview', () => {
  it('match the engine: a 5 x 5 hex board has 70 corners and 94 sides', () => {
    const p = previewGenerator({ kind: 'hex', rows: 5, cols: 5, corners: true, sides: true })
    expect(p.spaces).toHaveLength(25)
    expect(p.corners).toHaveLength(70)
    expect(p.sides).toHaveLength(94)
    expect(p.spaceCount).toBe(95)
    expect(p.corners[0].outline).toBe('point')
    expect(p.corners[0].props).toEqual({ corner: true })
  })
  it('number a grid by its lattice and put each corner on the cell outline', () => {
    const p = previewGenerator({ kind: 'grid', rows: 2, cols: 2, corners: true, sides: true })
    expect(p.corners.map(c => c.id)).toEqual(['v0,0', 'v0,1', 'v0,2', 'v1,0', 'v1,1', 'v1,2', 'v2,0', 'v2,1', 'v2,2'])
    expect(p.sides).toHaveLength(12)
    expect(p.sides[0]).toMatchObject({ id: 'v0,0-v0,1', from: 'v0,0', to: 'v0,1', kind: 'side' })
    const mid = p.corners.find(c => c.id === 'v1,1')!
    expect([mid.x, mid.y]).toEqual([50, 50])
    expect(mid.w).toBe(15)
    expect(p.cellsAt.get('v1,1')).toEqual(['0,0', '0,1', '1,0', '1,1'])
  })
  it('put the first hex corner at the top of the first cell', () => {
    const p = previewGenerator({ kind: 'hex', rows: 1, cols: 1, corners: true })
    expect(p.corners).toHaveLength(6)
    const top = p.corners.find(c => c.id === 'v0,1')!
    const cell = p.spaces[0]
    expect(top.x).toBeCloseTo(cell.x, 1)
    expect(top.y).toBe(0)
  })
  it('count against the 400-space limit', () => {
    expect(fits({ kind: 'grid', rows: 13, cols: 13, corners: true })).toBe(true)
    expect(fits({ kind: 'grid', rows: 14, cols: 14, corners: true })).toBe(false)
    expect(fits({ kind: 'grid', rows: 14, cols: 14 })).toBe(true)
  })
})

describe('the Off brush', () => {
  it('writes a real hole on a generated space, and nothing else', () => {
    const b = paintBoard(hex(), ['0,4'], OFF_BRUSH)
    expect(b.spaces).toEqual([{ id: '0,4', off: true }])
    expect(resolveSpaces(b).spaces.find(s => s.id === '0,4')?.off).toBe(true)
  })
  it('only hides a space that was written by hand', () => {
    const board = { id: 'b', spaces: [{ id: 'a', x: 10, y: 10 }] } as BoardDef
    expect(paintBoard(board, ['a'], OFF_BRUSH).spaces).toEqual([{ id: 'a', x: 10, y: 10, outline: 'none' }])
  })
  it('is undone by Clear or by painting, and drops the hole entry', () => {
    const off = paintBoard(hex(), ['0,4'], OFF_BRUSH)
    expect(paintBoard(off, ['0,4'], ERASE_BRUSH).spaces).toBeUndefined()
    const painted = paintBoard(off, ['0,4'], { id: 'k', label: 'k', kind: 'k', color: 'red' })
    expect(painted.spaces).toEqual([{ id: '0,4', color: 'red', props: { shade: 'k' } }])
  })
  it('leaves a board opened but not painted exactly as it was', () => {
    const old = { id: 'b', generate: { kind: 'grid', rows: 3, cols: 3 }, spaces: [{ id: '0,0', outline: 'none' }] } as BoardDef
    const before = JSON.stringify(old)
    resolveSpaces(old)
    expect(JSON.stringify(old)).toBe(before)
    expect(resolveSpaces(old).spaces[0].off).toBe(false)
    expect(resolveSpaces(old).spaces[0].outline).toBe('none')
  })
  it('takes corners that no remaining cell has away with the cell', () => {
    const board = { id: 'b', generate: { kind: 'grid', rows: 1, cols: 2, corners: true, sides: true }, spaces: [{ id: '0,1', off: true }] } as unknown as BoardDef
    const r = resolveSpaces(board)
    expect(r.extras.filter(x => x.type === 'corner').map(x => x.id)).toEqual(['v0,0', 'v0,1', 'v1,0', 'v1,1'])
    expect(r.extras.filter(x => x.type === 'side')).toHaveLength(4)
  })
})

describe('turning corners and sides on and off', () => {
  it('writes them after cols and diagonals, and sides need corners', () => {
    const g = withSides(withCorners({ kind: 'grid', rows: 2, cols: 2, diagonals: true }, true), true)
    expect(Object.keys(g)).toEqual(['kind', 'rows', 'cols', 'diagonals', 'corners', 'sides'])
    expect(withSides({ kind: 'hex', rows: 2, cols: 2 }, true)).toEqual({ kind: 'hex', rows: 2, cols: 2 })
    expect(withCorners(g, false)).toEqual({ kind: 'grid', rows: 2, cols: 2, diagonals: true })
  })
  it('takes the pieces that started on a corner off when corners go', () => {
    const def = {
      engine: 1, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [],
      zones: [{ id: 'supply', scope: 'shared', visibility: 'public' }],
      components: [{ id: 'hut', zone: 'supply', count: 4 }], phases: [], actions: [], rules: [],
      boards: [hex({ corners: true, sides: true })],
    } as unknown as GameDefinition
    const r = setCornersAndSides(def, 'b', { sides: false })
    expect(r?.def.boards?.[0].generate).toEqual({ kind: 'hex', rows: 5, cols: 5, corners: true })
    expect(setCornersAndSides(def, 'b', { corners: false })?.def.boards?.[0].generate).toEqual({ kind: 'hex', rows: 5, cols: 5 })
    expect(setCornersAndSides({ ...def, boards: [hex()] }, 'b', { sides: true })).toBeNull()
  })
})
