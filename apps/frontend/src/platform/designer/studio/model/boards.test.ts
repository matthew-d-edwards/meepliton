import { describe, expect, it } from 'vitest'
import type { ActionDef } from '../../../../engine/types'
import { call, get, ref } from './ast'
import { boardAt, startsOf } from './boards'
import { readWhere, tested, writeWhere, written, type Cond, type Line, type Test } from './lines'
import { addBoard, addKind, addMethod, addProperty, blank, paint, properties, remove, resizeBoard, rowsOf, setPick, startIn, type Def } from './objects'

const spaces = call('spaces', ref('b'))
const action: ActionDef = { id: 'go', label: 'Go', params: [{ name: 'this', from: ref('b') }, { name: 'target', from: spaces }], effect: [] }
type Rel = Extract<Test, { t: 'near' }>['rel']
const theirs = { player: ref('me'), board: 'b' }
const of = { of: call('spaceOf', ref('this')) }
const EXTRA: Record<Rel, Partial<Extract<Test, { t: 'near' }>>> = {
  side: of, around: of, line: of, diagonal: of, painted: { ...of, offsets: ['-2,0', '1,1'] }, forward: { ...of, ...theirs }, clear: of,
  top: {}, bottom: {}, left: {}, right: {}, far: theirs,
}
const RELS = Object.keys(EXTRA) as Rel[]
const near = (rel: Rel): Test => ({ t: 'near', rel, space: ref('target'), offsets: [], ...EXTRA[rel] })
const empty: Test = { t: 'cmp', left: call('count', ref('target')), op: '==', right: 0 }

describe('the spaces a method may pick', () => {
  it('reads back every way a space is from a piece, alone and joined', () => {
    for (const rel of RELS) for (const join of ['and', 'or'] as const) for (const tests of [[near(rel)], [near(rel), empty], [empty, near(rel)]]) {
      const lines: Line[] = [{ kind: 'where', cond: { join: tests.length > 1 ? join : 'and', tests } }]
      expect(readWhere(writeWhere(action, lines, spaces))).toEqual(lines)
    }
  })

  it('is every space when nothing is asked', () => {
    const made = writeWhere(action, [{ kind: 'where', cond: { join: 'and', tests: [] } }], spaces)
    expect(made.params![1]!.from).toEqual(spaces)
    expect(readWhere(made)).toEqual([])
  })

  it('leaves out a test that is not finished, and only that one', () => {
    const half: Test = { t: 'near', rel: 'painted', space: ref('target'), of: call('spaceOf', ref('this')), offsets: [] }
    expect(written([{ kind: 'where', cond: { join: 'and', tests: [empty, half] } }])).toEqual([{ kind: 'where', cond: { join: 'and', tests: [empty] } }])
  })
})

it('a test inside "any" with nothing ticked is not finished', () => {
  const cond = (of: string[]): Cond => ({ join: 'and', tests: [{ t: 'any', not: false, set: ref('players'), where: { join: 'and', tests: [{ t: 'oneOf', value: get(ref('x'), 'colour'), of }] } }] })
  expect(tested(cond([]))).toBe(false)
  expect(tested(cond(['Red']))).toBe(true)
  const counted: Cond = { join: 'and', tests: [{ t: 'count', set: ref('players'), where: cond([]), op: '>', right: 1 }] }
  expect(tested(counted)).toBe(false)
})

describe('a board', () => {
  const base = (): Def => {
    let def = addBoard(blank('B'), { name: 'Yard', rows: 3, cols: 3 })
    def = addProperty(def, { kind: 'yard', name: 'Wet', type: 'yesno' })
    def = addKind(def, { name: 'Man' })
    return startIn(def, { kind: 'man', place: 'yard', each: true })
  }
  const starts = (def: Def) => startsOf(def.components[0]!.items![0]!)

  it('gives each seat its own corner', () => {
    expect(starts(base())).toEqual(['yard@0,0', 'yard@2,2', 'yard@0,2', 'yard@2,0'])
  })

  it('keeps what is painted when it grows, and moves a piece off a square that is gone', () => {
    const painted = paint(base(), { board: 'yard', prop: 'wet', value: true, on: ['1,1'] })
    const grown = resizeBoard(painted, { id: 'yard', rows: 4, cols: 4 }).def
    expect(rowsOf(grown, 'yard').filter(r => r['wet'] === true)).toHaveLength(1)
    expect(boardAt(grown, 'yard')!.spaces!.find(s => s.id === '1,1')!.props['wet']).toBe(true)
    const shrunk = resizeBoard(base(), { id: 'yard', rows: 2, cols: 2 }).def
    expect(new Set(starts(shrunk)).size).toBe(4)
    expect(starts(shrunk).every(k => /@[01],[01]$/.test(k!))).toBe(true)
  })

  it('has properties that are painted and ones that change', () => {
    const def = addProperty(base(), { kind: 'yard', name: 'Heat', type: 'number', changes: true })
    expect(properties(def, { on: 'place', id: 'yard' }).map(p => [p.name, p.fixed])).toEqual([['Wet', true], ['Heat', false]])
  })

  it('cannot be deleted while pieces start on it, and the second pick is taken off only when unused', () => {
    expect(remove(base(), { target: { on: 'place', id: 'yard' } })).toEqual({ uses: ['Man starts here'] })
    const def = addMethod(base(), { on: { on: 'piece', id: 'man' }, name: 'Go', from: 'yard' })
    const to = setPick(def, { method: 'go', pick: 'target', place: 'yard' })
    if ('uses' in to) throw new Error()
    const off = setPick(to.def, { method: 'go', pick: 'target', place: '' })
    expect('def' in off && off.def.actions[0]!.params).toHaveLength(1)
  })
})
