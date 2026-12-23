// The menus are made of the game's objects: what a blank game shows, what each object offers, and that nothing is offered that cannot work.
import { describe, expect, it } from 'vitest'
import type { GameDefinition, RuleDef } from '../../../../engine/types'
import { keyOf } from './ast'
import { baseEnv, envForAction, envForRule } from './env'
import { loadExamples } from '../../../../../scripts/exampleGames'
import { actionsOf, canDoOf, conditionStarters, endMenu, endsOf, eventTree, eventsOf, startOf, stepStarters, type ObjectRow } from './objectMenu'
import { sayStep, sayStepBrief } from './words'
import type { Stmt } from '../../../../engine/types'
import { H, slotItems } from './slotTypes'
import { fromSlotItems, reach } from '../pickerModel'

const blank = { schemaVersion: 5, meta: { name: 'T', minPlayers: 2, maxPlayers: 2 }, vars: [], phases: [{ id: 'play', label: 'Play', active: 'current', actions: [] }], rules: [], zones: [], components: [], actions: [] } as unknown as GameDefinition
const game = {
  ...blank,
  zones: [{ id: 'draw', label: 'Draw pile', scope: 'shared', visibility: 'hidden', layout: 'pile' }, { id: 'pile', label: 'Pile', scope: 'shared', visibility: 'public', layout: 'pile' }, { id: 'hand', label: 'Hand', scope: 'player', visibility: 'owner', layout: 'fan' }],
  components: [{ id: 'cards', zone: 'draw', product: { suit: ['a', 'b'], rank: [1, 2, 3] }, count: 1 }, { id: 'tokens', zone: 'draw', count: 4, props: { kind: 'token' } }],
  vars: [{ id: 'score', label: 'Score', scope: 'player', initial: 0 }],
  actions: [{ id: 'play', label: 'Play', params: [{ name: 'card', label: 'Card', from: 'me.hand' }], require: [], effect: [] }],
} as unknown as GameDefinition
const labels = (l: { label: string; children?: unknown[] }[]): string[] => l.map(x => x.label)

import { findRows, fromStarters } from '../pickerModel'
import { addItem } from '../palette/items'

describe('a blank game', () => {
  it('offers only the built-in objects, the Make rows and the general steps', () => {
    const top = stepStarters(baseEnv(blank, { actionId: 'x' }))
    expect(labels(top)).toEqual(['Players', 'Game', 'Move \u2014 needs a track', 'Roll \u2014 needs a die', 'Draw or deal \u2014 needs a hand', 'Shuffle \u2014 needs a pile', 'Set or add \u2014 needs a value', 'If\u2026', 'Repeat for each\u2026', 'Remember\u2026'])
    expect(top.some(s => s.id.startsWith('make-'))).toBe(false)
  })
  it('keeps every verb findable: a verb the game lacks the thing for is listed with what it needs, and adds it', () => {
    const top = stepStarters(baseEnv(blank, { actionId: 'x' }))
    expect(top.find(s => s.id === 'need-move')).toMatchObject({ adds: 'track', heading: 'Make' })
    expect(top.find(s => s.id === 'need-roll')?.adds).toBe('dice')
    for (const w of ['move', 'roll', 'draw', 'deal', 'shuffle', 'set', 'add']) expect(findRows(fromStarters(top), w).length, w).toBeGreaterThan(0)
  })
  it('drops the row once the game has the thing', () => {
    const d = addItem(blank, 'dice')
    expect(d.ok).toBe(true)
    if (!d.ok) return
    const top = stepStarters(baseEnv(d.def, { actionId: 'x' }))
    expect(top.some(s => s.id === 'need-roll')).toBe(false)
    expect(findRows(fromStarters(top), 'roll').length).toBeGreaterThan(0)
  })
  it('has nothing to raise but a turn and a becoming-true', () => {
    expect(eventTree(blank).map(x => x.obj.label)).toEqual(['Players', 'Game'])
  })
})

describe('a game with a deck, tokens, a hand and a score', () => {
  const env = envForAction(game, game.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })
  it('lists each place by name with one row for each real target', () => {
    const top = stepStarters(env)
    const draw = top.find(s => s.label === 'Draw pile')
    expect(labels(draw?.children ?? [])).toEqual(expect.arrayContaining(['Shuffle', 'Draw', 'Deal', 'Lay out', 'Gather into', 'Move the top piece to\u2026']))
    expect(top.find(s => s.label === 'This move')?.children?.map(c => c.label)).not.toContain('Move Card to your Hand')
    expect(top.find(s => s.label === 'This move')?.children?.map(c => c.label)).toEqual(expect.arrayContaining(['Move Card to Pile', 'Remove Card']))
    expect(labels(top.find(s => s.label === 'Score')?.children ?? [])).toEqual(['Add', 'Take away', 'Set to\u2026'])
    expect(top.some(s => s.id.startsWith('make-pile'))).toBe(false)
  })
  it('offers "same as the top card" for every place, and not the hidden kind column', () => {
    const tests = conditionStarters(env)
    const placeTests = tests.flatMap(s => s.children ?? []).map(s => s.label)
    expect(placeTests.some(l => /^Card has the same rank as the top piece of Draw pile$/.test(l))).toBe(true)
    expect(placeTests.some(l => /^Card has the same rank as the top piece of Pile$/.test(l))).toBe(true)
    expect(placeTests.some(l => /^Card has the same suit as the top piece of Pile$/.test(l))).toBe(true)
    expect(placeTests.some(l => /kind/i.test(l))).toBe(false)
    expect(labels(tests).slice(-3)).toEqual(['Any of a list\u2026', 'Every one of a list\u2026', 'None of a list\u2026'])
  })
  it('says they and their for the player whose turn it is in a turn rule', () => {
    const rule = { id: 'r', on: 'turn', do: [] } as unknown as RuleDef
    const tests = conditionStarters(envForRule(game, rule)).flatMap(s => s.children ?? []).map(s => s.label)
    expect(tests).toContain('Their score is at least\u2026')
    expect(tests.some(l => /^Your score/.test(l))).toBe(false)
  })
  it('lists events of the places, the move, the value and the players', () => {
    const tree = eventTree(game).map(x => [x.obj.label, x.entries.map(e => e.label)])
    expect(tree).toEqual(expect.arrayContaining([['Draw pile', ['Is empty', 'Arrives', 'Leaves', 'Becomes empty']], ['Hand', ['Is empty', 'Every one is empty', 'Arrives', 'Leaves', 'Becomes empty']], ['Play', ['Is done', 'Is tried']], ['Score', ['Changes', 'Reaches a number']], ['Players', ['Turn starts', 'Everyone is finished for this round']]]))
  })
})

describe('what a thing offers to start a move or a rule from', () => {
  const ids = (l: { id: string }[]): string[] => l.map(x => x.id)
  it('a shared place offers Draw, Shuffle and sending its top card on; a hand offers Play and Draw into it', () => {
    expect(ids(canDoOf(game, { kind: 'place', id: 'draw' }))).toEqual(['verb.draw', 'shuffle-draw', 'offer-move'])
    expect(ids(canDoOf(game, { kind: 'place', id: 'hand' }))).toEqual(['verb.play', 'verb.draw', 'offer-move'])
  })
  it('a verb entry has the thing already in its slot', () => {
    const draw = canDoOf(game, { kind: 'place', id: 'draw' }).find(e => e.id === 'verb.draw')
    expect(draw?.offer?.from).toBe('draw')
    const play = canDoOf(game, { kind: 'place', id: 'hand' }).find(e => e.id === 'verb.play')
    expect(play?.offer?.from).toBe('hand')
  })
  it('a value offers its own steps and nothing else; a thing with nothing to do offers nothing', () => {
    expect(ids(canDoOf(game, { kind: 'value', id: 'score' }))).toEqual(['add-score', 'sub-score', 'set-score'])
    expect(canDoOf(game, { kind: 'space', id: 'b@a' })).toEqual([])
  })
  it('"Played" and "Play only if" are not events: playing makes a move', () => {
    expect(eventsOf(game, { kind: 'piece', id: 'cards' }).map(e => e.label)).toEqual(['Moves'])
  })
  it('a player\u2019s place becomes empty when any player has none left in it', () => {
    expect(eventsOf(game, { kind: 'place', id: 'hand' }).map(e => e.label)).toEqual(['Is empty', 'Every one is empty', 'Arrives', 'Leaves', 'Becomes empty'])
  })
  it('a hand\u2019s first When is the whole rule that ends the game and says who wins', () => {
    const [first] = eventsOf(game, { kind: 'place', id: 'hand' })
    expect(first.phrase).toMatch(/is empty \u2014 then they win$/)
    const r = first.run(game)
    expect(r?.def.rules?.some(x => JSON.stringify(x.do).includes('endGame'))).toBe(true)
  })
  it('a rule made from "becomes empty" is titled by those words', () => {
    const hand = eventsOf(game, { kind: 'place', id: 'hand' }).find(e => e.id === 'empty')
    const draw = eventsOf(game, { kind: 'place', id: 'draw' }).find(e => e.id === 'empty')
    expect(hand?.run(game)?.select).toEqual({ kind: 'rule', id: 'whenAPlayerHasNoPiecesInHand' })
    expect(draw?.run(game)?.select).toEqual({ kind: 'rule', id: 'whenDrawPileBecomesEmpty' })
  })
  it('a place can be asked how many it holds', () => {
    const tests = conditionStarters(envForAction(game, game.actions[0] as { params?: { name: string }[] })).flatMap(s => s.children ?? []).map(s => s.label)
    expect(tests).toContain('The number of pieces in Pile is at least\u2026')
  })
  it('at the start a shared place can shuffle and deal, a hand and a board offer nothing', () => {
    expect(startOf(game, { kind: 'place', id: 'draw' }).map(s => s.label)).toEqual(expect.arrayContaining(['Shuffle', 'Deal']))
    expect(startOf(game, { kind: 'place', id: 'hand' })).toEqual([])
  })
  it('a board with named spaces lets a rule start from one', () => {
    const named = { ...game, boards: [{ id: 'b', spaces: [{ id: 'home', label: 'Home', x: 0, y: 0 }] }] } as unknown as GameDefinition
    const e = eventsOf(named, { kind: 'board', id: 'b' }).find(x => x.id === 'space-home')
    expect(e?.phrase).toBe('A piece lands on Home')
    expect(e?.choice).toEqual({ id: 'arrives', place: 'b@home' })
  })
  it('a piece, place or board with a value of its own offers "changes" on the Rules page too', () => {
    const withVar = { ...game, components: game.components.map(c => ({ ...c, vars: [{ id: 'worth', type: 'number' }] })) } as unknown as GameDefinition
    const id = withVar.components[0].id
    const e = eventsOf(withVar, { kind: 'piece', id }).find(x => x.id === 'changes:worth')
    expect(e?.choice).toEqual({ id: 'changes', of: `${id}.worth` })
    expect(eventTree(withVar).some(t => t.obj.id === id && t.entries.some(x => x.id === 'changes:worth'))).toBe(true)
    expect(eventsOf(game, { kind: 'piece', id }).some(x => x.id.startsWith('changes'))).toBe(false)
  })
})

describe('the short menu of a number slot', () => {
  const env = envForAction(game, game.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })
  const items = slotItems(env, 'number')
  it('reaches the top card of every place, and every heading is reachable from the top', () => {
    expect(items.some(i => i.group === H.top && /top card of Pile$|top piece of Pile$/.test(i.label))).toBe(true)
    expect(reach(fromSlotItems(items)).entries).toBe(items.length)
  })
  it('says your score inside a move, not also the current player\u2019s', () => {
    expect(items.some(i => i.label === 'your score')).toBe(true)
    expect(items.some(i => /current player.s score/.test(i.label))).toBe(false)
  })
})

describe('a piece can be sent to a space', () => {
  const withBoard = { ...game, boards: [{ id: 'grid', label: 'Board', generate: { kind: 'grid', rows: 3, cols: 3 } }] } as unknown as GameDefinition
  it('offers a new pick of a space in the "to" slot, then lists that pick under Spaces', () => {
    const none = envForAction(withBoard, withBoard.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })
    expect(slotItems(none, 'place').some(i => i.label === 'New space pick\u2026' && i.make?.from === 'spaces(grid)')).toBe(true)
    const picked = { ...withBoard, actions: [{ ...withBoard.actions[0], params: [{ name: 'card', label: 'Card', from: 'me.hand' }, { name: 'spot', label: 'Space', from: 'spaces(grid)' }] }] } as unknown as GameDefinition
    const env = envForAction(picked, picked.actions[0] as { params?: { name: string; label?: string; kind?: string }[] })
    expect(slotItems(env, 'place').some(i => i.group === H.spaces && i.label === 'Space')).toBe(true)
    expect(stepStarters(env).find(s => s.label === 'This move')?.children?.some(c => c.label === 'Move Card to Space')).toBe(true)
  })
})

describe('a die and a track', () => {
  const g = {
    ...blank,
    zones: [{ id: 'dice', label: 'Dice', scope: 'shared', visibility: 'public', layout: 'row' }],
    components: [{ id: 'die', zone: 'dice', count: 1, items: [{ props: { sides: 6 } }] }, { id: 'pawn', zone: 'dice', count: 1 }],
    boards: [{ id: 'track', label: 'Track', generate: { kind: 'track', count: 10 }, spaces: [] }],
    actions: [{ id: 'go', label: 'Go', params: [{ name: 'pawn', label: 'Pawn', from: 'pawn' }], require: [], effect: [] }],
  } as unknown as GameDefinition
  const top = stepStarters(envForAction(g, g.actions[0] as { params?: { name: string }[] }))
  it('rolls the die from the Die object', () => {
    expect(labels(top.find(s => s.label === 'Die')?.children ?? [])).toEqual(['Roll Die'])
    expect(top.some(s => s.id === 'make-die')).toBe(false)
  })
  it('moves a piece along the track in the shape the sentence reader knows', () => {
    const row = top.find(s => s.label === 'Track')?.children?.find(c => c.id.startsWith('along-pawn'))
    expect(row?.label).toBe('Move Pawn forward by the roll along Track')
    expect(JSON.stringify(row?.make?.())).toContain('spaceOf')
    expect(JSON.stringify(row?.make?.())).toContain('face')
  })
  it('rolling sets the die\u2019s face, and the roll is offered where a number is wanted', () => {
    const roll = top.find(s => s.label === 'Die')?.children?.[0]
    expect(JSON.stringify(roll?.make?.())).toContain('"random"')
    expect(sayStep(roll?.make?.() as Stmt, envForAction(g, g.actions[0] as { params?: { name: string }[] }))).toBe('Roll the die')
    const items = slotItems(envForAction(g, g.actions[0] as { params?: { name: string }[] }), 'number')
    expect(items.some(i => i.label === 'the roll of the die')).toBe(true)
  })
  it('the track move says what it does, by the roll', () => {
    const e = envForAction(g, g.actions[0] as { params?: { name: string }[] })
    const own = { ...g, components: [{ id: 'pawn', zone: 'dice', count: 1, scope: 'player' }, g.components[0]] } as unknown as GameDefinition
    const env = envForAction(own, own.actions[0] as { params?: { name: string }[] })
    const row = stepStarters(env).find(s => s.label === 'Track')?.children?.find(c => c.id.startsWith('alongOwn'))
    expect(sayStepBrief(row?.make?.() as Stmt, env)).toBe('Move each of your pieces on Track forward by the roll of the die')
    void e
  })
  it('a die offers Roll to players and "is rolled" as an event', () => {
    expect(canDoOf(g, { kind: 'die', id: 'die' }).map(e => e.label)).toEqual(['Roll Die'])
    expect(eventsOf(g, { kind: 'die', id: 'die' }).map(e => e.phrase)).toEqual(['Die is rolled'])
  })
})

describe('a race on a track', () => {
  const race = {
    ...blank,
    zones: [{ id: 'supply', label: 'Supply', scope: 'player', visibility: 'public', layout: 'row' }],
    components: [{ id: 'piece', zone: 'supply', count: 1, scope: 'player' }],
    boards: [{ id: 'track', label: 'Track', generate: { kind: 'track', count: 10 } }],
  } as unknown as GameDefinition
  it('the piece and the board offer "reaches the last space": one end block, which asks who wins', () => {
    const e = endsOf(race, { kind: 'piece', id: 'piece' }).find(x => x.id === 'last-piece')!
    expect(e.phrase).toBe('A piece reaches the last space of Track')
    const r = e.run(race)!
    expect(r.ask).toEqual({ mode: 'wins' })
    expect(r.def.builder?.blocks?.map(b => [b.kind, b.set.one])).toEqual([['end.all', true]])
    expect(r.def.rules?.[0].if).toContain('> 0')
  })
  it('track spaces are numbered from 1 wherever one is named', () => {
    const painted = { ...race, boards: [{ ...race.boards![0], spaces: [{ id: '4', props: { shade: 'Coin' } }] }] } as unknown as GameDefinition
    expect(eventsOf(painted, { kind: 'board', id: 'track' }).map(x => x.label)).toContain('Lands on space 5')
  })
  it('a ring has no last space', () => {
    const ring = { ...race, boards: [{ id: 'track', label: 'Ring', generate: { kind: 'track', count: 10, loop: true } }] } as unknown as GameDefinition
    expect(endsOf(ring, { kind: 'piece', id: 'piece' })).toEqual([])
  })
  it('a node reads the same whatever order the server wrote its keys in', () => {
    expect(keyOf({ op: 'get', target: { op: 'ref', name: 'a' }, prop: 'x' })).toBe(keyOf({ prop: 'x', target: { name: 'a', op: 'ref' }, op: 'get' }))
  })
})

describe('each verb is offered once', () => {
  const fenlight = loadExamples().get('fenlight') as GameDefinition
  it('a place with several targets lists one row for each verb', () => {
    expect(canDoOf(fenlight, { kind: 'place', id: 'bank' }).map(e => e.label)).toEqual(['Draw from Bank', 'Shuffle', 'Move a piece from Bank to\u2026'])
    const env = envForAction(fenlight, { id: '$new' })
    expect(actionsOf(env, { kind: 'place', id: 'bank', label: 'Bank', heading: '' } as ObjectRow).map(e => e.label)).toEqual(
      ['Shuffle', 'Draw', 'Deal', 'Lay out', 'Gather into', 'Move the top piece to\u2026'])
  })
})

describe('what can end the game: one list from the objects', () => {
  const titles = (d: GameDefinition): string[] => endMenu(d).entries.flatMap(e => (e.children ?? []).map(c => c.label))
  it('offers each thing what can end it, and nothing a game lacks the parts for', () => {
    expect(titles(blank)).toEqual(['After 20 turns'])
    expect(titles(game)).toEqual(['Draw pile is empty', 'A player\u2019s Hand is empty', 'Every Hand is empty', 'Score reaches 10', 'Nobody can do anything', 'A new round starts — the game ends after N rounds', 'After 20 turns'])
  })
  it('a track ends on its last space, a grid on a line or when it is full', () => {
    const track = { ...blank, components: [{ id: 'pawn', zone: 'draw', scope: 'player', count: 1 }], boards: [{ id: 'track', label: 'Track', generate: { kind: 'track', count: 10 } }] } as unknown as GameDefinition
    expect(titles(track)).toEqual(['A pawn reaches the last space of Track', 'All of a player\u2019s pawns are on the last space of Track', 'After 20 turns'])
    const grid = { ...blank, components: [{ id: 'mark', zone: 'draw', scope: 'player', count: 1 }], boards: [{ id: 'board', label: 'Board', generate: { kind: 'grid', rows: 3, cols: 3 } }] } as unknown as GameDefinition
    expect(titles(grid)).toEqual(['Someone gets 3 in a row on Board', 'Board is full', 'After 20 turns'])
  })
  it('the picked entry writes the rule', () => {
    const e = endMenu(game).byId.get('value:score:reach')!
    const r = e.run(game)!
    expect(r.def.rules?.some(x => JSON.stringify(x.do).includes('endGame') || String(x.do).includes('endGame'))).toBe(true)
        expect(endsOf(game, { kind: 'move', id: 'play' })).toEqual([])
  })
})
