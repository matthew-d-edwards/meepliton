import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../scripts/exampleGames'
import type { GameDefinition, VarDef } from '../../../engine/types'
import { addBlock, blocksOf } from './blocks/blockModel'
import { addTotal } from './commands'
import { findTotal, readTotal, relabelTotals, totalCompute } from './total'

const base = (): GameDefinition => {
  const d = structuredClone(loadExampleFiles().get('crazy-eights') as GameDefinition)
  return { ...d, vars: [], functions: [], rules: [], actions: [], setup: '', prompts: [], zones: [...d.zones, { id: 'won', label: 'Won', scope: 'player', visibility: 'public', layout: 'pile' }, { id: 'table', label: 'Table', scope: 'shared', visibility: 'public', layout: 'row' }] }
}

describe('a total of what is kept in a place', () => {
  it('is read back from how it is worked out, and only when the place and whose it is agree', () => {
    const d = base()
    for (const t of [{ place: 'won', prop: '' }, { place: 'won', prop: 'rank' }, { place: 'table', prop: 'rank' }]) {
      const scope = d.zones.find(z => z.id === t.place)?.scope as VarDef['scope']
      expect(readTotal(d, { scope, compute: totalCompute(d, t) })).toEqual(t)
    }
    expect(readTotal(d, { scope: 'shared', compute: totalCompute(d, { place: 'won', prop: '' }) })).toBeNull()
    expect(readTotal(d, { scope: 'player', compute: 'count(nowhere)' })).toBeNull()
    expect(readTotal(d, { scope: 'player', compute: '' })).toBeNull()
  })
  it('is one value however it is asked for: from a place, twice, or by the Highest total winner', () => {
    const a = addTotal(base(), 'won', 'rank')
    expect(a?.def.vars).toEqual([{ id: 'total', label: 'Total of rank', scope: 'player', compute: 'sum(player.won, c => c.rank)', show: true }])
    const b = addTotal(a!.def, 'won', 'rank')
    expect(b?.def.vars).toHaveLength(1)
    expect(b?.select).toEqual({ kind: 'value', id: 'total' })
    expect(findTotal(a!.def, { place: 'won', prop: 'rank' })?.id).toBe('total')
    const w = addBlock(a!.def, 'win', { who: 'best', of: 'sum:won:rank', best: 'most', tie: '' })
    if ('error' in w) throw new Error(w.error)
    expect(w.def.vars).toHaveLength(1)
    expect(w.def.functions?.find(f => f.id === 'playerScore')?.body).toBe('p.total')
    // The winner made its own when there was none, and a second total of the same thing is then the winner's.
    const own = addBlock(base(), 'win', { who: 'best', of: 'sum:won:rank', best: 'most', tie: '' })
    if ('error' in own) throw new Error(own.error)
    expect(own.def.vars).toEqual(a?.def.vars)
    expect(blocksOf(own.def)[0].owns.vars).toEqual(['total'])
    expect(blocksOf(w.def)[0].owns.vars ?? []).toEqual([])
  })
})

describe('a total is found where a designer looks', () => {
  const withPoints = (): GameDefinition => {
    const d = base()
    return { ...d, components: d.components.map((c, i) => (i === 0 ? { ...c, props: { ...(c.props ?? {}), points: 1 } } : c)) }
  }
  it('is a condition row, named by the column and the place, that makes the total when picked', async () => {
    const { conditionStarters } = await import('./sentence/objectMenu')
    const { baseEnv, envForAction } = await import('./sentence/env')
    void baseEnv
    const d = withPoints()
    const flat = (l: ReturnType<typeof conditionStarters>): ReturnType<typeof conditionStarters> => l.flatMap(s => [s, ...flat(s.children ?? [])])
    const rows = flat(conditionStarters(envForAction(d, { id: 'x' }))).filter(s => s.total)
    const hit = rows.find(s => s.total?.place === 'won')
    expect(hit?.total).toEqual({ place: 'won', prop: 'points' })
    const made = addTotal(d, 'won', 'points')!.def
    const after = flat(conditionStarters(envForAction(made, { id: 'x' })))
    expect(after.some(s => s.total?.place === 'won' && s.total.prop === 'points')).toBe(false)
    expect(after.some(s => s.label.startsWith('Your total of points') || s.label.startsWith('My total of points') || /^\w+ total of points is at least/i.test(s.label))).toBe(true)
  })
  it('is a number row of the same name', async () => {
    const { totalEntries } = await import('./sentence/slotTypes')
    const { baseEnv } = await import('./sentence/env')
    const labels = totalEntries(baseEnv(withPoints())).map(i => i.label)
    expect(labels).toContain('Total of points in Won')
  })
})

describe('a renamed place', () => {
  it('takes the totals named after it along', () => {
    const zones = [{ id: 'hand2', label: 'Hand 2', scope: 'shared' }] as unknown as GameDefinition['zones']
    const prev = { zones, vars: [{ id: 't', label: 'Total of points in Hand 2', scope: 'shared', compute: 'sum(hand2, c => c.points)' }] } as unknown as GameDefinition
    const next = { ...prev, zones: [{ ...zones[0], label: 'Dealer' }] }
    expect(relabelTotals(prev, next).vars[0].label).toBe('Total of points in Dealer')
  })
})
