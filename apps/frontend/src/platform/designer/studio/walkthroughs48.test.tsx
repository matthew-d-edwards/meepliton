// What the last three newcomers met: an ask's test, a word list of numbers, pieces on a grid, and the page's buttons.
import { describe, expect, it } from 'vitest'
import { placed } from './model/boards'
import { addAsk, addKind, addMethod, addPlace, addProperty, allRefs, asNumber, blank, properties, rowsOf, setCount, setRows, type Def } from './model/objects'

const piece = () => addKind(addPlace(blank('g'), { name: 'Pot', each: false, sees: 'everyone' }), { name: 'Coin' })

describe('walkthrough fixes', () => {
  it('keeps the unfinished first test of any ask that has a which', () => {
    let def = addMethod(addKind(addPlace(blank('g'), { name: 'Pot', each: false, sees: 'everyone' }), { name: 'Coin' }), { on: { on: 'game' }, name: 'Go' })
    def = addAsk(def, { method: def.actions[0]!.id, sort: 'player' })
    const [{ id, params }] = def.actions as [Def['actions'][number]]
    expect(allRefs(def)).toContain(`where.${id}.${params![0]!.name}`)
  })

  it('makes a list of whole numbers a number, keeping each piece, and no other list', () => {
    const listed = (values: string[]) => {
      const def = addProperty(piece(), { kind: 'coin', name: 'Rank', type: 'list', values })
      const id = properties(def, { on: 'piece', id: 'coin' })[0]!.id
      return { def: setRows(def, { kind: 'coin', rows: values.map(v => ({ [id]: v })) }), id }
    }
    const { def, id } = listed(['1', '2', '6'])
    const made = asNumber(def, 'coin', id)!
    expect(properties(made, { on: 'piece', id: 'coin' })[0]).toMatchObject({ type: 'number', min: 1, max: 6 })
    expect(rowsOf(made, 'coin').map(r => r[id])).toEqual([1, 2, 6])
    const words = listed(['low', '2'])
    expect(asNumber(words.def, 'coin', words.id)).toBeUndefined()
  })

  it('puts new pieces of a shared set one to a square', () => {
    let def = addPlace(blank('g'), { name: 'Field', each: false, sees: 'everyone', layout: 'square', rows: 2, cols: 3 })
    def = setCount(addKind(def, { name: 'Coin' }), 'coin', 4)
    def = { ...def, components: def.components.map(c => ({ ...c, zone: `${def.boards![0]!.id}@0,0` })) }
    expect(new Set(placed(def).components[0]!.items!.map(it => it.at as unknown as string)).size).toBe(4)
  })
})
