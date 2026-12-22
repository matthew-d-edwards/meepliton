import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { baseEnv } from './env'
import { andList, get, ref } from './ast'
import { dealFromTop, readDeal, readDraw, readTrack, writeDeal, writeTrack } from './patterns'
import { sayStep, sayStepBrief } from './words'

const def = {
  schemaVersion: 4, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 2 },
  components: [{ id: 'cards', zone: 'draw', count: 10 }],
  zones: [{ id: 'draw', label: 'Draw pile', scope: 'shared', visibility: 'hidden', layout: 'stack' }, { id: 'hand', label: 'Hand', scope: 'player', visibility: 'owner', layout: 'row' }],
  vars: [], phases: [], actions: [],
} as unknown as GameDefinition
const env = baseEnv(def)
const deal: Stmt = { op: 'foreach', var: 'p', in: ref('players'), do: [dealFromTop(ref('draw'), get(ref('p'), 'hand'), 3)] }

describe('the Move… presets read back as they were chosen', () => {
  it('reads a deal and writes the same steps back', () => {
    const d = readDeal(deal, def)
    expect(d?.hand).toBe('hand')
    expect(writeDeal(d!)).toEqual(deal)
    expect(sayStep(deal, env)).toBe('Deal 3 from Draw pile to each Hand')
    expect(sayStepBrief(deal, env)).toBe('Deal 3 from Draw pile to each Hand')
  })
  it('does not take another loop for a deal', () => {
    expect(readDeal({ ...deal, in: ref('draw') } as Stmt, def)).toBeNull()
    expect(readDeal({ ...deal, do: [dealFromTop(ref('draw'), get(ref('p'), 'hand'), get(ref('p'), 'hand'))] } as Stmt, def)).toBeNull()
  })
  it('reads a draw for you and for the next player', () => {
    const mine = dealFromTop(ref('draw'), get(ref('me'), 'hand'), 1)
    expect(readDraw((mine as unknown as { args: Expr[] }).args, def)?.hand).toBe('hand')
    expect(sayStep(mine, env)).toBe('You draw 1 from Draw pile')
  })
})

// ── The patterns table: every row reads what it writes, and reads the forms the examples are written in ─────────────────────────────

import { PATTERNS, directionWord, directionsOfBoard, readPattern, startPattern, writePattern } from './patterns'
import { bin, call, isLambda, lambda, lit, not } from './ast'
import { thingEntries, typeOf } from './slotTypes'
import { sayExpr } from './words'

const boardDef = {
  schemaVersion: 5, meta: { name: 'T', description: '', minPlayers: 2, maxPlayers: 2 },
  components: [{ id: 'mark', zone: 'supply', scope: 'player', count: 5 }],
  zones: [{ id: 'supply', label: 'Supply', scope: 'player', visibility: 'public', layout: 'row' }],
  boards: [{ id: 'grid', label: 'Board', generate: { kind: 'grid', rows: 3, cols: 3, diagonals: true } }],
  vars: [], phases: [], rules: [],
  actions: [{ id: 'place', label: 'Place a mark', params: [{ name: 'spot', label: 'Space', from: 'spaces(grid)' }], require: [], effect: '' }],
} as unknown as GameDefinition
const benv = baseEnv(boardDef)

describe('the patterns table', () => {
  const blanksFor: Record<string, Record<string, Expr>> = {
    hasOneOf: { space: ref('s'), who: ref('me') },
    line: { who: ref('me'), n: 3, board: ref('grid') },
    anyLine: { n: 4, board: ref('grid') },
    lineWinners: { n: 4, board: ref('grid') },
    full: { board: ref('grid') },
    go: { from: ref('s'), dir: { op: 'lit', value: 'n' } },
    ray: { from: ref('s'), dir: { op: 'lit', value: 's' } },
    directions: { board: ref('grid') },
    piecesOn: { who: ref('me'), board: ref('grid') },
    whereYouAre: { who: ref('me'), board: ref('grid') },
    spacesLeft: { board: ref('grid'), who: ref('me') },
    theseDirs: { dirs: { op: 'list', items: [lit('nw'), lit('ne')] } as Expr },
    spacesFrom: { n: 2, from: ref('s'), dirs: ref('ds') },
    between: { from: ref('s'), to: ref('t') },
    foeBetween: { who: ref('me'), from: ref('s'), to: ref('t') },
    onRow: { piece: ref('p'), row: 8 },
    listIf: { test: bin('==', ref('a'), 1), yes: { op: 'list', items: [lit('n')] } as Expr, no: { op: 'list', items: [lit('s')] } as Expr },
  }
  it('has a test case for every row', () => { expect(PATTERNS.map(p => p.id).sort()).toEqual(Object.keys(blanksFor).sort()) })
  for (const p of PATTERNS) {
    it(`${p.id}: read(write(blanks)) gives the blanks back`, () => {
      const b = blanksFor[p.id]
      const node = p.write(b, benv)
      expect(readPattern(node)?.pattern.id).toBe(p.id)
      expect(p.read(node)).toEqual(b)
    })
    it(`${p.id}: a row made from the menu reads as itself`, () => {
      const node = startPattern(p.id, benv, 0)
      expect(readPattern(node)?.pattern.id).toBe(p.id)
    })
  }
  it('reads the names a hand-written rule gave the lambda parameters', () => {
    const line = writePattern('line', blanksFor.line, benv) as unknown as { args: [Expr, { param: string }] }
    const renamed = JSON.parse(JSON.stringify(line).split('"s"').join('"cell"').split('"d"').join('"way"').split('"x"').join('"other"')) as Expr
    expect(readPattern(renamed)?.pattern.id).toBe('line')
  })
  it('line: N is stored as N - 1 and reads back, also when N is not a number', () => {
    const n = writePattern('line', { ...blanksFor.line, n: ref('run') }, benv)
    expect(JSON.stringify(n)).toContain('"operator":"-"')
    expect(readPattern(n)?.blanks.n).toEqual(ref('run'))
    expect(JSON.stringify(writePattern('line', blanksFor.line, benv))).toContain('"args":[{"op":"call","fn":"ray"')
  })
  it('onRow: a row that is not a number is written as row - 1 and reads back', () => {
    const n = writePattern('onRow', { piece: ref('p'), row: ref('r') }, benv)
    expect(JSON.stringify(n)).toContain('"operator":"-"')
    expect(readPattern(n)?.blanks.row).toEqual(ref('r'))
  })
  it('a track move reads back into the piece, the number and the board it was written from', () => {
    const t = { piece: ref('p'), n: ref('roll'), board: ref('grid') }
    const st = writeTrack(t) as unknown as { args: unknown[] }
    expect(readTrack(st.args)).toEqual(t)
    expect(readTrack([ref('p'), ref('x')])).toBeNull()
  })
  it('does not read a line whose inner part was changed', () => {
    const node = writePattern('anyLine', blanksFor.anyLine, benv) as unknown as { args: [Expr, { op: string; param: string; body: Expr }] }
    const broken = { ...node, args: [node.args[0], lambda(node.args[1].param, not(node.args[1].body))] } as unknown as Expr
    expect(readPattern(broken)).toBeNull()
  })
  it('has one of: reads count(s) != 0 and !(count(s) == 0), and what it writes is not split in two lines', () => {
    const owner = bin('==', { op: 'get', target: call('last', ref('s')), prop: 'owner' }, ref('me'))
    expect(readPattern(bin('&&', bin('!=', call('count', ref('s')), 0), owner))?.pattern.id).toBe('hasOneOf')
    expect(readPattern(bin('&&', not(bin('==', call('count', ref('s')), 0)), owner))?.pattern.id).toBe('hasOneOf')
    expect(andList(writePattern('hasOneOf', blanksFor.hasOneOf, benv))).toHaveLength(1)
    expect(andList(writePattern('foeBetween', blanksFor.foeBetween, benv))).toHaveLength(1)
    expect(andList(bin('&&', ref('a'), ref('b')))).toHaveLength(2)
  })
  it('says what each row means', () => {
    expect(sayExpr(writePattern('hasOneOf', blanksFor.hasOneOf, benv), benv)).toMatch(/has one of yours$/)
    expect(sayExpr(writePattern('anyLine', blanksFor.anyLine, benv), benv)).toBe('someone gets 4 in a row on Board')
    expect(sayExpr(writePattern('lineWinners', blanksFor.lineWinners, benv), benv)).toBe('whoever has the line')
    expect(sayExpr(writePattern('full', blanksFor.full, benv), benv)).toBe('Board is full')
    expect(sayExpr(writePattern('ray', { from: ref('spot'), dir: { op: 'lit', value: 's' } }, benv), benv)).toMatch(/in a line from .* going down$/)
    expect(sayExpr(writePattern('directions', blanksFor.directions, benv), benv)).toBe('every direction of Board')
  })
  it('types what each row gives', () => {
    expect(typeOf(writePattern('ray', blanksFor.ray, benv), benv)).toBe('list:space')
    expect(typeOf(writePattern('go', blanksFor.go, benv), benv)).toBe('space')
    expect(typeOf(writePattern('line', blanksFor.line, benv), benv)).toBe('bool')
  })
  it('names the directions of a grid, with and without diagonals', () => {
    expect(directionsOfBoard(boardDef)).toEqual(['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'])
    const plain = { ...boardDef, boards: [{ id: 'grid', generate: { kind: 'grid', rows: 3, cols: 3 } }] } as unknown as GameDefinition
    expect(directionsOfBoard(plain)).toEqual(['n', 's', 'w', 'e'])
    expect(['n', 's', 'w', 'e', 'nw'].map(directionWord)).toEqual(['up', 'down', 'left', 'right', 'up-left'])
  })
  it('a lambda is never read as a ray start', () => {
    expect(readPattern(call('ray', ref('s'), lambda('x', ref('x'))))).toBeNull()
    expect(isLambda(lambda('x', 1))).toBe(true)
  })
})

describe('a list cut down to what is empty reads as what it is', () => {
  it('says the spaces of Board that are empty, that have a piece, that have one of yours', () => {
    const spaces = call('spaces', ref('grid'))
    const f = (body: Expr): Expr => call('filter', spaces, lambda('s', body))
    expect(sayExpr(f(bin('==', call('count', ref('s')), 0)), benv)).toBe('the spaces of Board that are empty')
    expect(sayExpr(f(bin('>', call('count', ref('s')), 0)), benv)).toBe('the spaces of Board that have a piece')
    expect(sayExpr(f(writePattern('hasOneOf', { space: ref('s'), who: ref('me') }, benv)), benv)).toBe('the spaces of Board that have one of yours')
  })
})

describe('where a piece is on a track is a number', () => {
  const race = {
    schemaVersion: 5, meta: { name: 'R', description: '', minPlayers: 2, maxPlayers: 2 },
    components: [{ id: 'piece', zone: 'supply', scope: 'player', count: 1 }],
    zones: [{ id: 'supply', label: 'Supply', scope: 'player', visibility: 'public', layout: 'row' }],
    boards: [{ id: 'track', label: 'Track', generate: { kind: 'track', count: 10 } }],
    vars: [], phases: [], rules: [], actions: [],
  } as unknown as GameDefinition
  it('is offered wherever a number is wanted, and says itself in words', () => {
    const e = baseEnv(race, { actionId: 'x' })
    const items = thingEntries(e, 'number').filter(i => i.group === 'Spaces')
    expect(items.map(i => i.label)).toEqual(['the space your piece is on', 'the spaces left to the end'])
    expect(sayExpr(items[0].node as Expr, e)).toBe('the space your piece is on in Track')
    expect(sayExpr(items[1].node as Expr, e)).toBe('the spaces left to the end of Track')
  })
})
