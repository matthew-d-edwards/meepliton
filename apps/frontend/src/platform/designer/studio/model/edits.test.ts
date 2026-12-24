import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readMethod, readScript } from './lines'
import { addRuleset, columns, removeValue, renameValue, rowsOf, setPlace, uses, type Def, type ListTarget } from './objects'
import { atFor } from './reach'
import { lineWords } from './words'
import { problems } from './problems'

const def = JSON.parse(readFileSync(new URL('../__built__/coin-or-power.json', import.meta.url), 'utf8')) as Def
const power: ListTarget = { on: 'column', kind: 'item', id: 'power' }
const play = (d: Def) => readMethod(d.actions.find(a => a.id === 'play')!).map(l => lineWords(d, l, atFor(d, 'actions.play')))

describe('editing after creation', () => {
  it('renames a list value in the list, every row and every rule', () => {
    const next = renameValue(def, { target: power, from: 'Draw a card', to: 'Take one' })
    expect(columns(next, 'item').find(c => c.id === 'power')!.values).toEqual(['Gain 2 points', 'Take one', 'None'])
    expect(rowsOf(next, 'item').filter(r => r['power'] === 'Take one')).toHaveLength(4)
    expect(rowsOf(next, 'item').some(r => r['power'] === 'Draw a card')).toBe(false)
    expect(play(next).at(-1)).toBe("If this Item's Power is “Take one” → Move the top of Draw pile to my Hand")
    expect(play(def).at(-1)).toContain('Draw a card')
  })

  it('refuses to remove a value in use, saying where', () => {
    expect(removeValue(def, { target: power, value: 'Draw a card' })).toEqual({ uses: ['Item · Play', '4 Item rows'] })
  })

  it('keeps a place used by rules shared or per player, and lets who sees it change', () => {
    expect(setPlace(def, { id: 'hand', each: false })).toHaveProperty('uses')
    const seen = setPlace(def, { id: 'discard', sees: 'nobody' })
    expect('def' in seen && seen.def.zones.find(z => z.id === 'discard')!.visibility).toBe('hidden')
  })

  it('knows a ruleset nothing runs', () => {
    expect(uses(def, { on: 'ruleset', ref: 'procedures.afterATurn' })).toEqual(['End turn'])
    const next = addRuleset(def, { name: 'Turns' })
    expect(uses(next, { on: 'ruleset', ref: 'procedures.turns' })).toEqual([])
    expect(readScript(next.procedures!.at(-1)!.body)).toEqual([])
  })

  it('says a game\'s problems plainly', () => {
    const noStart = { ...def, components: def.components.map(c => ({ ...c, zone: '' })) }
    expect(problems(noStart, [{ severity: 'error', path: 'components[0].zone', message: "Unknown zone ''." }]).map(p => p.words)).toEqual(['Item has no starting place'])
    const phase = { severity: 'error' as const, path: 'phases[0]', message: "Phase 'play' has no actions, so its 'entered' rule must move on." }
    expect(problems(def, [phase]).map(p => p.words)).toEqual(['Nothing for players to do yet'])
    expect(problems({ ...def, components: [], zones: [] }, [phase])).toEqual([])
    expect(problems(def, [{ severity: 'error', path: 'actions[1].effect[0]', message: 'engine words' }])[0]).toMatchObject({ words: 'Problem in Item · Play', detail: 'engine words' })
  })
})
