// Plain words: a table of what the example games' rules read as, and a sweep over every rule of the examples.
// The parsed rules come from fixtures/example-asts.json (made by scripts/genExampleAsts.ts); nothing here needs the server.
import { describe, expect, it } from 'vitest'
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import { loadExamples } from '../../../../../scripts/exampleGames'
import fixture from './fixtures/example-asts.json'
import { fixtureKey, piecesOf, type AstFixture, type Piece } from './exampleTexts'
import { baseEnv } from './env'
import { HAND, SUMMARY_WORDS, sayCond, sayCondBrief, sayExpr, sayLead, sayStep, sayStepBrief, spaced } from './words'

/** A script in one line, as the golden texts below were written: its lead step and how many more. */
const summarise = (steps: Stmt[] | null, env: Parameters<typeof sayLead>[1]): string => (steps === null ? 'Shown as code.' : steps.length === 0 ? 'Does nothing yet.'
  : `${sayLead(steps, env)}${steps.length > 1 ? `, and ${steps.length - 1} more step${steps.length === 2 ? '' : 's'}` : ''}`)

const asts = fixture as unknown as AstFixture
const examples = loadExamples()
const nodeOf = (p: Piece): Expr | Stmt[] => {
  const n = asts[fixtureKey(p.kind, p.text)]
  if (n === undefined) throw new Error(`no parsed form for ${p.game} ${p.where}`)
  return n
}
const pieces = [...examples].flatMap(([game, def]) => piecesOf(game, def))
const find = (game: string, where: string): Piece => {
  const p = pieces.find(x => x.game === game && x.where === where)
  if (!p) throw new Error(`no ${where} in ${game}`)
  return p
}
/** The words of one place in a game: a script reads as its one-line summary, an expression as itself. */
const wordsAt = (game: string, where: string): string => {
  const p = find(game, where)
  const n = nodeOf(p)
  return p.kind === 'script' ? summarise(n as Stmt[], p.env) : sayExpr(n as Expr, p.env)
}

// What each of these reads as, taken from the example games. A change here is a change in what designers read.
const TABLE: [game: string, where: string, words: string][] = [
  ["brownout", "action raise pick 0", "the list 1, 2, 5, 10"],
  ["brownout", "action raise only if 0", "your money is at least Current bid plus Raise by"],
  ["brownout", "action buyGas only if 0", "Gas in the market is more than 0"],
  ["brownout", "action connect only if 0", "your money is at least build cost for you and Town"],
  ["brownout", "rule lastRound if", "not Final round and worked out by hand"],
  ["brownout", "stage build rule 0 do", "Set each player’s finished this step to no, and 1 more step"],
  ["brownout", "calc payout", "the item at position that one of a list of 15 things"],
  ["brownout", "value coalPrice", "price at Coal market"],
  ["brownout", "value coal", "held for the player and “coal”"],
  ["brownout", "routine burn", "For each piece, move that piece to Fuel depot"],
  ["brownout", "routine award", "Take Current bid away from High bidder’s money, and 6 more steps"],
  ["checkers", "action jump effect", "Move the victim to Captured, and 9 more steps"],
  ["checkers", "action jump pick 0", "the list Piece that must keep jumping if Piece that must … for you where that piece has jump targets"],
  ["checkers", "action jump pick 1", "jump targets for Piece"],
  ["checkers", "action jump only if 0", "Piece has jump targets"],
  ["checkers", "action jump only if 1", "Piece that must keep jumping is nothing or Piece is Piece that must keep jumping"],
  ["checkers", "action step effect", "Move Piece to Move to, and 4 more steps"],
  ["checkers", "action step pick 0", "an empty list if you have a jump, otherwise pieces in mine for you where that piece has step targets"],
  ["checkers", "action step pick 1", "step targets for Piece"],
  ["checkers", "action step only if 0", "you have no jump"],
  ["checkers", "rule crown if", "the new value"],
  ["checkers", "rule crown do", "Move the top crown of Crowns to what sits on the thing that changed, and 1 more step"],
  ["checkers", "rule noMoves if", "Piece that must keep jumping is nothing and the current player has no move"],
  ["checkers", "rule noMoves do", "Write “… has no pieces that can move…” in the game log, and 1 more step"],
  ["checkers", "rule drawRule if", "Moves without a capture or crowning is at least 80"],
  ["checkers", "rule drawRule do", "Write “Forty moves each without a capture or…” in the game log, and 1 more step"],
  ["checkers", "calc stepTargets", "spaces in worked out by hand where that space is not nothing and that space is empty"],
  ["checkers", "calc hasJump", "some piece in mine for that player where that piece has jump targets"],
  ["checkers", "calc hasMove", "that player has a jump or some piece in mine for that player where that piece has step targets"],
  ["checkers", "calc crownRow", "0 if that player is the first player, otherwise 7"],
  ["checkers", "setup", "For each space, move the top men of the other player’s reserve to…, and 3 more steps"],
  ["crazy-eights", "action playCard effect", "Move Card to Discard pile, and 3 more steps"],
  ["crazy-eights", "action playCard pick 0", "cards in your hand where that card’s rank is not “8”"],
  ["crazy-eights", "action playCard only if 0", "Card’s suit is Suit to match or Card’s rank is the rank of the top card of Discard pile"],
  ["crazy-eights", "action playEight effect", "Move Eight to Discard pile, and 3 more steps"],
  ["crazy-eights", "action playEight pick 0", "cards in your hand where that card’s rank is “8”"],
  ["crazy-eights", "action playEight pick 1", "the list “clubs”, “diamonds”, “hearts”, “spades”"],
  ["crazy-eights", "action draw effect", "If Draw pile is empty, move everything from Discard pile to Draw pile, and 3 more steps"],
  ["crazy-eights", "action draw only if 0", "you have no play"],
  ["crazy-eights", "action draw only if 1", "can draw"],
  ["crazy-eights", "action pass effect", "Write “… has nothing to play or draw…” in the game log, and 1 more step"],
  ["crazy-eights", "action pass only if 0", "you have no play"],
  ["crazy-eights", "action pass only if 1", "cannot draw"],
  ["crazy-eights", "rule emptyHand if", "some player where that player’s hand is empty"],
  ["crazy-eights", "rule emptyHand do", "Write “… plays their last card and wins!” in the game log, and 2 more steps"],
  ["crazy-eights", "rule deckOut if", "the new value is 0"],
  ["crazy-eights", "rule deckOut do", "Write “The draw pile is empty.” in the game log"],
  ["crazy-eights", "calc isRed", "that card’s suit is “hearts” or that card’s suit is “diamonds”"],
  ["crazy-eights", "calc cardName", "that card’s rank plus suit symbol for that card’s suit"],
  ["crazy-eights", "calc hasPlay", "some card in that player’s hand where playable for that card"],
  ["crazy-eights", "calc canDraw", "Draw pile is not empty or Discard pile has more than 1 card"],
  ["crazy-eights", "setup", "Shuffle Draw pile, and 5 more steps"],
  ["dominoes", "action play only if 0", "ends for Tile includes Where"],
  ["dominoes", "action draw only if 0", "you have no playable"],
  ["dominoes", "action draw only if 1", "Boneyard is not empty"],
  ["dominoes", "action pass only if 1", "Boneyard is empty"],
  ["dominoes", "rule outOfTiles if", "some player where that player’s hand is empty"],
  ["euchre", "rule gameOver do", "Write “Game over!” in the game log, and 1 more step"],
  ["euchre", "stage bid1 rule 0 do", "Pass the turn to the player after Dealer"],
  ["euchre", "calc rankIdx", "the position of that card’s rank in a list of 6 things"],
  ["four-in-a-row", "action drop effect", "Move that piece to worked out by hand, and 4 more steps"],
  ["four-in-a-row", "action drop pick 0", "the numbers from 1 to 7 where column open for that number"],
  ["four-in-a-row", "action drop only if 0", "column open for Column"],
  ["four-in-a-row", "rule fourInARow if", "Last disc is not nothing and makes four for the space Last disc is on and Last disc’s owner"],
  ["four-in-a-row", "rule fourInARow do", "Write “… lines up four and wins!” in the game log, and 1 more step"],
  ["four-in-a-row", "rule boardFull if", "every number from 1 to 7 where not column open for that number"],
  ["four-in-a-row", "rule boardFull do", "Write “The board is full. It is a…” in the game log, and 1 more step"],
  ["four-in-a-row", "calc owned", "the top piece of that space is not nothing and the owner of the top piece of that space is that player"],
  ["four-in-a-row", "calc columnOpen", "the space of Board in row 0 and column one less than that number is empty"],
  ["four-in-a-row", "calc landingRow", "the first of worked out by hand"],
  ["four-in-a-row", "setup", "Write “… moves first.” in the game log"],
  ["hedgerows", "stage lay rule 0 do", "Sometimes move the top piece of Tile stack to Tile to lay, and 1 more step"],
  ["hedgerows", "calc frontier", "spaces of The parish where that space is empty and touching for that space"],
  ["hedgerows", "calc area", "the spaces reachable from the space that piece is on"],
  ["hedgerows", "calc canClaim", "that piece’s land is not “meadow”, that piece is short and not claimed for area for that piece"],
  ["hedgerows", "routine payOut", "For each player, sometimes add the worth to that player’s points, and 4 more steps"],
  ["honeycomb-hollow", "action sell effect", "For each piece, move that piece to Market stall, and 5 more steps"],
  ["honeycomb-hollow", "action sell pick 0", "that piece’s item, for each one in your pantry without repeats … is more than 0, otherwise an empty list"],
  ["honeycomb-hollow", "calc capOf", "the number of players plus that space’s extra"],
  ["honeycomb-hollow", "calc kindIn", "nothing if that space is empty, otherwise the item of the bottom piece of that space"],
  ["magpie", "action call pick 0", "All cards"],
  ["magpie", "rule deckOut if", "Centre card is empty"],
  ["magpie", "calc shared", "the first of what that card’s symbols and that card’s symbols both have"],
  ["magpie", "result score", "the player’s points"],
  ["pig", "action roll effect", "Set the face of the top die of Table to the roll, and 2 more steps"],
  ["pig", "action hold effect", "Add Turn total to your banked, and 4 more steps"],
  ["pig", "action hold only if 0", "Turn total is more than 0"],
  ["pig", "rule fifty if", "some player where that player’s banked is at least 50"],
  ["pig", "rule fifty do", "Write “… banks … and wins!” in the game log, and 2 more steps"],
  ["pig", "result score", "the player’s banked"],
  ["pig", "setup", "Write “… goes first. First to bank 50…” in the game log"],
  ["reversi", "rule noMoves do", "Write “Neither player can move. ….” in the game log, and 3 more steps"],
  ["reversi", "calc dirs", "a list of 8 things"],
  ["reversi", "calc isOpp", "the top piece of that space is not nothing and the side of the top piece of that space is not that player"],
  ["reversi", "calc isMine", "the top piece of that space is not nothing and the side of the top piece of that space is that player"],
  ["reversi", "calc flipsIn", "flips of the spaces in a line from that space going the kind and that player"],
  ["ridge-lines", "action keepGoals effect", "Write “… keeps all three goals.” in the game log"],
  ["ridge-lines", "action returnGoal pick 0", "your secret goals"],
  ["ridge-lines", "action takeCard only if 0", "Cards taken this turn is 0 or Card’s color is not “wild”"],
  ["ridge-lines", "action drawCard effect", "Set Passes in a row to 0, and 5 more steps"],
  ["ridge-lines", "calc payColours", "a list of 5 things"],
  ["ridge-lines", "routine endTurn", "Set Cards taken this turn to 0, and 2 more steps"],
  ["ridge-lines", "result score", "the player’s points"],
  ["ridge-lines", "setup", "Shuffle Draw pile, and 5 more steps"],
  ["snakes-and-ladders", "action roll effect", "Set the face of the top die of Die to the roll, and 6 more steps"],
  ["snakes-and-ladders", "rule jump if", "the place it went to is not nothing, the place it … place it went to’s jump is not nothing"],
  ["snakes-and-ladders", "rule jump do", "Sometimes write “… climbs a ladder from … to…” in the game log, and 2 more steps"],
  ["snakes-and-ladders", "rule finish if", "some player where the position of the space that player’s pawn is on is 49"],
  ["snakes-and-ladders", "rule finish do", "Write “… reaches square 50 and wins!” in the game log, and 2 more steps"],
  ["snakes-and-ladders", "result score", "one more than the position of the space the player’s pawn is on"],
  ["snakes-and-ladders", "setup", "Set each player’s pawn to that piece, and 1 more step"],
  ["tidepools", "action place pick 0", "the first of pieces in your creatures where that piece’s kind … for each one in kinds left for you"],
  ["tidepools", "action place pick 1", "the spaces of Tidepool that are empty"],
  ["tidepools", "action place only if 0", "occupied around for Space is at least 1"],
  ["tidepools", "action place only if 2", "Creature’s kind is not “urchin” or not some space in the spaces next to Space where that space has a kind for “urchin”"],
  ["tidepools", "rule tideComesIn if", "Tide is in"],
  ["tidepools", "calc rockPoints", "3 times worked out by hand"],
]

describe('what the example games read as', () => {
  it('has a table of at least 60 entries', () => expect(TABLE.length).toBeGreaterThanOrEqual(60))
  it.each(TABLE)('%s %s', (game, where, words) => {
    expect(wordsAt(game, where)).toBe(words)
  })
})

/** The words without what is quoted: a message in the log may hold anything. */
const stripQuoted = (t: string): string => t.replace(/Write \u201C.*\u201D in the game log/, 'Write a message in the game log').replace(/\u201C[^\u201D]*\u201D/g, '')
const camel = /\b[a-z]+[A-Z][A-Za-z]*\b/
const snake = /\b[A-Za-z]+_[A-Za-z_]+\b/

/** Every step of a script, inside its blocks too. */
function allSteps(steps: Stmt[]): Stmt[] {
  return steps.flatMap(s => [s, ...(s.op === 'if' ? [...allSteps(s.then), ...allSteps(s.else ?? [])] : s.op === 'foreach' ? allSteps(s.do) : [])])
}

/** Every id the game gives a label to, with its label, except where the label is the id said another way. */
function labelled(def: GameDefinition): { id: string; label: string }[] {
  const out: { id: string; label: string }[] = []
  const add = (id: string, label: string | undefined): void => { if (label && spaced(label.replace(/\s*\([^)]*\)/g, '')) !== spaced(id)) out.push({ id, label }) }
  for (const v of def.vars) add(v.id, v.label)
  for (const z of def.zones) add(z.id, z.label)
  for (const b of def.boards ?? []) add(b.id, b.label)
  for (const p of def.phases) add(p.id, p.label)
  return out
}

describe('every rule of the examples', () => {
  it('covers every game and some hundreds of rules', () => {
    expect(pieces.length).toBeGreaterThan(400)
  })

  const words: { piece: Piece; kind: string; text: string }[] = []
  for (const p of pieces) {
    const n = nodeOf(p)
    if (p.kind === 'expr') {
      words.push({ piece: p, kind: 'sentence', text: sayExpr(n as Expr, p.env) }, { piece: p, kind: 'condition', text: sayCond(n as Expr, p.env) }, { piece: p, kind: 'summary', text: sayCondBrief(n as Expr, p.env) })
    } else {
      const steps = n as Stmt[]
      for (const s of allSteps(steps)) words.push({ piece: p, kind: 'sentence', text: sayStep(s, p.env) }, { piece: p, kind: 'summary', text: sayStepBrief(s, p.env) })
      words.push({ piece: p, kind: 'summary', text: summarise(steps, p.env) })
    }
  }

  it('says every part of every rule', () => expect(words.length).toBeGreaterThan(2000))

  it('has no camelCase or snake_case word', () => {
    const bad = words.filter(w => camel.test(stripQuoted(w.text)) || snake.test(stripQuoted(w.text)))
    expect(bad.map(w => `${w.piece.game} ${w.piece.where}: ${w.text}`)).toEqual([])
  })

  it('has no brackets', () => {
    const bad = words.filter(w => /[()]/.test(stripQuoted(w.text)))
    expect(bad.map(w => `${w.piece.game} ${w.piece.where}: ${w.text}`)).toEqual([])
  })

  it('never says "(remembered)", "the given" or "the result of"', () => {
    const bad = words.filter(w => /remembered|the given |the result of/.test(w.text))
    expect(bad.map(w => `${w.piece.game} ${w.piece.where}: ${w.text}`)).toEqual([])
  })

  it('names things by their label, not their id', () => {
    const bad: string[] = []
    for (const [game, def] of examples) {
      const ids = labelled(def)
      const labels = JSON.stringify([...def.vars, ...def.zones, ...(def.boards ?? []), ...def.phases].map(x => (x as { label?: string }).label ?? '')).toLowerCase()
      for (const w of words.filter(x => x.piece.game === game)) {
        const text = stripQuoted(w.text)
        for (const { id, label } of ids) {
          if (!/[A-Z_]/.test(id) || labels.includes(id.toLowerCase())) continue
          if (text.includes(id)) bad.push(`${game} ${w.piece.where}: "${id}" should read "${label}" in: ${w.text}`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  it('keeps a summary to a sentence of two short lines', () => {
    const more = /, and \d+ more steps?$/
    const over = words.filter(w => w.kind === 'summary' && w.text.replace(more, '').split(/\s+/).length > 2 * SUMMARY_WORDS)
    expect(over.map(w => `${w.piece.game} ${w.piece.where}: ${w.text}`)).toEqual([])
  })

  it('keeps a part of a sentence short', () => {
    const over = words.filter(w => w.kind === 'condition' && w.text.split(/\s+/).length > 40)
    expect(over.map(w => `${w.piece.game} ${w.piece.where}: ${w.text}`)).toEqual([])
  })

  it('does not put the chip next to itself', () => {
    expect(words.filter(w => w.text.includes(`${HAND} ${HAND}`) || w.text.includes(`${HAND} and ${HAND}`)).map(w => w.text)).toEqual([])
  })

  it('leaves checkers summaries without an id', () => {
    const lines = pieces.filter(p => p.game === 'checkers' && p.kind === 'script').map(p => summarise(nodeOf(p) as Stmt[], p.env))
    const conds = pieces.filter(p => p.game === 'checkers' && p.kind === 'expr').map(p => sayCondBrief(nodeOf(p) as Expr, p.env))
    for (const t of [...lines, ...conds]) expect(camel.test(stripQuoted(t))).toBe(false)
  })
})

// ── Shapes, built by hand ────────────────────────────────────────────────────

const ref = (name: string): Expr => ({ op: 'ref', name })
const num = (n: number): Expr => n
const call = (fn: string, ...args: Expr[]): Expr => ({ op: 'call', fn, args })
const bin = (operator: string, left: Expr, right: Expr): Expr => ({ op: 'binary', operator, left, right })
const get = (target: Expr, prop: string): Expr => ({ op: 'get', target, prop })
const lit = (value: string): Expr => ({ op: 'lit', value })

const RACE = {
  schemaVersion: 4, meta: { name: 'Race', description: '', minPlayers: 2, maxPlayers: 4 }, components: [], zones: [], phases: [], actions: [],
  boards: [{ id: 'track', label: 'Track', generate: { kind: 'track', count: 20 } }],
  vars: [{ id: 'pawn', label: 'Pawn', scope: 'player', initial: null }],
} as unknown as GameDefinition

describe('the roll-and-move rule the recipe writes', () => {
  const last = bin('-', call('count', call('spaces', ref('track'))), num(1))
  const steps: Stmt[] = [
    { op: 'var', name: 'steps', value: call('random', num(1), num(6)) },
    { op: 'var', name: 'at', value: get(call('spaceOf', get(ref('me'), 'pawn')), 'index') },
    { op: 'do', fn: 'move', args: [get(ref('me'), 'pawn'), call('space', ref('track'), call('str', call('min', bin('+', ref('at'), ref('steps')), last)))] },
    { op: 'do', fn: 'log', args: [bin('+', bin('+', get(ref('me'), 'name'), lit(' rolls ')), call('str', ref('steps')))] },
    { op: 'assign', target: ref('current'), value: call('next', ref('me')) },
  ]
  const env = baseEnv(RACE)

  it('reads as one move along the track', () => {
    expect(sayLead(steps, env)).toBe('Move your pawn forward by the roll on Track')
    expect(summarise(steps, env)).toBe('Move your pawn forward by the roll on Track, and 4 more steps')
  })
  it('says the steps that name the roll and the place', () => {
    expect(sayStep(steps[0], env)).toBe('Roll a 6-sided die')
    expect(sayStep(steps[1], env)).toBe('Work out the position as the position of the space your pawn is on')
  })
  it('says a fixed number of spaces as a number', () => {
    const fixed: Stmt[] = [{ op: 'var', name: 'at', value: get(call('spaceOf', get(ref('me'), 'pawn')), 'index') }, { op: 'do', fn: 'move', args: [get(ref('me'), 'pawn'), call('space', ref('track'), call('str', call('min', bin('+', ref('at'), num(3)), last)))] }]
    expect(sayLead(fixed, env)).toBe('Move your pawn forward 3 spaces on Track')
  })
  it('keeps the other steps in plain words', () => {
    expect(sayStep(steps[3], baseEnv(RACE, { numberVars: ['steps'] }))).toBe('Write \u201C{your name} rolls {the roll}\u201D in the game log')
    expect(sayStep(steps[4], env)).toBe('Pass the turn to the next player')
  })
})

describe('small shapes', () => {
  const env = baseEnv(RACE)
  it.each<[string, Expr, string]>([
    ['one more', bin('+', get(ref('me'), 'pawn'), num(1)), 'one more than your pawn'],
    ['one less', bin('-', get(ref('me'), 'pawn'), num(1)), 'one less than your pawn'],
    ['at most', bin('<=', get(ref('me'), 'pawn'), num(3)), 'your pawn is at most 3'],
    ['not at least', { op: 'unary', operator: '!', operand: bin('>=', get(ref('me'), 'pawn'), num(3)) }, 'your pawn is less than 3'],
    ['the smaller of', call('min', num(3), call('count', ref('players'))), 'the smaller of 3 and the number of players'],
    ['no brackets in sums', bin('*', bin('+', ref('players'), ref('me')), bin('+', ref('current'), ref('me'))), HAND],
    ['has at least', bin('>=', call('count', ref('track')), num(2)), 'Track has at least 2 items'],
    ['has exactly one', bin('==', call('count', ref('track')), num(1)), 'Track has exactly 1 item'],
    ['the first player', call('at', ref('players'), num(0)), 'the first player'],
    ['going round', call('at', ref('players'), bin('%', bin('+', call('indexOf', ref('players'), ref('me')), num(1)), call('count', ref('players')))), 'the one after you in all players, going round'],
  ])('%s', (_name, e, words) => expect(sayExpr(e, env)).toBe(words))

  it('names a stage by its label', () => {
    const def = { ...RACE, phases: [{ id: 'layTile', label: 'Lay a tile' }] } as unknown as GameDefinition
    expect(sayStep({ op: 'do', fn: 'goto', args: [lit('layTile')] }, baseEnv(def))).toBe('Go to the \u201CLay a tile\u201D stage')
    expect(sayStep({ op: 'do', fn: 'goto', args: [lit('nextPhase')] }, baseEnv(def))).toBe('Go to the \u201Cnext stage\u201D stage')
  })

  it('spaces an id out', () => {
    expect(spaced('stepTargets')).toBe('step targets')
    expect(spaced('turn_total')).toBe('turn total')
    expect(spaced('nextPhase')).toBe('next stage')
  })
})
