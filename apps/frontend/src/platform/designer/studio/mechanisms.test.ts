// Made-up games that each prove a mechanism through the general parts. Every object is made by the commands the screens
// call, and every rule line is written by `writer.ts`: only what the editor offers, until the line reads as the sentence.
import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { addEvent, eventChoices } from './model/events'
import {
  addAsk, addBoard, addKind, addMethod, addPlace, addProperty, addRuleset, addStage, allow, blank, paint, rename, setActs, setPick, setPlayers, setRows, setStart, setTeams, startIn,
  updateProperty, type Def, type ObjRef,
} from './model/objects'
import { addOption, setOption, setWhen } from './model/settings'
import { writeWhen } from '../options'
import { atFor, conditionLefts, endWinners, forEachSets, moveWhats, moveWheres, setTargets, stagePlayers, verbs } from './model/reach'
import { rules } from './writer'

const file = (name: string) => new URL(`./__built__/${name}.json`, import.meta.url)
function pinned(name: string, def: Def): void {
  if (process.env['UPDATE_BUILT'] === '1') writeFileSync(file(name), `${JSON.stringify(def, null, 2)}\n`)
  expect(def).toEqual(JSON.parse(readFileSync(file(name), 'utf8')))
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
  console.log(`MENU ${ref}\nVERBS: ${w(verbs(at, undefined, true))}\nLEFTS: ${w(conditionLefts(def, at))}\nSET: ${w(setTargets(def, at))}\nWHAT: ${w(moveWhats(def, at))}\nWHERE: ${w(moveWheres(def, at))}\nEACH: ${w(forEachSets(def, at))}\nWIN: ${w(endWinners(def, at))}\nSTAGE PLAYERS: ${w(stagePlayers(def))}`)
}
void [menu, writeWhen, addAsk, addStage, allow, setActs, setPick, setStart, updateProperty, addOption, setOption, setWhen, paint, addBoard, startIn, event]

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
  def = rules(def, 'setup', 'Shuffle Stack', 'Move the top 4 of Stack to Lots')
  def = rules(def, 'procedures.next',
    "Set the game's Rolled to no",
    'If the number of Plots in Stack > 0 → Move the top of Stack to Lots',
    'If there is no Plot in Lots → End the game, whoever has the most Grain (ties share) wins',
    'End the turn')
  def = rules(def, 'actions.roll',
    "If the game's Rolled is yes → Refuse “Already rolled”",
    "Set the game's Die to a random number from 1 to 6",
    "Set the game's Rolled to yes",
    'Add 1 to my Grain',
    ['For each player', "Add the number of Plots in each player's Farm where Number = the game's Die to each player's Grain"])
  def = rules(def, 'actions.buy',
    "If the game's Rolled is no → Refuse “Roll first”",
    "If my Grain < the game's Price → Refuse “Needs more grain”",
    "Subtract the game's Price from my Grain",
    'Move this Plot to my Farm',
    'Run “Next”')
  def = rules(def, 'actions.done', "If the game's Rolled is no → Refuse “Roll first”", 'Run “Next”')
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
  def = addBoard(def, { name: 'Path', shape: 'ring', rows: 0, cols: 0, count: 12 })
  def = addKind(def, { name: 'Marker' })
  def = startIn(def, { kind: 'marker', place: 'path', each: true })
  def = addKind(def, { name: 'Card' })
  const card = def.components.at(-1)!.id
  def = addProperty(def, { kind: card, name: 'Steps', type: 'number' })
  def = addPlace(def, { name: 'Deck', each: true, sees: 'nobody', startsWith: card })
  def = addPlace(def, { name: 'Hand', each: true, sees: 'owner', layout: 'fan' })
  def = addPlace(def, { name: 'Discard', each: true, sees: 'everyone' })
  def = setRows(def, { kind: card, rows: [...[1, 1, 2, 2, 3, 3].map(steps => ({ steps })), ...[4, 5].map(steps => ({ steps, '@when': writeWhen({ kind: 'toggle', option: long, on: true }) }))] })
  def = addProperty(def, { on: 'player', name: 'Score', type: 'number', start: 0 })
  def = addMethod(def, { on: { on: 'piece', id: card }, name: 'Play', from: 'hand' })
  def = rules(def, 'setup', ['For each player', "Shuffle each player's Deck", "Move the top 3 of each player's Deck to each player's Hand"])
  def = rules(def, 'actions.play',
    "Add this Card's Steps to my Score",
    ['For each Marker where owner is the player who did this', "Move each Marker to the space this Card's Steps onwards from each Marker's space"],
    'Move this Card to my Discard',
    'If my Score ≥ 12 → End the game, the player who did this wins',
    'If the number of Cards in my Deck = 0 → Move everything in my Discard to my Deck. Shuffle my Deck',
    'Move the top of my Deck to my Hand',
    'End the turn')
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
    'Move the top of Bag to Middle',
    'If the number of Tiles in Bag = 0 → End the game, whoever has the most Haul (ties share) wins')
  def = rules(def, 'actions.snatch',
    'If there is no Tile in Middle → Refuse “Nothing to snatch”',
    "If the top Tile of Middle's Shape is not “Star” → Refuse “Not a star”",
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
  def = rules(def, 'setup', 'Shuffle Stack', 'Move the top 4 of Stack to Market')
  def = rules(def, 'procedures.startBuying',
    ['For each player', "Set each player's Done to no"],
    'Go to stage Buy',
    'End the turn, next is the first player with the most Bid')
  def = rules(def, 'procedures.startBuilding',
    ['For each player', "Set each player's Done to no"],
    'Go to stage Build',
    'End the turn')
  def = rules(def, 'procedures.newRound',
    ['For each player', "Set each player's Done to no", "Set each player's Bid to 0"],
    "Add 1 to the game's Round",
    "If the game's Round > 4 → End the game, whoever has the most Score (ties share) wins",
    'Move everything in Market to Bin',
    'Move the top 4 of Stack to Market',
    'Go to stage Bid',
    'End the turn')
  def = rules(def, 'actions.offer',
    'Set my Bid to the chosen number',
    'Subtract the chosen number from my Coins',
    'Set my Done to yes',
    'If there is no player where Done is no → Run “Start buying”',
    'Otherwise → End the turn')
  def = rules(def, 'actions.take',
    'Move this Good to my Store',
    'Set my Done to yes',
    'If there is no player where Done is no → Run “Start building”',
    'Otherwise → End the turn, next is the first player with the most Bid where Done is no')
  def = rules(def, 'actions.build',
    "Add the total Worth of Goods in my Store to my Score",
    'Add 2 to my Coins',
    'Set my Done to yes',
    'If there is no player where Done is no → Run “New round”',
    'Otherwise → End the turn')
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
  def = rules(def, 'setup', 'Shuffle Deck', ['For each player', "Move the top 6 of Deck to each player's Hand"])
  def = rules(def, 'actions.give',
    { say: "If this Card's Value > the number of Cards in my partner's Pile → Add this Card's Value to my Score", via: ['the number of', "Cards in my partner's Pile"] },
    "Move this Card to my partner's Pile",
    'If there is no player where the number of Cards in their Hand > 0 → End the game, whoever has the most Team score (ties share) wins',
    'Otherwise → End the turn')
  return def
}

describe('Pairs: partners opposite and a score they share', () => {
  it('is the recorded definition', () => pinned('pairs', pairs()))
})
