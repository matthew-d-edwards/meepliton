// The command layer: every edit the Workshop makes on its own (menus, palette, drops) is one of these.
// A command takes a definition and returns the next one, where to land, and a sentence for the live region.
import type { ActionDef, BoardDef, Expr, ComponentSet, GameDefinition, OptionDef, PhaseDef, PhaseEvent, RuleDef, Script, VarDef, ValueDef, ValueVisibility, ZoneDef, ZoneScope, ZoneVisibility } from '../../../engine/types'
import { ValueOwner, valueIds, valuesOf, withBoardWho, withValues } from '../../../engine/values'
import { uniqueId, uniqueLabel } from '../fields'
import { knownProps } from './sentence/env'
import { assign, call, get, ref } from './sentence/ast'
import { generalNoun } from './sentence/picks'
import { dropWidgetsOf } from './grid/gridModel'
import { withSeatColour } from './sheet/faceModel'
import { GAME, SECTIONS, Thing, indexOfThing, nameOf, sectionOf, thingForPath } from './model'

export interface CmdResult {
  def: GameDefinition
  /** The thing to select afterwards. */
  select?: Thing
  /** A definition path whose first blank field should take focus. */
  focus?: string
  /** What the live region says and the history list shows. */
  message: string
}
export type Cmd = (def: GameDefinition) => CmdResult | null

export const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s)
const camel = (s: string): string => s.replace(/[^A-Za-z0-9]+(.)?/g, (_m, c: string | undefined) => (c ? c.toUpperCase() : ''))
const slug = (s: string): string => { const c = camel(s); return c ? c[0].toLowerCase() + c.slice(1) : 'thing' }

const ids = (l: { id: string }[] | undefined): string[] => (l ?? []).map(x => x.id)

// ── Small building helpers ───────────────────────────────────────────────────

function withZone(def: GameDefinition, preset: 'hand' | 'shared'): { def: GameDefinition; zone: ZoneDef; made: boolean } {
  const found = def.zones.find(z => (preset === 'hand' ? z.scope === 'player' : z.scope === 'shared'))
  if (found) return { def, zone: found, made: false }
  const zone: ZoneDef = preset === 'hand'
    ? { id: uniqueId('hand', ids(def.zones)), label: uniqueLabel('Hand', def.zones.map(z => z.label)), scope: 'player', visibility: 'owner', layout: 'fan' }
    : { id: uniqueId('table', ids(def.zones)), label: 'Table', scope: 'shared', visibility: 'public', layout: 'row' }
  return { def: { ...def, zones: [...def.zones, zone] }, zone, made: true }
}

/** The stage new actions go to: the one asked for, else the first, else a new one. */
function withStage(def: GameDefinition, stageId?: string): { def: GameDefinition; stage: PhaseDef } {
  const found = def.phases.find(p => p.id === stageId) ?? def.phases[0]
  if (found) return { def, stage: found }
  const stage: PhaseDef = { id: 'play', label: 'Play', active: 'current', actions: [] }
  return { def: { ...def, phases: [stage] }, stage }
}

function putActionInStage(def: GameDefinition, action: ActionDef, stageId?: string): { def: GameDefinition; stage: PhaseDef } {
  const w = withStage(def, stageId)
  const stage: PhaseDef = { ...w.stage, actions: [...(w.stage.actions ?? []), action.id] }
  return { def: { ...w.def, actions: [...w.def.actions, action], phases: w.def.phases.map(p => (p.id === stage.id ? stage : p)) }, stage }
}

const ucfirst = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1)
export const PASS_EFFECT = 'current = next(me);'
/** A script with "pass the turn to the next player" after what it already does, in the form it is written in. */
export function withPass(script: Script | undefined): Script {
  if (Array.isArray(script)) return [...script, assign(ref('current'), call('next', ref('me')))]
  const t = (script ?? '').trimEnd()
  return t === '' ? PASS_EFFECT : `${t}\n${PASS_EFFECT}`
}

// ── Adding things (palette, outline, drops) ──────────────────────────────────

/** Make the cards look like cards: rank and suit on the face, red or dark. Only pieces that have a suit and a rank get this look; every other piece keeps its own. Only when the table still has the blank game's plain look. */
export function withCardLook(def: GameDefinition): GameDefinition {
  const props = knownProps(def)
  if (!props.has('suit') || !props.has('rank')) return def
  const cur = def.view?.card?.label
  if (cur !== undefined && cur !== '"card"' && cur !== '') return def
  return { ...def, view: { ...(def.view ?? {}), card: { ...(def.view?.card ?? {}), label: 'card.suit == null or card.rank == null ? null : card.rank + (card.suit == "hearts" ? "\u2665" : card.suit == "diamonds" ? "\u2666" : card.suit == "clubs" ? "\u2663" : "\u2660")', color: 'card.suit == null ? null : (card.suit == "hearts" or card.suit == "diamonds" ? "red" : "dark")' } } }
}

export interface PiecePreset { id: string; label: string; description: string }
export const PIECE_PRESETS: PiecePreset[] = [
  { id: 'cards', label: 'Deck of 52 playing cards', description: 'Four suits, thirteen ranks.' },
  { id: 'tokens', label: 'Tokens', description: 'A handful of identical tokens.' },
  { id: 'blank', label: 'A kind of piece', description: 'One blank piece type to fill in.' },
]

export function addPiece(def: GameDefinition, preset: string, startPlace?: string): CmdResult {
  const baseId = preset === 'cards' ? 'cards' : preset === 'tokens' ? 'tokens' : 'piece'
  const id = uniqueId(baseId, ids(def.components))
  let d = def
  let zone = startPlace
  if (!zone) {
    if (preset === 'cards') {
      const made = def.zones.find(z => z.id === 'deck') ?? null
      if (made) zone = made.id
      else { zone = uniqueId('deck', ids(d.zones)); d = { ...d, zones: [...d.zones, { id: zone, label: 'Draw pile', scope: 'shared', visibility: 'hidden', layout: 'pile' }] } }
    } else zone = (d.zones.find(z => z.scope === 'shared') ?? withZone(d, 'shared').zone).id
    if (!d.zones.some(z => z.id === zone)) d = withZone(d, 'shared').def
  }
  const target = d.zones.find(z => z.id === zone)
  const set: ComponentSet = preset === 'cards'
    ? { id, zone: zone ?? '', product: { suit: ['clubs', 'diamonds', 'hearts', 'spades'], rank: ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] }, count: 1 }
    : preset === 'tokens' ? { id, zone: zone ?? '', count: 10, props: { kind: 'token' } }
    : { id, zone: zone ?? '', count: 1 }
  if (target?.scope === 'player') set.scope = 'player'
  const where = startPlace ? ` They start in ${target?.label || startPlace}.` : ''
  return { def: withSeatColour(withCardLook({ ...d, components: [...d.components, set] }), id), select: { kind: 'piece', id }, focus: `components[${d.components.length}].id`, message: `Added ${preset === 'cards' ? 'a deck of 52 cards' : `piece ${id}`}.${where}` }
}

export interface PlacePreset { id: string; label: string; description: string }
export const PLACE_PRESETS: PlacePreset[] = [
  { id: 'pile', label: 'Pile', description: 'A stack of pieces, such as a deck.' },
  { id: 'hand', label: 'Hand', description: 'One for each player; only its owner sees it.' },
  { id: 'row', label: 'Row', description: 'A line of pieces everyone can see.' },
  { id: 'tableau', label: 'Player area', description: 'One for each player, seen by everyone.' },
  { id: 'grid', label: 'Grid board', description: 'Squares you can move pieces over.' },
  { id: 'track', label: 'Track', description: 'A path of spaces from start to finish.' },
  { id: 'map', label: 'Map', description: 'Spaces and connections you draw yourself.' },
]

export function addPlace(def: GameDefinition, preset: string): CmdResult {
  if (preset === 'grid' || preset === 'track' || preset === 'map') {
    const id = uniqueId(preset === 'map' ? 'map' : preset === 'grid' ? 'board' : 'track', ids(def.boards))
    const lab = (base: string): string => uniqueLabel(base, (def.boards ?? []).map(b => b.label))
    const board: BoardDef = preset === 'grid' ? { id, label: lab('Board'), generate: { kind: 'grid', rows: 8, cols: 8 } }
      : preset === 'track' ? { id, label: lab('Track'), generate: { kind: 'track', count: 20 } }
      : { id, label: lab('Map'), aspect: 1.5, drawLinks: true, spaces: [{ id: 'a', label: 'Start', x: 25, y: 50 }, { id: 'b', label: 'End', x: 75, y: 50 }], links: [{ from: 'a', to: 'b' }] }
    return { def: { ...def, boards: [...(def.boards ?? []), board] }, select: { kind: 'board', id }, focus: `boards[${(def.boards ?? []).length}]`, message: `Added ${board.label?.toLowerCase()}.` }
  }
  const base = preset === 'hand' ? 'hand' : preset === 'tableau' ? 'area' : preset === 'row' ? 'row' : 'pile'
  const id = uniqueId(base, ids(def.zones))
  const zlab = (base: string): string => uniqueLabel(base, def.zones.map(z => z.label))
  const zone: ZoneDef = preset === 'hand' ? { id, label: zlab('Hand'), scope: 'player', visibility: 'owner', layout: 'fan' }
    : preset === 'tableau' ? { id, label: zlab('Player area'), scope: 'player', visibility: 'public', layout: 'row' }
    : preset === 'row' ? { id, label: zlab('Row'), scope: 'shared', visibility: 'public', layout: 'row' }
    : { id, label: zlab('Pile'), scope: 'shared', visibility: 'public', layout: 'pile' }
  return { def: { ...def, zones: [...def.zones, zone] }, select: { kind: 'place', id }, focus: `zones[${def.zones.length}].label`, message: `Added ${zone.label?.toLowerCase()}.` }
}

export function addValue(def: GameDefinition, scope: 'player' | 'shared' = 'player', kind: 'number' | 'choice' | 'toggle' = 'number'): CmdResult {
  const id = uniqueId(kind === 'choice' ? 'mode' : kind === 'toggle' ? 'flag' : scope === 'player' ? 'score' : 'round', ids(def.vars))
  const v: VarDef = kind === 'choice' ? { id, label: cap(id), scope, type: 'choice', values: ['first', 'second'], initial: 'first', show: true }
    : kind === 'toggle' ? { id, label: cap(id), scope, type: 'toggle', initial: false, show: true }
    : { id, label: cap(id), scope, initial: 0, show: true }
  return { def: { ...def, vars: [...def.vars, v] }, select: { kind: 'value', id }, focus: `vars[${def.vars.length}].label`, message: `Added value ${id}.` }
}

export function addStage(def: GameDefinition, at?: number): CmdResult {
  const id = uniqueId('stage', ids(def.phases))
  const stage: PhaseDef = { id, label: '', active: 'current', actions: [] }
  const list = def.phases.slice()
  const pos = at === undefined ? list.length : Math.max(0, Math.min(at, list.length))
  list.splice(pos, 0, stage)
  return { def: { ...def, phases: list }, select: { kind: 'stage', id }, focus: `phases[${pos}].label`, message: `Added a stage${pos === 0 && list.length > 1 ? '. It now runs first' : ''}.` }
}

export function addAction(def: GameDefinition, stageId?: string, preset: 'blank' | 'pass' | 'take' | 'play' = 'blank'): CmdResult | null {
  let d = def
  let action: ActionDef
  const aid = (b: string): string => uniqueId(b, ids(d.actions))
  if (preset === 'pass') action = { id: aid('pass'), label: 'Pass', params: [], require: [], effect: PASS_EFFECT }
  else if (preset === 'take' || preset === 'play') {
    const hand = withZone(d, 'hand'); d = hand.def
    const shared = withZone(d, 'shared'); d = shared.def
    const hz = hand.zone.id
    const sz = (shared.zone.id === hz ? d.zones.find(z => z.scope === 'shared') : shared.zone)?.id ?? shared.zone.id
    action = preset === 'take'
      ? { id: aid('takeCard'), label: 'Take a card', params: [{ name: 'card', label: 'Card', from: sz }], require: [], effect: `move(card, me.${hz});\ncurrent = next(me);` }
      : { id: aid('playCard'), label: 'Play a card', params: [{ name: 'card', label: 'Card', from: `me.${hz}` }], require: [], effect: `move(card, ${sz});\ncurrent = next(me);` }
  } else action = { id: aid('action'), label: 'New action', params: [], require: [], effect: [] }
  const put = putActionInStage(d, action, stageId)
  return {
    def: put.def, select: { kind: 'action', id: action.id }, focus: preset === 'blank' ? `actions[${d.actions.length}].label` : `actions[${d.actions.length}].effect`,
    message: `Added action ${action.label}, allowed in ${put.stage.label || put.stage.id}.`,
  }
}

export function addRoutine(def: GameDefinition): CmdResult {
  const id = uniqueId('steps', ids(def.procedures))
  return { def: { ...def, procedures: [...(def.procedures ?? []), { id, params: [], body: [] }] }, select: { kind: 'routine', id }, focus: `procedures[${(def.procedures ?? []).length}].id`, message: `Added routine ${id}.` }
}
export function addCalc(def: GameDefinition): CmdResult {
  const id = uniqueId('helper', ids(def.functions))
  return { def: { ...def, functions: [...(def.functions ?? []), { id, params: ['x'], body: '' }] }, select: { kind: 'calc', id }, focus: `functions[${(def.functions ?? []).length}].id`, message: `Added calculation ${id}.` }
}
export function addOption(def: GameDefinition, kind: OptionDef['kind'] = 'toggle'): CmdResult {
  const id = uniqueId('option', ids(def.options))
  const o: OptionDef = kind === 'toggle' ? { id, label: 'New option', kind, default: false }
    : kind === 'number' ? { id, label: 'New option', kind, min: 1, max: 10, default: 1 }
    : { id, label: 'New option', kind, choices: [{ value: 'a', label: 'First choice' }, { value: 'b', label: 'Second choice' }], default: 'a' }
  const word = kind === 'toggle' ? 'an on or off option' : kind === 'number' ? 'a number option' : 'a choice option'
  return { def: { ...def, options: [...(def.options ?? []), o] }, select: { kind: 'option', id }, focus: `options[${(def.options ?? []).length}].label`, message: `Added ${word}. Name it, then use \u201COnly with option\u2026\u201D on any piece, place, rule or action to tie it to this option.` }
}

// ── Putting things together (drops) ──────────────────────────────────────────

/** "These start here": a piece type begins the game in this place. */
export function startHere(def: GameDefinition, pieceId: string, placeKey: string): CmdResult | null {
  const i = def.components.findIndex(c => c.id === pieceId)
  if (i < 0) return null
  const zone = def.zones.find(z => z.id === placeKey)
  const set: ComponentSet = { ...def.components[i], zone: placeKey }
  if (zone?.scope === 'player') set.scope = 'player'
  else if (zone) delete set.scope
  const label = zone?.label || placeKey
  return {
    def: withSeatColour({ ...def, components: def.components.map((c, j) => (j === i ? set : c)) }, pieceId),
    select: { kind: 'piece', id: pieceId }, focus: `components[${i}].count`,
    message: `${nameOf(def, { kind: 'piece', id: pieceId })} now starts in ${label}${zone?.scope === 'player' ? ', one set for each player' : ''}.`,
  }
}

/** A stage allows an action. `allowed: false` takes it away again. */
export function allowInStage(def: GameDefinition, actionId: string, stageId: string, allowed = true): CmdResult | null {
  const st = def.phases.find(p => p.id === stageId)
  if (!st || !def.actions.some(a => a.id === actionId)) return null
  const has = st.actions?.includes(actionId) ?? false
  if (has === allowed) return null
  const actions = allowed ? [...(st.actions ?? []), actionId] : (st.actions ?? []).filter(a => a !== actionId)
  return {
    def: { ...def, phases: def.phases.map(p => (p.id === stageId ? { ...p, actions } : p)) },
    select: { kind: 'action', id: actionId },
    message: allowed ? `${actionId} is now allowed in ${st.label || stageId}.` : `${actionId} is no longer allowed in ${st.label || stageId}.`,
  }
}

export function moveAction(def: GameDefinition, actionId: string, fromStage: string, toStage: string): CmdResult | null {
  const a = allowInStage(def, actionId, toStage, true)
  const base = a?.def ?? def
  const b = allowInStage(base, actionId, fromStage, false)
  const res = b ?? a
  return res ? { ...res, message: `${nameOf(def, { kind: 'action', id: actionId })} moved from ${nameOf(def, { kind: 'stage', id: fromStage })} to ${nameOf(def, { kind: 'stage', id: toStage })}.` } : null
}

// ── Rules written for the designer ───────────────────────────────────────────

function addRule(def: GameDefinition, rule: Omit<RuleDef, 'id'>, base: string, message: string, focus: 'if' | 'do' | 'deny'): CmdResult {
  const id = uniqueId(slug(base), ids(def.rules))
  const r: RuleDef = { id, ...rule }
  // A check rule only refuses; the engine rejects one that also has steps.
  if (rule.on === 'check') delete (r as { do?: unknown }).do
  return { def: { ...def, rules: [...(def.rules ?? []), r] }, select: { kind: 'rule', id }, focus: `rules[${(def.rules ?? []).length}].${focus}`, message }
}

/** A rule that fires when a declared value of a piece, a place or a space changes, or when a count or calculation does (format reference 21.2). */
export const whenWatched = (def: GameDefinition, of: string, said: string): CmdResult =>
  addRule(def, { on: 'changed', of, do: [] }, `when ${said} changes`, `Added rule: when ${said} changes. Choose what happens.`, 'do')

export const whenPieceMoves = (def: GameDefinition, pieceId: string, mode: 'arrives' | 'leaves'): CmdResult =>
  addRule(def, { on: 'moved', if: mode === 'arrives' ? `piece.kind == "${pieceId}"` : `piece.kind == "${pieceId}" and from != null`, do: [] },
    `when ${pieceId} ${mode === 'arrives' ? 'arrives' : 'leaves'}`, `Added rule: when ${pieceId} ${mode === 'arrives' ? 'arrives somewhere' : 'leaves a place'}. Choose what happens.`, 'do')

export const whenPlaceChanges = (def: GameDefinition, placeId: string, mode: 'arrives' | 'leaves'): CmdResult =>
  addRule(def, { on: 'moved', if: mode === 'arrives' ? `to != null and to.id == "${placeId}"` : `from != null and from.id == "${placeId}"`, do: [] },
    `when something ${mode} ${placeId}`, `Added rule: when something ${mode === 'arrives' ? 'arrives in' : 'leaves'} ${placeId}. Choose what happens.`, 'do')

export const whenValueChanges = (def: GameDefinition, valueId: string, reach: boolean): CmdResult =>
  addRule(def, { on: 'changed', of: def.vars.find(v => v.id === valueId)?.scope === 'player' ? `player.${valueId}` : valueId, ...(reach ? { if: 'new >= 10' } : {}), do: [] },
    reach ? `when ${valueId} reaches` : `when ${valueId} changes`, `Added rule: when ${valueId} ${reach ? 'reaches a number' : 'changes'}. Choose what happens.`, reach ? 'if' : 'do')

export const whenActionDone = (def: GameDefinition, actionId: string): CmdResult =>
  addRule(def, { on: 'acted', action: actionId, do: [] }, `after ${actionId}`, `Added rule: after ${actionId}. Choose what happens.`, 'do')

export const neverAllow = (def: GameDefinition, actionId?: string): CmdResult =>
  addRule(def, { on: 'check', ...(actionId ? { action: actionId } : {}), if: '', deny: 'That is not allowed right now.', do: [] },
    actionId ? `never ${actionId}` : 'neverAllow', `Added a check${actionId ? ` for ${actionId}` : ''}. Say when to refuse it.`, 'if')

export const asSoonAs = (def: GameDefinition, ifText = '', doText = ''): CmdResult =>
  addRule(def, { on: 'always', if: ifText, do: doText }, 'asSoonAs', 'Added a rule that is checked all the time. Say what to look for.', 'if')

export function firstToReach(def: GameDefinition, valueId: string): CmdResult | null {
  const v = def.vars.find(x => x.id === valueId)
  if (!v || v.scope !== 'player') return null
  return addRule(def, { on: 'always', if: `any(players, p => p.${valueId} >= 10)`, do: `endGame(filter(players, p => p.${valueId} >= 10));` },
    `firstTo${cap(valueId)}`, `Added: the game ends when a player reaches 10 ${valueId}. Change the number if you like.`, 'if')
}

export function gameEndsWhenEmpty(def: GameDefinition, placeId: string): CmdResult {
  return addRule(def, { on: 'always', if: `count(${placeId}) == 0`, do: 'endGame(players);' }, `${placeId}Empty`, `Added: the game ends when ${placeId} is empty. Everyone shares the win until you say who wins.`, 'do')
}

export function gameEndsWhenHandEmpty(def: GameDefinition, placeId: string): CmdResult {
  return addRule(def, { on: 'always', if: `any(players, p => count(p.${placeId}) == 0)`, do: `endGame(filter(players, p => count(p.${placeId}) == 0));` }, 'emptyHand', 'Added: the first player to empty their hand wins.', 'if')
}

export function usePieceAsScore(def: GameDefinition, valueId: string): CmdResult | null {
  const v = def.vars.find(x => x.id === valueId)
  if (!v || v.scope !== 'player') return null
  return { def: { ...def, result: { ...(def.result ?? {}), score: `player.${valueId}` } }, select: { kind: 'value', id: valueId }, message: `${nameOf(def, { kind: 'value', id: valueId })} is now each player's final score.` }
}

// ── More menu entries ────────────────────────────────────────────────────────

/** "Hide it from other players": after one of these moves, only its owner (if it has one) can see it. */
export function hidePiece(def: GameDefinition, pieceId: string): CmdResult {
  return addRule(def, {
    on: 'moved', if: `piece.kind == "${pieceId}" and to != null`,
    do: 'reveal(piece, "nobody");\nif (owner(piece) != null) {\n  reveal(piece, [owner(piece)]);\n}',
  }, `hide${cap(pieceId)}`, `Added a rule: ${pieceId} are hidden from other players once they move. Their owner can still see them.`, 'if')
}

/** "Limit how many fit": a check rule that refuses an action that would add to a full place. */
export function limitPlace(def: GameDefinition, placeId: string, max = 5): CmdResult {
  const label = def.zones.find(z => z.id === placeId)?.label || placeId
  const word = new RegExp(`(^|[^A-Za-z0-9_])${placeId}([^A-Za-z0-9_]|$)`)
  const filler = def.actions.find(a => typeof a.effect === 'string' && word.test(a.effect))
  return addRule(def, { on: 'check', ...(filler ? { action: filler.id } : {}), if: `count(${placeId}) >= ${max}`, deny: `${label} is full.`, do: [] },
    `${placeId}Limit`, `Added a limit: ${label} holds at most ${max}${filler ? `, checked when someone does ${filler.label || filler.id}` : ''}. Change the number if you like.`, 'if')
}

/** "Change it when...": a rule that adds one to a value after something happens. */
export function changeValueWhen(def: GameDefinition, valueId: string, when: 'acted' | 'turn' | 'moved'): CmdResult | null {
  const v = def.vars.find(x => x.id === valueId)
  if (!v) return null
  const who = when === 'acted' ? 'me' : when === 'turn' ? 'previous' : ''
  const target = v.scope === 'player' ? `${who || 'me'}.${valueId}` : valueId
  if (v.scope === 'player' && when === 'moved') return null
  const text = `${target} = ${target} + 1;`
  const label = when === 'acted' ? 'a player does an action' : when === 'turn' ? 'the turn passes' : 'a piece moves'
  return addRule(def, { on: when, do: text }, `${valueId}Grows`, `Added a rule: when ${label}, ${valueId} goes up by 1. Change what happens or add a condition.`, 'do')
}

/** "Who goes first?": sets who the current player is when the game starts. */
export function whoGoesFirst(def: GameDefinition, mode: 'first' | 'random'): CmdResult {
  const line = mode === 'first' ? 'current = first(players);' : 'current = at(players, random(0, count(players) - 1));'
  const other = mode === 'first' ? 'current = at(players, random(0, count(players) - 1));' : 'current = first(players);'
  let setup: Script
  if (Array.isArray(def.setup)) {
    const a = mode === 'first' ? { op: 'assign' as const, target: { op: 'ref' as const, name: 'current' }, value: { op: 'call' as const, fn: 'first', args: [{ op: 'ref' as const, name: 'players' }] } }
      : { op: 'assign' as const, target: { op: 'ref' as const, name: 'current' }, value: { op: 'call' as const, fn: 'at', args: [{ op: 'ref' as const, name: 'players' }, { op: 'call' as const, fn: 'random', args: [0, { op: 'binary' as const, operator: '-', left: { op: 'call' as const, fn: 'count', args: [{ op: 'ref' as const, name: 'players' }] }, right: 1 }] }] } }
    setup = [...def.setup, a]
  } else {
    const t = (def.setup ?? '').replace(other, '').trim()
    setup = t.includes(line) ? t : t ? `${t}\n${line}` : line
  }
  return { def: { ...def, setup }, select: GAME, message: mode === 'first' ? 'The first player goes first.' : 'A random player goes first.' }
}

/** "Turn into a routine": the steps move into a named routine and the rule or action runs it. Only when the steps use nothing a routine cannot see. */
export function routineBlocker(def: GameDefinition, t: Thing): string | undefined {
  const i = indexOfThing(def, t)
  if (i < 0) return undefined
  const names: string[] = t.kind === 'rule' ? ['piece', 'from', 'to', 'old', 'new', 'player', 'previous', 'action'] : (def.actions[i].params ?? []).map(p => p.name)
  const body = t.kind === 'rule' ? (def.rules ?? [])[i].do : def.actions[i].effect
  if (Array.isArray(body) ? body.length === 0 : !String(body ?? '').trim()) return 'It has no steps yet.'
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  const used = names.filter(n => new RegExp(typeof body === 'string' ? `(^|[^A-Za-z0-9_."])${n}([^A-Za-z0-9_"]|$)` : `"name":"${n}"`).test(text))
  if (used.length > 0) return `Its steps use ${used.join(', ')}, which a routine cannot see.`
  return undefined
}

export function turnIntoRoutine(def: GameDefinition, t: Thing): CmdResult | null {
  const i = indexOfThing(def, t)
  if (i < 0 || routineBlocker(def, t)) return null
  const base = `${slug(t.id)}Steps`
  const id = uniqueId(base, ids(def.procedures))
  const body = t.kind === 'rule' ? (def.rules ?? [])[i].do : def.actions[i].effect
  const proc = { id, params: [] as string[], body }
  const callText = `${id}();`
  const next: GameDefinition = t.kind === 'rule'
    ? { ...def, procedures: [...(def.procedures ?? []), proc], rules: (def.rules ?? []).map((r, j) => (j === i ? { ...r, do: callText } : r)) }
    : { ...def, procedures: [...(def.procedures ?? []), proc], actions: def.actions.map((a, j) => (j === i ? { ...a, effect: callText } : a)) }
  return { def: next, select: { kind: 'routine', id }, message: `Moved the steps of ${t.id} into a routine called ${id}. ${t.id} now runs it.` }
}

// ── Pieces ───────────────────────────────────────────────────────────────────

/** "When this is played...": an action that plays a card of this type from a hand. */
export function whenPlayed(def: GameDefinition, pieceId: string, stageId?: string, withRequire = false): CmdResult {
  const existing = def.actions.find(a => a.id === `play${cap(pieceId)}`)
  const hand = withZone(def, 'hand')
  const hz = hand.zone.id
  if (existing) {
    const i = def.actions.indexOf(existing)
    if (!withRequire) return { def, select: { kind: 'action', id: existing.id }, focus: `actions[${i}].effect`, message: `${existing.label} already exists. Showing it.` }
    const upd: ActionDef = { ...existing, require: [...(existing.require ?? []), { when: '', message: 'You cannot play this now.' }] }
    return { def: { ...def, actions: def.actions.map((a, j) => (j === i ? upd : a)) }, select: { kind: 'action', id: existing.id }, focus: `actions[${i}].require[${(existing.require ?? []).length}].when`, message: `Added a condition to ${existing.label}. Say when it is allowed.` }
  }
  const action: ActionDef = {
    id: `play${cap(pieceId)}`, label: `Play ${pieceId}`,
    params: [{ name: 'card', label: 'Card', from: `filter(me.${hz}, c => c.kind == "${pieceId}")` }],
    require: withRequire ? [{ when: '', message: 'You cannot play this now.' }] : [], effect: [],
  }
  const put = putActionInStage(hand.def, action, stageId)
  const idx = hand.def.actions.length
  return {
    def: put.def, select: { kind: 'action', id: action.id }, focus: withRequire ? `actions[${idx}].require[0].when` : `actions[${idx}].effect`,
    message: `Added action: play ${pieceId} from ${hz}, allowed in ${put.stage.label || put.stage.id}. Choose what happens.`,
  }
}

export function givePower(def: GameDefinition, pieceId: string): CmdResult | null {
  const i = def.components.findIndex(c => c.id === pieceId)
  if (i < 0) return null
  return { def, select: { kind: 'piece', id: pieceId }, focus: `components[${i}].powers`, message: `Choose a power for ${nameOf(def, { kind: 'piece', id: pieceId })} under Powers.` }
}

export function addTrait(def: GameDefinition, pieceId: string): CmdResult | null {
  const i = def.components.findIndex(c => c.id === pieceId)
  if (i < 0) return null
  const set = def.components[i]
  const name = uniqueId('points', Object.keys(set.props ?? {}))
  return {
    def: { ...def, components: def.components.map((c, j) => (j === i ? { ...set, props: { ...(set.props ?? {}), [name]: 0 } } : c)) },
    select: { kind: 'piece', id: pieceId }, focus: `components[${i}].props`, message: `Gave ${nameOf(def, { kind: 'piece', id: pieceId })} a trait called ${name}.`,
  }
}

/** The kinds of declared value a menu offers to add (format reference 21.1). */
export const DECLARED_KINDS: { id: 'choice' | 'toggle' | 'number' | 'text' | 'player' | 'piece'; label: string; word: string }[] = [
  { id: 'choice', label: 'One of some choices', word: 'choice' },
  { id: 'toggle', label: 'Yes or no', word: 'flag' },
  { id: 'number', label: 'A number with limits', word: 'level' },
  { id: 'text', label: 'Text', word: 'note' },
  { id: 'player', label: 'A player', word: 'owner' },
  { id: 'piece', label: 'A piece', word: 'target' },
]

function newDecl(kind: (typeof DECLARED_KINDS)[number]['id']): Omit<ValueDef, 'id'> {
  switch (kind) {
    case 'choice': return { type: 'choice', values: ['first', 'second'], initial: 'first' }
    case 'toggle': return { type: 'toggle', initial: false }
    case 'number': return { type: 'number', min: 0, max: 10, initial: 0 }
    case 'text': return { type: 'text', initial: '' }
    case 'player': return { type: 'player', initial: null }
    default: return { type: 'piece', initial: null }
  }
}

/** A game value (`scope: 'shared'`) or a player value (`'player'`) of the chosen kind: the same declaration every value has, kept in the game's own list. */
export function addGameValue(def: GameDefinition, scope: 'shared' | 'player', kind: (typeof DECLARED_KINDS)[number]['id']): CmdResult {
  const word = DECLARED_KINDS.find(k => k.id === kind)?.word ?? 'value'
  const id = uniqueId(word, ids(def.vars))
  const v: VarDef = { id, label: cap(id), scope, show: true, ...newDecl(kind) }
  return { def: { ...def, vars: [...def.vars, v] }, select: { kind: 'value', id }, focus: `vars[${def.vars.length}].label`, message: `Added value ${id}.` }
}

/** Give a piece type, a place or a board (its spaces, or with `on: 'link'` its links) a changeable value that says what it may be. */
export function addDeclaredValue(def: GameDefinition, thing: Thing, kind: (typeof DECLARED_KINDS)[number]['id'], on?: 'link'): CmdResult | null {
  const word = DECLARED_KINDS.find(k => k.id === kind)?.word ?? 'value'
  if (thing.kind === 'game' && on === undefined) return addGameValue(def, thing.id === 'player' ? 'player' : 'shared', kind)
  if (thing.kind !== 'piece' && thing.kind !== 'place' && thing.kind !== 'board') return null
  const target: ValueOwner = { kind: thing.kind, id: thing.id }
  if (on === 'link' && target.kind !== 'board') return null
  const holder = (target.kind === 'piece' ? def.components : target.kind === 'place' ? def.zones : def.boards ?? []).find(x => x.id === target.id)
  if (!holder) return null
  // One name means one value on a thing: a value of a board's spaces and a value of its links never share one.
  const vars = valuesOf(def, target)
  const name = uniqueId(word, valueIds(vars))
  const entry: ValueDef = { id: name, ...(on ? { on } : {}), ...newDecl(kind) }
  const sec = target.kind === 'piece' ? 'components' : target.kind === 'place' ? 'zones' : 'boards'
  const i = (def[sec] as { id: string }[] | undefined ?? []).findIndex(x => x.id === target.id)
  const what = on === 'link' ? 'a changeable value on each link' : 'a changeable value'
  return { def: withValues(def, target, [...vars, entry]), select: target, focus: `${sec}[${i}].vars`, message: `Gave ${nameOf(def, target)} ${what} called ${name}. Say what it can be.` }
}

// ── Places, values, stages ───────────────────────────────────────────────────

export function takeFromHere(def: GameDefinition, placeId: string, stageId?: string): CmdResult | null {
  const hand = withZone(def, 'hand')
  if (hand.zone.id === placeId) return null
  const actionId = uniqueId(`takeFrom${cap(placeId)}`, ids(hand.def.actions))
  const action: ActionDef = { id: actionId, label: `Take from ${placeId}`, params: [{ name: 'piece', label: ucfirst(generalNoun(def)), from: placeId }], require: [], effect: `move(piece, me.${hand.zone.id});` }
  const put = putActionInStage(hand.def, action, stageId)
  return { def: put.def, select: { kind: 'action', id: actionId }, focus: `actions[${hand.def.actions.length}].label`, message: `Added action: players can take from ${nameOf(def, { kind: 'place', id: placeId })} into ${nameOf(def, { kind: 'place', id: hand.zone.id })}.` }
}

export function putInHere(def: GameDefinition, placeId: string, stageId?: string): CmdResult | null {
  const hand = withZone(def, 'hand')
  if (hand.zone.id === placeId) return null
  const actionId = uniqueId(`putIn${cap(placeId)}`, ids(hand.def.actions))
  const action: ActionDef = { id: actionId, label: `Put in ${placeId}`, params: [{ name: 'piece', label: ucfirst(generalNoun(def)), from: `me.${hand.zone.id}` }], require: [], effect: `move(piece, ${placeId});` }
  const put = putActionInStage(hand.def, action, stageId)
  return { def: put.def, select: { kind: 'action', id: actionId }, focus: `actions[${hand.def.actions.length}].label`, message: `Added action: players can put pieces in ${nameOf(def, { kind: 'place', id: placeId })}.` }
}

export function shuffleAtStart(def: GameDefinition, placeId: string): CmdResult {
  const call = `shuffle(${placeId});`
  const setup: Script = typeof def.setup === 'string' || def.setup === undefined
    ? `${(def.setup ?? '').trim()}${def.setup?.trim() ? '\n' : ''}${call}`
    : [...def.setup, { op: 'do', fn: 'shuffle', args: [{ op: 'ref', name: placeId }] }]
  return { def: { ...def, setup }, select: { kind: 'place', id: placeId }, message: `${nameOf(def, { kind: 'place', id: placeId })} is now shuffled when the game starts.` }
}

export function setPlace<K extends keyof ZoneDef>(def: GameDefinition, placeId: string, patch: Pick<ZoneDef, K>, message: string): CmdResult | null {
  const i = def.zones.findIndex(z => z.id === placeId)
  if (i < 0) return null
  return { def: { ...def, zones: def.zones.map((z, j) => (j === i ? { ...z, ...patch } : z)) }, select: { kind: 'place', id: placeId }, message }
}

/** Whose a board is and who sees its pieces: the same two settings as a zone. The defaults (shared, all) are left unwritten. */
export function setBoardWho(def: GameDefinition, boardId: string, scope: ZoneScope, visibility: ZoneVisibility, counts: ValueVisibility = boardCounts(def, boardId)): CmdResult | null {
  const boards = def.boards ?? []
  const i = boards.findIndex(b => b.id === boardId)
  if (i < 0) return null
  const next = withBoardWho(boards[i], scope, visibility, scope === 'shared' && counts === 'owner' ? 'public' : counts)
  return { def: { ...def, boards: boards.map((b, j) => (j === i ? next : b)) }, select: { kind: 'board', id: boardId }, message: '' }
}

const boardCounts = (def: GameDefinition, boardId: string): ValueVisibility => (def.boards ?? []).find(b => b.id === boardId)?.counts ?? 'public'

export function setValue(def: GameDefinition, valueId: string, patch: Partial<VarDef>, message: string, drop: (keyof VarDef)[] = []): CmdResult | null {
  const i = def.vars.findIndex(v => v.id === valueId)
  if (i < 0) return null
  const next: VarDef = { ...def.vars[i], ...patch }
  for (const k of drop) delete next[k]
  return { def: { ...def, vars: def.vars.map((v, j) => (j === i ? next : v)) }, select: { kind: 'value', id: valueId }, focus: `vars[${i}]`, message }
}

export function setStage(def: GameDefinition, stageId: string, patch: Partial<PhaseDef>, message: string, focusField?: string, drop: (keyof PhaseDef)[] = []): CmdResult | null {
  const i = def.phases.findIndex(p => p.id === stageId)
  if (i < 0) return null
  const next: PhaseDef = { ...def.phases[i], ...patch }
  for (const k of drop) delete next[k]
  return { def: { ...def, phases: def.phases.map((p, j) => (j === i ? next : p)) }, select: { kind: 'stage', id: stageId }, focus: focusField ? `phases[${i}].${focusField}` : undefined, message }
}

/** A rule on a stage for this event (the same rule as any other, with the stage's own events); `patch` is anything else the stage needs first. */
export function addPhaseRule(def: GameDefinition, stageId: string, on: PhaseEvent, message: string, patch: Partial<PhaseDef> = {}): CmdResult | null {
  const i = def.phases.findIndex(p => p.id === stageId)
  if (i < 0) return null
  const ph = { ...def.phases[i], ...patch }
  const next: PhaseDef = { ...ph, rules: [...(ph.rules ?? []), { on, do: '' }] }
  return { def: { ...def, phases: def.phases.map((p, j) => (j === i ? next : p)) }, select: { kind: 'stage', id: stageId }, focus: `phases[${i}].rules[${(ph.rules ?? []).length}].do`, message }
}

export function goToNextStageWhen(def: GameDefinition, stageId: string): CmdResult | null {
  const i = def.phases.findIndex(p => p.id === stageId)
  const next = def.phases[i + 1] ?? def.phases[0]
  if (i < 0 || !next || next.id === stageId) return null
  return addRule(def, { on: 'always', if: '', do: `goto("${next.id}");` }, `leave${cap(stageId)}`, `Added a rule: go to ${next.label || next.id} when something is true. Say when.`, 'if')
}

export function addAskToAction(def: GameDefinition, actionId: string, kind: 'pick' | 'pickMany' | 'number' | 'text'): CmdResult | null {
  const i = def.actions.findIndex(a => a.id === actionId)
  if (i < 0) return null
  const a = def.actions[i]
  const params = a.params ?? []
  const name = uniqueId(kind === 'number' ? 'amount' : kind === 'text' ? 'word' : 'choice', params.map(p => p.name))
  const p: NonNullable<ActionDef['params']>[number] & { kind?: string; min?: string; max?: string } =
    kind === 'number' ? { name, label: 'Amount', kind, min: '1', max: '10', from: '' }
    : kind === 'text' ? { name, label: 'Word', kind, from: '' }
    : { name, label: '', kind, from: '' }
  const next: ActionDef = { ...a, params: [...params, p] }
  return { def: { ...def, actions: def.actions.map((x, j) => (j === i ? next : x)) }, select: { kind: 'action', id: actionId }, focus: `actions[${i}].params[${params.length}]`, message: `${nameOf(def, { kind: 'action', id: actionId })} now asks the player to choose something.` }
}

/** A thing a slot needs that does not exist yet, made without leaving the rule ("New place…"). */
export interface MakeSpec {
  kind: 'place' | 'value' | 'pick' | 'calc'
  /** `pick`: the move the pick is added to. */
  actionId?: string
  /** `value`: the rule has no `me`, so the player's value is read through `current`. */
  noMe?: boolean
  /** `pick`: a number the player gives, not a thing they choose. */
  number?: boolean
  /** What the name box starts with. */
  start: string
  /** `pick`: where the choices come from, when it is known. */
  from?: string
}

/**
 * Makes the thing with the same command as the Outline's Add, names it, and returns the command and the node that puts it in the slot.
 * The command does not select the new thing, so the designer stays in the rule.
 */
export function makeHere(def: GameDefinition, spec: MakeSpec, name: string): { cmd: Cmd; node: Expr } | null {
  const nm = name.trim() || spec.start
  if (spec.kind === 'place') {
    const r = addPlace(def, 'pile'); const id = r.select?.id ?? ''
    const next = { ...r.def, zones: r.def.zones.map(z => (z.id === id ? { ...z, label: uniqueLabel(nm, def.zones.map(x => x.label)) } : z)) }
    return { cmd: () => ({ def: next, message: `Added place ${nm}.` }), node: ref(id) }
  }
  if (spec.kind === 'value') {
    const r = addValue(def, 'player'); const id = r.select?.id ?? ''
    const next = { ...r.def, vars: r.def.vars.map(v => (v.id === id ? { ...v, label: uniqueLabel(nm, def.vars.map(x => x.label)) } : v)) }
    return { cmd: () => ({ def: next, message: `Added value ${nm}.` }), node: get(ref(spec.noMe ? 'current' : 'me'), id) }
  }
  if (spec.kind === 'calc') {
    const id = uniqueId(slug(nm), ids(def.functions))
    const next = { ...def, functions: [...(def.functions ?? []), { id, params: ['x'], body: 0 as Expr }] }
    return { cmd: () => ({ def: next, message: `Added calculation ${id}.` }), node: call(id, 0) }
  }
  const ai = def.actions.findIndex(a => a.id === spec.actionId)
  if (ai < 0) return null
  const a = def.actions[ai]
  const params = a.params ?? []
  const pid = uniqueId(spec.number ? 'amount' : 'choice', params.map(p => p.name))
  const p: NonNullable<ActionDef['params']>[number] & { kind?: string; min?: string; max?: string } = spec.number ? { name: pid, label: nm, kind: 'number', min: '1', max: '10', from: '' } : { name: pid, label: nm, from: spec.from ?? '' }
  const next = { ...def, actions: def.actions.map((x, j) => (j === ai ? { ...a, params: [...params, p] } : x)) }
  return { cmd: () => ({ def: next, message: `${a.label || a.id} now asks the player for ${nm}.` }), node: ref(pid) }
}

/** What a greyed Move… preset is missing, made on the spot: a hand, a pile, or a pick (a piece from your hand, else from the first place) for this move. */
export function makeNeeded(def: GameDefinition, kind: 'hand' | 'pile' | 'pick' | 'value', actionId?: string): CmdResult | null {
  if (kind === 'hand' || kind === 'pile') { const r = addPlace(def, kind); return { def: r.def, message: r.message } }
  if (kind === 'value') { const r = addValue(def, 'player'); return { def: r.def, message: r.message } }
  const ai = def.actions.findIndex(a => a.id === actionId)
  if (ai < 0) return null
  const home = def.zones.find(z => z.scope === 'player') ? `me.${def.zones.find(z => z.scope === 'player')?.id}` : def.zones[0]?.id ?? ''
  const noun = ucfirst(generalNoun(def))
  const made = makeHere(def, { kind: 'pick', actionId, start: noun, from: home }, noun)
  const r = made?.cmd(def)
  return r ? { def: r.def, message: r.message } : null
}

export function addRequire(def: GameDefinition, actionId: string): CmdResult | null {
  const i = def.actions.findIndex(a => a.id === actionId)
  if (i < 0) return null
  const a = def.actions[i]
  const req = a.require ?? []
  return {
    def: { ...def, actions: def.actions.map((x, j) => (j === i ? { ...a, require: [...req, { when: '', message: 'You cannot do that now.' }] } : x)) },
    select: { kind: 'action', id: actionId }, focus: `actions[${i}].require[${req.length}].when`, message: `Added a condition to ${nameOf(def, { kind: 'action', id: actionId })}. Say when it is allowed.`,
  }
}

// ── Organising: duplicate, move, delete, rename ──────────────────────────────

export function duplicateThing(def: GameDefinition, t: Thing): CmdResult | null {
  const sec = sectionOf(t.kind)
  const i = indexOfThing(def, t)
  if (!sec || i < 0) return null
  const list = (def[sec.root] as unknown as { id: string }[]).slice()
  const copy = JSON.parse(JSON.stringify(list[i])) as { id: string; label?: string }
  copy.id = uniqueId(`${copy.id}Copy`, list.map(x => x.id))
  if (copy.label) copy.label = `${copy.label} copy`
  list.splice(i + 1, 0, copy)
  return { def: { ...def, [sec.root]: list }, select: { kind: t.kind, id: copy.id }, focus: `${sec.root}[${i + 1}].id`, message: `Duplicated ${nameOf(def, t)}.` }
}

/** Move an item of the same kind to another position of its list. */
export function moveThing(def: GameDefinition, t: Thing, to: number): CmdResult | null {
  const sec = sectionOf(t.kind)
  const i = indexOfThing(def, t)
  if (!sec || i < 0) return null
  const list = (def[sec.root] as unknown as { id: string }[]).slice()
  const dest = Math.max(0, Math.min(to, list.length - 1))
  if (dest === i) return null
  const [it] = list.splice(i, 1)
  list.splice(dest, 0, it)
  return { def: { ...def, [sec.root]: list }, select: t, message: `${nameOf(def, t)} moved to position ${dest + 1} of ${list.length}.` }
}

export function deleteThing(def: GameDefinition, t: Thing): CmdResult | null {
  const sec = sectionOf(t.kind)
  const i = indexOfThing(def, t)
  if (!sec || i < 0) return null
  const list = (def[sec.root] as unknown as { id: string }[]).filter((_, j) => j !== i)
  let next: GameDefinition = { ...def, [sec.root]: list }
  if (t.kind === 'board') next = dropWidgetsOf(next, 'board', t.id)
  else if (t.kind === 'place') next = dropWidgetsOf(next, 'zone', t.id)
  else if (t.kind === 'value') next = dropWidgetsOf(next, 'value', t.id)
  if (t.kind === 'action') next = { ...next, phases: next.phases.map(p => (p.actions?.includes(t.id) ? { ...p, actions: p.actions.filter(a => a !== t.id) } : p)) }
  const after = list[Math.min(i, list.length - 1)]
  return { def: next, select: after ? { kind: t.kind, id: after.id } : GAME, message: `Deleted ${nameOf(def, t)}.` }
}

/** Reorder an item of a list by a path-style position, used by drag reorder in lists that are not Thing lists. */
export function pathOfFocus(def: GameDefinition, focus: string | undefined): Thing | null {
  return focus ? thingForPath(def, focus) : null
}
export type { BoardDef }

// ── Add-ons (section 16.3): parts of the base game kept, replaced or taken out ─────────────────────────────────────

type BaseRow = { id: string; label?: string }
const rowsIn = (d: GameDefinition, root: string): BaseRow[] => (((d as unknown as Record<string, unknown>)[root] as BaseRow[] | undefined) ?? [])

/** Copy a base part into the add-on under the same id, so the add-on's version replaces it whole. */
export function replaceBasePart(def: GameDefinition, base: GameDefinition, root: string, id: string, noun: string): CmdResult | null {
  const original = rowsIn(base, root).find(r => r.id === id)
  if (!original || rowsIn(def, root).some(r => r.id === id)) return null
  const copy = JSON.parse(JSON.stringify(original)) as BaseRow
  const kind = SECTIONS.find(s => s.root === root)?.kind
  return { def: { ...def, [root]: [...rowsIn(def, root), copy] }, select: kind ? { kind, id } : undefined, message: `Copied ${noun} ${id} into this add-on. Change it here; the base game is not touched.` }
}

/** Take a base part out of the game when this add-on is used. */
export function removeBasePart(def: GameDefinition, root: string, id: string, noun: string): CmdResult {
  return { def: { ...def, remove: [...(def.remove ?? []), `${root}/${id}`] }, message: `${noun} ${id} is taken out when this add-on is used.` }
}

export function bringBackBasePart(def: GameDefinition, root: string, id: string, noun: string): CmdResult {
  const next = (def.remove ?? []).filter(x => x !== `${root}/${id}`)
  const n = { ...def }
  if (next.length === 0) delete n.remove; else n.remove = next
  return { def: n, message: `${noun} ${id} is kept again.` }
}

/** Drop this add-on's copy so the base game's version is used again. */
export function useBasePart(def: GameDefinition, root: string, id: string, noun: string): CmdResult {
  return { def: { ...def, [root]: rowsIn(def, root).filter(r => r.id !== id) }, message: `The add-on uses the base game\u2019s ${noun} ${id} again.` }
}
