import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../../scripts/exampleGames'
import type { GameDefinition, Stmt } from '../../../../engine/types'
import { handMadeTiles } from './handMade'
import { needOf, applyNeed } from './tileFix'
import { addBlock } from './blockModel'

// As the Workshop sees them: an add-on is just its own parts (what it builds on is not in the definition it opens).
const examples = loadExampleFiles()
const lit = (id: string): string[] => handMadeTiles(examples.get(id) as GameDefinition).map(h => h.tile).sort()

// Which tiles light as Hand-made for which of the examples. A tile lights only for a rule or final score of exactly that shape.
const EXPECTED: Record<string, string[]> = {
  brownout: ['win.most'],
  checkers: [],
  'cut-and-carry': ['win.most'],
  'crazy-eights': ['end.hand'],
  dominoes: ['end.hand', 'win.most'],
  euchre: ['end.reach'],
  fenlight: [],
  'four-in-a-row': [],
  hedgerows: ['win.most'],
  'honeycomb-hollow': ['win.most'],
  'lemonade-row': ['win.most'],
  magpie: ['win.most'],
  'night-market': ['win.most'],
  'pig-coin-rush': [],  // an add-on: Pig's rules are in the base game, not here
  'pig-your-way': ['end.reach', 'win.most'],
  pig: ['end.reach', 'win.most'],
  reversi: [],
  'ridge-lines': ['win.most'],
  'snakes-and-ladders': [],
  tidepools: ['win.most'],
}

describe('hand-made End and Winner tiles in the examples', () => {
  it('knows every example', () => { expect([...examples.keys()].sort()).toEqual(Object.keys(EXPECTED).sort()) })
  for (const [id, tiles] of Object.entries(EXPECTED)) it(`${id}: ${tiles.join(', ') || 'nothing lit'}`, () => { expect(lit(id)).toEqual(tiles) })

  it('Crazy Eights: "Hand empty" points at the rule that ends the game', () => {
    const h = handMadeTiles(examples.get('crazy-eights') as GameDefinition)
    expect(h).toEqual([{ tile: 'end.hand', thing: { kind: 'rule', id: 'emptyHand' }, note: "Ends when a player's hand is empty" }])
  })

  it('"first to N" with a number chosen at the table lights Reaches a number', () => {
    const h = handMadeTiles(examples.get('pig-your-way') as GameDefinition).find(x => x.tile === 'end.reach')
    expect(h?.note).toBe('Ends when banked reaches a number chosen at the table')
  })

  it('does not light for a rule that only looks alike', () => {
    const d = JSON.parse(JSON.stringify(examples.get('crazy-eights'))) as GameDefinition
    d.rules = (d.rules ?? []).map(r => (r.id === 'emptyHand' ? { ...r, if: 'any(players, p => isEmpty(p.hand)) and passes > 3' } : r))
    expect(handMadeTiles(d).map(h => h.tile)).toEqual([])
    d.rules = (d.rules ?? []).map(r => (r.id === 'emptyHand' ? { ...r, if: 'any(players, p => isEmpty(p.hand))', do: 'log("done");' } : r))
    expect(handMadeTiles(d).map(h => h.tile)).toEqual([])
  })

  it('reads a rule stored as a syntax tree the same as its text', () => {
    const d = JSON.parse(JSON.stringify(examples.get('crazy-eights'))) as GameDefinition
    const ast = { op: 'call', fn: 'any', args: [{ op: 'ref', name: 'players' }, { op: 'lambda', param: 'p', body: { op: 'binary', operator: '==', left: { op: 'call', fn: 'count', args: [{ op: 'get', target: { op: 'ref', name: 'p' }, prop: 'hand' }] }, right: 0 } }] }
    const end: Stmt[] = [{ op: 'do', fn: 'endGame', args: [{ op: 'list', items: [] } as never] }]
    d.rules = (d.rules ?? []).map(r => (r.id === 'emptyHand' ? { ...r, if: ast as never, do: end } : r))
    expect(handMadeTiles(d).map(h => h.tile)).toEqual(['end.hand'])
  })

  it('never lights for a rule a block wrote', () => {
    const made = addBlock(examples.get('crazy-eights') as GameDefinition, 'end.hand')
    if ('error' in made) throw new Error(made.error)
    // the block's own rule is the tile; the game's own hand-written rule is still the only hand-made one
    expect(handMadeTiles(made.def).filter(h => h.tile === 'end.hand')).toHaveLength(1)
    expect(handMadeTiles(made.def)[0].thing).toEqual({ kind: 'rule', id: 'emptyHand' })
  })
})

describe('why a tile is off', () => {
  it('says what is needed in a few words and names the fix', () => {
    expect(needOf('Give a piece a number property first')).toEqual({ text: 'Needs a number column', fix: { kind: 'column', label: 'Add column' } })
    expect(needOf('Add a shared place first')).toEqual({ text: 'Needs a pile', fix: { kind: 'pile', label: 'Add pile' } })
    expect(needOf('Add a place for each player first')).toEqual({ text: 'Needs a hand', fix: { kind: 'hand', label: 'Add hand' } })
    expect(needOf('Add a value for each player first').fix?.label).toBe('Add score')
    expect(needOf('Add a grid or hex board first').fix?.label).toBe('Add board')
    expect(needOf('Add a hand and a pile first').text).toBe('Needs a hand and a pile')
    expect(needOf('Something nobody has met first').fix).toBeNull()
  })

  it('"Add column" puts a number column on the piece sheet and the tile turns on', () => {
    const d = JSON.parse(JSON.stringify(examples.get('crazy-eights'))) as GameDefinition
    const r = applyNeed(d, 'column')
    expect(r?.select).toEqual({ kind: 'piece', id: 'cards' })
    const set = r?.def.components[0]
    expect(JSON.stringify(set)).toContain('"points"')
    expect(Object.values(set?.product ?? {}).some(v => v.length === 1 && v[0] === 0)).toBe(true)
    const again = addBlock(r!.def, 'win.points')
    expect('error' in again).toBe(false)
  })

  it('"Add pile" and "Add hand" add the place the tile needs', () => {
    const d = JSON.parse(JSON.stringify(examples.get('crazy-eights'))) as GameDefinition
    d.zones = d.zones.filter(z => z.scope === 'player')
    const pile = applyNeed(d, 'pile')
    expect(pile?.def.zones.some(z => z.scope === 'shared')).toBe(true)
    expect('error' in addBlock(pile!.def, 'end.pile')).toBe(false)
  })
})
