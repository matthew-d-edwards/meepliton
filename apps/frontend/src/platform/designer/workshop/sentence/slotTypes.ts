// What kind of thing each slot of a sentence needs (a number, a piece, a place...), what kind of thing a node gives, and the short,
// typed menu a slot offers: only things of the right kind, the game's own words first.
// Pure functions over the rule AST and an Env; the menus and steppers that show them live in Slots.tsx and Formula.tsx.
import type { Expr, GameDefinition, Lambda, Stmt, VarDef } from '../../../../engine/types'
import { Arg, bin, call, get, isBin, isCall, isGet, isLambda, isLit, isNot, isRef, keyOf, lit, ref } from './ast'
import { eventPhrase } from '../rules/events'
import type { MakeSpec } from '../commands'
import { Choice, Env, amountPicks, boardChoices, choicesFor, noPlayerHere, declaredChoices, isPlayerBoard, describe, knownProps, valueNameOf, listPicks, playerRange, playerish, withNumber, withPiece, withPlayer } from './env'
import { spaced } from './words'
import { EnvParam, generalNoun, itemsOf, pickClass, walkItems } from './picks'
import { bareWords, directWho, whoOf, withWho } from './who'
import { PATTERNS, readPattern, writePattern } from './patterns'
import { dieSets } from './dice'
import { findTotal, numberProps } from '../total'

/**
 * `unknown` means the type cannot be told: the slot offers its short menu.
 * `any` means anything is welcome (the subject of a test).
 */
export type SlotType =
  | 'number' | 'bool' | 'text' | 'piece' | 'place' | 'space' | 'board' | 'player'
  | 'list' | 'list:player' | 'list:space' | 'list:piece' | 'amounts'
  | 'any' | 'unknown'

export const SLOT_TYPES: readonly SlotType[] = ['number', 'bool', 'text', 'piece', 'place', 'space', 'board', 'player', 'list', 'list:player', 'list:space', 'list:piece', 'amounts', 'any', 'unknown']


export type Elem = 'player' | 'place' | 'piece' | 'unknown'

export const isListType = (t: SlotType): boolean => t === 'list' || t.startsWith('list:')
export const elemOfType = (t: SlotType): Elem => (t === 'list:player' ? 'player' : t === 'list:space' ? 'place' : t === 'list:piece' ? 'piece' : 'unknown')
export const typeOfElem = (e: Elem): SlotType => (e === 'player' ? 'list:player' : e === 'place' ? 'list:space' : e === 'piece' ? 'list:piece' : 'list')

const isNodeExpr = (n: unknown): n is Exclude<Expr, string | number | boolean | null> => typeof n === 'object' && n !== null && 'op' in (n as object)

// ── Picks: what a name the player chose is ───────────────────────────────────

/** The type of a pick named in a rule. */
export function pickType(p: EnvParam, env: Env): SlotType {
  if (p.numeric) return 'number'
  switch (pickClass(p)) {
    case 'number': return 'number'
    case 'text': return 'text'
    case 'amounts': return 'amounts'
    case 'walk': return walkItems(p) === 'space' ? 'list:space' : 'list'
    case 'many': case 'order': { const it = itemsOf(p.from, env.def); return it === 'space' ? 'list:space' : it === 'player' ? 'list:player' : it === 'piece' ? 'list:piece' : 'list' }
    default: { const it = itemsOf(p.from, env.def); return it === 'space' ? 'space' : it === 'player' ? 'player' : it === 'text' ? 'text' : 'piece' }
  }
}

// ── Lists: what kind of thing a list holds ───────────────────────────────────

/** Is the list made of players, spaces or pieces? "unknown" when it cannot be told. */
export function elemKindOf(list: Arg | undefined, env: Env, depth = 0): Elem {
  if (list === undefined || depth > 4 || isLambda(list)) return 'unknown'
  if (isRef(list, 'players') || isRef(list, 'order')) return 'player'
  const pat = typeof list === 'object' && list !== null ? readPattern(list) : null
  if (pat) return pat.pattern.gives === 'list:space' ? 'place' : pat.pattern.gives === 'list:piece' ? 'piece' : pat.pattern.gives === 'list:player' ? 'player' : 'unknown'
  if (isCall(list, 'opponents') || isCall(list, 'teammates')) return 'player'
  if (isCall(list)) {
    if (['spaces', 'linked', 'ray', 'reachable', 'trail'].includes(list.fn)) return 'place'
    if (list.fn === 'flatten' && elemKindOf(list.args[0], env, depth + 1) === 'place') return 'piece'
    if (['filter', 'sortBy', 'reverse', 'take', 'drop', 'distinct', 'without'].includes(list.fn)) return elemKindOf(list.args[0], env, depth + 1)
    const f = (env.def.functions ?? []).find(x => x.id === list.fn)
    if (f) return elemKindOf(f.body, env, depth + 1)
    return 'unknown'
  }
  if (isRef(list)) {
    const pk = env.params.find(x => x.name === list.name)
    if (pk && listPicks(env).includes(pk)) {
      if (pickClass(pk) === 'walk') return walkItems(pk) === 'space' ? 'place' : 'unknown'
      const it = itemsOf(pk.from, env.def)
      return it === 'space' ? 'place' : it === 'player' ? 'player' : it === 'piece' ? 'piece' : 'unknown'
    }
    const r = env.remembered?.find(x => x.name === list.name)
    if (r) return r.kind === 'list' ? r.elem ?? 'unknown' : r.kind === 'place' ? 'piece' : 'unknown'
  }
  if (isRef(list)) return env.def.zones.some(z => z.id === list.name) || (env.placeVars ?? []).includes(list.name) ? 'piece' : 'unknown'
  if (isGet(list)) return env.def.zones.some(z => z.id === list.prop) ? 'piece' : 'unknown'
  return 'unknown'
}

/** Every list a slot can name: places, players, what earlier steps remembered, what a calculation was given. */
export function listChoices(env: Env): Choice[] {
  const out: Choice[] = [...choicesFor(env, 'place'), ...choicesFor(env, 'players')]
  out.push({ node: ref('order'), label: 'the players in turn order' })
  for (const p of listPicks(env)) out.push({ node: ref(p.name), label: describe(ref(p.name), env) ?? p.name })
  for (const r of env.remembered ?? []) if (r.kind === 'list' || r.kind === 'place') out.push({ node: ref(r.name), label: describe(ref(r.name), env) ?? r.name })
  for (const nm of (env.inputVars ?? []).filter(n => !env.pieceVars.includes(n) && !env.playerVars.includes(n) && !(env.placeVars ?? []).includes(n))) out.push({ node: ref(nm), label: describe(ref(nm), env) ?? nm })
  return out
}

// ── What a node gives ────────────────────────────────────────────────────────

/** The type a declared value holds. */
export function varType(v: VarDef): SlotType {
  switch (v.type) {
    case 'number': return 'number'
    case 'toggle': return 'bool'
    case 'choice': case 'text': return 'text'
    case 'player': return 'player'
    case 'piece': return 'piece'
    case 'place': return 'place'
    case 'list': return 'list'
    default: break
  }
  if (typeof v.initial === 'number' || (typeof v.compute === 'string' && /^(count|sum)\(/.test(v.compute))) return 'number'
  if (typeof v.initial === 'boolean') return 'bool'
  if (typeof v.initial === 'string') return 'text'
  return 'any'
}

/** The type of a piece column from the values it takes. */
function columnType(def: GameDefinition, prop: string): SlotType {
  if (prop === 'id' || prop === 'kind') return 'text'
  if (prop === 'owner') return 'player'
  const vs = knownProps(def).get(prop) ?? []
  if (vs.length === 0) return prop === 'row' || prop === 'col' ? 'number' : 'any'
  if (vs.every(v => typeof v === 'number')) return 'number'
  if (vs.every(v => typeof v === 'string')) return 'text'
  if (vs.every(v => typeof v === 'boolean')) return 'bool'
  return 'any'
}

const NUMBER_FNS = new Set(['count', 'sum', 'min', 'max', 'abs', 'random', 'length', 'rows', 'cols', 'indexOf', 'distance', 'floor', 'ceil', 'round', 'seat'])
const BOOL_FNS = new Set(['any', 'all', 'contains', 'containsText', 'startsWith', 'endsWith', 'has', 'hasAmounts'])
const TEXT_FNS = new Set(['str', 'join', 'upper', 'lower', 'seatColor'])
const LIST_SPACE_FNS = new Set(['spaces', 'linked', 'ray', 'reachable', 'linksAt', 'beside', 'linksWithin'])

/** What a node gives: a number, a piece, a place... `any` when it cannot be told. */
export function typeOf(n: Expr | Arg | undefined, env: Env, depth = 0): SlotType {
  if (n === undefined || depth > 6) return 'any'
  if (typeof n === 'number') return 'number'
  if (typeof n === 'boolean') return 'bool'
  if (n === null || typeof n === 'string') return 'any'
  if (isLambda(n)) return 'any'
  if (isLit(n)) return 'text'
  if (isRef(n)) return refType(n.name, env)
  if (isGet(n)) {
    if (isRef(n.target) && env.subjects?.[n.target.name]) {
      const bv = (env.def.boards ?? []).flatMap(b => b.vars ?? []).find(v => v.id === n.prop)
      return bv ? varType(bv as unknown as VarDef) : n.prop === 'kind' ? 'text' : 'any'
    }
    if (playerish(n.target, env)) {
      const v = env.def.vars.find(x => x.id === n.prop && x.scope === 'player')
      if (v) return varType(v)
      if (env.def.zones.some(z => z.id === n.prop && z.scope === 'player')) return 'place'
      if (isPlayerBoard(env.def, n.prop)) return 'board'
      return n.prop === 'name' ? 'text' : n.prop === 'seat' ? 'number' : 'any'
    }
    return columnType(env.def, n.prop)
  }
  if (isNot(n)) return 'bool'
  if (isBin(n)) {
    if (['==', '!=', '<', '<=', '>', '>=', '&&', '||'].includes(n.operator)) return 'bool'
    if (n.operator === '+' && (typeOf(n.left, env, depth + 1) === 'text' || typeOf(n.right, env, depth + 1) === 'text')) return 'text'
    return 'number'
  }
  if (!isNodeExpr(n)) return 'any'
  const pat = readPattern(n)
  if (pat) return pat.pattern.gives
  if (n.op === 'cond') return typeOf(n.then, env, depth + 1)
  if (n.op === 'list') return 'list'
  if (n.op !== 'call') return 'any'
  const f = n.fn
  const a0 = n.args[0]
  const uf = (env.def.functions ?? []).find(x => x.id === f)
  if (uf) {
    // A calculation saved as text says what it gives back by how it starts: a list when it starts as one.
    if (typeof uf.body === 'string') return /^\s*(\[|(filter|map|take|drop|reverse|sortBy|distinct|spaces|ray|linked|flatten|range)\s*\()/.test(uf.body) || /\?\s*\[/.test(uf.body) ? 'list' : 'any'
    return typeOf(uf.body, { ...env, inputVars: uf.params }, depth + 1)
  }
  if (NUMBER_FNS.has(f)) return 'number'
  if (BOOL_FNS.has(f)) return 'bool'
  if (TEXT_FNS.has(f)) return 'text'
  switch (f) {
    case 'next': case 'prev': case 'owner': return 'player'
    case 'opponents': case 'teammates': return 'list:player'
    case 'minBy': case 'maxBy': return typeOfElem(elemKindOf(a0, env))
    case 'first': case 'last': case 'at': {
      // A place itself (a zone, a space): its last piece is the top one.
      if (f !== 'at' && (typeOf(a0, env, depth + 1) === 'place' || typeOf(a0, env, depth + 1) === 'space')) return 'piece'
      const ek = elemKindOf(a0, env)
      return ek === 'player' ? 'player' : ek === 'piece' ? 'piece' : ek === 'place' ? 'space' : 'any'
    }
    case 'allOn': return 'list:piece'
    case 'spaceOf': return 'space'
    case 'trail': return 'list:space'
    case 'values': case 'kindsOf': return 'list'
    case 'get': return typeOf(a0, env, depth + 1) === 'amounts' ? 'number' : 'any'
    case 'turn': return 'text'
    case 'zoneOf': case 'on': return 'place'
    case 'ends': return 'list:space'
    case 'flatten': return elemKindOf(a0, env) === 'place' ? 'list:piece' : 'list'
    case 'filter': case 'sortBy': case 'reverse': case 'take': case 'drop': case 'without': case 'distinct': return typeOfElem(elemKindOf(a0, env))
    case 'map': case 'range': return 'list'
    default: break
  }
  if (LIST_SPACE_FNS.has(f)) return 'list:space'
  return 'any'
}

function refType(name: string, env: Env): SlotType {
  if (name === 'me' || name === 'current') return 'player'
  if (name === 'players' || name === 'order') return 'list:player'
  if (name === 'phase') return 'text'
  if (name === 'self') return 'piece'
  const r = env.remembered?.find(x => x.name === name)
  if (r) return r.kind === 'list' ? typeOfElem(r.elem ?? 'unknown') : r.kind === 'number' ? 'number' : r.kind === 'piece' ? 'piece' : r.kind === 'player' ? 'player' : 'place'
  const p = env.params.find(x => x.name === name)
  if (p) return pickType(p, env)
  if (env.playerVars.includes(name)) return 'player'
  if (env.pieceVars.includes(name)) return 'piece'
  if (env.placeVars?.includes(name)) return 'space'
  if (env.numberVars.includes(name)) return 'number'
  if (env.inputVars?.includes(name)) return 'any'
  if (env.events.includes(name)) {
    if (name === 'piece') return 'piece'
    if (name === 'from' || name === 'to') return 'place'
    if (name === 'player' || name === 'previous' || name === 'me') return 'player'
    if (name === 'action') return 'text'
    return 'any'
  }
  const v = env.def.vars.find(x => x.id === name && x.scope === 'shared')
  if (v) return varType(v)
  if (env.def.zones.some(z => z.id === name)) return 'place'
  if ((env.def.boards ?? []).some(b => b.id === name)) return 'board'
  return 'any'
}

// ── What each slot of a node needs ───────────────────────────────────────────

/** For each child of a node, in order: the type the slot needs. A lambda child is the type of its body. */
export function childWants(n: Expr | Arg, env: Env): SlotType[] {
  if (!isNodeExpr(n)) return []
  switch (n.op) {
    case 'get': return ['any']
    case 'binary': {
      if (['&&', '||'].includes(n.operator)) return ['bool', 'bool']
      if (['==', '!='].includes(n.operator)) return ['any', typeOf(n.left, env)]
      if (['<', '<=', '>', '>='].includes(n.operator)) return ['number', 'number']
      if (n.operator === '+' && typeOf(n, env) === 'text') return ['text', 'text']
      return ['number', 'number']
    }
    case 'unary': return ['bool']
    case 'cond': { const t = typeOf(n.then, env); return ['bool', t, t] }
    case 'list': return n.items.map(() => 'any' as SlotType)
    case 'lit': case 'ref': return []
    case 'call': return callWants(n.fn, n.args.length, env)
    default: return []
  }
}

/** The types the arguments of a call need. A routine, a calculation or a function the game made takes anything. */
export function callWants(fn: string, count: number, env: Env): SlotType[] {
  const fill = (...t: SlotType[]): SlotType[] => Array.from({ length: count }, (_, i) => t[i] ?? 'any')
  const user = (env.def.functions ?? []).some(f => f.id === fn) || env.procedures.some(p => p.id === fn)
  if (user) return fill()
  switch (fn) {
    case 'min': case 'max': return count === 1 ? fill('list') : fill('number', 'number')
    case 'first': case 'last': case 'reverse': case 'distinct': case 'length': return fill('list')
    case 'count': case 'filter': case 'sortBy': case 'minBy': case 'maxBy': case 'map': case 'any': case 'all': return fill('list', 'bool')
    case 'sum': return count === 1 ? fill('list') : fill('list', 'number')
    case 'at': return fill('list', 'number')
    case 'take': case 'drop': return fill('list', 'number')
    case 'indexOf': case 'contains': case 'without': return fill('list', 'any')
    case 'join': return fill('list', 'text')
    case 'str': return fill('any')
    case 'go': return fill('space', 'text')
    case 'distance': return fill('space', 'space', 'number')
    case 'reachable': return fill('space', 'bool', 'bool')
    case 'range': case 'random': return fill('number', 'number')
    case 'abs': return fill('number')
    case 'next': case 'prev': case 'seatColor': case 'opponents': case 'teammates': return fill('player')
    case 'zoneOf': case 'spaceOf': case 'owner': return fill('piece')
    case 'on': case 'allOn': return fill('space')
    case 'linksAt': return fill('space', 'text')
    case 'rows': case 'cols': case 'spaces': case 'directions': return fill('board')
    case 'turn': return fill('board', 'text', 'number')
    case 'beside': return fill('any', 'text')
    case 'linksWithin': return fill('list', 'text')
    case 'longestTrail': return fill('list', 'number', 'bool')
    case 'ends': return fill('any')
    case 'trail': return fill('space', 'list')
    case 'hasAmounts': return fill('place', 'amounts', 'text')
    case 'containsText': case 'startsWith': case 'endsWith': return fill('text', 'text')
    default: return fill()
  }
}

/** The types a step's slots need, in the order of its children: a command's arguments; for the other steps their own parts. */
export function stepWants(s: { op: string } & Record<string, unknown>, env: Env): SlotType[] {
  switch (s.op) {
    case 'do': {
      const args = (s.args as Arg[]) ?? []
      const n = args.length
      const fill = (...t: SlotType[]): SlotType[] => Array.from({ length: n }, (_, i) => t[i] ?? 'any')
      switch (s.fn as string) {
        case 'move': return fill('any', 'place', 'text')
        case 'destroy': return fill('piece')
        case 'shuffle': return fill('place')
        case 'moveAmounts': return fill('place', 'place', 'amounts', 'text')
        case 'create': return fill('text', 'place', 'number')
        case 'goto': case 'enter': case 'log': return fill('text')
        case 'endGame': return fill('list:player')
        case 'prompt': return fill('player', 'text')
        case 'hold': return fill('text')
        default: return fill()
      }
    }
    case 'assign': return ['any', typeOf(s.target as Expr, env)]
    case 'var': return ['any']
    case 'foreach': return ['list']
    case 'if': return ['bool']
    default: return []
  }
}

/** The name a "for each" or "that match" gives each item, as the sentence will see it. */
export function bindElem(env: Env, name: string, k: Elem): Env {
  if (k === 'player') return withPlayer(env, name)
  if (k === 'place') return { ...env, placeVars: [...(env.placeVars ?? []), name] }
  if (k === 'piece') return withPiece(env, name)
  return withPiece(withPlayer(env, name), name)
}

/** One slot of a node: what it needs, what is in it, the names it can see, and how to put a new value in. */
export interface ChildSlot { want: SlotType; node: Arg; env: Env; put: (v: Arg) => Expr }

/** The slots of an expression, in order. A part that is a lambda is its body, seen with the lambda's name bound. */
export function childSlots(n: Expr, env: Env): ChildSlot[] {
  if (!isNodeExpr(n)) return []
  const w = childWants(n, env)
  switch (n.op) {
    case 'get': return [{ want: w[0], node: n.target, env, put: v => ({ ...n, target: v as Expr }) }]
    case 'binary': return [
      { want: w[0], node: n.left, env, put: v => ({ ...n, left: v as Expr }) },
      { want: w[1], node: n.right, env, put: v => ({ ...n, right: v as Expr }) },
    ]
    case 'unary': return [{ want: w[0], node: n.operand, env, put: v => ({ ...n, operand: v as Expr }) }]
    case 'cond': return [
      { want: w[0], node: n.if, env, put: v => ({ ...n, if: v as Expr }) },
      { want: w[1], node: n.then, env, put: v => ({ ...n, then: v as Expr }) },
      { want: w[2], node: n.else, env, put: v => ({ ...n, else: v as Expr }) },
    ]
    case 'list': return n.items.map((it, i) => ({ want: w[i], node: it, env, put: v => ({ ...n, items: n.items.map((x, j) => (j === i ? (v as Expr) : x)) }) }))
    case 'call': {
      const ek = elemKindOf(n.args[0], env)
      return n.args.map((a, i) => {
        if (isLambda(a)) {
          const bound = bindElem(env, a.param, n.fn === 'distance' ? 'piece' : ek)
          return { want: w[i], node: a.body, env: bound, put: (v: Arg) => ({ ...n, args: n.args.map((x, j) => (j === i ? ({ op: 'lambda', param: a.param, body: v as Expr } as Lambda) : x)) }) }
        }
        return { want: w[i], node: a, env, put: (v: Arg) => ({ ...n, args: n.args.map((x, j) => (j === i ? v : x)) }) }
      })
    }
    default: return []
  }
}

/** The slots of a step, and the lists of steps inside it. Names a step makes are seen by the steps after it. */
export function stmtSlots(s: Stmt, env: Env): { slots: ChildSlot[]; inner: { steps: Stmt[]; env: Env; put: (v: Stmt[]) => Stmt }[] } {
  const w = stepWants(s as unknown as { op: string } & Record<string, unknown>, env)
  const wrap = (f: (v: Expr) => Stmt) => (v: Arg): Expr => f(v as Expr) as unknown as Expr
  switch (s.op) {
    case 'do': return { slots: s.args.map((a, i) => ({ want: w[i], node: a, env, put: wrap(v => ({ ...s, args: s.args.map((x, j) => (j === i ? v : x)) })) })), inner: [] }
    case 'assign': return { slots: [{ want: w[0], node: s.target, env, put: wrap(v => ({ ...s, target: v })) }, { want: w[1], node: s.value, env, put: wrap(v => ({ ...s, value: v })) }], inner: [] }
    case 'var': return { slots: [{ want: w[0], node: s.value, env, put: wrap(v => ({ ...s, value: v })) }], inner: [] }
    case 'foreach': return { slots: [{ want: w[0], node: s.in, env, put: wrap(v => ({ ...s, in: v })) }], inner: [{ steps: s.do, env: bindElem(env, s.var, elemKindOf(s.in, env)), put: v => ({ ...s, do: v }) }] }
    case 'if': return {
      slots: [{ want: w[0], node: s.cond, env, put: wrap(v => ({ ...s, cond: v })) }],
      inner: [{ steps: s.then, env, put: v => ({ ...s, then: v }) }, ...(s.else ? [{ steps: s.else, env, put: (v: Stmt[]) => ({ ...s, else: v }) }] : [])],
    }
    default: return { slots: [], inner: [] }
  }
}

/** What the steps after a step can see: a die roll or a remembered value is a number. */
export function afterStep(s: Stmt, env: Env): Env { return s.op === 'var' ? withNumber(env, s.name) : env }

// ── Number of players ────────────────────────────────────────────────────────

export const playerCount = (): Expr => call('count', ref('players'))

/** `count of players == K ? a : (… : z)`: a number that depends on how many players there are. */
export interface ByCount { rows: { count: number; value: Expr }[]; rest: Expr }

function countIs(e: Expr): number | null {
  return isBin(e, '==') && isCall(e.left, 'count') && e.left.args.length === 1 && isRef(e.left.args[0], 'players') && typeof e.right === 'number' ? e.right : null
}

export function readByCount(n: Expr | Arg | undefined): ByCount | null {
  const rows: ByCount['rows'] = []
  let cur: Expr | Arg | undefined = n
  while (isNodeExpr(cur) && cur.op === 'cond') {
    const k = countIs(cur.if)
    if (k === null) break
    rows.push({ count: k, value: cur.then })
    cur = cur.else
  }
  if (rows.length === 0) return null
  return { rows, rest: cur as Expr }
}

export function writeByCount(b: ByCount): Expr {
  return b.rows.reduceRight<Expr>((acc, r) => ({ op: 'cond', if: bin('==', playerCount(), r.count), then: r.value, else: acc }), b.rest)
}

/** A first "by player count": the same number for each count, ready to change. */
export function makeByCount(env: Env, cur: Expr): Expr {
  const start = typeof cur === 'number' ? cur : 1
  const { min, max } = playerRange(env.def)
  const last = Math.min(max - 1, min + 3)
  const rows = Array.from({ length: Math.max(1, last - min + 1) }, (_, i) => ({ count: min + i, value: start as Expr }))
  return writeByCount({ rows, rest: start })
}

// ── The short menu of a slot ─────────────────────────────────────────────────

export interface SlotItem {
  id: string
  label: string
  group: string
  /** A thing to put in the slot as it is. */
  node?: Expr
  /** A way to work something out; the slot's own code makes the node. */
  op?: string
  /** Lower comes first among the entries of a heading. */
  rank: number
  /** Where the thing comes from, after the name: "cards ×10" for the place the cards start in. Searched too. */
  detail?: string
  /** What the menu row says when the chip says more ("Draw pile" for "the top piece of Draw pile"). */
  short?: string
  /** A "New …" entry: picking it asks for a name, makes the thing here, and puts it in the slot. */
  make?: MakeSpec
}

export const leafId = (n: Expr): string => `l:${keyOf(n)}`
export const opId = (op: string): string => `op:${op}`

// The headings of every menu: the Outline's own words for what a thing is (Picks, Players, Places...), then the two ways to make
// a value that is not a thing (Type in, Work out), then New. A heading shows only when it has entries.
export const H = {
  picks: 'Picks', steps: 'Steps above', inputs: 'Inputs', players: 'Players', places: 'Places', top: 'Top of', spaces: 'Spaces', values: 'Values',
  calcs: 'Calculations', typeIn: 'Type in', work: 'Work out', make: 'New', same: 'Same as',
} as const
const HEADING_ORDER: string[] = [H.same, H.picks, '', H.steps, H.inputs, H.players, H.places, H.top, H.spaces, H.values, H.calcs, H.typeIn, H.work, H.make]
/** Position of a heading in a menu; the rule's own event heading ("Any card moves") sits right after the picks. */
export const headingIndex = (g: string): number => { const i = HEADING_ORDER.indexOf(g); return i < 0 ? 1 : i }

/** The heading of what a rule's event gives, in the words of the rule's "When" line. */
function eventHeading(env: Env): string {
  const ev = env.events
  if (ev.includes('piece')) return eventPhrase(env.def, { id: 'moves' })
  if (ev.includes('old')) return eventPhrase(env.def, { id: 'changes' })
  if (ev.includes('previous')) return eventPhrase(env.def, { id: 'turn' })
  if (ev.includes('action')) return eventPhrase(env.def, { id: 'done' })
  return 'Event'
}

/** The sets that start in a place, as "cards ×10". */
function startsIn(def: GameDefinition, zone: string): string | undefined {
  const sets = (def.components ?? []).filter(c => c.zone === zone)
  if (sets.length === 0) return undefined
  return sets.map(c => {
    const prod = c.product ? Object.values(c.product).reduce((a, v) => a * Math.max(1, v.length), 1) * (c.count ?? 1) : undefined
    const n = prod ?? (c.items?.length ? c.items.length : c.count ?? 1)
    return `${c.id} \u00D7${n}${c.scope === 'player' ? ' each' : ''}`
  }).join(', ')
}

/** What kind of thing a node is, as a menu heading, and where it comes from. */
export function headingOf(n: Expr, env: Env): { heading: string; detail?: string } {
  const def = env.def
  if (isRef(n)) {
    const nm = n.name
    const pk = env.params.find(p => p.name === nm)
    if (pk) return { heading: pickClass(pk) === 'one' && !pk.numeric && itemsOf(pk.from, def) === 'space' ? H.spaces : H.picks }
    if (nm === 'me' || nm === 'current' || nm === 'players' || nm === 'order') return { heading: H.players }
    if (env.events.includes(nm)) return { heading: eventHeading(env) }
    if (env.inputVars?.includes(nm)) return { heading: H.inputs }
    if (env.pieceVars.includes(nm) || env.playerVars.includes(nm) || env.numberVars.includes(nm) || env.placeVars?.includes(nm) || env.remembered?.some(r => r.name === nm)) return { heading: H.steps }
    if (def.zones.some(z => z.id === nm)) return { heading: H.places, detail: startsIn(def, nm) }
    if ((def.boards ?? []).some(b => b.id === nm)) return { heading: H.spaces }
    if (def.vars.some(v => v.id === nm)) return { heading: H.values }
    return { heading: H.values }
  }
  if (isGet(n)) {
    if (playerish(n.target, env)) {
      if (def.zones.some(z => z.id === n.prop)) return { heading: H.places, detail: startsIn(def, n.prop) }
      if (isPlayerBoard(def, n.prop)) return { heading: H.spaces }
      return { heading: H.values }
    }
    if (isRef(n.target) && env.subjects?.[n.target.name]) return { heading: H.picks }
    return headingOf(n.target, env)
  }
  if (isCall(n)) {
    const a0 = n.args[0] as Expr | undefined
    if ((n.fn === 'last' || n.fn === 'first') && n.args.length === 1 && a0 !== undefined && isRef(a0) && def.zones.some(z => z.id === a0.name)) return { heading: H.top }
    if ((n.fn === 'last' || n.fn === 'first') && n.args.length === 1 && a0 !== undefined && isGet(a0) && playerish(a0.target, env) && def.zones.some(z => z.id === a0.prop)) return { heading: H.top }
    if (['next', 'prev', 'owner', 'opponents', 'teammates'].includes(n.fn) || n.fn === 'at' && isRef(a0, 'players') || n.fn === 'first' && isRef(a0, 'players')) return { heading: H.players }
    if (n.fn === 'count' && isRef(a0, 'players')) return { heading: H.players }
    if (['go', 'spaceOf', 'spaces', 'linked', 'ray'].includes(n.fn)) return { heading: H.spaces }
    if (a0 !== undefined && typeof a0 === 'object' && a0 !== null && !isLambda(a0 as Arg) && 'op' in a0) return headingOf(a0, env)
  }
  return { heading: H.work }
}

/** The menu entries for a node that is one of the game's own things. */
export function thingItem(c: Choice, env: Env, rank: number): SlotItem {
  const h = headingOf(c.node, env)
  const place = isCall(c.node) && (c.node.fn === 'last' || c.node.fn === 'first') && h.heading === H.top ? c.node.args[0] as Expr : undefined
  const short = place ? describe(place, env) ?? undefined : undefined
  // An input of a calculation or routine is shown by the name the designer gave it, not by a guess at what it is.
  const label = isRef(c.node) && env.inputVars?.includes(c.node.name) ? spaced(c.node.name) : c.label
  return { id: leafId(c.node), label, group: h.heading, node: c.node, rank: headingIndex(h.heading) * 100 + rank, detail: place ? undefined : h.detail, short }
}

/**
 * Every way to make a value that is not one of the game's own things, in one table. `wants` are the slots that offer it in their short menu
 * (a slot that wants anything offers all of them); Formula.tsx makes the node of each.
 */
export interface Builder { id: string; words: string; group: string; wants: SlotType[]; /** The slots where it is among the few shown at first. */ core?: SlotType[]; /** Its words in a slot that wants a piece. */ pieceWords?: string }

const NUM: SlotType[] = ['number', 'any']
const ANY: SlotType[] = ['any']
const LISTS: SlotType[] = ['list', 'list:player', 'list:space', 'list:piece', 'any']

/** Built-in lookups with one input: the words that read before it, and what each gives. */
export const UNARY: Record<string, { words: string; gives: SlotType; /** What reads after its input: "the place [Card] is in". */ after?: string }> = {
  seatColor: { words: 'the seat colour of', gives: 'text' }, owner: { words: 'the player holding', gives: 'player' }, abs: { words: 'the size, without its sign, of', gives: 'number' },
  on: { words: 'what sits on', gives: 'place' }, zoneOf: { words: 'the place', after: 'is in', gives: 'place' }, spaceOf: { words: 'the space', after: 'is on', gives: 'space' },
  rows: { words: 'the number of rows of', gives: 'number' }, cols: { words: 'the number of columns of', gives: 'number' }, length: { words: 'the length of', gives: 'number' },
}
/** Built-in lookups with one input that give back a list. */
export const UNARY_LIST: Record<string, { words: string; gives: SlotType }> = {
  opponents: { words: 'the opponents of', gives: 'list:player' }, teammates: { words: 'the teammates of', gives: 'list:player' }, allOn: { words: 'every piece on', gives: 'list:piece' },
  linksAt: { words: 'the links touching', gives: 'list:space' }, ends: { words: 'the two spaces joined by', gives: 'list:space' },
}

export const ARITH_OPS = [
  { op: '+', label: 'plus' }, { op: '-', label: 'minus' }, { op: '*', label: 'times' }, { op: '/', label: 'divided by' }, { op: '%', label: 'what is left after dividing by' },
]

const listWants = (gives: SlotType): SlotType[] => ['list', gives, 'any']

export const BUILDERS: Builder[] = [
  { id: 'num', words: 'a number', group: H.typeIn, wants: NUM }, { id: 'lit', words: 'a word', group: H.typeIn, wants: ['text', 'any'] },
  { id: 'bool', words: 'yes or no', group: H.typeIn, wants: ['bool', 'any'] }, { id: 'nothing', words: 'nothing', group: H.typeIn, wants: ANY },
  { id: 'text', words: 'words and values\u2026', group: H.typeIn, wants: ['text', 'any'] }, { id: 'list', words: 'a list', group: H.typeIn, wants: ANY },
  { id: 'byCount', words: 'by player count', group: H.work, wants: ['number'] },
  ...ARITH_OPS.map(o => ({ id: `op:${o.op}`, words: o.label, group: H.work, wants: NUM })),
  { id: 'min', words: 'the smaller of', group: H.work, wants: NUM }, { id: 'max', words: 'the larger of', group: H.work, wants: NUM },
  { id: 'count', words: 'how many are in\u2026', group: H.work, wants: NUM }, { id: 'sum', words: 'the total of\u2026', group: H.work, wants: NUM },
  { id: 'indexOf', words: 'the position of\u2026', group: H.work, wants: NUM }, { id: 'cond', words: 'if\u2026then\u2026otherwise', group: H.work, wants: NUM },
  { id: 'test', words: 'a test\u2026', group: H.work, wants: ['bool', 'any'] },
  { id: 'prop', words: 'the value named\u2026', group: H.work, wants: NUM },
  { id: 'last', words: 'the last of\u2026', pieceWords: 'the top piece of\u2026', group: H.work, wants: ['piece', 'any'] },
  { id: 'first', words: 'the first of\u2026', pieceWords: 'the bottom piece of\u2026', group: H.work, wants: ['piece', 'any'] },
  { id: 'at', words: 'the item at position\u2026', group: H.work, wants: ANY },
  { id: 'minBy', words: 'the one with the smallest\u2026', group: H.work, wants: ANY }, { id: 'maxBy', words: 'the one with the largest\u2026', group: H.work, wants: ANY },
  { id: 'join', words: 'a list written out as words', group: H.work, wants: ['text', 'any'] },
  { id: 'distance', words: 'the distance from\u2026', group: H.work, wants: NUM },
  ...Object.entries(UNARY).map(([fn, u]) => ({ id: `un:${fn}`, words: u.after ? `${u.words} \u2026 ${u.after}` : `${u.words}\u2026`, group: H.work, wants: [u.gives, 'any'] as SlotType[] })),
  // Lists.
  { id: 'k:filter', words: 'only those that\u2026', group: H.work, wants: LISTS }, { id: 'k:sortBy', words: 'sorted by a value\u2026', group: H.work, wants: LISTS },
  { id: 'k:map', words: 'a value for each one\u2026', group: H.work, wants: ['list', 'any'] }, { id: 'k:take', words: 'the first few\u2026', group: H.work, wants: LISTS },
  { id: 'k:drop', words: 'all but the first few\u2026', group: H.work, wants: LISTS }, { id: 'k:reverse', words: 'in the opposite order\u2026', group: H.work, wants: LISTS },
  { id: 'k:without', words: 'without one thing\u2026', group: H.work, wants: LISTS }, { id: 'k:range', words: 'the numbers from one to another', group: H.work, wants: ['list', 'any'] },
  { id: 'k:spaces', words: 'every space of a board', group: H.work, wants: listWants('list:space') }, { id: 'k:boardPieces', words: 'every piece on a board', group: H.work, wants: listWants('list:piece') },
  { id: 'k:literal', words: 'a list\u2026', group: H.typeIn, wants: LISTS },
  ...Object.entries(UNARY_LIST).map(([fn, u]) => ({ id: `un:${fn}`, words: `${u.words}\u2026`, group: H.work, wants: listWants(u.gives) })),
  // The patterns with a menu entry (patterns.ts): the same rows the editor draws and the summaries read.
  ...PATTERNS.flatMap(p => (p.menu ? [{ id: p.id, words: p.menu.words, group: H.work, wants: p.menu.wants, core: p.menu.core }] : [])),
]

// The few ways to work something out each kind of slot shows before anything is typed.
const CORE: Record<string, SlotType[]> = {
  num: ['number'], byCount: ['number'], 'op:+': ['number'], 'op:-': ['number'], 'op:*': ['number'], count: ['number', 'any'], sum: ['number'], cond: ['number'],
  lit: ['text'], text: ['text'], bool: ['bool'], test: ['bool'], last: ['piece'], first: ['piece'], 'un:spaceOf': ['space'], 'un:zoneOf': ['place'], 'un:owner': ['player'], prop: ['any'],
  'k:filter': ['list', 'list:player', 'list:space', 'list:piece'], 'k:sortBy': ['list', 'list:player', 'list:space', 'list:piece'], 'k:literal': ['list', 'list:player', 'list:space', 'list:piece'],
  'k:spaces': ['list', 'list:space'], 'k:boardPieces': ['list', 'list:piece'],
}
/** The ways of listing the game's own things that go first in a list slot. */
const FIRST_OFFERED = new Set(['piecesOn', 'k:boardPieces'])
const BUILDER_BY_ID = new Map(BUILDERS.map(b => [b.id, b]))
/** The words a way of working something out shows in a slot once chosen. */
export const OP_LABEL: Record<string, string> = Object.fromEntries(BUILDERS.map(b => [b.id, b.words]))
export const builderWords = (id: string): string | undefined => BUILDER_BY_ID.get(id)?.words

/**
 * Every thing of one type, as menu entries under the heading of what it is. A calculation the game made is not offered here yet:
 * it needs its own inputs.
 */
export function thingEntries(env: Env, want: SlotType): SlotItem[] {
  const out: SlotItem[] = []
  const seen = new Set<string>()
  const noPlayer = noPlayerHere(env)
  const add = (c: Choice): void => {
    // At the game's start or a stage's start no player is in reach: "your hand" and "the next player" mean nothing there.
    if (noPlayer) { const j = JSON.stringify(c.node); if (j.includes('"name":"me"') || j.includes('"name":"current"')) return }
    if (isCall(c.node) && (env.def.functions ?? []).some(f => f.id === (c.node as { fn: string }).fn)) return
    const id = leafId(c.node)
    if (seen.has(id)) return
    seen.add(id)
    out.push(thingItem(c, env, out.length))
  }
  const fits = (c: Choice): boolean => { const t = typeOf(c.node, env); return want === 'any' || t === want || t === 'any' }
  switch (want) {
    case 'number': {
      for (const c of choicesFor(env, 'number')) {
        if (isCall(c.node, 'count') && !isRef(c.node.args[0], 'players')) continue
        if (fits(c)) add(c)
      }
      // Where a player's piece is on a track is a number too: no separate score is needed to race.
      const tracks = (env.def.boards ?? []).filter(b => b.id && b.generate?.kind === 'track' && b.scope !== 'player')
      const who = ref(env.noMe ? 'current' : 'me')
      if (!noPlayer && tracks.length > 0 && env.def.components.some(c => c.scope === 'player' && !dieSets(env.def).some(d => d.id === c.id))) {
        for (const b of tracks) {
          const named = tracks.length > 1 ? ` of ${b.label || spaced(b.id)}` : ''
          for (const [id, label] of [['whereYouAre', `the space your piece is on${named}`], ['spacesLeft', `the spaces left to the end${named}`]]) {
            const node = writePattern(id, { who, board: ref(b.id) }, env)
            if (!seen.has(leafId(node))) { seen.add(leafId(node)); out.push({ id: leafId(node), label, group: H.spaces, node, rank: headingIndex(H.spaces) * 100 + out.length }) }
          }
        }
      }
      // A column of a piece that is a number ("its value").
      // and the top piece of any place: "Top of Pile's value".
      for (const c of choicesFor(env, 'any')) if (isGet(c.node) && (isRef(c.node.target) || isCall(c.node.target, 'last')) && typeOf(c.node, env) === 'number') add(c)
      break
    }
    case 'text': case 'bool':
      for (const c of choicesFor(env, 'any')) if (typeOf(c.node, env) === want && !isCall(c.node, 'count')) add(c)
      break
    // The top of a shared place is a thing of its own ("Top of: Draw pile"); the top of each player's own place is made with "Work out".
    case 'piece':
      for (const c of choicesFor(env, 'piece')) {
        const top = isCall(c.node, 'last') ? c.node.args[0] : undefined
        if (top === undefined || (isRef(top) && env.def.zones.some(z => z.id === top.name))) add(c)
      }
      break
    case 'place': for (const c of choicesFor(env, 'place')) add(c); break
    case 'space':
      for (const pv of env.placeVars ?? []) add({ node: ref(pv), label: describe(ref(pv), env) ?? pv })
      for (const c of choicesFor(env, 'place')) if (typeOf(c.node, env) === 'space') add(c)
      break
    case 'amounts': for (const p of amountPicks(env)) add({ node: ref(p.name), label: describe(ref(p.name), env) ?? p.name }); break
    case 'board': for (const c of boardChoices(env)) add(c); break
    case 'player': for (const c of choicesFor(env, 'player')) add(c); break
    case 'list': case 'list:player': case 'list:piece': case 'list:space':
      for (const c of listChoices(env)) { const ek = elemKindOf(c.node, env); if (want === 'list' || ek === 'unknown' || ek === elemOfType(want)) add(c) }
      break
    case 'any': case 'unknown': {
      for (const c of choicesFor(env, 'any')) add(c)
      break
    }
  }
  return collapse(out, env)
}

/**
 * One entry for each thing, not for each owner or column: a player's own place is listed once (the next and previous player's are the
 * "whose" chip of the sentence), and the top of a place is listed once with its first column (the others are the column chip).
 */
function collapse(items: SlotItem[], env: Env): SlotItem[] {
  const ids = new Set(items.map(i => i.id))
  const tops = new Set<string>()
  return items.flatMap(i => {
    const n = i.node
    if (n === undefined) return [i]
    const who = whoOf(n)
    if (who !== null && who !== 'me' && ids.has(leafId(withWho(n, 'me')))) return []
    if (i.group === H.top && isGet(n) && isCall(n.target) && n.target.args.length === 1) {
      const place = keyOf(n.target)
      if (tops.has(place)) return []
      tops.add(place)
      return [{ ...i, short: describe((n.target.args as Expr[])[0], env) ?? i.label, detail: n.prop }]
    }
    return [directWho(n) === 'me' ? { ...i, short: i.short ?? bareWords(i.label) } : i]
  })
}

/** What a slot can make on the spot ("New place…") when the thing it needs is not there yet. */
export function newEntries(env: Env, want: SlotType): SlotItem[] {
  const noun = generalNoun(env.def)
  const out: SlotItem[] = []
  const add = (label: string, make: MakeSpec): void => { out.push({ id: `new:${make.kind}`, label, group: H.make, rank: -5 + out.length / 10, make }) }
  if (want === 'place' || want === 'list' || want === 'list:piece') add('New place\u2026', { kind: 'place', start: 'Pile' })
  // A piece can be sent to a space: the pick of the space is made here, from the first board.
  const board = (env.def.boards ?? []).find(b => b.id && b.scope !== 'player')
  if (env.actionId !== undefined && want === 'place' && board && !env.params.some(p => pickClass(p) === 'one' && !p.numeric && itemsOf(p.from, env.def) === 'space')) add('New space pick\u2026', { kind: 'pick', actionId: env.actionId, start: 'Space', from: `spaces(${board.id})` })
  if (want === 'number') add('New value\u2026', { kind: 'value', noMe: env.noMe, start: 'Score' })
  if (want === 'number') out.push(...totalEntries(env))
  if (env.actionId !== undefined && ['piece', 'space', 'player', 'number'].includes(want)) add('New pick\u2026', { kind: 'pick', actionId: env.actionId, number: want === 'number', start: want === 'piece' ? noun.charAt(0).toUpperCase() + noun.slice(1) : want === 'space' ? 'Space' : want === 'player' ? 'Player' : 'Amount' })
  if (want === 'number') add('New calculation\u2026', { kind: 'calc', start: 'Helper' })
  return out
}

/** A total of a number column in a place the game does not add up yet: listed by name among the values, made when it is picked. */
export function totalEntries(env: Env): SlotItem[] {
  const out: SlotItem[] = []
  for (const z of env.def.zones) for (const prop of numberProps(env.def)) {
    const total = { place: z.id, prop }
    if (!z.id || findTotal(env.def, total)) continue
    out.push({ id: `new:total:${z.id}:${prop}`, label: `Total of ${prop.replace(/_/g, ' ')} in ${z.label || z.id}`, group: H.values, rank: 50 + out.length / 100, make: { kind: 'total', total, noMe: env.noMe, start: '' } })
  }
  return out
}

/** The values a plain value or piece column can take when the game says (a declared value's choices, a column's values), as words. */
function domainOf(n: Expr, env: Env): Set<string> | null {
  const name = valueNameOf(n)
  if (name === null) return null
  const vs = declaredChoices(env.def, name)?.values ?? knownProps(env.def).get(name) ?? []
  return vs.length > 0 ? new Set(vs.map(String)) : null
}

/** Is this thing the same kind of value as `like` (suits beside suits, never ranks)? Things the game does not say more about are kept. */
function sameName(n: Expr, like: Expr, env: Env): boolean {
  const want = domainOf(like, env)
  const has = domainOf(n, env)
  if (want === null || has === null) return true
  return [...has].every(v => want.has(v)) || [...want].every(v => has.has(v))
}

const sentenceCase = (t: string): string => `${t.charAt(0).toUpperCase()}${t.slice(1)}`
/** Slots whose kind of thing a calculation of unknown result could never be. */
const NEVER_UNKNOWN: SlotType[] = ['piece', 'place', 'space', 'player', 'board', 'amounts']

/** The game's own calculations a slot can take: those that give the kind of thing it wants, by name, with what they are worked out from. */
function calcEntries(env: Env, want: SlotType): SlotItem[] {
  const made = new Set((env.def.builder?.blocks ?? []).flatMap(b => b.owns.functions ?? []))
  return (env.def.functions ?? []).filter(f => f.id && f.id !== env.selfCalc && !made.has(f.id)).flatMap((f, i) => {
    const t = typeOf(call(f.id, ...f.params.map(() => 0 as Expr)), env)
    const fits = want === 'any' || want === 'unknown' || (t === 'any' ? !NEVER_UNKNOWN.includes(want) : t === want || (isListType(want) && isListType(t) && (want === 'list' || t === 'list' || t === want)))
    return fits ? [{ id: opId(`call:${f.id}`), label: sentenceCase(spaced(f.id)), group: H.calcs, op: `call:${f.id}`, rank: -6 + i / 100, detail: f.params.length > 0 ? `of ${f.params.map(x => sentenceCase(spaced(x))).join(', ')}` : undefined }] : []
  })
}

/** The entries of a slot's short menu: the game's own things under their headings, then ways to work one out. */
export function slotItems(env: Env, want: SlotType, extra: { allow?: (op: string) => boolean; /** The thing this slot is compared with: only things of the same name are offered. */ like?: Expr } = {}): SlotItem[] {
  const noun = generalNoun(env.def)
  const ops: SlotItem[] = BUILDERS.filter(b => b.wants.includes(want) && (!extra.allow || extra.allow(b.id))).map((b, i) => ({
    id: opId(b.id), label: want === 'piece' && b.pieceWords ? b.pieceWords.replace(' piece ', ` ${noun} `) : b.words, group: b.group, op: b.id, rank: !(CORE[b.id] ?? b.core)?.includes(want) ? 2000 + i : want === 'any' ? 3.5 + i / 10 : b.group === H.typeIn ? -10 + i : (FIRST_OFFERED.has(b.id) ? 500 : 1000) + i,
  }))
  const like = extra.like
  // A thing compared with suits or ranks is another of them or a value typed in, not something worked out.
  if (like !== undefined && domainOf(like, env) !== null) ops.splice(0, ops.length, ...ops.filter(o => ['lit', 'num', 'bool'].includes(o.op ?? '')))
  // A column of a piece is compared with the same column of the top of a place, never with itself.
  const itself = like !== undefined && isGet(like) ? keyOf(like) : null
  const things = thingEntries(env, want).filter(i => like === undefined || i.node === undefined || (keyOf(i.node) !== itself && sameName(i.node, like, env)))
  const tops = like !== undefined && isGet(like) ? sameAsTops(env, like.prop) : []
  return [...tops, ...ops, ...things, ...calcEntries(env, want), ...newEntries(env, want)].sort((a, b) => headingIndex(a.group) - headingIndex(b.group))
}

/** "The same as the top card of Pile", for each shared place the game has: the same column of the piece on top of it. */
function sameAsTops(env: Env, col: string): SlotItem[] {
  if (!knownProps(env.def).has(col)) return []
  return env.def.zones.filter(z => z.scope === 'shared').flatMap((z, i) => (['last', 'first'] as const).map((end, k) => {
    const node = get(call(end, ref(z.id)), col)
    const where = describe(ref(z.id), env) ?? z.label ?? z.id
    return { id: leafId(node), label: `the same as the ${end === 'last' ? `top ${generalNoun(env.def)} of` : `first ${generalNoun(env.def)} in`} ${where}`, group: H.same, node, rank: -20 + 2 * i + k }
  }))
}

/** The entry a node is, when it is one of the menu's things. */
export function currentItemId(items: SlotItem[], node: Expr, opKind: string | null): string | null {
  const k = leafId(node)
  const leaf = items.find(i => i.node !== undefined && i.id === k)
  if (leaf) return leaf.id
  if (opKind) { const o = items.find(i => i.op === opKind); if (o) return o.id }
  return null
}

// ── Tests: subject, test, value ──────────────────────────────────────────────

export interface TestOption { id: string; label: string }

/** What can be asked of a subject of this type. `empty` and `notEmpty` change the shape of the test; the rest are comparisons. */
export function testOptions(subject: SlotType): TestOption[] {
  const is: TestOption[] = [{ id: '==', label: 'is' }, { id: '!=', label: 'is not' }]
  switch (subject) {
    case 'number': return [...is, { id: '>=', label: 'is at least' }, { id: '<=', label: 'is at most' }, { id: '>', label: 'is more than' }, { id: '<', label: 'is less than' }]
    case 'place': case 'list': case 'list:piece': case 'list:player': case 'list:space': return [...is, { id: 'empty', label: 'is empty' }, { id: 'notEmpty', label: 'is not empty' }]
    default: return is
  }
}

/** Test words for an operator that sits in a test the subject cannot offer (kept so nothing is rewritten). */
export const COMPARE_WORDS: Record<string, string> = { '==': 'is', '!=': 'is not', '<': 'is less than', '<=': 'is at most', '>': 'is more than', '>=': 'is at least' }

/** A first value to compare a subject with. */
export function firstValueFor(env: Env, subject: Expr): Expr {
  if (isGet(subject)) { const v = knownProps(env.def).get(subject.prop)?.[0]; if (v !== undefined) return typeof v === 'string' ? lit(v) : v }
  const t = typeOf(subject, env)
  if (t === 'player') return call('first', ref('players'))
  return t === 'text' ? lit('') : t === 'bool' ? true : 1
}

