import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../../scripts/exampleGames'
import type { GameDefinition, Stmt } from '../../../../engine/types'
import type { Settings } from './types'
import { addBlock, blocksOf, changeSettings, detachBlock, isSetupTextError, removalRisk, removeBlock } from './blockModel'

// A move that fills a hand up to five.
const FILL = { from: 'deck', to: 'hand', which: 'top', many: 'fill', n: 5 }
function table(): GameDefinition {
  const d = structuredClone(loadExampleFiles().get('crazy-eights') as GameDefinition)
  return { ...d, vars: [], functions: [], rules: [], actions: [], setup: '', prompts: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] }
}
// A game with a board and pieces: the 'place' block writes a start step.
const board = (): GameDefinition => {
  const d = structuredClone(loadExampleFiles().get('checkers') as GameDefinition)
  return { ...d, vars: [], functions: [], rules: [], actions: [], setup: '', prompts: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] }
}
// A shared spot and a score, which the "everyone has played" rule needs.
const trick = (): GameDefinition => {
  const d = table()
  return { ...d, zones: [...d.zones, { id: 'spot', label: 'Spot', scope: 'shared', visibility: 'public', layout: 'row' }], vars: [{ id: 'score', label: 'Score', scope: 'player', initial: 0 }], components: d.components.map(c => ({ ...c, product: { ...(c.product ?? {}), strength: [1] } })) }
}
const PLACE = { piece: 'men', owner: 'seat:1', board: 'grid', at: ['r1c1', 'r1c3'] }
const add = (def: GameDefinition, kind: string, steps?: Stmt[], set?: Settings): { def: GameDefinition; id: string } => {
  const r = addBlock(steps ? { ...def, setup: steps } : def, kind, set)
  if ('error' in r) throw new Error(r.error)
  return { def: r.def, id: r.blockId as string }
}

describe('removing a block', () => {
  it('is one tap when nothing was edited and nothing else reads what it made', () => {
    const a = add(table(), 'move', undefined, FILL)
    expect(removalRisk(a.def, blocksOf(a.def)[0])).toBeNull()
  })
  it('is not one tap for a block edited by hand', () => {
    const a = add(table(), 'move', undefined, FILL)
    const edited = { ...a.def, actions: a.def.actions.map(x => ({ ...x, label: 'Mine' })) }
    expect(removalRisk(edited, blocksOf(edited)[0])).toBe('edited')
  })
  it('is not one tap when a hand-written rule reads a value the block made', () => {
    const a = add(trick(), 'mech.fill')
    const owned = blocksOf(a.def)[0].owns.vars?.[0] as string
    const used = { ...a.def, rules: [...(a.def.rules ?? []), { id: 'mine', on: 'always', if: `${owned} == 1`, do: 'log("x");' }] } as unknown as GameDefinition
    expect(removalRisk(used, blocksOf(used)[0])).toBe('used')
  })
  it('Detach keeps what the block wrote and drops the block', () => {
    const a = add(trick(), 'mech.fill')
    const r = detachBlock(a.def, a.id)
    if ('error' in r) throw new Error(r.error)
    expect(blocksOf(r.def)).toEqual([])
    expect(r.def.vars.length).toBe(a.def.vars.length)
  })
})

describe('changing a block keeps its move where it stood in the step', () => {
  it('between two hand-made moves it stays between them', () => {
    const a = add(table(), 'move', undefined, FILL)
    const mine = blocksOf(a.def)[0].owns.actions as string[]
    const hand = (id: string): GameDefinition['actions'][number] => ({ id, label: id, params: [], require: [], effect: '' }) as unknown as GameDefinition['actions'][number]
    const def: GameDefinition = { ...a.def, actions: [hand('first'), ...a.def.actions, hand('last')], phases: [{ ...a.def.phases[0], actions: ['first', ...mine, 'last'] }] }
    const r = changeSettings(def, a.id, { ...blocksOf(def)[0].set })
    if ('error' in r) throw new Error(r.error)
    expect(r.def.phases[0].actions).toEqual(['first', ...(blocksOf(r.def)[0].owns.actions as string[]), 'last'])
  })
})

describe('blocks on a game whose start steps are text', () => {
  const text = (): GameDefinition => ({ ...board(), setup: 'log("hello");' })
  it('asks for the text to be read into steps first', () => {
    const r = addBlock(text(), 'place', PLACE)
    expect('error' in r && isSetupTextError(r)).toBe(true)
  })
  it('adds to the steps once they are read, keeping what was there', () => {
    const steps: Stmt[] = [{ op: 'do', fn: 'log', args: [{ op: 'lit', value: 'hello' }] }]
    const a = add(text(), 'place', steps, PLACE)
    expect(Array.isArray(a.def.setup) && a.def.setup.length).toBeGreaterThan(1)
    expect(JSON.stringify(a.def.setup)).toContain('hello')
  })
  it('says so when the steps it wrote were turned back into text', () => {
    const steps: Stmt[] = []
    const a = add(board(), 'place', steps, PLACE)
    const asText = { ...a.def, setup: 'move(last(me.reserve), space(grid, "r1c1"));' }
    expect(removalRisk(asText, blocksOf(asText)[0])).toBe('edited')
    const r = removeBlock(asText, a.id)
    if ('error' in r) throw new Error(r.error)
    expect(r.message).toMatch(/start steps/i)
  })
})

describe('block removal and detach: edges', () => {
  it('says the block is gone for an id it does not have', () => {
    const d = table()
    expect(detachBlock(d, 'nope')).toEqual({ error: 'That block is not here any more.' })
    expect(removeBlock(d, 'nope')).toEqual({ error: 'That block is not here any more.' })
  })
  it('Detach leaves the block list without that block and does not touch the others', () => {
    const a = add(trick(), 'mech.fill')
    const b = add(a.def, 'move', undefined, FILL)
    const r = detachBlock(b.def, a.id)
    if ('error' in r) throw new Error(r.error)
    expect(blocksOf(r.def).map(x => x.id)).toEqual([b.id])
    expect(r.message).toMatch(/plain rules/)
  })
  it('a detached block is no longer reported as owning anything, so nothing reads as used', () => {
    const a = add(trick(), 'mech.fill')
    const r = detachBlock(a.def, a.id)
    if ('error' in r) throw new Error(r.error)
    expect(blocksOf(r.def)).toEqual([])
  })
  it('removing a block takes away what it made', () => {
    const a = add(trick(), 'mech.fill')
    expect(a.def.vars.length).toBeGreaterThan(0)
    const r = removeBlock(a.def, a.id)
    if ('error' in r) throw new Error(r.error)
    expect(blocksOf(r.def)).toEqual([])
    expect(r.def.vars.length).toBeLessThan(a.def.vars.length)
    expect(r.message).toMatch(/^Removed /)
  })
  it('a hand-written rule that does not mention what the block made does not make removal risky', () => {
    const a = add(trick(), 'mech.fill')
    const harmless = { ...a.def, rules: [...(a.def.rules ?? []), { id: 'mine', on: 'always', if: 'true', do: 'log("x");' }] } as unknown as GameDefinition
    expect(removalRisk(harmless, blocksOf(harmless)[0])).toBeNull()
  })
  it('a longer name that merely contains a made name does not count as using it (whole words only)', () => {
    const a = add(trick(), 'mech.fill')
    const owned = blocksOf(a.def)[0].owns.vars?.[0] as string
    const other = { ...a.def, rules: [...(a.def.rules ?? []), { id: 'mine', on: 'always', if: `${owned}Extra == 1`, do: '' }] } as unknown as GameDefinition
    expect(removalRisk(other, blocksOf(other)[0])).toBeNull()
  })
})
