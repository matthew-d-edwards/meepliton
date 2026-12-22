// Play and Draw are compact editors over ordinary lines: no helper function, the columns come from the piece, Draw follows Play.
import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../../engine/types'
import { addBlock, changeSettings } from '../blockModel'
import { propsOf } from './verbs'

function table(rename?: Record<string, string>): GameDefinition {
  const d = structuredClone(loadExampleFiles().get('crazy-eights') as GameDefinition)
  const components = (d.components ?? []).map(c => {
    if (!rename || !c.product) return c
    return { ...c, product: Object.fromEntries(Object.entries(c.product).map(([k, v]) => [rename[k] ?? k, v])) }
  })
  return { ...d, components, vars: [], functions: [], rules: [], actions: [], setup: '', prompts: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }] }
}
const add = (def: GameDefinition, kind: string, set?: Record<string, never>): GameDefinition => {
  const r = addBlock(def, kind, set)
  if ('error' in r) throw new Error(r.error)
  return r.def
}

describe('Play as a compact editor', () => {
  it('writes the test into the move itself, with no helper calculation', () => {
    const d = add(table(), 'verb.play')
    expect(d.functions ?? []).toHaveLength(0)
    const when = String(d.actions[0].require?.[0]?.when)
    expect(when).toMatch(/^count\(\w+\) == 0 or card\.\w+ == last\(\w+\)\.\w+ or card\.\w+ == last\(\w+\)\.\w+$/)
  })
  it('reads its columns from the piece, so a tile game with colour matches on colour', () => {
    const d = table({ suit: 'colour' })
    const comp = (d.components ?? []).find(c => propsOf(c).includes('colour'))!
    expect(propsOf(comp)).toContain('colour')
    expect(propsOf(comp)).not.toContain('suit')
    const made = add(d, 'verb.play')
    expect(String(made.actions[0].require?.[0]?.when)).toContain('.colour == last(')
  })
})

describe('Draw follows Play', () => {
  it('asks "nothing playable" with the same test, and is made again when Play changes', () => {
    let d = add(table(), 'verb.play')
    d = add(d, 'verb.draw')
    const dr = (d.builder?.blocks ?? []).find(b => b.kind === 'verb.draw')!
    expect(dr.set.onlyStuck, 'a new Draw is a free choice').toBe(false)
    expect(dr.set.refill, 'a new Draw does not reshuffle').toBe('')
    const on = changeSettings(d, dr.id, { ...dr.set, onlyStuck: true })
    if ('error' in on) throw new Error(on.error)
    d = on.def
    const draw = (x: GameDefinition): string => String(x.actions.find(a => a.id === 'draw')?.require?.map(r => r.when).join(' | '))
    expect(draw(d)).toMatch(/not any\(me\.\w+, c => count\(/)
    const play = (d.builder?.blocks ?? []).find(b => b.kind === 'verb.play')!
    const only = propsOf((d.components ?? []).find(c => propsOf(c).length > 0)!)[0]
    const r = changeSettings(d, play.id, { ...play.set, match: [only] })
    if ('error' in r) throw new Error(r.error)
    expect(draw(r.def).match(/last\(/g)?.length).toBe(1)
  })
})
