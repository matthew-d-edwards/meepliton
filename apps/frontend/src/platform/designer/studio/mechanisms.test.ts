// Made-up games that each prove a mechanism through the general parts. Every object is made by the commands the screens
// call, and every rule line is written by `writer.ts`: only what the editor offers, until the line reads as the sentence.
import { endWinners, forEachSets, moveWhats, moveWheres, setTargets } from '../testkit/options'
import { conditionLefts, testParts } from '../testkit/options'
import { readFileSync, writeFileSync } from 'node:fs'
import { dressed } from '../testkit/dressed'
import { describe, expect, it } from 'vitest'
import { addEvent, eventChoices } from './model/events'
import {
  addAsk, addKind, addMethod, addPlace, addProperty, addRuleset, addSides, addStage, allow, blank, drawBoard, linesOf, paint, rename, setActs, setPick, setPlayers, setRows, setStart, setTeams, startIn,
  updateProperty, type Def, type ObjRef,
} from './model/objects'
import { addOption, setOption, setWhen } from './model/settings'
import { writeWhen } from '../options'
import { atFor, lineWords, stagePlayers, verbs, type Part } from './model/reach'
import type { Line } from './model/lines'
import { rules } from '../testkit/writer'

const file = (name: string) => new URL(`./__built__/${name}.json`, import.meta.url)
function pinned(name: string, def: Def): void {
  def = dressed(name, def)
  if (process.env['UPDATE_BUILT'] === '1') writeFileSync(file(name), `${JSON.stringify(def, null, 2)}\n`)
  expect(def).toEqual(JSON.parse(readFileSync(file(name), 'utf8')))
}
/** A game built once, however many tests read it. */
function once(build: () => Def): () => Def {
  let made: Def | undefined
  return () => (made ??= build())
}
/** "+ event" on an object: the choice with these words. */
function event(def: Def, on: ObjRef, words: string): { def: Def; ref: string } {
  const found = eventChoices(def, on).find(c => c.words === words)
  if (!found) throw new Error(`No “${words}” among: ${eventChoices(def, on).map(c => c.words).join(' | ')}`)
  return addEvent(def, found)
}
/** What the editor offers at a ruleset, printed while a game is being written (SHOW=1). */
function menu(def: Def, ref: string): void {
  if (!process.env['SHOW']) return
  const at = atFor(def, ref)
  const w = (xs: { words: string }[]) => xs.map(x => x.words).join(' | ')
  console.log(`MENU ${ref}\nVERBS: ${w(verbs(at, undefined, def))}\nLEFTS: ${w(conditionLefts(def, at))}\nSET: ${w(setTargets(def, at))}\nWHAT: ${w(moveWhats(def, at))}\nWHERE: ${w(moveWheres(def, at))}\nEACH: ${w(forEachSets(def, at))}\nWIN: ${w(endWinners(def, at))}\nSTAGE PLAYERS: ${w(stagePlayers(def))}`)
}
void [menu, writeWhen, addAsk, addStage, allow, setActs, setPick, setStart, updateProperty, addOption, setOption, setWhen, paint, startIn, event]

// Mill: roll a die and every farm's plots with that number yield grain; buy plots from a row whose price rises as it empties.
function mill(): Def {
  let def = setPlayers(blank('Mill'), { min: 2, max: 4 })
  def = addKind(def, { name: 'Plot' })
  def = addProperty(def, { kind: 'plot', name: 'Number', type: 'number' })
  def = setRows(def, { kind: 'plot', rows: [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6].map(number => ({ number })) })
  def = addPlace(def, { name: 'Stack', each: false, sees: 'nobody', startsWith: 'plot' })
  def = addPlace(def, { name: 'Lots', each: false, sees: 'everyone', layout: 'row' })
  def = addPlace(def, { name: 'Farm', each: true, sees: 'everyone', layout: 'row' })
  def = addProperty(def, { on: 'player', name: 'Grain', type: 'number', start: 2 })
  def = addProperty(def, { on: 'game', name: 'Die', type: 'number', start: 0 })
  def = addProperty(def, { on: 'game', name: 'Rolled', type: 'yesno', start: false })
  def = addProperty(def, { on: 'game', name: 'Price', type: 'number', worked: true })
  def = addRuleset(def, { name: 'Next' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Roll' })
  def = addMethod(def, { on: { on: 'piece', id: 'plot' }, name: 'Buy', from: 'lots' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Done' })
  def = rules(def, 'worked.game.price', { say: '6 − the number of Plots in Lots', via: ['−'] })
  def = rules(def, 'setup', 'Shuffle Stack', 'Move the top 4 Plots of Stack to Lots')
  def = rules(def, 'procedures.next',
    "Set the game's Rolled to no",
    'If the number of Plots in Stack > 0 → Move the top Plot of Stack to Lots',
    'If there is no Plot in Lots → End the game, whoever has the most Grain (ties share) wins',
    'End the turn, next: the next player')
  def = rules(def, 'actions.roll',
    "Refuse when the game's Rolled is yes because “Already rolled”",
    "Set the game's Die to a random number from 1 to 6",
    "Set the game's Rolled to yes",
    'Add 1 to my Grain',
    ['For each player (they)', "Add the number of Plots in their Farm where its Number is the game's Die to their Grain"])
  def = rules(def, 'actions.buy',
    "Refuse when the game's Rolled is no because “Roll first”",
    "Refuse when my Grain < the game's Price because “Needs more grain”",
    "Subtract the game's Price from my Grain",
    'Move this Plot to my Farm',
    'Run “Next”')
  def = rules(def, 'actions.done', "Refuse when the game's Rolled is no because “Roll first”", 'Run “Next”')
  return def
}

describe('Mill: dice, production by number and a price that follows the stock', () => {
  it('is the recorded definition', () => pinned('mill', mill()))
})

// Trail: every player has a deck of their own; a card moves their marker along a scoring track. A setting adds longer cards
// and a rule that fills the hand.
function trail(): Def {
  let def = setPlayers(blank('Trail'), { min: 2, max: 4 })
  def = addOption(def, { name: 'Long cards', kind: 'toggle' })
  const long = def.options![0]!.id
  def = addPlace(def, { name: 'Path', each: false, sees: 'everyone', layout: 'ring', rows: 0, cols: 0, count: 12 })
  def = addKind(def, { name: 'Marker' })
  def = startIn(def, { kind: 'marker', place: 'path', each: true })
  for (const [seat, key] of ['path@0', 'path@6', 'path@3', 'path@9'].entries()) def = setStart(def, { kind: 'marker', row: 0, seat, key })
  def = addKind(def, { name: 'Card' })
  const card = def.components.at(-1)!.id
  def = addProperty(def, { kind: card, name: 'Steps', type: 'number' })
  def = addPlace(def, { name: 'Deck', each: true, sees: 'nobody', startsWith: card })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'owner', layout: 'fan' })
  def = addPlace(def, { name: 'Discard', each: true, sees: 'everyone' })
  def = setRows(def, { kind: card, rows: [...[1, 1, 2, 2, 3, 3].map(steps => ({ steps })), ...[4, 5].map(steps => ({ steps, '@when': writeWhen({ kind: 'toggle', option: long, on: true }) }))] })
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', start: 0 })
  def = addMethod(def, { on: { on: 'piece', id: card }, name: 'Play', from: 'hand' })
  def = rules(def, 'setup', ['For each player (they)', "Shuffle their Deck", "Move the top 3 of their Deck to their Hand"])
  def = rules(def, 'actions.play',
    "Add this Card's Steps to my Score",
    ['For each Marker where its owner is me', "Move that Marker to the space this Card's Steps onwards from that Marker's space"],
    'Move this Card to my Discard',
    'If my Score ≥ 12 → End the game, I win',
    'If there is no Card in my Deck → Move everything in my Discard to my Deck. Shuffle my Deck',
    'Move the top of my Deck to my Hand',
    'End the turn, next: the next player')
  const turn = event(def, { on: 'game' }, 'a turn starts')
  def = rules(turn.def, turn.ref, "If the number of Cards in the current player's Hand < 4 → Move the top of the current player's Deck to the current player's Hand")
  return setWhen(def, { on: 'event', ref: turn.ref }, { kind: 'toggle', option: long, on: true })
}

describe('Trail: a deck of your own, a scoring track and a setting that adds pieces and a rule', () => {
  it('is the recorded definition', () => pinned('trail', trail()))
})

// Snatch: nobody has a turn. Anyone may turn a tile over, and the first to snatch a star takes the pile.
function snatch(): Def {
  let def = setPlayers(blank('Snatch'), { min: 2, max: 4 })
  def = addKind(def, { name: 'Tile' })
  def = addProperty(def, { kind: 'tile', name: 'Shape', type: 'list', values: ['Sun', 'Moon', 'Star'] })
  def = setRows(def, { kind: 'tile', rows: Array.from({ length: 15 }, (_, i) => ({ shape: ['Sun', 'Moon', 'Star'][i % 3] })) })
  def = addPlace(def, { name: 'Bag', each: false, sees: 'nobody', startsWith: 'tile' })
  def = addPlace(def, { name: 'Middle', each: false, sees: 'everyone' })
  def = addPlace(def, { name: 'Won', each: true, sees: 'everyone' })
  def = addProperty(def, { on: 'player', name: 'Haul', type: 'number', worked: true })
  def = setActs(def, { id: 'play', acts: 'any' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Turn over' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Snatch' })
  menu(def, 'actions.snatch')
  def = rules(def, 'worked.player.haul', "the number of Tiles in this player's Won")
  def = rules(def, 'setup', 'Shuffle Bag')
  def = rules(def, 'actions.turnOver',
    'Move the top Tile of Bag to Middle',
    'If there is no Tile in Bag → End the game, whoever has the most Haul (ties share) wins')
  def = rules(def, 'actions.snatch',
    'Refuse when there is no Tile in Middle because “Nothing to snatch”',
    "Refuse when Shape of the top Tile of Middle is not “Star” because “Not a star”",
    'Move everything in Middle to my Won')
  return def
}

describe('Snatch: anyone may act, and the first valid act takes the round', () => {
  it('is the recorded definition', () => pinned('snatch', snatch()))
})

// Rounds: each round has three stages. Everyone bids, then they buy in the order of their bids, then they build.
function rounds(): Def {
  let def = setPlayers(blank('Rounds'), { min: 2, max: 4 })
  def = addKind(def, { name: 'Good' })
  def = addProperty(def, { kind: 'good', name: 'Worth', type: 'number' })
  def = setRows(def, { kind: 'good', rows: Array.from({ length: 16 }, (_, i) => ({ worth: (i % 4) + 1 })) })
  def = addPlace(def, { name: 'Stack', each: false, sees: 'nobody', startsWith: 'good' })
  def = addPlace(def, { name: 'Market', each: false, sees: 'everyone', layout: 'row' })
  def = addPlace(def, { name: 'Bin', each: false, sees: 'everyone' })
  def = addPlace(def, { name: 'Store', each: true, sees: 'everyone', layout: 'row' })
  def = addProperty(def, { on: 'player', name: 'Coins', type: 'number', start: 10 })
  def = addProperty(def, { on: 'player', name: 'Bid', type: 'number', start: 0 })
  def = addProperty(def, { on: 'player', name: 'Done', type: 'yesno', start: false })
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', start: 0 })
  def = addProperty(def, { on: 'game', name: 'Round', type: 'number', start: 1 })
  def = rename(def, { target: { on: 'stage', id: 'play' }, name: 'Bid' })
  def = addStage(def, { name: 'Buy' })
  def = addStage(def, { name: 'Build' })
  for (const name of ['Start buying', 'Start building', 'New round']) def = addRuleset(def, { name })
  def = addMethod(def, { on: { on: 'game' }, name: 'Offer' })
  def = addAsk(def, { method: 'offer', sort: 'number' })
  def = addMethod(def, { on: { on: 'piece', id: 'good' }, name: 'Take', from: 'market' })
  def = addMethod(def, { on: { on: 'game' }, name: 'Build' })
  if (process.env['SHOW']) console.log(def.phases.map(p => p.id), def.actions.map(a => a.id), def.procedures?.map(p => p.id))
  const stages = { play: ['offer'], buy: ['take'], build: ['build'] } as Record<string, string[]>
  for (const stage of Object.keys(stages)) for (const a of def.actions) if (!stages[stage]!.includes(a.id)) def = allow(def, { stage, method: a.id, on: false })
  def = rules(def, 'limit.offer.askNumber.min', '0')
  def = rules(def, 'limit.offer.askNumber.max', 'my Coins')
  def = rules(def, 'setup', 'Shuffle Stack', 'Move the top 4 Goods of Stack to Market')
  def = rules(def, 'procedures.startBuying',
    ['For each player (they)', "Set their Done to no"],
    'Go to stage Buy',
    'End the turn, next: the first player with the most Bid')
  def = rules(def, 'procedures.startBuilding',
    ['For each player (they)', "Set their Done to no"],
    'Go to stage Build',
    'End the turn, next: the next player')
  def = rules(def, 'procedures.newRound',
    ['For each player (they)', "Set their Done to no", "Set their Bid to 0"],
    "Add 1 to the game's Round",
    "If the game's Round > 4 → End the game, whoever has the most Score (ties share) wins",
    'Move everything in Market to Bin',
    'Move the top 4 Goods of Stack to Market',
    'Go to stage Bid',
    'End the turn, next: the next player')
  def = rules(def, 'actions.offer',
    'Set my Bid to the chosen number',
    'Subtract the chosen number from my Coins',
    'Set my Done to yes',
    'If there is no player where their Done is no → Run “Start buying”',
    'Otherwise → End the turn, next: the next player')
  def = rules(def, 'actions.take',
    'Move this Good to my Store',
    'Set my Done to yes',
    'If there is no player where their Done is no → Run “Start building”',
    'Otherwise → End the turn, next: the first player with the most Bid where their Done is no')
  def = rules(def, 'actions.build',
    "Add the total Worth of Goods in my Store to my Score",
    'Add 2 to my Coins',
    'Set my Done to yes',
    'If there is no player where their Done is no → Run “New round”',
    'Otherwise → End the turn, next: the next player')
  return def
}

describe('Rounds: several stages in a round, and a turn order worked out from the bids', () => {
  it('is the recorded definition', () => pinned('rounds', rounds()))
})

// Pairs: partners sit opposite. A card goes onto your partner's pile, and a team's score is both partners' together.
function pairs(): Def {
  let def = setTeams(setPlayers(blank('Pairs'), { min: 4, max: 4 }), true)
  def = addKind(def, { name: 'Card' })
  const card = def.components[0]!.id
  def = addProperty(def, { kind: card, name: 'Value', type: 'number' })
  def = setRows(def, { kind: card, rows: Array.from({ length: 24 }, (_, i) => ({ value: (i % 6) + 1 })) })
  def = addPlace(def, { name: 'Deck', each: false, sees: 'nobody', startsWith: card })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'owner', layout: 'fan' })
  def = addPlace(def, { name: 'Pile', each: true, sees: 'everyone' })
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', start: 0 })
  def = addProperty(def, { on: 'player', name: 'Team score', type: 'number', worked: true })
  def = addMethod(def, { on: { on: 'piece', id: card }, name: 'Give', from: 'hand' })
  menu(def, 'actions.give')
  def = rules(def, 'worked.player.teamScore', { say: "this player's Score + this player's partner's Score", via: ['+'] })
  def = rules(def, 'setup', 'Shuffle Deck', ['For each player (they)', "Move the top 6 Cards of Deck to their Hand"])
  def = rules(def, 'actions.give',
    { say: "If this Card's Value > the number of Cards in my partner's Pile → Add this Card's Value to my Score", via: ['the number of', "Cards in my partner's Pile"] },
    "Move this Card to my partner's Pile",
    'If there is no player where the number of Cards in their Hand > 0 → End the game, whoever has the most Team score (ties share) wins',
    'Otherwise → End the turn, next: the next player')
  return def
}

describe('Pairs: partners opposite and a score they share', () => {
  it('is the recorded definition', () => pinned('pairs', pairs()))
  it('partners need four players', () => {
    const def = setTeams(setPlayers(blank('T'), { min: 2, max: 3 }), true)
    expect([def.meta.minPlayers, def.meta.maxPlayers]).toEqual([4, 4])
    expect(setPlayers(def, { min: 2, max: 6 }).meta.minPlayers).toBe(4)
    expect(setTeams(def, false).meta.minPlayers).toBe(4)
  })
})

// Patch: the land is made by laying tiles next to those already there, edges matching; a worker settles on a shrine.
function patch(): Def {
  let def = setPlayers(blank('Patch'), { min: 2, max: 4 })
  def = addPlace(def, { name: 'Land', each: false, sees: 'everyone', layout: 'square', count: 0, rows: 5, cols: 5 })
  def = addProperty(def, { kind: 'land', name: 'First', type: 'yesno' })
  def = paint(def, { board: 'land', prop: 'first', value: true, on: ['2,2'] })
  def = addKind(def, { name: 'Tile' })
  for (const name of ['Up', 'Down', 'Left', 'Right']) def = addProperty(def, { kind: 'tile', name, type: 'list', values: ['Road', 'Field'] })
  def = addProperty(def, { kind: 'tile', name: 'Shrine', type: 'yesno' })
  const edge = (n: number) => (n % 2 ? 'Road' : 'Field')
  def = setRows(def, { kind: 'tile', rows: Array.from({ length: 21 }, (_, i) => ({ up: edge(i), down: edge(i >> 1), left: edge(i >> 2), right: edge(i >> 3), shrine: i % 3 === 0 })) })
  def = addPlace(def, { name: 'Stack', each: false, sees: 'nobody', startsWith: 'tile' })
  def = addPlace(def, { name: 'Row', each: false, sees: 'everyone', layout: 'row' })
  def = addPlace(def, { name: 'Bin', each: false, sees: 'everyone' })
  def = addKind(def, { name: 'Worker' })
  def = addPlace(def, { name: 'Camp', each: true, sees: 'everyone', layout: 'row' })
  def = startIn(def, { kind: 'worker', place: 'camp', each: true })
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', start: 0 })
  def = addRuleset(def, { name: 'Next' })
  def = addMethod(def, { on: { on: 'piece', id: 'tile' }, name: 'Lay', from: 'row' })
  def = (setPick(def, { method: 'lay', pick: 'target', place: 'land' }) as { def: Def }).def
  def = addMethod(def, { on: { on: 'piece', id: 'worker' }, name: 'Settle', from: 'camp' })
  def = (setPick(def, { method: 'settle', pick: 'target', place: 'land' }) as { def: Def }).def
  def = addMethod(def, { on: { on: 'piece', id: 'tile' }, name: 'Toss', from: 'row' })
  if (process.env['SHOW']) console.log(JSON.stringify(def.components.map(c => [c.id, c.zone, c.items?.length, c.scope])))
  const ways = ['up', 'down', 'left', 'right']
  const beside = ways.map(w => `there is a Tile on the space 1 ${w} from the chosen space`).join(' or ')
  def = rules(def, 'where.lay', `A space where there is no Tile on the chosen space and (${beside})`)
  def = rules(def, 'where.settle', 'A space where there is a Tile on the chosen space where its Shrine is yes and there is no Worker on the chosen space')
  def = rules(def, 'setup', 'Shuffle Stack', ['For each space on Land where its First is yes', 'Move the top Tile of Stack to that space'], 'Move the top 3 of Stack to Row')
  def = rules(def, 'procedures.next',
    'If the number of Tiles in Stack > 0 → Move the top Tile of Stack to Row',
    'If there is no Tile in Row → End the game, whoever has the most Score (ties share) wins',
    'End the turn, next: the next player')
  const facing: Record<string, string> = { up: 'Down', down: 'Up', left: 'Right', right: 'Left' }
  def = rules(def, 'actions.lay',
    ...ways.map(w => `Refuse when there is a Tile on the space 1 ${w} from the chosen space where its ${facing[w]} is not this Tile's ${w[0]!.toUpperCase()}${w.slice(1)} because “Edges differ”`),
    'Move this Tile to the chosen space',
    'Add 1 to my Score',
    'Run “Next”')
  def = rules(def, 'actions.toss', 'Move this Tile to Bin', 'Run “Next”')
  def = rules(def, 'actions.settle', 'Move this Worker to the chosen space', 'Add 3 to my Score', 'End the turn, next: the next player')
  return def
}

describe('Patch: a land laid tile by tile, edges matching, and a worker on a tile', () => {
  it('is the recorded definition', () => pinned('patch', patch()))
})

// Reach: towns on a drawn map. Going along a link costs its number; the town reached is yours; the biggest joined group wins.
function reach(): Def {
  let def = setPlayers(blank('Reach'), { min: 2, max: 3 })
  def = addPlace(def, { name: 'Map', each: false, sees: 'everyone', layout: 'map', count: 0, rows: 0, cols: 0 })
  const towns = Array.from({ length: 9 }, (_, i) => `s${i + 1}`)
  const link = (a: number, b: number, cost: number) => ({ from: `s${a}`, to: `s${b}`, props: { cost } })
  def = drawBoard(def, { id: 'map', spaces: towns, links: [link(1, 2, 1), link(2, 3, 2), link(3, 4, 1), link(4, 5, 3), link(5, 6, 1), link(6, 7, 2), link(7, 8, 1), link(8, 9, 2), link(9, 1, 1), link(2, 6, 2), link(4, 8, 2)] }).def
  def = addProperty(def, { kind: 'map', name: 'Holder', type: 'player' })
  def = addKind(def, { name: 'Cart' })
  def = startIn(def, { kind: 'cart', place: 'map', each: true })
  for (const [seat, key] of ['map@s1', 'map@s5', 'map@s3'].entries()) def = setStart(def, { kind: 'cart', row: 0, seat, key })
  def = addProperty(def, { on: 'player', name: 'Coins', type: 'number', start: 4 })
  def = addProperty(def, { on: 'player', name: 'Land', type: 'number', worked: true })
  def = addMethod(def, { on: { on: 'piece', id: 'cart' }, name: 'Go', from: 'map' })
  def = (setPick(def, { method: 'go', pick: 'target', place: 'map' }) as { def: Def }).def
  def = addMethod(def, { on: { on: 'game' }, name: 'Rest' })
  menu(def, 'actions.go')
  def = rules(def, 'worked.player.land', 'the biggest group of spaces on Map where its Holder is this player')
  def = rules(def, 'where.go', "A space where the chosen space's Holder is nobody")
  def = rules(def, 'actions.go',
    "Refuse when my Coins < the steps from this Cart's space to the chosen space because “Too far”",
    "Subtract the steps from this Cart's space to the chosen space from my Coins",
    'Move this Cart to the chosen space',
    "Set the chosen space's Holder to me",
    'If there is no space on Map where its Holder is nobody → End the game, whoever has the most Land (ties share) wins',
    'Otherwise → End the turn, next: the next player')
  def = rules(def, 'actions.rest', 'Add 2 to my Coins', 'End the turn, next: the next player')
  return def
}

describe('Reach: a drawn map, links that cost, and the biggest joined group', () => {
  it('is the recorded definition', () => pinned('reach', reach()))
})

// Plots: each player has a plot of their own. A seed from the stall is planted on it; like seeds side by side score.
const plots = once(() => {
  let def = setPlayers(blank('Plots'), { min: 2, max: 4 })
  def = addPlace(def, { name: 'Plot', each: true, sees: 'everyone', layout: 'square', rows: 3, cols: 3, count: 0 })
  def = addProperty(def, { kind: 'plot', name: 'Rich', type: 'yesno' })
  def = paint(def, { board: 'plot', prop: 'rich', value: true, on: ['1,1'] })
  def = addKind(def, { name: 'Seed' })
  def = addProperty(def, { kind: 'seed', name: 'Sort', type: 'list', values: ['Corn', 'Bean', 'Root'] })
  def = setRows(def, { kind: 'seed', rows: Array.from({ length: 36 }, (_, i) => ({ sort: ['Corn', 'Bean', 'Root'][i % 3] })) })
  def = addPlace(def, { name: 'Bag', each: false, sees: 'nobody', startsWith: 'seed' })
  def = addPlace(def, { name: 'Stall', each: false, sees: 'everyone', layout: 'row' })
  def = addKind(def, { name: 'Post' })
  def = startIn(def, { kind: 'post', place: 'plot' })
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', start: 0 })
  def = addProperty(def, { on: 'game', name: 'Room', type: 'yesno', start: true })
  def = addMethod(def, { on: { on: 'piece', id: 'seed' }, name: 'Plant', from: 'stall' })
  def = (setPick(def, { method: 'plant', pick: 'target', place: 'plot' }) as { def: Def }).def
  menu(def, 'actions.plant')
  def = rules(def, 'setup', 'Shuffle Bag', 'Move the top 3 of Bag to Stall')
  def = rules(def, 'where.plant', 'A space where the number of pieces on the chosen space is 0')
  def = rules(def, 'actions.plant',
    ...['up', 'down', 'left', 'right'].map(w => `If there is a Seed on the space 1 ${w} from the chosen space where its Sort is this Seed's Sort → Add 1 to my Score`),
    "If the chosen space's Rich is yes → Add 2 to my Score",
    'Move this Seed to the chosen space',
    'Move the top of Bag to Stall',
    "Set the game's Room to no",
    ['For each player (they)', "If the number of Seeds on their Plot < 8 → Set the game's Room to yes"],
    "If the game's Room is no → End the game, whoever has the most Score (ties share) wins",
    'Otherwise → End the turn, next: the next player')
  return def
})

describe('Plots: a board for each player', () => {
  it('is the recorded definition', () => pinned('plots', plots()))
  it('one form makes a place of any layout for everyone or for each player', () => {
    const def = plots()
    expect(def.boards![0]).toMatchObject({ id: 'plot', scope: 'player' })
    expect(def.components.find(c => c.id === 'post')).toMatchObject({ scope: 'player', zone: 'plot@0,0' })
  })
})

// Lines: links on a drawn map are claimed by paying what they cost; a rider goes where its player's links lead; the longest chain wins.
const lines = once(() => {
  let def = setPlayers(blank('Lines'), { min: 2, max: 3 })
  def = addPlace(def, { name: 'Map', each: false, sees: 'everyone', layout: 'map', count: 0, rows: 0, cols: 0 })
  const link = (a: number, b: number, cost: number) => ({ from: `s${a}`, to: `s${b}`, props: { cost } })
  def = drawBoard(def, { id: 'map', spaces: Array.from({ length: 8 }, (_, i) => `s${i + 1}`),
    links: [link(1, 2, 1), link(2, 3, 2), link(3, 4, 1), link(4, 5, 2), link(5, 6, 1), link(6, 7, 3), link(7, 8, 1), link(8, 1, 2), link(2, 6, 2), link(4, 8, 3), link(1, 5, 3)] }).def
  def = addProperty(def, { kind: 'map', name: 'Owner', type: 'player', link: true })
  def = addProperty(def, { kind: 'map', name: 'Prize', type: 'number' })
  def = paint(def, { board: 'map', prop: 'prize', value: 1, on: ['s2', 's4', 's6', 's8'] })
  def = paint(def, { board: 'map', prop: 'prize', value: 2, on: ['s3', 's7'] })
  def = addKind(def, { name: 'Rider' })
  def = startIn(def, { kind: 'rider', place: 'map', each: true })
  for (const [seat, key] of ['map@s1', 'map@s5', 'map@s3'].entries()) def = setStart(def, { kind: 'rider', row: 0, seat, key })
  def = addProperty(def, { on: 'player', name: 'Coins', type: 'number', start: 3 })
  def = addProperty(def, { on: 'player', name: 'Chain', type: 'number', worked: true })
  def = addMethod(def, { on: { on: 'game' }, name: 'Claim' })
  def = (setPick(def, { method: 'claim', pick: 'target', place: 'map', links: true }) as { def: Def }).def
  def = addMethod(def, { on: { on: 'piece', id: 'rider' }, name: 'Ride', from: 'map' })
  def = (setPick(def, { method: 'ride', pick: 'target', place: 'map' }) as { def: Def }).def
  def = addMethod(def, { on: { on: 'game' }, name: 'Rest' })
  menu(def, 'actions.claim')
  def = rules(def, 'worked.player.chain', 'the longest chain of links on Map where its Owner is this player')
  def = rules(def, 'where.claim', "A link where the chosen link's Owner is nobody and the chosen link's cost ≤ my Coins")
  def = rules(def, 'actions.claim',
    "Subtract the chosen link's cost from my Coins",
    "Set the chosen link's Owner to me",
    'If there is no link on Map where its Owner is nobody → End the game, whoever has the most Chain (ties share) wins',
    'Otherwise → End the turn, next: the next player')
  def = rules(def, 'where.ride', 'A space where the chosen space is joined to this Rider through links where its Owner is me')
  def = rules(def, 'actions.ride', 'Refuse when there is a Rider on the chosen space because “Taken”', 'Move this Rider to the chosen space', "Add the chosen space's Prize to my Coins", 'End the turn, next: the next player')
  def = rules(def, 'actions.rest', 'Add 1 to my Coins', 'End the turn, next: the next player')
  return def
})

describe('Lines: links that are owned and counted', () => {
  it('is the recorded definition', () => pinned('lines', lines()))
  it('a link a method picks can be clicked on the table', () => expect(lines().boards![0]).toMatchObject({ linkPlaces: true }))
})

// Spread: the land has no size. A tile is turned, then laid next to the tiles already there with its sides matching theirs;
// the space is then its player's, and the biggest joined group of one player's spaces wins.
const spread = once(() => {
  let def = setPlayers(blank('Spread'), { min: 2, max: 4 })
  def = addPlace(def, { name: 'Land', each: false, sees: 'everyone', layout: 'square', rows: 1, cols: 1, count: 0, grows: true })
  def = addKind(def, { name: 'Tile' })
  for (const name of ['Up', 'Right', 'Down', 'Left']) def = addProperty(def, { kind: 'tile', name, type: 'list', values: ['Road', 'Field'] })
  const edge = (n: number) => (n % 2 ? 'Road' : 'Field')
  def = setRows(def, { kind: 'tile', rows: Array.from({ length: 25 }, (_, i) => ({ up: edge(i), right: edge(i >> 1), down: edge(i >> 2), left: edge(i >> 3) })) })
  def = addSides(def, { kind: 'tile', sides: ['up', 'right', 'down', 'left'] })
  def = addPlace(def, { name: 'Stack', each: false, sees: 'nobody', startsWith: 'tile' })
  def = addPlace(def, { name: 'Row', each: false, sees: 'everyone', layout: 'row' })
  def = addPlace(def, { name: 'Bin', each: false, sees: 'everyone' })
  def = addProperty(def, { kind: 'land', name: 'Holder', type: 'player' })
  def = addProperty(def, { on: 'player', name: 'Group', type: 'number', worked: true })
  def = addRuleset(def, { name: 'Next' })
  def = addMethod(def, { on: { on: 'piece', id: 'tile' }, name: 'Turn', from: 'row' })
  def = addMethod(def, { on: { on: 'piece', id: 'tile' }, name: 'Lay', from: 'row' })
  def = (setPick(def, { method: 'lay', pick: 'target', place: 'land' }) as { def: Def }).def
  def = addMethod(def, { on: { on: 'piece', id: 'tile' }, name: 'Toss', from: 'row' })
  menu(def, 'actions.lay')
  def = rules(def, 'worked.player.group', 'the biggest group of spaces on Land where its Holder is this player joined side by side')
  def = rules(def, 'setup', 'Shuffle Stack', ['For each space on Land', 'Move the top Tile of Stack to that space'], 'Move the top Tile of Stack to Row')
  def = rules(def, 'procedures.next',
    'If the number of Tiles in Stack > 0 → Move the top Tile of Stack to Row',
    'If there is no Tile in Row → End the game, whoever has the most Group (ties share) wins',
    'End the turn, next: the next player')
  def = rules(def, 'actions.turn', "If this Tile's Turned is 3 → Set this Tile's Turned to 0", "Otherwise → Add 1 to this Tile's Turned")
  const facing: Record<string, string> = { up: 'down', down: 'up', left: 'right', right: 'left' }
  const beside = Object.keys(facing).map(w => `there is a Tile on the space 1 ${w} from the chosen space`).join(' or ')
  def = rules(def, 'where.lay', `A space where there is no Tile on the chosen space and (${beside})`)
  def = rules(def, 'actions.lay',
    ...Object.keys(facing).map(w => `Refuse when there is a Tile on the space 1 ${w} from the chosen space where its Facing ${facing[w]} is not this Tile's Facing ${w} because “Sides differ”`),
    'Move this Tile to the chosen space',
    "Set the chosen space's Holder to me",
    'Run “Next”')
  def = rules(def, 'actions.toss', 'Move this Tile to Bin', 'Run “Next”')
  return def
})

describe('Spread: a board that grows, and sides that turn', () => {
  it('is the recorded definition', () => pinned('spread', spread()))
  it('the side facing each way is a worked-out property that reads like any other', () => {
    const def = spread()
    const ref = 'worked.piece:tile.facingRight'
    expect(linesOf(def, ref).map(l => lineWords(def, l, atFor(def, ref)))).toEqual([
      "If this Tile's Turned is 0 → give back this Tile's Right", "If this Tile's Turned is 1 → give back this Tile's Up",
      "If this Tile's Turned is 2 → give back this Tile's Left", "Otherwise → give back this Tile's Down"])
  })
})

describe('a dropdown shows the choice that was made', () => {
  it('names the place a tested set is in, not the first place of that kind of piece', () => {
    const def = mill()
    const at = atFor(def, 'procedures.next')
    const line = linesOf(def, 'procedures.next')[1] as Extract<Line, { kind: 'if' }>
    const what = testParts({ def, at }, line.cond.tests[0]!).find(p => typeof p !== 'string' && 'slot' in p && p.slot === 'pick' && p.label === 'What is tested') as Extract<Part, { slot: 'pick' }>
    expect(what.options(def).filter(o => what.is(o.ast, o.words)).map(o => o.words)).toEqual(['Plots in Stack'])
  })
})
