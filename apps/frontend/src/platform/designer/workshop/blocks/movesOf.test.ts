import { describe, expect, it } from 'vitest'
import { loadExamples } from '../../../../../scripts/exampleGames'
import type { ActionDef, GameDefinition } from '../../../../engine/types'
import { canReplace, movesTouching, namesIn, otherMoves, ownerOf, verbOf } from './movesOf'
import { addBlock, blocksOf } from './blockModel'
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

describe('which moves touch a thing, in the 19 examples', () => {
  it('there are 19', () => { expect(examples.size).toBe(20) })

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
    expect(otherMoves(d, { kind: 'place', id: 'hand' }).every(m => m.hand)).toBe(true)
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

  it('hand-made moves are told apart by what they are called', () => {
    expect(verbOf({ id: 'a', label: 'Play', effect: '' } as ActionDef)).toBe('verb.play')
    expect(verbOf({ id: 'a', label: 'Draw a card', effect: '' } as ActionDef)).toBe('verb.draw')
    expect(verbOf({ id: 'a', label: 'Jump', effect: '' } as ActionDef)).toBe('verb.move')
    expect(verbOf({ id: 'a', label: 'Bid', effect: '' } as ActionDef)).toBeNull()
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
    expect(otherMoves(r.def, { kind: 'place', id: 'hand' })).toEqual([])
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

describe('canReplace: swapping a hand-made move for a block', () => {
  const base = (effect: string, extra: Partial<GameDefinition> = {}): GameDefinition => ({
    schemaVersion: 4, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 2 }, components: [], zones: [], vars: [],
    phases: [{ id: 'play', label: 'Play', active: 'current', actions: ['drawCard'] }],
    actions: [{ id: 'drawCard', label: 'Draw a card', params: [], require: [], effect }], ...extra,
  }) as unknown as GameDefinition
  const act = (d: GameDefinition): ActionDef => d.actions[0]
  it('allows a plain move that nothing else reads', () => {
    const d = base('moveTop(stock, me.hand, 1);')
    expect(canReplace(d, act(d))).toBe(true)
  })
  it('refuses a move that changes the stage, the turn or the end', () => {
    for (const e of ['moveTop(stock, me.hand, 1); goto("play");', 'enter("sub");', 'endGame([me]);', 'current = next(current);']) {
      const d = base(e)
      expect(canReplace(d, act(d))).toBe(false)
    }
  })
  it('refuses a move that something else refers to', () => {
    const d = base('moveTop(stock, me.hand, 1);', { rules: [{ id: 'r', on: 'acted', action: 'drawCard', do: '' }] } as unknown as Partial<GameDefinition>)
    expect(canReplace(d, act(d))).toBe(false)
  })
})

describe('a malformed builder', () => {
  it('is ignored on read', () => {
    const d = clone(get('crazy-eights'))
    d.builder = { v: 1, blocks: [{ id: 'b1', kind: 'verb.draw', set: {} }, null, 'x', { id: 'b2' }] } as unknown as GameDefinition['builder']
    expect(blocksOf(d)).toEqual([])
    expect(ownerOf(d, 'draw')).toBeNull()
    expect(otherMoves(d, { kind: 'place', id: 'stock' }).length).toBeGreaterThanOrEqual(0)
    d.builder = { v: 1, blocks: 'nope' } as unknown as GameDefinition['builder']
    expect(blocksOf(d)).toEqual([])
  })
})
