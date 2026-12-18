// What kind of thing each slot of a sentence needs (a number, a piece, a place...), what kind of thing a node gives, and the short,
// typed menu a slot offers: only things of the right kind, the game's own words first, at most MENU_CAP at once.
// Pure functions over the rule AST and an Env; the menus and steppers that show them live in Slots.tsx and Formula.tsx.
import type { Expr, GameDefinition, Lambda, Stmt, VarDef } from '../../../../engine/types'
import { Arg, bin, call, isBin, isCall, isGet, isLambda, isLit, isNot, isRef, keyOf, lit, ref } from './ast'
import { Choice, Env, amountPicks, boardChoices, choicesFor, isPlayerBoard, describe, knownProps, listPicks, playerRange, playerish, withNumber, withPiece, withPlayer } from './env'
import { EnvParam, itemsOf, pickClass, walkItems } from './picks'

/**
 * `unknown` means the type cannot be told: the slot offers its short menu and "Other…" (the full list).
 * `any` means anything is welcome (the subject of a test).
 */
export type SlotType =
  | 'number' | 'bool' | 'text' | 'piece' | 'place' | 'space' | 'board' | 'player'
  | 'list' | 'list:player' | 'list:space' | 'list:piece' | 'amounts'
  | 'any' | 'unknown'

export const SLOT_TYPES: readonly SlotType[] = ['number', 'bool', 'text', 'piece', 'place', 'space', 'board', 'player', 'list', 'list:player', 'list:space', 'list:piece', 'amounts', 'any', 'unknown']

/** Menus show at most this many entries at a time; more are found by typing. */
export const MENU_CAP = 12
/** A menu of plain values (a card's ranks) may be a little longer. */
export const VALUE_CAP = 14
export const OTHER_ID = '__other'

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
  if (isCall(list, 'opponents') || isCall(list, 'teammates')) return 'player'
  if (isCall(list)) {
    if (['spaces', 'linked', 'ray', 'reachable', 'trail'].includes(list.fn)) return 'place'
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
  for (const nm of env.inputVars ?? []) out.push({ node: ref(nm), label: describe(ref(nm), env) ?? nm })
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
  if (typeof v.initial === 'number') return 'number'
  if (typeof v.initial === 'boolean') return 'bool'
  if (typeof v.initial === 'string') return 'text'
  return 'any'
}

/** The type of a piece column from the values it takes. */
function columnType(def: GameDefinition, prop: string): SlotType {
  if (prop === 'id' || prop === 'kind') return 'text'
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
  if (n.op === 'cond') return typeOf(n.then, env, depth + 1)
  if (n.op === 'list') return 'list'
  if (n.op !== 'call') return 'any'
  const f = n.fn
  const a0 = n.args[0]
  const uf = (env.def.functions ?? []).find(x => x.id === f)
  if (uf) return typeOf(uf.body, { ...env, inputVars: uf.params }, depth + 1)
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
    case 'go': case 'spaceOf': return 'space'
    case 'trail': return 'list:space'
    case 'values': case 'kindsOf': return 'list'
    case 'get': return typeOf(a0, env, depth + 1) === 'amounts' ? 'number' : 'any'
    case 'turn': return 'text'
    case 'directions': return 'list'
    case 'zoneOf': case 'on': return 'place'
    case 'ends': return 'list:space'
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
  /** Lower comes first when the menu is cut to MENU_CAP. */
  rank: number
}

export const leafId = (n: Expr): string => `l:${keyOf(n)}`
export const opId = (op: string): string => `op:${op}`

const GROUP_ORDER = ['A number', 'A value', 'This rule', 'The game', 'Players', 'Work it out', 'Pieces', 'Places', 'Lists', 'More']

/** Words for the operations a slot of each type offers. The first group name is the group it sits in. */
const OPS: Partial<Record<SlotType, { op: string; label: string; group: string }[]>> = {
  number: [
    { op: 'num', label: 'a number', group: 'A number' }, { op: 'byCount', label: 'by player count', group: 'A number' },
    { op: 'op:+', label: 'plus', group: 'Work it out' }, { op: 'op:-', label: 'minus', group: 'Work it out' }, { op: 'op:*', label: 'times', group: 'Work it out' },
    { op: 'count', label: 'how many are in…', group: 'Work it out' }, { op: 'sum', label: 'the total of…', group: 'Work it out' }, { op: 'cond', label: 'if…then…otherwise', group: 'Work it out' },
  ],
  text: [{ op: 'lit', label: 'a word', group: 'A value' }, { op: 'text', label: 'words with values in them', group: 'A value' }],
  bool: [{ op: 'bool', label: 'yes or no', group: 'A value' }, { op: 'test', label: 'a test…', group: 'A value' }],
  piece: [{ op: 'last', label: 'the top piece of…', group: 'Pieces' }, { op: 'first', label: 'the bottom piece of…', group: 'Pieces' }],
  space: [{ op: 'go', label: 'the space reached from…', group: 'Places' }, { op: 'un:spaceOf', label: 'the space that holds…', group: 'Places' }],
  place: [{ op: 'un:zoneOf', label: 'the place that holds…', group: 'Places' }],
  player: [{ op: 'un:owner', label: 'the player holding…', group: 'Players' }],
  any: [{ op: 'prop', label: 'the value named…', group: 'Work it out' }, { op: 'count', label: 'how many are in…', group: 'Work it out' }],
}

/** The words an operation shows in a slot once chosen (also the long ones the full list knows). */
export const OP_LABEL: Record<string, string> = {
  num: 'a number', byCount: 'by player count', lit: 'a word', bool: 'yes or no', nothing: 'nothing', text: 'words with values in them', test: 'a test…', cond: 'if…then…otherwise',
  'op:+': 'plus', 'op:-': 'minus', 'op:*': 'times', 'op:/': 'divided by', 'op:%': 'what is left after dividing by', min: 'the smaller of', max: 'the larger of',
  count: 'how many are in…', sum: 'the total of…',
  prop: 'the value named…', first: 'the first of…', last: 'the last of…', at: 'the item at position…', indexOf: 'the position of…', list: 'a list',
  minBy: 'the one with the smallest…', maxBy: 'the one with the largest…', go: 'the space reached from…', join: 'a list written out as words', distance: 'the distance from…',
}

function nounRank(c: Choice, env: Env): number {
  const n = c.node
  if (isRef(n)) {
    const nm = n.name
    if (env.params.some(p => p.name === nm) || env.pieceVars.includes(nm) || env.playerVars.includes(nm) || env.events.includes(nm) || env.numberVars.includes(nm)) return 0
    if (nm === 'me' || nm === 'current') return 0
    if (env.def.vars.some(v => v.id === nm)) return 2
    return 3
  }
  if (isGet(n)) {
    if (isRef(n.target)) return env.def.vars.some(v => v.id === n.prop && v.scope === 'player') ? 2 : 1
    if (isCall(n.target, 'last')) return 6
    return 3
  }
  if (isCall(n, 'last')) return 4
  if (isCall(n, 'count')) return 5
  return 3
}

function groupOfRank(r: number): string { return r <= 1 ? 'This rule' : r <= 3 ? 'The game' : 'More' }

/** Things of one type, as menu entries. */
function leafItems(env: Env, want: SlotType): SlotItem[] {
  const out: SlotItem[] = []
  const seen = new Set<string>()
  const add = (c: Choice, group?: string, rank?: number): void => {
    // A calculation the game made is not offered here: it is "Other…" (it needs its own inputs).
    if (isCall(c.node) && (env.def.functions ?? []).some(f => f.id === (c.node as { fn: string }).fn)) return
    const id = leafId(c.node)
    if (seen.has(id)) return
    seen.add(id)
    const r = rank ?? nounRank(c, env)
    out.push({ id, label: c.label, group: group ?? groupOfRank(r), node: c.node, rank: r })
  }
  const fits = (c: Choice): boolean => { const t = typeOf(c.node, env); return want === 'any' || t === want || t === 'any' }
  switch (want) {
    case 'number': {
      for (const c of choicesFor(env, 'number')) {
        if (isCall(c.node, 'count') && !isRef(c.node.args[0], 'players')) continue
        if (isCall(c.node) && (env.def.functions ?? []).some(f => f.id === (c.node as { fn: string }).fn)) continue
        if (fits(c)) add(c)
      }
      // A column of a piece that is a number ("its value").
      for (const c of choicesFor(env, 'any')) if (isGet(c.node) && isRef(c.node.target) && typeOf(c.node, env) === 'number') add(c)
      break
    }
    case 'text': case 'bool':
      for (const c of choicesFor(env, 'any')) if (typeOf(c.node, env) === want && !isCall(c.node, 'count')) add(c)
      break
    case 'piece': for (const c of choicesFor(env, 'piece')) if (!isCall(c.node, 'last')) add(c, 'This rule', 0); break
    case 'place': for (const c of choicesFor(env, 'place')) add(c, isRef(c.node) && env.def.zones.some(z => z.id === (c.node as { name: string }).name) ? 'The game' : 'This rule', 0); break
    case 'space':
      for (const pv of env.placeVars ?? []) add({ node: ref(pv), label: describe(ref(pv), env) ?? pv }, 'This rule', 0)
      for (const c of choicesFor(env, 'place')) if (typeOf(c.node, env) === 'space') add(c, 'This rule', 0)
      break
    case 'amounts': for (const p of amountPicks(env)) add({ node: ref(p.name), label: describe(ref(p.name), env) ?? p.name }, 'This rule', 0); break
    case 'board': for (const c of boardChoices(env)) add(c, isRef(c.node) ? 'The game' : 'This rule', 0); break
    case 'player': for (const c of choicesFor(env, 'player')) add(c, 'Players', 0); break
    case 'list': case 'list:player': case 'list:piece': case 'list:space':
      for (const c of listChoices(env)) { const ek = elemKindOf(c.node, env); if (want === 'list' || ek === 'unknown' || ek === elemOfType(want)) add(c, 'Lists', 0) }
      break
    case 'any': case 'unknown': {
      for (const c of choicesFor(env, 'any')) add(c)
      break
    }
  }
  return out
}

/** The entries of a slot's short menu: things of the right type, then ways to work one out. Sorted so groups stay together. */
export function slotItems(env: Env, want: SlotType, extra: { allow?: (op: string) => boolean } = {}): SlotItem[] {
  const ops: SlotItem[] = (OPS[want] ?? []).filter(o => !extra.allow || extra.allow(o.op)).map((o, i) => ({ id: opId(o.op), label: o.label, group: o.group, op: o.op, rank: want === 'any' ? 3.5 + i / 10 : -10 + i }))
  const leaves = leafItems(env, want)
  const all = [...ops, ...leaves]
  const order = (g: string): number => { const i = GROUP_ORDER.indexOf(g); return i < 0 ? GROUP_ORDER.length : i }
  return all.sort((a, b) => order(a.group) - order(b.group))
}

/** What a menu shows at first: the best MENU_CAP entries, groups kept together. The rest are found by typing. */
export function visibleItems(items: SlotItem[], cap = MENU_CAP): SlotItem[] {
  if (items.length <= cap) return items
  const keep = new Set([...items].sort((a, b) => a.rank - b.rank).slice(0, cap).map(i => i.id))
  return items.filter(i => keep.has(i.id))
}

export function matchItems(items: SlotItem[], query: string, cap = MENU_CAP): SlotItem[] {
  const q = query.trim().toLowerCase()
  if (q === '') return visibleItems(items, cap)
  return items.filter(i => i.label.toLowerCase().includes(q)).slice(0, cap)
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
  return t === 'text' ? lit('') : t === 'bool' ? true : 1
}

