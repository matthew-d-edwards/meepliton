// Recipes: whole working patterns added in one undoable step. Each asks at most three plain questions and only ever adds
// (it never overwrites what the designer already made). Every result is checked against the real validator when it is applied.
import type { ActionDef, BoardDef, ComponentSet, GameDefinition, PhaseDef, RuleDef, Script, Stmt, VarDef, ZoneDef } from '../../../engine/types'
import { uniqueId } from '../fields'
import * as C from './commands'
import { assign, call, cmd, ref } from './sentence/ast'
import { knownProps } from './sentence/env'

export type Answer = string | number | boolean | string[]
export type Answers = Record<string, Answer>

export type Question =
  | { id: string; label: string; kind: 'choice'; options: { value: string; label: string }[]; default: string; hint?: string }
  | { id: string; label: string; kind: 'number'; min: number; max: number; default: number; hint?: string }
  | { id: string; label: string; kind: 'multi'; options: { value: string; label: string }[]; default: string[]; hint?: string }
  | { id: string; label: string; kind: 'yesno'; default: boolean; hint?: string }

export interface Recipe {
  id: string
  title: string
  summary: string
  questions: (def: GameDefinition) => Question[]
  apply: (def: GameDefinition, a: Answers) => C.CmdResult | { error: string }
}

const NEW = '__new__'
const NONE = '__none__'
const ids = (l: { id: string }[] | undefined): string[] => (l ?? []).map(x => x.id)
const str = (a: Answers, k: string): string => String(a[k] ?? '')
const num = (a: Answers, k: string, d: number): number => { const v = Number(a[k]); return Number.isFinite(v) ? Math.trunc(v) : d }
const list = (a: Answers, k: string): string[] => (Array.isArray(a[k]) ? (a[k] as string[]) : [])
const yes = (a: Answers, k: string): boolean => a[k] === true

const sharedPlaces = (d: GameDefinition): ZoneDef[] => d.zones.filter(z => z.scope === 'shared')
const playerPlaces = (d: GameDefinition): ZoneDef[] => d.zones.filter(z => z.scope === 'player')
const placeOpt = (z: ZoneDef): { value: string; label: string } => ({ value: z.id, label: z.label || z.id })
const varOpts = (d: GameDefinition): { value: string; label: string }[] => d.vars.filter(v => v.scope === 'player' && v.compute === undefined).map(v => ({ value: v.id, label: v.label || v.id }))

// ── Editing helpers (always return a new definition) ─────────────────────────

function appendScript(existing: Script | undefined, text: string, ast: Stmt[]): Script {
  if (Array.isArray(existing)) return [...existing, ...ast]
  const t = (existing ?? '').trim()
  if (t.includes(text)) return existing ?? text
  return t ? `${t}\n${text}` : text
}

const shuffleS = (z: string): { text: string; ast: Stmt[] } => ({ text: `shuffle(${z});`, ast: [cmd('shuffle', ref(z))] })
const dealS = (draw: string, hand: string, n: number): { text: string; ast: Stmt[] } => ({
  text: `foreach (var p in players) {\n  moveTop(${draw}, p.${hand}, ${n});\n}`,
  ast: [{ op: 'foreach', var: 'p', in: ref('players'), do: [cmd('moveTop', ref(draw), { op: 'get', target: ref('p'), prop: hand }, n)] }],
})
const starterS = (from: string, to: string): { text: string; ast: Stmt[] } => ({ text: `moveTop(${from}, ${to}, 1);`, ast: [cmd('moveTop', ref(from), ref(to), 1)] })
const passS = { text: 'current = next(me);', ast: [assign(ref('current'), call('next', ref('me')))] as Stmt[] }

function addSetup(def: GameDefinition, s: { text: string; ast: Stmt[] }): GameDefinition {
  return { ...def, setup: appendScript(def.setup, s.text, s.ast) }
}

function ensureStage(def: GameDefinition): { def: GameDefinition; stage: PhaseDef } {
  const found = def.phases[0]
  if (found) return { def, stage: found }
  const stage: PhaseDef = { id: 'play', label: 'Play', active: 'current', actions: [] }
  return { def: { ...def, phases: [stage] }, stage }
}

function putAction(def: GameDefinition, action: ActionDef): GameDefinition {
  const s = ensureStage(def)
  return { ...s.def, actions: [...s.def.actions, action], phases: s.def.phases.map(p => (p.id === s.stage.id ? { ...p, actions: [...(p.actions ?? []), action.id] } : p)) }
}

function addRuleTo(def: GameDefinition, rule: Omit<RuleDef, 'id'>, base: string): { def: GameDefinition; id: string } {
  const id = uniqueId(base, ids(def.rules))
  return { def: { ...def, rules: [...(def.rules ?? []), { id, ...rule }] }, id }
}

/** A deck, a hand and a place to put cards, created when the designer says "a new one". */
function pieceFor(def: GameDefinition, choice: string): { def: GameDefinition; set: ComponentSet } | { error: string } {
  let d = def
  if (choice === NEW || !choice) {
    d = C.addPiece(d, 'cards').def
    return { def: d, set: d.components[d.components.length - 1] }
  }
  const set = d.components.find(c => c.id === choice)
  return set ? { def: d, set } : { error: 'Choose which pieces to use.' }
}

function handFor(def: GameDefinition, choice: string): { def: GameDefinition; id: string } {
  if (choice && choice !== NEW && def.zones.some(z => z.id === choice)) return { def, id: choice }
  const r = C.addPlace(def, 'hand')
  return { def: r.def, id: r.select?.id ?? 'hand' }
}

function pileFor(def: GameDefinition, choice: string, base: string, label: string, visibility: ZoneDef['visibility']): { def: GameDefinition; id: string } {
  if (choice && choice !== NEW && def.zones.some(z => z.id === choice)) return { def, id: choice }
  const id = uniqueId(base, ids(def.zones))
  const zone: ZoneDef = { id, label, scope: 'shared', visibility, layout: 'pile' }
  return { def: { ...def, zones: [...def.zones, zone] }, id }
}

function valueFor(def: GameDefinition, choice: string, base: string, label: string, extra: Partial<VarDef> = {}): { def: GameDefinition; id: string } {
  if (choice && choice !== NEW && def.vars.some(v => v.id === choice)) return { def, id: choice }
  const id = uniqueId(base, ids(def.vars))
  return { def: { ...def, vars: [...def.vars, { id, label, scope: 'player', initial: 0, show: true, ...extra }] }, id }
}

/** The "play a card" action for a hand, when it has a condition on which cards may be played. */
function playRuleFor(d: GameDefinition, hand: string): { param: string; when: string } | null {
  for (const x of d.actions) {
    const p = x.params?.[0]
    const w = x.require?.[0]?.when
    if (p && x.params?.length === 1 && p.from === `me.${hand}` && typeof w === 'string' && w.includes(p.name)) return { param: p.name, when: w }
  }
  return null
}

const done = (def: GameDefinition, message: string, select?: C.CmdResult['select']): C.CmdResult => ({ def, message, select })

// ── The recipes ──────────────────────────────────────────────────────────────

const stockOf = (d: GameDefinition): string | undefined => d.components.find(c => !c.perPlayer && d.zones.some(z => z.id === c.zone && z.scope === 'shared'))?.zone

export const RECIPES: Recipe[] = [
  {
    id: 'deal', title: 'Deal cards to each player at the start', summary: 'Shuffles the pieces and gives every player the same number.',
    questions: d => [
      { id: 'piece', label: 'Which pieces are dealt?', kind: 'choice', options: [...d.components.filter(c => !c.perPlayer).map(c => ({ value: c.id, label: c.id })), { value: NEW, label: 'A new deck of 52 playing cards' }], default: d.components.find(c => !c.perPlayer)?.id ?? NEW },
      { id: 'count', label: 'How many does each player get?', kind: 'number', min: 1, max: 30, default: 5 },
      { id: 'hand', label: 'Where do they go?', kind: 'choice', options: [...playerPlaces(d).map(placeOpt), { value: NEW, label: 'A new hand for each player' }], default: playerPlaces(d)[0]?.id ?? NEW },
    ],
    apply(def, a) {
      const p = pieceFor(def, str(a, 'piece'))
      if ('error' in p) return p
      const draw = p.def.zones.find(z => z.id === p.set.zone)
      if (!draw || draw.scope !== 'shared') return { error: 'These pieces do not start in a shared place, so there is nothing to deal from. Choose other pieces.' }
      const h = handFor(p.def, str(a, 'hand'))
      const n = Math.max(1, num(a, 'count', 5))
      let d = addSetup(h.def, shuffleS(draw.id))
      d = addSetup(d, dealS(draw.id, h.id, n))
      return done(d, `Added: shuffle ${draw.label || draw.id}, then deal ${n} to each player's ${d.zones.find(z => z.id === h.id)?.label ?? h.id}.`, { kind: 'place', id: h.id })
    },
  },
  {
    id: 'turns', title: 'Take turns clockwise', summary: 'After a player acts, the next player goes.',
    questions: d => [
      { id: 'actions', label: 'Which actions end a turn?', kind: 'multi', options: d.actions.map(x => ({ value: x.id, label: x.label || x.id })), default: d.actions.map(x => x.id), hint: d.actions.length === 0 ? 'There are no actions yet. A Pass button will be added.' : undefined },
      { id: 'pass', label: 'Add a Pass button?', kind: 'yesno', default: d.actions.length === 0 },
    ],
    apply(def, a) {
      let d = ensureStage(def).def
      const chosen = new Set(list(a, 'actions'))
      d = { ...d, actions: d.actions.map(x => (chosen.has(x.id) && !(typeof x.effect === 'string' ? /next\(/.test(x.effect) : JSON.stringify(x.effect).includes('"next"')) ? { ...x, effect: appendScript(x.effect, passS.text, passS.ast) } : x)) }
      if (yes(a, 'pass')) d = putAction(d, { id: uniqueId('pass', ids(d.actions)), label: 'Pass', params: [], require: [], effect: passS.text })
      if (d === def) return { error: 'Choose at least one action, or add a Pass button.' }
      d = { ...d, phases: d.phases.map((p, i) => (i === 0 && p.active === undefined ? { ...p, active: 'current' } : p)) }
      return done(d, 'Players now take turns. After each chosen action the next player goes.')
    },
  },
  {
    id: 'draw', title: 'Draw a card', summary: 'An action that moves the top piece of a place into a hand. When the pile runs out it can shuffle the discards back in.',
    questions: d => [
      { id: 'from', label: 'Draw from which place?', kind: 'choice', options: [...sharedPlaces(d).map(placeOpt), { value: NEW, label: 'A new draw pile' }], default: stockOf(d) ?? NEW },
      { id: 'hand', label: 'Into which hand?', kind: 'choice', options: [...playerPlaces(d).map(placeOpt), { value: NEW, label: 'A new hand for each player' }], default: playerPlaces(d)[0]?.id ?? NEW },
      { id: 'ends', label: 'Does drawing end the turn?', kind: 'yesno', default: true },
      ...(playerPlaces(d).some(z => playRuleFor(d, z.id)) ? [{ id: 'onlyStuck', label: 'Only allow drawing when no card in hand can be played?', kind: 'yesno' as const, default: true, hint: 'The usual rule. It also keeps games from dragging on.' }] : []),
      {
        id: 'refill', label: 'When the draw pile is empty', kind: 'choice',
        options: [...sharedPlaces(d).filter(z => z.id !== stockOf(d)).map(z => ({ value: z.id, label: `Shuffle ${z.label || z.id} back in (keep its top piece)` })), { value: NONE, label: 'Do nothing (if there is nothing to draw, the turn passes)' }],
        default: sharedPlaces(d).find(z => z.id !== stockOf(d))?.id ?? NONE,
        hint: 'So the game cannot get stuck when the pile runs out.',
      },
    ],
    apply(def, a) {
      const from = pileFor(def, str(a, 'from'), 'deck', 'Draw pile', 'hidden')
      const h = handFor(from.def, str(a, 'hand'))
      const fz = h.def.zones.find(z => z.id === from.id)
      const refillId = str(a, 'refill')
      const refill = refillId && refillId !== NONE && refillId !== from.id && h.def.zones.some(z => z.id === refillId && z.scope === 'shared') ? refillId : null
      const ends = yes(a, 'ends')
      const playRule = yes(a, 'onlyStuck') ? playRuleFor(h.def, h.id) : null
      const lines: string[] = []
      if (refill) lines.push(`if (isEmpty(${from.id}) and count(${refill}) > 1) {\n  var keep = top(${refill});\n  moveAll(${refill}, ${from.id});\n  move(keep, ${refill});\n  shuffle(${from.id});\n}`)
      if (ends) {
        lines.push(`if (isEmpty(${from.id})) {\n  log(me.name + " has nothing to draw.");\n} else {\n  moveTop(${from.id}, me.${h.id}, 1);\n}`)
        lines.push(passS.text)
      } else lines.push(`moveTop(${from.id}, me.${h.id}, 1);`)
      const id = uniqueId('draw', ids(h.def.actions))
      const need = refill ? `not isEmpty(${from.id}) or count(${refill}) > 1` : `not isEmpty(${from.id})`
      const action: ActionDef = {
        id, label: 'Draw a card', params: [],
        // When drawing ends the turn the action is always allowed: with nothing to draw it simply passes, so nobody is left without a move.
        require: [
          ...(ends ? [] : [{ when: need, message: `${fz?.label || from.id} is empty.` }]),
          ...(playRule ? [{ when: `not any(me.${h.id}, c => ${playRule.when.replace(new RegExp(`\\b${playRule.param}\\b`, 'g'), 'c')})`, message: 'You have a card you can play.' }] : []),
        ],
        effect: lines.join('\n'),
      }
      return done(putAction(h.def, action), `Added an action: draw a card from ${fz?.label || from.id}${refill ? `; when it is empty the ${h.def.zones.find(z => z.id === refill)?.label || refill} is shuffled back in` : ''}${ends ? '. If there is still nothing to draw, the turn passes.' : '.'}`, { kind: 'action', id })
    },
  },
  {
    id: 'play', title: 'Play a card onto a pile', summary: 'An action that puts a card from a hand onto a pile, optionally only if it matches the top card.',
    questions: d => {
      const props = [...knownProps(d).keys()].filter(k => k !== 'kind')
      return [
        { id: 'hand', label: 'Play from which hand?', kind: 'choice', options: [...playerPlaces(d).map(placeOpt), { value: NEW, label: 'A new hand for each player' }], default: playerPlaces(d)[0]?.id ?? NEW },
        { id: 'pile', label: 'Onto which pile?', kind: 'choice', options: [...sharedPlaces(d).map(placeOpt), { value: NEW, label: 'A new discard pile' }], default: sharedPlaces(d).find(z => z.id !== stockOf(d))?.id ?? NEW },
        ...(props.length > 0 ? [{ id: 'match', label: 'The card must match the top card\u2019s', kind: 'multi' as const, options: props.map(k => ({ value: k, label: k })), default: props.slice(0, 2), hint: 'Choose more than one and any one of them is enough. Choose none to allow any card.' }] : []),
      ]
    },
    apply(def, a) {
      const h = handFor(def, str(a, 'hand'))
      const pile = pileFor(h.def, str(a, 'pile'), 'discard', 'Discard pile', 'top')
      let d = pile.def
      const pz = d.zones.find(z => z.id === pile.id)
      const props = list(a, 'match')
      const matches = props.map(k => `card.${k} == top(${pile.id}).${k}`)
      const id = uniqueId('playCard', ids(d.actions))
      const action: ActionDef = {
        id, label: 'Play a card', params: [{ name: 'card', label: 'Card', from: `me.${h.id}` }],
        require: matches.length > 0 ? [{ when: `isEmpty(${pile.id}) or ${matches.join(' or ')}`, message: `It must match the top card\u2019s ${props.join(' or ')}.` }] : [],
        effect: `move(card, ${pile.id});\n${passS.text}`,
      }
      d = putAction(d, action)
      const stock = stockOf(d)
      if (stock && stock !== pile.id && (d.zones.find(z => z.id === pile.id)?.visibility === 'top')) d = addSetup(d, starterS(stock, pile.id))
      return done(d, `Added an action: play a card from ${d.zones.find(z => z.id === h.id)?.label ?? h.id} onto ${pz?.label || pile.id}.`, { kind: 'action', id })
    },
  },
  {
    id: 'score', title: 'Score points and the highest wins', summary: 'Players have a score; the game ends when someone reaches the target, and the highest score wins.',
    questions: d => [
      { id: 'value', label: 'Which value counts the points?', kind: 'choice', options: [...varOpts(d), { value: NEW, label: 'A new value called Score' }], default: varOpts(d)[0]?.value ?? NEW },
      { id: 'target', label: 'The game ends when someone reaches', kind: 'number', min: 1, max: 1000, default: 10 },
    ],
    apply(def, a) {
      const v = valueFor(def, str(a, 'value'), 'score', 'Score')
      const n = Math.max(1, num(a, 'target', 10))
      let d: GameDefinition = { ...v.def, result: { ...(v.def.result ?? {}), score: `player.${v.id}` } }
      const r = addRuleTo(d, { on: 'always', if: `any(players, p => p.${v.id} >= ${n})`, do: `endGame([maxBy(players, p => p.${v.id})]);` }, `${v.id}Wins`)
      d = r.def
      return done(d, `Added: the game ends when a player reaches ${n} ${v.def.vars.find(x => x.id === v.id)?.label ?? v.id}. The highest wins; a tie goes to the first of them in seat order.`, { kind: 'rule', id: r.id })
    },
  },
  {
    id: 'empty', title: 'First to empty their hand wins', summary: 'The game ends as soon as a player has no pieces left in their hand.',
    questions: d => [{ id: 'hand', label: 'Which hand?', kind: 'choice', options: [...playerPlaces(d).map(placeOpt), { value: NEW, label: 'A new hand for each player' }], default: playerPlaces(d)[0]?.id ?? NEW }],
    apply(def, a) {
      const h = handFor(def, str(a, 'hand'))
      const r = addRuleTo(h.def, { on: 'always', if: `any(players, p => isEmpty(p.${h.id}))`, do: `endGame(filter(players, p => isEmpty(p.${h.id})));` }, 'emptyHandWins')
      return done(r.def, 'Added: the first player to empty their hand wins.', { kind: 'rule', id: r.id })
    },
  },
  {
    id: 'bid', title: 'Bid a number', summary: 'Each player chooses a number, which is kept as a value.',
    questions: d => [
      { id: 'max', label: 'The highest bid allowed', kind: 'number', min: 1, max: 1000, default: 10 },
      { id: 'value', label: 'Keep the bid in which value?', kind: 'choice', options: [...varOpts(d), { value: NEW, label: 'A new value called Bid' }], default: NEW },
    ],
    apply(def, a) {
      const v = valueFor(def, str(a, 'value'), 'bid', 'Bid')
      const max = Math.max(1, num(a, 'max', 10))
      const id = uniqueId('bid', ids(v.def.actions))
      const action = { id, label: 'Bid', params: [{ name: 'amount', label: 'Your bid', kind: 'number', min: '0', max: String(max) }], require: [], effect: `me.${v.id} = amount;\n${passS.text}` } as unknown as ActionDef
      return done(putAction(v.def, action), `Added an action: bid a number from 0 to ${max}, kept in ${v.id}.`, { kind: 'action', id })
    },
  },
  {
    id: 'race', title: 'Roll a die and move along a track', summary: 'Each player has a pawn; on your turn you roll and move forward. First to the end wins.',
    questions: () => [
      { id: 'sides', label: 'How many sides on the die?', kind: 'number', min: 2, max: 20, default: 6 },
      { id: 'length', label: 'How many spaces on the track?', kind: 'number', min: 5, max: 100, default: 20 },
    ],
    apply(def, a) {
      const sides = Math.max(2, num(a, 'sides', 6))
      const len = Math.max(5, num(a, 'length', 20))
      let d = def
      const tr = C.addPlace(d, 'track'); d = tr.def
      const board = d.boards?.find(b => b.id === tr.select?.id) as BoardDef
      d = { ...d, boards: (d.boards ?? []).map(b => (b.id === board.id ? { ...b, generate: { kind: 'track', count: len } } : b)) }
      const homeId = uniqueId('home', ids(d.zones))
      d = { ...d, zones: [...d.zones, { id: homeId, label: 'Pawn', scope: 'player', visibility: 'public', layout: 'row' }] }
      const pawnId = uniqueId('pawns', ids(d.components))
      d = { ...d, components: [...d.components, { id: pawnId, zone: homeId, perPlayer: true, count: 1, props: { kind: 'pawn' } }] }
      const vid = uniqueId('pawn', ids(d.vars))
      d = { ...d, vars: [...d.vars, { id: vid, label: 'Pawn', scope: 'player', initial: null, show: false }] }
      d = addSetup(d, {
        text: `foreach (var p in players) {\n  var pw = top(p.${homeId});\n  p.${vid} = pw;\n  move(pw, space(${board.id}, "0"));\n}`,
        ast: [{ op: 'foreach', var: 'p', in: ref('players'), do: [
          { op: 'var', name: 'pw', value: call('top', { op: 'get', target: ref('p'), prop: homeId }) },
          assign({ op: 'get', target: ref('p'), prop: vid }, ref('pw')),
          cmd('move', ref('pw'), call('space', ref(board.id), { op: 'lit', value: '0' })),
        ] }],
      })
      // The end of the track is worked out from the track itself, so changing its length later keeps the game working.
      const last = `(count(spaces(${board.id})) - 1)`
      const id = uniqueId('roll', ids(d.actions))
      d = putAction(d, { id, label: 'Roll the die', params: [], require: [], effect: `var steps = random(1, ${sides});\nvar at = spaceOf(me.${vid}).index;\nmove(me.${vid}, space(${board.id}, str(min(at + steps, ${last}))));\nlog(me.name + " rolls " + str(steps) + ".");\n${passS.text}` })
      const r = addRuleTo(d, { on: 'always', if: `any(players, p => spaceOf(p.${vid}).index == ${last})`, do: `endGame(filter(players, p => spaceOf(p.${vid}).index == ${last}));` }, 'reachTheEnd')
      return done(r.def, `Added a ${len}-space track, a pawn for each player, and an action to roll a ${sides}-sided die. The first to the last space wins.`, { kind: 'action', id })
    },
  },
]

export const recipeById = (id: string): Recipe | undefined => RECIPES.find(r => r.id === id)

// ── First run ────────────────────────────────────────────────────────────────

/** True for the untouched game the list page makes for "New game". */
export function isBlankTemplate(def: GameDefinition): boolean {
  return def.actions.length === 1 && def.actions[0].id === 'scorePoint' && def.components.length === 1 && def.components[0].id === 'tokens' && (def.meta.description ?? '').startsWith('A blank game') && !def.extends
}

function cleared(def: GameDefinition, description: string): GameDefinition {
  const view = { ...(def.view ?? {}) }
  delete view.status
  return { ...def, meta: { ...def.meta, description }, components: [], zones: [], vars: [], phases: [], actions: [], rules: [], setup: '', view, result: undefined, boards: [] }
}

function run(def: GameDefinition, recipe: string, a: Answers): GameDefinition | { error: string } {
  const r = recipeById(recipe)?.apply(def, a)
  if (!r) return { error: 'Unknown recipe.' }
  return 'error' in r ? r : r.def
}

export const STARTERS: { id: string; title: string; summary: string }[] = [
  { id: 'cards', title: 'Card game', summary: 'A deck, a hand each, a draw pile and a discard pile. Play a card that matches the top card, or draw. First to empty their hand wins.' },
  { id: 'board', title: 'Board game', summary: 'A track with a pawn for each player. Roll the die and race to the last space.' },
  { id: 'dice', title: 'Dice game', summary: 'Roll the die and add it to your score. First to 20 wins.' },
  { id: 'empty', title: 'Start empty', summary: 'An empty Table place, and a Play stage with a Pass button. Add pieces, places and rules from the Add tab.' },
]

export function applyStarter(def: GameDefinition, id: string): C.CmdResult | { error: string } {
  if (id === 'empty') {
    const base = cleared(def, '')
    const withTable = { ...base, zones: [{ id: 'table', label: 'Table', scope: 'shared' as const, visibility: 'public' as const, layout: 'row' as const }] }
    const d = putAction(withTable, { id: 'pass', label: 'Pass', params: [], require: [], effect: passS.text })
    return { def: d, message: 'Started with an empty game: a Table place for pieces, one stage and a Pass button. Add pieces and more places from the Add tab.', select: undefined }
  }
  if (id === 'cards') {
    let d: GameDefinition | { error: string } = cleared(def, 'Play a card that matches the top card, or draw. The first player to empty their hand wins.')
    d = run(d, 'deal', { piece: NEW, count: 5, hand: NEW }); if ('error' in d) return d
    const hand = playerPlaces(d)[0]?.id ?? NEW
    d = run(d, 'play', { hand, pile: NEW, match: ['suit', 'rank'] }); if ('error' in d) return d
    const before: GameDefinition = d
    d = run(d, 'draw', { from: stockOf(before) ?? NEW, hand, ends: true, onlyStuck: true, refill: sharedPlaces(before).find(z => z.id !== stockOf(before))?.id ?? NONE }); if ('error' in d) return d
    d = run(d, 'empty', { hand }); if ('error' in d) return d
    return { def: d, message: 'Started a card game: deal 5, play a matching card or draw, first to empty their hand wins.' }
  }
  if (id === 'board') {
    let d: GameDefinition | { error: string } = cleared(def, 'Roll the die and race along the track. The first to the last space wins.')
    d = run(d, 'race', { sides: 6, length: 20 }); if ('error' in d) return d
    return { def: d, message: 'Started a board game: a track, a pawn for each player and a die.' }
  }
  if (id === 'dice') {
    let d: GameDefinition | { error: string } = cleared(def, 'Roll the die and add it to your score. The first to 20 wins.')
    d = run(d, 'score', { value: NEW, target: 20 }); if ('error' in d) return d
    const v = d.vars[0].id
    const aid = uniqueId('roll', ids(d.actions))
    d = putAction(d, { id: aid, label: 'Roll the die', params: [], require: [], effect: `var roll = random(1, 6);\nme.${v} += roll;\nlog(me.name + " rolls " + str(roll) + ".");\n${passS.text}` })
    return { def: d, message: 'Started a dice game: roll the die, first to 20 wins.' }
  }
  return { error: 'Unknown starter.' }
}
export { NEW as NEW_CHOICE }
