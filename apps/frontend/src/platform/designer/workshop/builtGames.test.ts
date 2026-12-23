// Three games built from Blank by calling what the prompts call (docs/ui-plans/build-steps-*.md). Each definition must equal the one committed
// in __built__/, which the engine plays (BuiltGamesTests.cs). A deliberate change is written with `UPDATE_BUILT=1 npx vitest run builtGames`,
// then their summaries need the parsed text again: `npx vite-node scripts/genExampleAsts.ts`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { GameDefinition, Stmt } from '../../../engine/types'
import { applyEnd, noMoreDraws } from './afterAll'
import { winAnswers } from './blocks/mech/winner'
import { blocksOf, changeSettings, settle, statusOf } from './blocks/blockModel'
import { applyFill } from './blocks/compose'
import { dealAtStart } from './drawer/startWith'
import { chooseWinner } from './blocks/tileFix'
import { setLimit } from './drawer/placeModel'
import { ownProblems } from './problemWords'
import { DEFAULT_DECK, ORDER_WORTH, type MadeAnswer } from './makeModel'
import { buildItem } from './palette/items'
import { fixtureKey, piecesOf, type AstFixture } from './sentence/exampleTexts'
import { endMenu, startOf } from './sentence/objectMenu'
import * as W from './sentence/words'
import { withLimit } from './total'
import * as C from './commands'
import { resized } from './boardEdit/tools'
import { ensureDone, thenStep } from './blocks/turn'
import { DEFAULT_ANSWER, offered, type OfferAnswer } from './blocks/moveAsk'
import type { Offer } from './ask'
import { ref } from './sentence/ast'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '__built__')

/** What the Workshop's one commit path does to every change. */
const commit = settle

const blank = (min: number, max: number): GameDefinition => ({ schemaVersion: 5, meta: { name: 'Built', minPlayers: min, maxPlayers: max, teams: 'none' }, components: [], zones: [], vars: [], functions: [], setup: '', phases: [{ id: 'play', label: 'Play', active: 'current', prompt: '', actions: [] }], actions: [], view: {} }) as unknown as GameDefinition
const ok = <T extends object>(r: T): Exclude<T, { error: string }> => { if ('error' in r) throw new Error(String(r.error)); return r as Exclude<T, { error: string }> }
function make(d: GameDefinition, item: string, answer: MadeAnswer | undefined): { def: GameDefinition; id: string } {
  const r = buildItem(d, item, { layout: 'wide' }, answer)
  if (!r.ok) throw new Error(r.message)
  return { def: commit(d, r.def), id: r.made.select?.id ?? '' }
}
const move = (d: GameDefinition, o: Offer, a: Partial<OfferAnswer>): GameDefinition => commit(d, ok(offered(o, { ...DEFAULT_ANSWER, ...a })(d)).def)
/** One "At start\u2026" line, picked from a place's menu (start text is read into steps as the panel does). */
function atStart(d: GameDefinition, place: string, entry: string, n?: number): GameDefinition {
  const st = startOf(d, { kind: 'place', id: place }).find(s => s.id.startsWith(entry))?.make?.()
  if (!st) throw new Error(`no start entry ${entry}`)
  const steps: Stmt[] = Array.isArray(d.setup) ? d.setup : [...String(d.setup ?? '').matchAll(/shuffle\((\w+)\);/g)].map(m => ({ op: 'do', fn: 'shuffle', args: [ref(m[1])] }))
  const line = n === undefined ? st : JSON.parse(JSON.stringify(st).replace('},1]}', `},${n}]}`)) as Stmt
  return commit(d, { ...d, setup: [...steps, line] })
}
const end = (d: GameDefinition, phrase: string): GameDefinition => {
  const m = endMenu(d)
  const id = m.entries.flatMap(e => e.children ?? []).find(c => c.label === phrase)?.id
  return commit(d, ok(m.byId.get(id ?? '')?.run(d) ?? { error: `no end "${phrase}"` }).def)
}

function blackjack(): GameDefinition {
  const deck = make(blank(1, 5), 'deck', { kind: 'deck', a: { ...DEFAULT_DECK, decks: 2, number: true } })
  const pile = deck.def.components.find(c => c.id === deck.id)!.zone
  let d = move(deck.def, { from: pile }, { turn: 'on', name: 'Hit', finish: 'Stand', seen: 'public', limit: 21 })
  d = atStart(d, pile, 'deal-', 2)
  const dealer = make(d, 'hand', { kind: 'place', a: { whose: 'shared', seen: 'public', label: 'Dealer' } })
  d = atStart(dealer.def, dealer.id, 'dealDown-')
  d = commit(d, ok(applyEnd(d, { place: dealer.id, n: 17, end: true, win: winAnswers(d).find(a => a.set.who === 'beats')! })).def)
  return atStart(d, dealer.id, 'dealUp-')
}

/** `steps` is done to the game between the play move and the rule for a full spot. */
function tricks(steps = (d: GameDefinition): GameDefinition => d): GameDefinition {
  const deck = make(blank(3, 4), 'deck', { kind: 'deck', a: { ...DEFAULT_DECK, number: true, order: true, worth: ORDER_WORTH } })
  let d = commit(deck.def, dealAtStart(deck.def)!.def)
  const hand = d.zones.find(z => z.scope === 'player')!.id
  d = move(d, { from: hand }, { set: { spot: 'Trick', to: '', match: ['suit'], at: 'first', ifCan: true } })
  const spot = d.zones.at(-1)!.id
  d = steps(d)
  d = commit(d, ok(applyFill(d, { place: spot, number: 'strength', suit: 'suit', gets: 'score', points: 1, to: '', next: true })).def)
  return commit(d, ok(applyEnd(d, { place: null, hands: hand, n: 17, end: true, win: winAnswers(d).find(a => a.set.who === 'best')! })).def)
}

function pawns(count = 2, dice = 0): GameDefinition {
  const track = make(blank(2, 4), 'track', { kind: 'track', a: { count: 20, perRow: 0, loop: false } })
  const rolled = dice ? make(track.def, 'dice', { kind: 'thing', a: { name: '', whose: 'shared', n: dice, sides: 6, start: '' } }).def : track.def
  const piece = make(rolled, 'piece', { kind: 'thing', a: { name: '', whose: 'player', n: count, sides: 6, start: '' } })
  const zone = piece.def.components.find(c => c.id === piece.id)!.zone
  const d = move(piece.def, { from: zone, to: track.id, piece: piece.id }, { set: { land: 'send' } })
  return end(d, 'All of a player\u2019s pieces are on the last space of Track')
}

const asts = JSON.parse(((): string => { try { return readFileSync(join(OUT, 'asts.json'), 'utf8') } catch { return '{}' } })()) as AstFixture
/** The one-line summaries of a game's scripts and conditions, and the block moves' own lines. */
function summaries(game: string, def: GameDefinition): string[] {
  return piecesOf(game, def).map(p => {
    const node = asts[fixtureKey(p.kind, p.text)]
    if (!node) return `not parsed, run genExampleAsts: ${p.text}`
    return p.kind === 'expr' ? W.sayExpr(node as never, p.env) : W.sayLeads(node as Stmt[], p.env).steps.join(' \u00B7 ')
  })
}

/** A turn in two steps ("The next thing they do"): the first moves keep the turn, an "Ends your turn" button passes it. */
function twoSteps(d: GameDefinition): GameDefinition {
  const two = thenStep(d, 'play')!
  return move(two.def, { from: '', button: true, stage: two.stageId }, {})
}
/** The pawn race in two steps, with a button that finishes a player for good; the game ends when everyone has. */
function finishing(): GameDefinition {
  const d = twoSteps(pawns())
  const base = ensureDone(d)
  return end(move(base, { from: '', button: true, stage: 'play' }, { set: { name: 'Finish', turn: 'done' } }), 'Everyone is finished for this round')
}

/** "Best total not over" changed on the place afterwards. */
function raised(): GameDefinition {
  const d = blackjack()
  return commit(d, withLimit(d, 'total', 25))
}
/** How many pawns each has, changed on the piece afterwards. */
function recount(d: GameDefinition, n: number): GameDefinition {
  return commit(d, { ...d, components: d.components.map(c => (c.id === 'piece' ? { ...c, count: n } : c)) })
}

/** War: no score; the best card takes the others into its player's own pile, and the most cards wins. */
function war(): GameDefinition {
  const deck = make(blank(2, 3), 'deck', { kind: 'deck', a: { ...DEFAULT_DECK, number: true, order: true, worth: ORDER_WORTH } })
  let d = commit(deck.def, dealAtStart(deck.def)!.def)
  const hand = d.zones.find(z => z.scope === 'player')!.id
  d = move(d, { from: hand }, { set: { spot: 'Played', to: '' } })
  const spot = d.zones.at(-1)!.id
  d = commit(d, ok(applyFill(d, { place: spot, number: 'strength', suit: '', gets: 'take', points: 1, to: '', next: true })).def)
  const most = winAnswers(d)[0]
  return commit(d, ok(applyEnd(d, { place: null, hands: hand, n: 17, end: true, win: most })).def)
}

/** Match suit or rank, or draw; no drawing once the pile is empty; an empty hand wins, else fewest cards when nobody can do anything. */
function shedding(): GameDefinition {
  const deck = make(blank(2, 4), 'deck', { kind: 'deck', a: { ...DEFAULT_DECK, number: true, order: true, worth: ORDER_WORTH } })
  const stock = deck.def.components.find(c => c.id === deck.id)!.zone
  const discard = make(deck.def, 'pile', { kind: 'place', a: { whose: 'shared', seen: 'public', label: 'Discard pile' } })
  let d = commit(discard.def, dealAtStart(discard.def)!.def)
  d = atStart(d, discard.id, 'dealUp-')
  const hand = d.zones.find(z => z.scope === 'player')!.id
  d = move(d, { from: hand }, { set: { to: discard.id, match: ['suit', 'rank'] } })
  d = move(d, { from: stock }, {})
  d = end(d, 'A player\u2019s Hand is empty')
  d = commit(d, ok(noMoreDraws(d, blocksOf(d).find(b => b.kind === 'move' && b.set.to !== discard.id)!.id)).def)
  return commit(d, ok(applyEnd(d, { place: null, n: 17, end: false, win: winAnswers(d)[0] })).def)
}

/** Market row: numbers 1\u201310, three of each; four face up, take the one you want, refilled; the highest total wins when the row is empty. */
function market(): GameDefinition {
  const deck = make(blank(2, 4), 'deck', { kind: 'deck', a: { ...DEFAULT_DECK, cards: { id: 'numbers', input: { from: 1, to: 10, each: 3 } } } })
  const row = make(deck.def, 'row', { kind: 'place', a: { whose: 'shared', seen: 'public', label: 'Market' } })
  let d = commit(row.def, setLimit(row.def, row.id, 4))
  d = atStart(d, row.id, 'dealUp-', 4)
  const mine = make(d, 'row', { kind: 'place', a: { whose: 'player', seen: 'public', label: 'Collection' } })
  d = move(mine.def, { from: row.id, pick: true }, { name: 'Take a card' })
  d = end(d, 'Market is empty')
  return commit(d, ok(chooseWinner(d, winAnswers(d).find(a => String(a.set.of).startsWith('sum:'))!.set)).def)
}

/** Worker placement: two workers each, three spots holding one, goods and a score; a new round when nobody can place, four rounds. */
function fields(): GameDefinition {
  let d = blank(2, 3)
  const spot = (label: string): string => {
    const a = make(d, 'area', { kind: 'place', a: { whose: 'shared', seen: 'public', label } })
    d = commit(a.def, setLimit(a.def, a.id, 1))
    return a.id
  }
  const [forest, quarry, market] = ['Forest', 'Quarry', 'Market'].map(spot)
  const value = (name: string): string => {
    const v = make(d, 'value', { kind: 'thing', a: { name, whose: 'player', n: 0, sides: 6, start: '' } })
    d = v.def
    return v.id
  }
  const [wood, stone, score] = ['Wood', 'Stone', 'Score'].map(value)
  const worker = make(d, 'piece', { kind: 'thing', a: { name: 'Worker', whose: 'player', n: 2, sides: 6, start: '$mine' } })
  const home = worker.def.components.find(c => c.id === worker.id)!.zone
  const fx = ([[forest, wood, 2], [quarry, stone, 2], [market, wood, -2], [market, stone, -2], [market, score, 3]] as const).map(([at, value, n]) => ({ at, value, how: 'add', n }))
  d = move(worker.def, { from: home, to: forest }, { set: { also: [quarry, market], fx } })
  d = end(d, 'A new round starts \u2014 the game ends after N rounds')
  return commit(d, ok(applyEnd(d, { place: null, n: 17, end: false, win: winAnswers(d).find(c => c.label === 'Most Score')! })).def)
}

/** Push your luck: roll while you dare, a 1 loses the turn total, Bank keeps it; first to 30. */
function dice(): GameDefinition {
  const die = make(blank(2, 4), 'dice', { kind: 'thing', a: { name: '', whose: 'shared', n: 1, sides: 6, start: '' } })
  let d = die.def
  const value = (name: string, whose: 'shared' | 'player'): string => { const v = make(d, 'value', { kind: 'thing', a: { name, whose, n: 0, sides: 6, start: '' } }); d = v.def; return v.id }
  const [total, score] = [value('Turn total', 'shared'), value('Score', 'player')]
  const lies = d.components[0].zone
  d = move(d, { from: lies }, { set: { fx: [{ value: total, how: '$roll', n: 0 }, { shows: 1, value: total, how: 'set', n: 0 }, { shows: 1, value: '', how: 'end', n: 0 }] } })
  d = move(d, { from: '', button: { layout: 'wide' } }, { set: { name: 'Bank', fx: [{ value: score, how: total, n: 0 }, { value: total, how: 'set', n: 0 }] } })
  d = end(d, 'Score reaches 10')
  return commit(d, ok(changeSettings(d, blocksOf(d).at(-1)!.id, { ...blocksOf(d).at(-1)!.set, n: 30 })).def)
}

/** A tile-placing game: twelve tiles each onto a 5 by 5 board, a point for each of their own next to it. Nobody can act also covers two players, whose tiles run out first. */
function neighbours(): GameDefinition {
  const board = make(blank(2, 3), 'board', undefined)
  let d = commit(board.def, { ...board.def, boards: board.def.boards!.map(b => ({ ...b, generate: resized(b.generate!, { rows: 5, cols: 5 }) })) })
  const tile = make(d, 'piece', { kind: 'thing', a: { name: 'Tile', whose: 'player', n: 12, sides: 6, start: '$mine' } })
  const home = tile.def.components.find(c => c.id === tile.id)!.zone
  const score = make(tile.def, 'value', { kind: 'thing', a: { name: 'Score', whose: 'player', n: 0, sides: 6, start: '' } })
  d = move(score.def, { from: home, to: board.id }, { set: { fx: [{ at: board.id, value: score.id, how: 'add', n: 1, each: { whose: 'own', piece: tile.id, where: 'next' } }] } })
  d = end(d, 'Board is full')
  d = commit(d, ok(chooseWinner(d, winAnswers(d).find(a => a.label === 'Most Score')!.set)).def)
  return end(d, 'Nobody can do anything')
}

/** Roll and move with reward spaces: 3 Coins on spaces 5, 10 and 15, 1 for a 6, 2 for getting to space 20, which ends it; most Coins wins. */
function trail(): GameDefinition {
  const track = make(blank(2, 4), 'track', { kind: 'track', a: { count: 20, perRow: 0, loop: false } })
  const piece = make(track.def, 'piece', { kind: 'thing', a: { name: 'Pawn', whose: 'player', n: 1, sides: 6, start: track.id } })
  const coins = make(piece.def, 'value', { kind: 'thing', a: { name: 'Coins', whose: 'player', n: 0, sides: 6, start: '' } })
  const die = make(coins.def, 'dice', { kind: 'thing', a: { name: '', whose: 'shared', n: 1, sides: 6, start: '' } })
  const zone = die.def.components.find(c => c.id === piece.id)!.zone
  const gain = (n: number, when: object) => ({ at: track.id, value: coins.id, how: 'add', n, ...when })
  const d = move(die.def, { from: zone, to: track.id, piece: piece.id }, { set: { fx: [gain(3, { on: [5, 10, 15] }), gain(2, { last: true })], rollFx: [{ value: coins.id, how: 'add', n: 1, shows: 6 }], ends: 'yes' } })
  return commit(d, ok(chooseWinner(d, winAnswers(d).find(a => a.label === 'Most Coins')!.set)).def)
}

const BUILT: Record<string, () => GameDefinition> = {
  trail,
  neighbours,
  dice,
  fields,
  market,
  shedding,
  war, 'pawns-two-dice': () => pawns(2, 2),
  blackjack, tricks, 'pawn-dash': () => pawns(), 'turns-tricks': () => tricks(twoSteps), 'turns-finish': finishing,
  'blackjack-25': raised, 'pawns-to-one': () => recount(pawns(2), 1), 'pawns-to-two': () => recount(pawns(1), 2),
}

const playedText = ({ builder: _builder, ...rest }: GameDefinition): string => JSON.stringify(rest)
const owned = (d: GameDefinition): unknown => blocksOf(d).map(b => ({ owns: b.owns, sig: b.sig }))

describe('games built by what the prompts call', () => {
  for (const [name, build] of Object.entries(BUILT)) {
    it(`${name}: reads back with nothing written by hand`, () => {
      const made = build()
      const file = join(OUT, `${name}.json`)
      if (process.env.UPDATE_BUILT) {
        mkdirSync(OUT, { recursive: true })
        writeFileSync(file, `${JSON.stringify(made)}\n`)
      }
      const kept = JSON.parse(readFileSync(file, 'utf8')) as GameDefinition
      // The game itself to the byte (key order and all); of the builder's own record, what each block owns and its signature.
      expect(playedText(made)).toBe(playedText(kept))
      expect(owned(made)).toEqual(owned(kept))
      const def = JSON.parse(JSON.stringify(made)) as GameDefinition
      expect(blocksOf(def).map(b => [b.kind, statusOf(def, b)]).filter(x => x[1] !== 'ok')).toEqual([])
      expect(summaries(name, def).filter(s => /worked out by hand|Not written in a way|not parsed/.test(s))).toEqual([])
    })
  }
})

describe('a tile game', () => {
  // A move from a place puts the tiles on the board, so nothing says they never get there.
  it('has nothing to sort out', () => {
    expect(ownProblems(neighbours()).map(p => p.code)).toEqual([])
  })
})

describe('a shedding game', () => {
  it('counts the cards in Hand under the card\u2019s name, offers fewest first and stops the draw at an empty pile', () => {
    const d = shedding()
    expect(winAnswers(d).map(c => c.label)).toEqual(['Fewest cards in Hand wins', 'Most cards in Hand wins', 'No winner', 'Whoever ends it'])
    expect(d.vars.map(v => v.label)).toEqual(['Cards'])
    expect(d.actions.find(a => a.id === 'draw')!.require).toHaveLength(1)
    expect(ownProblems(d).map(p => p.code)).toEqual([])
  })
})

describe('a market row', () => {
  it('limits only what adds to the row, keeps it topped up, and takes the one they choose', () => {
    const d = market()
    const limit = d.rules!.find(r => r.on === 'check')!
    expect([limit.if, limit.action, limit.deny]).toEqual(['count(row) >= 4 and contains([], action)', undefined, 'Market is full.'])
    expect(d.rules!.some(r => r.id === 'whenACardLeavesMarket' && r.do === 'move(take(reverse(deck), 4 - count(row)), row);')).toBe(true)
    expect(d.actions[0].params).toEqual([{ name: 'card', label: 'Card', kind: 'pick', from: 'row' }])
    expect(d.components[0].count).toBe(3)
  })
  it('a move deleted by hand takes its block with it, so nothing asks to rebuild it', () => {
    const d = market()
    const gone = commit(d, C.deleteThing(d, { kind: 'action', id: d.actions[0].id })!.def)
    expect(blocksOf(gone).map(b => b.kind)).not.toContain('move')
    expect(ownProblems(gone).map(p => p.code)).not.toContain('block-broken')
  })
})

describe('one limit, one count', () => {
  it('the goes-over rule, the winner and the offer read the total\u2019s own limit', () => {
    const said = JSON.stringify(raised())
    expect(said).toContain('goes over 25.')
    expect(said).toContain('total <= 25')
    expect(said).not.toMatch(/goes over 21|total <= 21|total < 22/)
  })
  it('the end rule counts the pieces there are now', () => {
    expect(JSON.stringify(recount(pawns(2), 1).rules)).toContain('== 1')
    expect(JSON.stringify(recount(pawns(1), 2).rules)).toContain('== 2')
  })
})

describe('"Ends your turn" answers "a player can get stuck"', () => {
  it('the button, stored as steps, is seen to pass the turn', () => {
    const deck = make(blank(2, 4), 'deck', { kind: 'deck', a: DEFAULT_DECK })
    const d = commit(deck.def, dealAtStart(deck.def)!.def)
    const played = move(d, { from: d.zones.find(z => z.scope === 'player')!.id }, {})
    const stuck = (x: GameDefinition): boolean => ownProblems(x).some(p => p.code === 'can-get-stuck')
    expect(stuck(played)).toBe(true)
    expect(stuck(move(played, { from: '', button: true }, {}))).toBe(false)
  })
})
