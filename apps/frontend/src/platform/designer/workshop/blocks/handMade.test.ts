import { describe, expect, it } from 'vitest'
import { loadExampleFiles } from '../../../../../scripts/exampleGames'
import type { GameDefinition } from '../../../../engine/types'
import { handMadeTiles } from './handMade'
import { needOf, applyNeed } from './tileFix'
import { addBlock, winnerUnset, setWinner } from './blockModel'

// As the Workshop sees them: an add-on is just its own parts (what it builds on is not in the definition it opens).
const examples = loadExampleFiles()
const lit = (id: string): string[] => handMadeTiles(examples.get(id) as GameDefinition).map(h => h.of.startsWith('sum:') ? 'total' : 'value').sort()

// Which tiles light as Hand-made for which of the examples. A tile lights only for a rule or final score of exactly that shape.
const EXPECTED: Record<string, string[]> = {
  brownout: ['value'],
  checkers: [],
  'cut-and-carry': ['value'],
  'crazy-eights': [],
  dominoes: ['value'],
  euchre: [],
  fenlight: [],
  'four-in-a-row': [],
  hedgerows: ['value'],
  'honeycomb-hollow': ['value'],
  'lemonade-row': ['value'],
  magpie: ['value'],
  'night-market': ['value'],
  'pig-coin-rush': [],  // an add-on: Pig's rules are in the base game, not here
  'pig-your-way': ['value'],
  pig: ['value'],
  reversi: [],
  'ridge-lines': ['value'],
  'snakes-and-ladders': [],
  tidepools: ['value'],
}

describe('hand-made Winner tiles in the examples', () => {
  it('knows every example', () => { expect([...examples.keys()].sort()).toEqual(Object.keys(EXPECTED).sort()) })
  for (const [id, tiles] of Object.entries(EXPECTED)) it(`${id}: ${tiles.join(', ') || 'nothing lit'}`, () => { expect(lit(id)).toEqual(tiles) })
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
    const again = addBlock(r!.def, 'win')
    expect('error' in again).toBe(false)
  })

  it('"Add pile" and "Add hand" add the place the tile needs', () => {
    const d = JSON.parse(JSON.stringify(examples.get('crazy-eights'))) as GameDefinition
    d.zones = d.zones.filter(z => z.scope === 'player')
    const pile = applyNeed(d, 'pile')
    expect(pile?.def.zones.some(z => z.scope === 'shared')).toBe(true)
    expect('error' in addBlock(pile!.def, 'end.empty')).toBe(false)
  })

  it('a pile that runs out asks who wins; a hand that empties already says it', () => {
    const d = JSON.parse(JSON.stringify(examples.get('crazy-eights'))) as GameDefinition
    const pile = addBlock(applyNeed({ ...d, zones: d.zones.filter(z => z.scope === 'player') }, 'pile')!.def, 'end.empty')
    if ('error' in pile) throw new Error(pile.error)
    expect(winnerUnset(pile.def)).toBe(true)
    const chosen = setWinner(pile.def, { who: 'nobody' })
    if ('error' in chosen) throw new Error(chosen.error)
    expect(winnerUnset(chosen.def)).toBe(false)
    expect(winnerUnset(d)).toBe(false)
  })
})
