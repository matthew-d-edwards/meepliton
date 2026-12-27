import { describe, expect, it } from 'vitest'
import { call, cmd, get, lit, path, ref } from './ast'
import {
  addKind, addMethod, addPlace, addProperty, addRuleset, blank, columns, objects, remove, rename, rulesetName, setRows,
  setRuleset, setType, type Def, type Target,
} from './objects'

function game(): Def {
  let d = addKind(blank('G'), { name: 'Chip' })
  d = addProperty(d, { kind: 'chip', name: 'Title', type: 'text' })
  d = addProperty(d, { kind: 'chip', name: 'Worth', type: 'number' })
  d = addPlace(d, { name: 'Box', each: false, sees: 'nobody', startsWith: 'chip' })
  d = addPlace(d, { name: 'Mine', each: true, sees: 'owner' })
  d = addProperty(d, { on: 'player', name: 'Total', type: 'number' })
  d = addProperty(d, { on: 'game', name: 'Round', type: 'number', start: 1 })
  d = addMethod(d, { on: { on: 'piece', id: 'chip' }, name: 'Use', from: 'mine' })
  d = addMethod(d, { on: { on: 'game' }, name: 'Done' })
  return addRuleset(d, { name: 'Tidy up' })
}

const removed = (d: Def, target: Target): Def => {
  const r = remove(d, { target })
  if (!('def' in r)) throw new Error(`used by ${r.uses.join(', ')}`)
  return r.def
}

describe('commands', () => {
  it('keeps the starting value chosen for a property of any type', () => {
    let d = addProperty(game(), { on: 'game', name: 'Last', type: 'list', values: ['Red', 'None'], start: 'None' })
    d = addProperty(d, { on: 'player', name: 'Done', type: 'yesno', start: true })
    d = addProperty(d, { on: 'player', name: 'Motto', type: 'text', start: 'go' })
    expect(d.vars.slice(-3).map(v => v.initial)).toEqual(['None', true, 'go'])
  })

  it('leaves the definition it was given alone', () => {
    const before = game()
    const copy = structuredClone(before)
    addKind(before, { name: 'Other' })
    addProperty(before, { kind: 'chip', name: 'More', type: 'yesno' })
    remove(before, { target: { on: 'piece', id: 'chip' } })
    expect(before).toEqual(copy)
  })

  it('writes the engine fields', () => {
    const d = game()
    expect(d.zones).toEqual([
      { id: 'box', label: 'Box', scope: 'shared', visibility: 'hidden', layout: 'pile' },
      { id: 'mine', label: 'Mine', scope: 'player', visibility: 'owner', layout: 'fan' },
    ])
    expect(d.vars[0]).toEqual({ id: 'total', scope: 'player', type: 'number', initial: 0, label: 'Total', show: true })
    expect(d.components[0]).toMatchObject({ id: 'chip', zone: 'box', props: { kind: 'chip' } })
    expect(d.actions[0]!.params).toEqual([{ name: 'this', label: 'Chip', from: path('me', 'mine') }])
    expect(d.phases).toEqual([{ id: 'play', label: 'Play', active: 'current', prompt: '', actions: ['use', 'done'] }])
    expect(d.view!.card!.label).toEqual(get(ref('card'), 'title'))
    expect(d.view!.card).toHaveProperty('detail')
  })

  it('changes a type only while nothing uses the property and no cell would be lost', () => {
    let d = setRows(game(), { kind: 'chip', rows: [{ title: 'Anvil', worth: 3 }] })
    const worth = { on: 'property', kind: 'chip', id: 'worth' } as const
    const asText = setType(d, { target: worth, type: 'text' })
    expect('def' in asText && asText.def.components[0]!.items![0]!.props!['worth']).toBe('3')
    expect(setType(d, { target: { on: 'property', kind: 'chip', id: 'title' }, type: 'number' })).toEqual({ uses: ['1 Chip row'] })
    const round = setType(d, { target: { on: 'property', id: 'round' }, type: 'yesno' })
    expect('def' in round && round.def.vars.find(v => v.id === 'round')).toMatchObject({ type: 'toggle', initial: false })
    d = setRuleset(d, { ref: 'setup', lines: [{ kind: 'do', do: { do: 'set', target: ref('round'), how: 'to', value: 2 } }] })
    expect(setType(d, { target: { on: 'property', id: 'round' }, type: 'text' })).toEqual({ uses: ['Game starts'] })
  })

  it('fills blank and wrong cells by type', () => {
    let d = addProperty(game(), { kind: 'chip', name: 'Red', type: 'yesno' })
    d = addProperty(d, { kind: 'chip', name: 'Sort', type: 'list', values: ['a', 'b'] })
    d = setRows(d, { kind: 'chip', rows: [{}, { title: 'T', worth: '7', red: 'yes', sort: 'zz' }] })
    expect(d.components[0]!.items).toEqual([
      // A number or a choice nobody filled in stays blank.
      { id: 'r1', props: { title: '', red: false } },
      { id: 'r2', props: { title: 'T', worth: 7, red: true, sort: 'a' } },
    ])
    expect(addProperty(d, { kind: 'chip', name: 'New', type: 'number' }).components[0]!.items![1]!.props).toEqual({ title: 'T', worth: 7, red: true, sort: 'a' })
  })

  it('makes one id per name across the game, and never a reserved one', () => {
    let d = addProperty(game(), { on: 'game', name: 'Box', type: 'number' })
    d = addRuleset(d, { name: 'Box' })
    d = addProperty(d, { on: 'game', name: 'this', type: 'text' })
    d = addProperty(d, { on: 'game', name: 'Move', type: 'yesno' })
    d = addProperty(d, { on: 'game', name: '3 lives!', type: 'number' })
    expect(d.vars.slice(2).map(v => v.id)).toEqual(['box2', 'this2', 'move2', 'n3Lives'])
    expect(d.procedures!.map(p => p.id)).toEqual(['tidyUp', 'box3'])
    d = addProperty(d, { kind: 'chip', name: 'Kind', type: 'text' })
    d = addProperty(d, { kind: 'chip', name: 'Owner', type: 'text' })
    expect(columns(d, 'chip').map(c => c.id)).toEqual(['title', 'worth', 'kind2', 'owner2'])
  })

  it('keeps each method to its own kind once there are two', () => {
    const d = addKind(game(), { name: 'Token' })
    expect(d.actions[0]!.params![0]!.from).toEqual(call('filter', path('me', 'mine'), { op: 'lambda', param: 'x', body: { op: 'binary', operator: '==', left: path('x', 'kind'), right: lit('chip') } }))
    expect(removed(d, { on: 'piece', id: 'token' }).actions[0]!.params![0]!.from).toEqual(path('me', 'mine'))
  })

  it('lists the objects with their parts', () => {
    expect(objects(game()).map(o => [o.name, o.properties.map(p => p.name), o.methods.map(m => m.name), [...o.events, ...o.rulesets].map(e => e.name)])).toEqual([
      ['Game', ['Round'], ['Done'], ['Game starts', 'Tidy up']],
      ['Player', ['Total'], [], []],
      ['Chip', ['Title', 'Worth'], ['Use'], []],
      ['Box', [], [], []],
      ['Mine', [], [], []],
      ['Play', [], [], []],
    ])
  })

  it('renames what is shown, not ids', () => {
    let d = rename(game(), { target: { on: 'piece', id: 'chip' }, name: 'Card' })
    d = rename(d, { target: { on: 'property', kind: 'chip', id: 'worth' }, name: 'Value' })
    d = rename(d, { target: { on: 'ruleset', ref: 'procedures.tidyUp' }, name: 'Sweep' })
    d = rename(d, { target: { on: 'ruleset', ref: 'actions.use' }, name: 'Play' })
    d = rename(d, { target: { on: 'place', id: 'box' }, name: 'Crate' })
    d = rename(d, { target: { on: 'property', id: 'total' }, name: 'Sum' })
    expect([rulesetName(d, 'actions.use'), rulesetName(d, 'procedures.tidyUp'), d.zones[0]!.label, d.vars[0]!.label, columns(d, 'chip')[1]!.name])
      .toEqual(['Card · Play', 'Sweep', 'Crate', 'Sum', 'Value'])
    expect(d.actions[0]!.params![0]!.label).toBe('Card')
  })

  it('says what uses a thing instead of removing it', () => {
    let d = setRuleset(game(), { ref: 'actions.use', lines: [
      { kind: 'do', do: { do: 'set', target: path('me', 'total'), how: 'add', value: path('this', 'worth') } },
      { kind: 'do', do: { do: 'run', ruleset: 'tidyUp' } },
    ] })
    d = setRuleset(d, { ref: 'setup', lines: [{ kind: 'do', do: { do: 'shuffle', place: ref('box') } }] })
    d = setRuleset(d, { ref: 'procedures.tidyUp', lines: [{ kind: 'raw', code: cmd('log', call('str', ref('round'))) }] })
    expect(remove(d, { target: { on: 'property', id: 'total' } })).toEqual({ uses: ['Chip · Use'] })
    expect(remove(d, { target: { on: 'property', id: 'round' } })).toEqual({ uses: ['Tidy up'] })
    expect(remove(d, { target: { on: 'property', kind: 'chip', id: 'worth' } })).toEqual({ uses: ['Chip · Use'] })
    expect(remove(d, { target: { on: 'place', id: 'box' } })).toEqual({ uses: ['Game starts', 'Chip starts here'] })
    expect(remove(d, { target: { on: 'place', id: 'mine' } })).toEqual({ uses: ['Chip · Use'] })
    expect(remove(d, { target: { on: 'ruleset', ref: 'procedures.tidyUp' } })).toEqual({ uses: ['Chip · Use'] })
  })

  it('removes what nothing uses, and a kind takes its methods with it', () => {
    let d = game()
    d = removed(d, { on: 'property', kind: 'chip', id: 'worth' })
    d = removed(d, { on: 'property', id: 'total' })
    d = removed(d, { on: 'ruleset', ref: 'procedures.tidyUp' })
    d = removed(d, { on: 'ruleset', ref: 'actions.done' })
    expect(d.phases[0]!.actions).toEqual(['use'])
    d = removed(d, { on: 'piece', id: 'chip' })
    expect([d.components, d.actions, d.phases[0]!.actions, d.builder!.studio!.kinds, d.builder!.studio!.rulesets]).toEqual([[], [], [], {}, {}])
    expect(removed(d, { on: 'place', id: 'box' }).zones.map(z => z.id)).toEqual(['mine'])
  })
})
