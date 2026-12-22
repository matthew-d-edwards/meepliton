import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../scripts/exampleGames'
import type { GameDefinition, VarDef } from '../../../engine/types'
import { addBlock, blocksOf } from './blocks/blockModel'
import { addTotal } from './commands'
import { findTotal, readTotal, totalCompute } from './total'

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
    expect(a?.def.vars).toEqual([{ id: 'total', label: 'Total', scope: 'player', compute: 'sum(player.won, c => c.rank)', show: true }])
    const b = addTotal(a!.def, 'won', 'rank')
    expect(b?.def.vars).toHaveLength(1)
    expect(b?.select).toEqual({ kind: 'value', id: 'total' })
    expect(findTotal(a!.def, { place: 'won', prop: 'rank' })?.id).toBe('total')
    const w = addBlock(a!.def, 'win.points', { place: 'won', prop: 'rank', tie: '' })
    if ('error' in w) throw new Error(w.error)
    expect(w.def.vars).toHaveLength(1)
    expect(w.def.functions?.find(f => f.id === 'playerScore')?.body).toBe('p.total')
    // The winner made its own when there was none, and a second total of the same thing is then the winner's.
    const own = addBlock(base(), 'win.points', { place: 'won', prop: 'rank', tie: '' })
    if ('error' in own) throw new Error(own.error)
    expect(own.def.vars).toEqual(a?.def.vars)
    expect(blocksOf(own.def)[0].owns.vars).toEqual(['total'])
    expect(blocksOf(w.def)[0].owns.vars ?? []).toEqual([])
  })
})
