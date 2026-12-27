import { describe, expect, it } from 'vitest'
import { rules } from '../../testkit/writer'
import { firstDry, probe, sayDry } from './dry'
import { addKind, addPlace, blank, setRows, startIn, type Def } from './objects'

/** Twelve cards, four dealt to each, then one more turned over. */
function deal(): Def {
  let d = addPlace(addPlace(addPlace(blank('g'), { name: 'Deck', each: false, sees: 'nobody' }), { name: 'Pile', each: false, sees: 'everyone' }), { name: 'Hand', each: true, sees: 'owner' })
  d = addKind(d, { name: 'Card' })
  const card = d.components[0]!.id
  d = setRows(startIn(d, { kind: card, place: d.zones[0]!.id }), { kind: card, rows: Array.from({ length: 12 }, () => ({})) })
  return rules(d, 'setup', 'Shuffle Deck', ['For each player (they)', 'Move the top 4 Cards of Deck to their Hand'], 'Move the top Card of Deck to Pile')
}

describe('a deal that runs a place dry', () => {
  const def = deal()
  const probed = probe(def)!

  it('replays a copy that says which move came up short, leaving the game alone', () => {
    expect(probed.found.map(f => f.line)).toEqual([2, 3])
    // Only a move that asked for several can warn in play: "the top one" means "if there is one".
    expect(probed.found.map(f => f.many)).toEqual([true, false])
    expect(JSON.stringify(probed.content)).toContain('dry 1')
    expect(JSON.stringify(def)).not.toContain('dry ')
  })

  it('is said with the place, the number of players and the line', () => {
    const short = firstDry(probed.found, ['dry 1'])!
    expect(sayDry(def, short, 3)).toBe('Deck ran out at 3 players — Game starts, line 3')
  })

  it('has nothing to replay where nothing is taken from the top', () => {
    expect(probe(blank('g'))).toBeNull()
  })
})
