import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { ActionDef, GameDefinition } from '../../../../engine/types'
import { addEventRule } from '../rules/addWhen'
import type { EventChoice } from '../rules/events'
import { movesTouching, namesIn, thingsIn, touching } from './movesOf'
import { addBlock, blocksOf, ownerOf } from './blockModel'
import { readMove } from './mech/verbs'
import astFixtures from '../sentence/fixtures/example-asts.json'

const examples = loadExamples()
const get = (id: string): GameDefinition => examples.get(id) as GameDefinition
const ids = (l: ActionDef[]): string[] => l.map(a => a.id)
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

/** Moves that work on values or the turn only (a bid, a Pass), so they hang on no piece and no place. They stay in the Rules section. */
const ON_NO_THING: Record<string, string[]> = {
  brownout: ['raise', 'doneFuel', 'doneBuilding'], 'cut-and-carry': ['bidFor', 'dig', 'barge', 'dredge', 'borrow', 'repay', 'done'], euchre: ['pass'], hedgerows: ['noWarden'], 'lemonade-row': ['openStall', 'finishWork'],
  'pig-your-way': ['gamble'], 'ridge-lines': ['keepGoals'], 'honeycomb-hollow': ['pass'], fenlight: ['crewStop'],
}

describe('which moves touch a thing, in the examples', () => {
  for (const [id, def] of examples) {
    it(`${id}: never changes the definition, and only value-only moves hang on nothing`, () => {
      const before = clone(def)
      const touched = new Set<string>()
      for (const c of def.components) for (const a of movesTouching(def, { kind: 'piece', id: c.id })) touched.add(a.id)
      for (const z of def.zones ?? []) for (const a of movesTouching(def, { kind: 'place', id: z.id })) touched.add(a.id)
      expect(def).toEqual(before)
      // Every move that names a piece or a place shows under it; the few that do not are listed above.
      expect(def.actions.map(a => a.id).filter(a => !touched.has(a))).toEqual(ON_NO_THING[id] ?? [])
    })
  }

  it('crazy-eights: the card type and the hand and the pile list the moves written by hand', () => {
    const d = get('crazy-eights')
    expect(ids(movesTouching(d, { kind: 'piece', id: 'cards' }))).toEqual(['playCard', 'playEight', 'draw', 'pass'])
    expect(ids(movesTouching(d, { kind: 'place', id: 'hand' }))).toEqual(['playCard', 'playEight', 'draw', 'pass'])
    expect(ids(movesTouching(d, { kind: 'place', id: 'discard' }))).toEqual(['playCard', 'playEight', 'draw', 'pass'])
  })

  it('checkers: Move reaches the men through their yes/no value, Jump through the captured pile', () => {
    const d = get('checkers')
    expect(ids(movesTouching(d, { kind: 'piece', id: 'men' }))).toEqual(['jump', 'step'])
    expect(ids(movesTouching(d, { kind: 'place', id: 'captured' }))).toEqual(['jump'])
  })

  it('reversi and four-in-a-row: the one move shows on the piece and its supply', () => {
    expect(ids(movesTouching(get('reversi'), { kind: 'piece', id: 'disc' }))).toEqual(['place'])
    expect(ids(movesTouching(get('four-in-a-row'), { kind: 'place', id: 'supply' }))).toEqual(['drop'])
  })

  it('a move that names nothing (a Pass) is on no piece and no place', () => {
    const d = clone(get('pig'))
    d.actions = [{ id: 'pass', label: 'Pass', params: [], require: [], effect: 'current = next(me);' }]
    for (const c of d.components) expect(movesTouching(d, { kind: 'piece', id: c.id })).toEqual([])
    for (const z of d.zones) expect(movesTouching(d, { kind: 'place', id: z.id })).toEqual([])
  })

  it('words in quotes and comments are not names', () => {
    expect([...namesIn('log("hand is empty"); // hand\nx = 1;')].sort()).toEqual(['log', 'x'])
  })

  it('reads the same names from a parsed tree as from its text (the fixtures hold both)', () => {
    const fx = astFixtures as unknown as Record<string, unknown>
    let n = 0
    for (const [key, tree] of Object.entries(fx)) {
      const text = key.slice(key.indexOf(':') + 1)
      // Comments and strings are dropped from text; a tree has no comments, and literals are skipped, so the names agree.
      expect([...namesIn(tree)].sort()).toEqual([...namesIn(text)].sort())
      n++
    }
    expect(n).toBeGreaterThan(50)
  })
})

describe('moves made by a tile are not listed twice', () => {
  it('a Draw block shows as its own card, not in the other moves', () => {
    const d = clone(get('crazy-eights'))
    d.actions = []
    d.phases = d.phases.map(p => ({ ...p, actions: [] }))
    const r = addBlock(d, 'verb.draw')
    expect('error' in r).toBe(false)
    if ('error' in r) return
    expect(blocksOf(r.def).length).toBe(1)
    expect(movesTouching(r.def, { kind: 'place', id: 'hand' }).length).toBe(1)
  })
})

describe('range on a move', () => {
  const grid: GameDefinition = {
    schemaVersion: 4, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 },
    components: [{ id: 'rook', zone: 'bag', scope: 'player', count: 2 }],
    boards: [{ id: 'board', generate: { kind: 'grid', rows: 5, cols: 5 } }],
    zones: [{ id: 'bag', scope: 'player', visibility: 'public' }, { id: 'out', scope: 'shared', visibility: 'public' }],
    vars: [], functions: [], procedures: [], prompts: [], rules: [], phases: [{ id: 'play', actions: [] }], actions: [],
  } as unknown as GameDefinition
  const made = (set: Record<string, unknown>): GameDefinition => {
    const r = addBlock(grid, 'verb.move', { piece: 'rook', board: 'board', offs: [[-1, 0]], flag: '', flagOffs: [], mode: 'slide', onto: 'foe', capture: 'none', must: true, chain: true, taken: 'out', endsTurn: true, mirror: true, ...set } as never)
    if ('error' in r) throw new Error(r.error)
    return r.def
  }
  const body = (d: GameDefinition, id: string): string => (d.functions ?? []).find(f => f.id === id)?.body as string

  it('no range keeps the text it always wrote', () => {
    const d = made({})
    expect(body(d, 'rookRun')).toContain('take(rookLine(c, d), rookCut(c, d))')
    expect(body(d, 'rookRun')).not.toContain('min(')
    expect(readMove({ mode: 'slide' }).range).toBe(0)
  })

  it('up to 2 stops after two squares and only takes a piece within reach', () => {
    const d = made({ range: 2 })
    expect(body(d, 'rookRun')).toContain('take(rookLine(c, d), min(rookCut(c, d), 2))')
    expect(body(d, 'rookRun')).toContain('rookCut(c, d) < 2 and')
    expect(readMove({ mode: 'slide', range: 2 }).range).toBe(2)
  })

  it('a range only counts while it slides', () => { expect(readMove({ mode: 'step', range: 3 }).range).toBe(0) })
})

describe('touching: the two lists of a thing', () => {
  const base = (): GameDefinition => ({ ...clone(get('crazy-eights')), rules: [] })
  /** The game with one rule made for each event, and the ids of those rules in the same order. */
  const made = (...events: EventChoice[]): { d: GameDefinition; ids: string[] } => {
    let d = base()
    for (const e of events) d = addEventRule(d, e).def
    return { d, ids: (d.rules ?? []).map(r => r.id) }
  }
  it('a place lists its moves, as movesTouching does', () => {
    const d = get('crazy-eights')
    expect(ids(touching(d, { kind: 'place', id: 'hand' }).moves)).toEqual(ids(movesTouching(d, { kind: 'place', id: 'hand' })))
  })
  it('finds a rule by the place it watches or the count it watches, and not by another place', () => {
    const { d, ids: r } = made({ id: 'arrives', place: 'discard' }, { id: 'changes', of: 'count(discard)' }, { id: 'leaves', place: 'hand' }, { id: 'turn' })
    expect(touching(d, { kind: 'place', id: 'discard' }).rules.map(x => x.id)).toEqual([r[0], r[1]])
    expect(touching(d, { kind: 'place', id: 'hand' }).rules.map(x => x.id)).toEqual([r[2]])
  })
  it('a piece kind lists the rules about it; a value lists the rules on its changes, shared or per player', () => {
    const { d, ids: r } = made({ id: 'moves', piece: 'cards' }, { id: 'changes', of: 'player.score' }, { id: 'changes', of: 'score' })
    expect(touching(d, { kind: 'piece', id: 'cards' }).rules.map(x => x.id)).toEqual([r[0]])
    expect(touching(d, { kind: 'value', id: 'score' }).rules.map(x => x.id)).toEqual([r[1], r[2]])
  })
  it('a board lists the rules about its spaces; a space only its own', () => {
    const { d, ids: r } = made({ id: 'lands', board: 'bd' }, { id: 'arrives', place: 'bd@a1' }, { id: 'arrives', place: 'bd@b2' })
    expect(touching(d, { kind: 'board', id: 'bd' }).rules.map(x => x.id)).toEqual(r)
    expect(touching(d, { kind: 'space', id: 'bd@a1' }).rules.map(x => x.id)).toEqual([r[1]])
  })
  it('a space is found in the moves that write space(board, "name"), as text or as a tree', () => {
    const d = clone(get('crazy-eights'))
    const text = { id: 'goText', effect: 'move(card, space(bd, "a1"))' }
    const tree = { id: 'goTree', effect: [{ op: 'do', fn: 'move', args: [{ op: 'ref', name: 'card' }, { op: 'call', fn: 'space', args: [{ op: 'ref', name: 'bd' }, { op: 'lit', value: 'a1' }] }] }] }
    const other = { id: 'goB2', effect: 'move(card, space(bd, "b2"))' }
    d.actions = [...(d.actions ?? []), text, tree, other] as unknown as GameDefinition['actions']
    expect(movesTouching(d, { kind: 'space', id: 'bd@a1' }).map(a => a.id)).toEqual(['goText', 'goTree'])
  })
  it('a thing nothing refers to has two empty lists, and reading changes nothing', () => {
    const d = get('crazy-eights')
    const before = clone(d)
    expect(touching(d, { kind: 'value', id: 'nothingHere' })).toEqual({ moves: [], rules: [] })
    expect(d).toEqual(before)
  })
})

describe('a malformed builder', () => {
  it('is ignored on read', () => {
    const d = clone(get('crazy-eights'))
    d.builder = { v: 1, blocks: [{ id: 'b1', kind: 'verb.draw', set: {} }, null, 'x', { id: 'b2' }] } as unknown as GameDefinition['builder']
    expect(blocksOf(d)).toEqual([])
    expect(ownerOf(d, 'actions', 'draw')).toBeUndefined()
    d.builder = { v: 1, blocks: 'nope' } as unknown as GameDefinition['builder']
    expect(blocksOf(d)).toEqual([])
  })
})

describe('thingsIn: the chips of a move or rule', () => {
  const d = get('crazy-eights')
  const key = (l: { kind: string; id: string }[]): string[] => l.map(t => `${t.kind}:${t.id}`)
  it('a move lists the places, pieces, boards and values it names', () => {
    expect(key(thingsIn(d, d.actions.find(a => a.id === 'draw') as ActionDef))).toEqual(['place:deck', 'place:discard', 'place:hand', 'value:activeSuit'])
  })
  it('a rule lists the thing its event is about, as touching() finds it', () => {
    const made = addEventRule({ ...clone(d), rules: [] }, { id: 'arrives', place: 'discard' }).def
    const r = (made.rules ?? [])[0]
    expect(key(thingsIn(made, r))).toContain('place:discard')
    expect(touching(made, { kind: 'place', id: 'discard' }).rules.map(x => x.id)).toEqual([r.id])
  })
  it('every thing a move touches is a thing the move lists, in the examples', () => {
    for (const [, def] of examples) {
      for (const a of def.actions) for (const t of thingsIn(def, a)) expect(movesTouching(def, t as never).map(x => x.id)).toContain(a.id)
    }
  })
})
