import { describe, expect, it } from 'vitest'
import type { GameDefinition, Script } from '../../../../engine/types'
import { buildFlow } from './flowModel'
import { canSetNext, readNext, setNext, withGoto } from './nextModel'

const game = (phases: unknown[], actions: unknown[] = []): GameDefinition => ({ schemaVersion: 5, meta: { name: 'B', description: '', minPlayers: 2, maxPlayers: 2 }, components: [], zones: [], vars: [], actions, phases }) as unknown as GameDefinition
const ph = (id: string, extra: Record<string, unknown> = {}) => ({ id, label: id.toUpperCase(), active: 'current', actions: [], ...extra })
const read = (d: GameDefinition, id: string) => readNext(d, buildFlow(d), id)

describe('readNext', () => {
  it('says none for a step the game does not have', () => {
    const d = game([ph('a')])
    expect(read(d, 'zzz')).toEqual({ kind: 'none' })
  })
  it('reads a single literal goto as one editable way on', () => {
    const d = game([ph('a', { rules: [{ on: 'entered', do: 'goto("b");' }] }), ph('b', { rules: [{ on: 'entered', do: 'goto("a");' }] })])
    expect(read(d, 'a')).toEqual({ kind: 'one', to: 'b', editable: true })
  })
  it('reads two different targets as many, in the order found, without repeats', () => {
    const d = game([ph('a', { rules: [{ on: 'entered', do: 'goto("b"); goto("c"); goto("b");' }] }), ph('b', { rules: [{ on: 'entered', do: 'goto("a");' }] }), ph('c', { rules: [{ on: 'entered', do: 'goto("a");' }] })])
    const r = read(d, 'a')
    expect(r.kind).toBe('many')
    if (r.kind === 'many') expect([...r.to].sort()).toEqual(['b', 'c'])
  })
  it('says the game ends for a step that only ends the game', () => {
    const d = game([ph('a', { rules: [{ on: 'entered', do: 'endGame();' }] })])
    expect(read(d, 'a').kind).toBe('end')
  })
  it('says back for a step that leaves to the one before', () => {
    const d = game([ph('a', { rules: [{ on: 'entered', do: 'enter("b");' }] }), ph('b', { rules: [{ on: 'entered', do: 'leave();' }] })])
    expect(read(d, 'b').kind).toBe('back')
  })
  it('does not call a worked-out target a literal one', () => {
    const d = game([ph('a', { rules: [{ on: 'entered', do: 'goto(pick());' }] }), ph('b')])
    expect(read(d, 'a').kind).toBe('rule')
  })
  it('is not editable when a target is on an add-on game (only part of its steps are known)', () => {
    const d = { ...game([ph('a', { rules: [{ on: 'entered', do: 'goto("b");' }] }), ph('b')]), extends: 'base' } as GameDefinition
    const r = read(d, 'a')
    expect(r.kind === 'one' && r.editable).toBe(false)
  })
  it('is not editable when another step shares the same goto', () => {
    // The shared move is used by both steps, so rewriting its goto would change the other step too.
    const d = game(
      [ph('a', { actions: ['go'] }), ph('b', { actions: ['go'] }), ph('c')],
      [{ id: 'go', label: 'Go', params: [], require: [], effect: 'goto("c");' }],
    )
    const ra = read(d, 'a')
    expect(ra.kind).toBe('one')
    if (ra.kind === 'one') expect(ra.editable).toBe(false)
    expect(setNext(d, 'a', 'b')).toBeNull()
  })
})

describe('setNext', () => {
  const two = (): GameDefinition => game([ph('a', { rules: [{ on: 'entered', do: 'goto("b");' }] }), ph('b', { rules: [{ on: 'entered', do: 'goto("a");' }] }), ph('c')])
  it('rewrites the one literal goto in place', () => {
    const out = setNext(two(), 'a', 'c')
    expect(out?.phases[0].rules?.[0].do).toBe('goto("c");')
    expect(out?.phases[1].rules?.[0].do).toBe('goto("a");')
  })
  it('does not change the definition it was given', () => {
    const d = two()
    const before = JSON.stringify(d)
    setNext(d, 'a', 'c')
    expect(JSON.stringify(d)).toBe(before)
  })
  it('refuses a target that is not a step, and a step that is not there', () => {
    expect(setNext(two(), 'a', 'nope')).toBeNull()
    expect(setNext(two(), 'nope', 'c')).toBeNull()
  })
  it('refuses on an add-on game', () => {
    expect(setNext({ ...two(), extends: 'base' } as GameDefinition, 'a', 'c')).toBeNull()
  })
  it('refuses a step with several ways on, and one that ends the game', () => {
    const many = game([ph('a', { rules: [{ on: 'entered', do: 'goto("b"); goto("c");' }] }), ph('b'), ph('c')])
    expect(setNext(many, 'a', 'c')).toBeNull()
    expect(setNext(game([ph('a', { rules: [{ on: 'entered', do: 'endGame();' }] }), ph('b')]), 'a', 'b')).toBeNull()
  })
  it('adds a goto to the one move of a step that has no way on', () => {
    const d = game([ph('a', { actions: ['go'] }), ph('b', { rules: [{ on: 'entered', do: 'goto("a");' }] })], [{ id: 'go', label: 'Go', params: [], require: [], effect: 'log("x");' }])
    const out = setNext(d, 'a', 'b')
    expect(out?.actions[0].effect).toBe('log("x");\ngoto("b");')
  })
  it('refuses a step with two moves and no way on', () => {
    const d = game([ph('a', { actions: ['x', 'y'] }), ph('b')], [{ id: 'x', effect: '' }, { id: 'y', effect: '' }])
    expect(setNext(d, 'a', 'b')).toBeNull()
  })
})

describe('canSetNext', () => {
  const acts = [{ id: 'go', label: 'Go', params: [], require: [], effect: '' }]
  it('is true for a step with no moves', () => {
    const d = game([ph('a')])
    expect(canSetNext(d, d.phases[0])).toBe(true)
  })
  it('is true for one move that only this step uses', () => {
    const d = game([ph('a', { actions: ['go'] }), ph('b')], acts)
    expect(canSetNext(d, d.phases[0])).toBe(true)
  })
  it('is false when two steps share the move, when the move does not exist, or when there are several', () => {
    const shared = game([ph('a', { actions: ['go'] }), ph('b', { actions: ['go'] })], acts)
    expect(canSetNext(shared, shared.phases[0])).toBe(false)
    const ghost = game([ph('a', { actions: ['missing'] })], acts)
    expect(canSetNext(ghost, ghost.phases[0])).toBe(false)
    const two = game([ph('a', { actions: ['go', 'go2'] })], acts)
    expect(canSetNext(two, two.phases[0])).toBe(false)
  })
})

describe('withGoto', () => {
  it('starts a text script with the goto when it is empty or missing', () => {
    expect(withGoto(undefined, 'b')).toBe('goto("b");')
    expect(withGoto('', 'b')).toBe('goto("b");')
    expect(withGoto('  \n', 'b')).toBe('goto("b");')
  })
  it('adds the goto on a new line after a text script, dropping trailing space', () => {
    expect(withGoto('log("x");  \n', 'b')).toBe('log("x");\ngoto("b");')
  })
  it('adds a goto step to a script written as steps', () => {
    const steps: Script = [{ op: 'do', fn: 'log', args: [{ op: 'lit', value: 'x' }] }]
    const out = withGoto(steps, 'b')
    expect(out).toEqual([...steps, { op: 'do', fn: 'goto', args: [{ op: 'lit', value: 'b' }] }])
    expect(steps).toHaveLength(1)
  })
  it('quotes ids safely', () => {
    expect(withGoto('', 'a"b')).toBe('goto("a\\"b");')
  })
})
