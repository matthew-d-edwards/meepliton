// A formula as a sentence you build with menus: a number, two things added, the smallest of a list, how many pieces are in a place,
// the total of a value over a list, a value of a thing, the result of a calculation, "if ... then ... otherwise ...". Every part is a
// menu or a slot, in plain words. A part this file does not know is shown in words and kept exactly as it is.
import { ReactNode } from 'react'
import type { Expr, Lambda } from '../../../../engine/types'
import { Arg, call, get, isBin, isCall, isGet, isLambda, isLit, isNot, isRef, keyOf, lambda, lit, ref, bin } from './ast'
import { conditionStarters, freshName } from './defaults'
import { Choice, Env, Remembered, choicesFor, describe, knownProps, playerish, userCall, withPiece, withPlayer } from './env'
import { MessageEditor, readMessage } from './LogMessage'
import { DraftInput } from './Slots'
import { Chip, renderCond } from './Steps'
import { isTextish, sayExpr } from './words'
import './formula.css'

export type FKind =
  | 'num' | 'lit' | 'bool' | 'nothing' | 'leaf' | 'arith' | 'min' | 'max' | 'minOf' | 'maxOf' | 'sumOf' | 'count' | 'countWhere' | 'sum'
  | 'prop' | 'call' | 'cond' | 'test' | 'text' | 'first' | 'last' | 'top' | 'at' | 'indexOf' | 'unary' | 'pathCost' | 'by' | 'go' | 'join' | 'list' | 'chip'

export type FMode = 'number' | 'any'
type Elem = 'player' | 'place' | 'piece' | 'unknown'

const ARITH_OPS = [
  { op: '+', label: 'plus' }, { op: '-', label: 'minus' }, { op: '*', label: 'times' }, { op: '/', label: 'divided by' }, { op: '%', label: 'what is left after dividing by' },
]
const COMPARE_OPS = ['==', '!=', '<', '<=', '>', '>=', '&&', '||']
const MAX_DEPTH = 4
/** Built-in lookups with one input: the words that read before it. */
const UNARY: Record<string, string> = {
  seatColor: 'the seat colour of', holderPlayer: 'the player holding', abs: 'the size, without its sign, of', on: 'the place on top of', zoneOf: 'the place that holds',
  spaceOf: 'the space that holds', row: 'the row of', col: 'the column of', rows: 'the number of rows of', cols: 'the number of columns of', length: 'the length of',
}
/** Built-in lookups with one input that give back a list. */
const UNARY_LIST: Record<string, string> = { opponents: 'the opponents of', teammates: 'the teammates of', around: 'the spaces all around', allOn: 'every piece on', linksAt: 'the links touching', ends: 'the two spaces joined by' }

const isNodeExpr = (n: unknown): n is Exclude<Expr, string | number | boolean | null> => typeof n === 'object' && n !== null && 'op' in (n as object)
const ex = (a: Arg | undefined): Expr => a as Expr
const wordsOf = (n: Expr | Arg, env: Env): string => describe(n, env) ?? sayExpr(n, env)

// ── Lists: what kind of thing a list holds ───────────────────────────────────

/** Is the list made of players, spaces or pieces? "unknown" when it cannot be told. */
export function elemKindOf(list: Arg | undefined, env: Env, depth = 0): Elem {
  if (list === undefined || depth > 4 || isLambda(list)) return 'unknown'
  if (isRef(list, 'players') || isRef(list, 'order')) return 'player'
  if (isCall(list, 'opponents') || isCall(list, 'teammates')) return 'player'
  if (isCall(list)) {
    if (['spaces', 'linked', 'neighbors', 'ray', 'around', 'reachable', 'line'].includes(list.fn)) return 'place'
    if (['filter', 'sortBy', 'reverse', 'take', 'drop', 'distinct', 'without', 'concat'].includes(list.fn)) return elemKindOf(list.args[0], env, depth + 1)
    const f = (env.def.functions ?? []).find(x => x.id === list.fn)
    if (f) return elemKindOf(f.body, env, depth + 1)
    return 'unknown'
  }
  if (isRef(list)) {
    const r = env.remembered?.find(x => x.name === list.name)
    if (r) return r.kind === 'list' ? r.elem ?? 'unknown' : r.kind === 'place' ? 'piece' : 'unknown'
  }
  if (isRef(list)) return env.def.zones.some(z => z.id === list.name) || (env.placeVars ?? []).includes(list.name) ? 'piece' : 'unknown'
  if (isGet(list)) return env.def.zones.some(z => z.id === list.prop) ? 'piece' : 'unknown'
  return 'unknown'
}

/** The name a "for each" or "that match" gives each item, as the sentence will see it. */
export function bindElem(env: Env, name: string, k: Elem): Env {
  if (k === 'player') return withPlayer(env, name)
  if (k === 'place') return { ...env, placeVars: [...(env.placeVars ?? []), name] }
  if (k === 'piece') return withPiece(env, name)
  return withPiece(withPlayer(env, name), name)
}

const NOUN: Record<Elem, string> = { player: 'players', place: 'spaces', piece: 'pieces', unknown: 'items' }
const NAME_BASE: Record<Elem, string> = { player: 'p', place: 's', piece: 'c', unknown: 'x' }

export function listChoices(env: Env): Choice[] {
  const out: Choice[] = [...choicesFor(env, 'place'), ...choicesFor(env, 'players')]
  out.push({ node: ref('order'), label: 'the players in turn order' })
  for (const r of env.remembered ?? []) if (r.kind === 'list' || r.kind === 'place') out.push({ node: ref(r.name), label: describe(ref(r.name), env) ?? r.name })
  for (const nm of env.inputVars ?? []) out.push({ node: ref(nm), label: describe(ref(nm), env) ?? nm })
  return out
}
/** A first test to edit: "<something> is at least 1", where the something is the first value to hand. */
export function formulaCondition(env: Env): Expr {
  const first = leafChoices(env, 'any')[0]?.node
  return bin('>=', first ?? 1, 1)
}
const defaultList = (env: Env): Expr => listChoices(env)[0]?.node ?? ref('players')

/** A first guess for "the value of each item" that suits what the items are. */
function defaultBody(env: Env, name: string, k: Elem): Expr {
  if (k === 'player') { const v = env.def.vars.find(x => x.scope === 'player' && x.compute === undefined); if (v) return get(ref(name), v.id) }
  const prop = [...knownProps(env.def).keys()][0]
  if (k !== 'player' && prop) return get(ref(name), prop)
  return 1
}

// ── What a node is ───────────────────────────────────────────────────────────

/** The choices a leaf can be: values, parts of the game, counts. Calculations are chosen as their own kind. */
function leafChoices(env: Env, mode: FMode): Choice[] {
  const all = choicesFor(env, mode === 'number' ? 'number' : 'any')
  return all.filter(c => !(isCall(c.node) && (env.def.functions ?? []).some(f => f.id === (c.node as { fn: string }).fn)))
}

export function classify(n: Expr | Arg | undefined, env: Env, mode: FMode = 'any'): FKind {
  if (n === undefined) return 'chip'
  if (typeof n === 'number') return 'num'
  if (typeof n === 'boolean') return 'bool'
  if (n === null) return 'nothing'
  if (typeof n === 'string' || isLambda(n)) return 'chip'
  if (isLit(n)) return 'lit'
  if (isNodeExpr(n) && n.op === 'list') return mode === 'any' ? 'list' : 'chip'
  if (isCall(n, 'count') && n.args.length === 1 && !isLambda(n.args[0])) return 'count'
  if (isCall(n, 'top') && n.args.length === 1 && !isLambda(n.args[0])) return 'top'
  const k = keyOf(n)
  if (leafChoices(env, 'any').some(c => keyOf(c.node) === k)) return 'leaf'
  if (isRef(n)) return 'leaf'
  if (isNot(n)) return 'test'
  if (isBin(n)) {
    if (COMPARE_OPS.includes(n.operator)) return 'test'
    if (n.operator === '+' && isTextish(n)) return readMessage(n) ? 'text' : 'chip'
    if (ARITH_OPS.some(o => o.op === n.operator)) return 'arith'
    return 'chip'
  }
  if (isNodeExpr(n) && n.op === 'cond') return 'cond'
  if (isGet(n)) return 'prop'
  if (isCall(n)) {
    const a = n.args
    if (userCall(n, env)) return 'call'
    const lam = (i: number): boolean => a[i] !== undefined && isLambda(a[i])
    switch (n.fn) {
      case 'min': case 'max': return a.length === 2 && !lam(0) && !lam(1) ? n.fn : 'chip'
      case 'minOf': case 'maxOf': case 'sumOf': return a.length === 1 && !lam(0) ? n.fn : 'chip'
      case 'count': return a.length === 1 && !lam(0) ? 'count' : 'chip'
      case 'countWhere': return a.length === 2 && lam(1) ? 'countWhere' : 'chip'
      case 'sum': return a.length === 2 && lam(1) ? 'sum' : 'chip'
      case 'first': case 'last': case 'top': return a.length === 1 && !lam(0) ? n.fn : 'chip'
      case 'at': return a.length === 2 && !lam(0) && !lam(1) ? 'at' : 'chip'
      case 'indexOf': return a.length === 2 && !lam(0) && !lam(1) ? 'indexOf' : 'chip'
      case 'str': return readMessage(n) ? 'text' : 'chip'
      case 'minBy': case 'maxBy': return a.length === 2 && !lam(0) && lam(1) ? 'by' : 'chip'
      case 'go': return a.length === 2 && !lam(0) && !lam(1) ? 'go' : 'chip'
      case 'join': return a.length === 2 && !lam(0) && !lam(1) ? 'join' : 'chip'
      case 'pathCost': return a.length === 3 && !lam(0) && !lam(1) && lam(2) ? 'pathCost' : 'chip'
      case 'any': case 'all': case 'isEmpty': case 'contains': case 'containsText': case 'startsWith': case 'endsWith': case 'has': return mode === 'any' ? 'test' : 'chip'
      default:
        if (n.fn in UNARY) return a.length === 1 && !lam(0) ? 'unary' : 'chip'
        return mode === 'any' && classifyList(n, env) !== 'chip' ? 'list' : 'chip'
    }
  }
  return 'chip'
}

/** Can the formula builder say all of this node, with a menu or a slot for each part? (The root only; deeper parts show as words when unknown.) */
export const isFormula = (n: Expr | Arg | undefined, env: Env, mode: FMode = 'any'): boolean => classify(n, env, mode) !== 'chip'

// ── Making a new node when a kind is chosen ──────────────────────────────────

function aNumber(cur: Expr, env: Env): Expr {
  const k = classify(cur, env, 'number')
  return k === 'num' || k === 'leaf' || k === 'arith' || k === 'prop' || k === 'call' || k === 'count' || k === 'countWhere' || k === 'sum' || k === 'cond' ? cur : 0
}

function listOver(env: Env, k: Elem, list: Expr, body: (name: string, e2: Env) => Expr): Expr {
  const name = freshName(env, NAME_BASE[k])
  return call('map', list, lambda(name, body(name, bindElem(env, name, k))))
}

interface KindDef { id: string; label: string; group: string; anyOnly?: boolean; compound?: boolean; make: (env: Env, cur: Expr) => Expr }

function kindDefs(env: Env): KindDef[] {
  const L = defaultList(env)
  const k = elemKindOf(L, env)
  const defThing = (): Expr => (env.params.find(p => !p.numeric) ? ref(env.params.find(p => !p.numeric)?.name ?? '') : choicesFor(env, 'player')[0]?.node ?? ref('me'))
  const defProp = (t: Expr): string => (playerish(t, env) ? env.def.vars.find(v => v.scope === 'player' && v.compute === undefined)?.id ?? 'name' : [...knownProps(env.def).keys()][0] ?? 'id')
  const fns = (env.def.functions ?? []).filter(f => f.id)
  return [
    { id: 'num', label: 'a number', group: 'A number or a word', make: () => 1 },
    { id: 'lit', label: 'a word', group: 'A number or a word', anyOnly: true, make: () => lit('') },
    { id: 'bool', label: 'yes or no', group: 'A number or a word', anyOnly: true, make: () => true },
    { id: 'nothing', label: 'nothing', group: 'A number or a word', anyOnly: true, make: () => null },
    { id: 'text', label: 'words with values in them', group: 'A number or a word', anyOnly: true, make: () => bin('+', lit('Words '), call('str', 1)) },
    ...ARITH_OPS.map(o => ({ id: `op:${o.op}`, label: o.op === '+' ? 'plus: one thing and another' : o.op === '-' ? 'minus: take one from another' : o.op === '*' ? 'times: multiply two things' : o.op === '/' ? 'divided by: share one by another' : 'the remainder after dividing', group: 'Work something out', compound: true, make: (_e: Env, cur: Expr) => bin(o.op, aNumber(cur, env), 1) })),
    { id: 'min', label: 'the smaller of', group: 'Work something out', compound: true, make: (_e, cur) => call('min', aNumber(cur, env), 0) },
    { id: 'max', label: 'the larger of', group: 'Work something out', compound: true, make: (_e, cur) => call('max', aNumber(cur, env), 0) },
    { id: 'count', label: 'how many are in', group: 'Count and add up', compound: true, make: () => call('count', L) },
    { id: 'sum', label: 'the total of', group: 'Count and add up', compound: true, make: () => { const nm = freshName(env, NAME_BASE[k]); return call('sum', L, lambda(nm, defaultBody(bindElem(env, nm, k), nm, k))) } },
    { id: 'sumOf', label: 'the total of the numbers in', group: 'Count and add up', compound: true, make: () => call('sumOf', listOver(env, k, L, (nm, e2) => defaultBody(e2, nm, k))) },
    { id: 'minOf', label: 'the smallest of', group: 'Count and add up', compound: true, make: () => call('minOf', listOver(env, k, L, (nm, e2) => defaultBody(e2, nm, k))) },
    { id: 'maxOf', label: 'the largest of', group: 'Count and add up', compound: true, make: () => call('maxOf', listOver(env, k, L, (nm, e2) => defaultBody(e2, nm, k))) },
    { id: 'prop', label: 'the value named', group: 'A value of something', compound: true, make: () => { const t = defThing(); return get(t, defProp(t)) } },
    { id: 'first', label: 'the first of', group: 'One from a list', anyOnly: true, compound: true, make: () => call('first', L) },
    { id: 'last', label: 'the last of', group: 'One from a list', anyOnly: true, compound: true, make: () => call('last', L) },
    { id: 'top', label: 'the top piece of', group: 'One from a list', anyOnly: true, compound: true, make: () => call('top', L) },
    { id: 'at', label: 'the item at position', group: 'One from a list', anyOnly: true, compound: true, make: () => call('at', L, 0) },
    { id: 'indexOf', label: 'the position of', group: 'One from a list', compound: true, make: () => call('indexOf', L, defThing()) },
    { id: 'list', label: 'a list', group: 'A number or a word', anyOnly: true, compound: true, make: () => L },
    { id: 'minBy', label: 'the one in a list with the smallest', group: 'One from a list', anyOnly: true, compound: true, make: () => { const nm = freshName(env, NAME_BASE[k]); return call('minBy', L, lambda(nm, defaultBody(bindElem(env, nm, k), nm, k))) } },
    { id: 'maxBy', label: 'the one in a list with the largest', group: 'One from a list', anyOnly: true, compound: true, make: () => { const nm = freshName(env, NAME_BASE[k]); return call('maxBy', L, lambda(nm, defaultBody(bindElem(env, nm, k), nm, k))) } },
    { id: 'go', label: 'the space reached from', group: 'Look something up', anyOnly: true, compound: true, make: () => call('go', defThing(), lit('n')) },
    { id: 'join', label: 'a list written out as words', group: 'A number or a word', anyOnly: true, compound: true, make: () => call('join', L, lit(', ')) },
    ...Object.entries(UNARY).map(([fn, label]) => ({ id: `un:${fn}`, label, group: 'Look something up', anyOnly: true, compound: true, make: (_e: Env, cur: Expr) => call(fn, fn === 'abs' ? aNumber(cur, env) : defThing()) })),
    { id: 'pathCost', label: 'the cheapest route cost from', group: 'Look something up', anyOnly: true, compound: true, make: () => { const nm = freshName(env, 'l'); return call('pathCost', defThing(), defThing(), lambda(nm, 1)) } },
    { id: 'cond', label: 'if', group: 'Choose between two answers', compound: true, make: (_e, cur) => ({ op: 'cond', if: formulaCondition(env), then: aNumber(cur, env), else: 0 }) },
    { id: 'test', label: 'a yes-or-no test', group: 'A number or a word', anyOnly: true, compound: true, make: () => formulaCondition(env) },
    ...fns.map(f => ({ id: `call:${f.id}`, label: `the result of ${f.id}`, group: 'My calculations', compound: true, make: () => call(f.id, ...f.params.map(() => 0 as Expr)) })),
  ]
}

const KIND_OF_OPTION: Partial<Record<FKind, string>> = {
  num: 'num', lit: 'lit', bool: 'bool', nothing: 'nothing', text: 'text', min: 'min', max: 'max', minOf: 'minOf', maxOf: 'maxOf', sumOf: 'sumOf', count: 'count', countWhere: 'count',
  sum: 'sum', pathCost: 'pathCost', list: 'list', go: 'go', join: 'join', prop: 'prop', first: 'first', last: 'last', top: 'top', at: 'at', indexOf: 'indexOf', cond: 'cond', test: 'test',
}

// ── The slot ─────────────────────────────────────────────────────────────────

interface FProps { label: string; node: Expr; env: Env; onChange: (n: Expr) => void; ro: boolean; mode?: FMode; depth?: number }

/** One formula, as a menu that says what kind of thing it is and the slots that kind needs. */
export function FormulaSlot({ label, node, env, onChange, ro, mode = 'number', depth = 0 }: FProps) {
  const kind = classify(node, env, mode)
  const defs = kindDefs(env)
  const leaves = leafChoices(env, mode)
  const nk = keyOf(node)
  const leafIdx = kind === 'leaf' ? leaves.findIndex(c => keyOf(c.node) === nk) : -1
  const sub = (name: string, n: Expr, put: (v: Expr) => void, m: FMode = 'number', e2: Env = env): ReactNode => (
    <FormulaSlot label={`${label}: ${name}`} node={n} env={e2} ro={ro} mode={m} depth={depth + 1} onChange={put} />
  )

  // Two things combined: shown inside brackets when it sits inside something else.
  if (kind === 'arith' && isBin(node)) {
    const b = node
    const group = (
      <span className="dz-fgroup" role="group" aria-label={`${label}: calculation`}>
        {depth > 0 && <span className="dz-fparen" aria-hidden="true">(</span>}
        {sub('first number', b.left, v => onChange({ ...b, left: v }))}
        <select className="dz-sl" aria-label={`${label}: how they combine`} value={b.operator} disabled={ro} onChange={e => {
          if (e.target.value === 'left') onChange(b.left); else if (e.target.value === 'right') onChange(b.right); else onChange({ ...b, operator: e.target.value })
        }}>
          {ARITH_OPS.map(o => <option key={o.op} value={o.op}>{o.label}</option>)}
          <option value="left">(keep only the first part)</option>
          <option value="right">(keep only the second part)</option>
        </select>
        {sub('second number', b.right, v => onChange({ ...b, right: v }))}
        {depth > 0 && <span className="dz-fparen" aria-hidden="true">)</span>}
      </span>
    )
    return group
  }

  const value = kind === 'leaf' ? (leafIdx >= 0 ? `l:${leafIdx}` : 'l:cur')
    : kind === 'call' && isCall(node) ? `call:${node.fn}`
      : kind === 'unary' && isCall(node) ? `un:${node.fn}`
      : kind === 'by' && isCall(node) ? node.fn
      : kind === 'chip' ? 'chip' : KIND_OF_OPTION[kind] ?? 'chip'
  const groups = Array.from(new Set(defs.map(d => d.group)))
  const open = depth < MAX_DEPTH
  const shown = (d: KindDef): boolean => d.id === value || ((mode === 'any' || !d.anyOnly) && (open || !d.compound))
  const count = kind === 'count' || kind === 'countWhere'
  const noun = isCall(node) && node.args.length > 0 ? NOUN[elemKindOf(node.args[0], env)] : 'items'
  const kindSelect = (
    <select className="dz-sl" aria-label={`${label}: kind`} value={value} disabled={ro} onChange={e => {
      const v = e.target.value
      if (v === 'chip' || v === 'l:cur') return
      if (v.startsWith('l:')) { onChange(leaves[Number(v.slice(2))].node); return }
      if (v.startsWith('call:')) {
        const f = (env.def.functions ?? []).find(x => x.id === v.slice(5))
        if (f) onChange(call(f.id, ...f.params.map((_, i) => (isCall(node) && node.args[i] !== undefined && !isLambda(node.args[i]) ? ex(node.args[i]) : 0))))
        return
      }
      if (v.startsWith('op:')) { onChange(bin(v.slice(3), aNumber(node, env), 1)); return }
      const d = defs.find(x => x.id === v)
      if (d) onChange(d.make(env, node))
    }}>
      {kind === 'chip' && <option value="chip">{wordsOf(node, env).slice(0, 80)} (kept as it is)</option>}
      {kind === 'leaf' && leafIdx < 0 && <option value="l:cur">{wordsOf(node, env)}</option>}
      {groups.map(g => {
        const items = defs.filter(d => d.group === g && shown(d))
        if (items.length === 0) return null
        return <optgroup key={g} label={g}>{items.map(d => <option key={d.id} value={d.id}>{d.id === 'count' && count ? `how many ${noun} are in` : d.label}</option>)}</optgroup>
      })}
      {leaves.length > 0 && <optgroup label="Values in the game">{leaves.map((c, i) => <option key={`${i}${keyOf(c.node)}`} value={`l:${i}`}>{c.label}</option>)}</optgroup>}
    </select>
  )

  switch (kind) {
    case 'num': return <span className="dz-fbox">{kindSelect}<DraftInput type="number" label={label} value={String(node)} disabled={ro} onCommit={v => onChange(Math.trunc(Number(v)))} /></span>
    case 'lit': return <span className="dz-fbox">{kindSelect}<DraftInput label={label} value={isLit(node) ? node.value : ''} disabled={ro} onCommit={v => onChange(lit(v))} /></span>
    case 'bool': return (
      <span className="dz-fbox">{kindSelect}
        <select className="dz-sl" aria-label={`${label}: yes or no`} value={node === true ? 'yes' : 'no'} disabled={ro} onChange={e => onChange(e.target.value === 'yes')}>
          <option value="yes">yes</option><option value="no">no</option>
        </select>
      </span>
    )
    case 'nothing': case 'leaf': return <span className="dz-fbox">{kindSelect}</span>
    case 'chip': return <span className="dz-fbox">{kindSelect}<Chip e={node} env={env} /></span>
    case 'text': return <span className="dz-fbox">{kindSelect}<MessageEditor node={node} env={env} ro={ro} onChange={onChange} /></span>
    case 'test': return <span className="dz-fbox">{kindSelect}<CondInline label={`${label}: test`} node={node} env={env} ro={ro} onChange={onChange} /></span>
    default: break
  }
  if (!isNodeExpr(node)) return <span className="dz-fbox">{kindSelect}</span>

  if (kind === 'cond' && node.op === 'cond') {
    const c = node
    return (
      <span className="dz-fbox dz-fstack">
        <span className="dz-frow">{kindSelect}<CondInline label={`${label}: test`} node={c.if} env={env} ro={ro} onChange={v => onChange({ ...c, if: v })} /></span>
        <span className="dz-frow"><span className="dz-fword">then</span>{sub('answer when true', c.then, v => onChange({ ...c, then: v }), mode)}</span>
        <span className="dz-frow"><span className="dz-fword">otherwise</span>{sub('answer when not true', c.else, v => onChange({ ...c, else: v }), mode)}</span>
      </span>
    )
  }

  if (isGet(node)) {
    const g = node
    const player = playerish(g.target, env)
    const props = player ? [...env.def.vars.filter(v => v.scope === 'player').map(v => v.id), 'name', 'seat'] : [...knownProps(env.def).keys(), 'id', 'kind']
    const list = props.includes(g.prop) ? props : [g.prop, ...props]
    const things: Choice[] = [...choicesFor(env, 'player'), ...choicesFor(env, 'piece'), ...choicesFor(env, 'place')]
    const k = keyOf(g.target)
    const tl = things.some(c => keyOf(c.node) === k) ? things : [{ node: g.target, label: wordsOf(g.target, env) }, ...things]
    return (
      <span className="dz-fbox">{kindSelect}
        <select className="dz-sl" aria-label={`${label}: which value`} value={g.prop} disabled={ro} onChange={e => onChange({ ...g, prop: e.target.value })}>
          {Array.from(new Set(list)).map(p => <option key={p} value={p}>{env.def.vars.find(v => v.id === p)?.label || p}</option>)}
        </select>
        <span className="dz-fword">of</span>
        <select className="dz-sl" aria-label={`${label}: of which thing`} value={Math.max(0, tl.findIndex(c => keyOf(c.node) === k))} disabled={ro} onChange={e => onChange({ ...g, target: tl[Number(e.target.value)].node })}>
          {tl.map((c, i) => <option key={`${i}${keyOf(c.node)}`} value={i}>{c.label}</option>)}
        </select>
      </span>
    )
  }

  if (!isCall(node)) return <span className="dz-fbox">{kindSelect}<Chip e={node} env={env} /></span>
  const c = node
  const setArg = (i: number, v: Arg): void => onChange({ ...c, args: c.args.map((x, j) => (j === i ? v : x)) })

  if (kind === 'min' || kind === 'max') {
    return (
      <span className="dz-fbox">{kindSelect}
        {sub('first', ex(c.args[0]), v => setArg(0, v))}
        <span className="dz-fword">and</span>
        {sub('second', ex(c.args[1]), v => setArg(1, v))}
      </span>
    )
  }

  if (kind === 'list') return <span className="dz-fbox dz-fstack">{kindSelect}<ListSlot label={`${label}: list`} node={node} env={env} ro={ro} depth={depth + 1} onChange={onChange} /></span>
  if (kind === 'by' && isCall(node)) {
    const lam = c.args[1] as Lambda
    const ek = elemKindOf(c.args[0], env)
    return (
      <span className="dz-fbox dz-fstack">
        <span className="dz-frow">{kindSelect}<span className="dz-fword">in</span><ListSlot label={`${label}: list`} node={ex(c.args[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} /></span>
        <span className="dz-frow"><span className="dz-fword">judged by <strong>{lam.param}</strong>{"\u2019"}s</span>
          <FormulaSlot label={`${label}: what to compare`} node={lam.body} env={bindElem(env, lam.param, ek)} ro={ro} depth={depth + 1} onChange={v => setArg(1, lambda(lam.param, v))} /></span>
      </span>
    )
  }
  if (kind === 'go') {
    return (
      <span className="dz-fbox">{kindSelect}{sub('from', ex(c.args[0]), v => setArg(0, v), 'any')}<span className="dz-fword">along</span>{sub('direction', ex(c.args[1]), v => setArg(1, v), 'any')}<span className="dz-fword">links</span></span>
    )
  }
  if (kind === 'join') {
    return (
      <span className="dz-fbox">{kindSelect}
        <ListSlot label={`${label}: list`} node={ex(c.args[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} />
        <span className="dz-fword">with</span>{sub('between', ex(c.args[1]), v => setArg(1, v), 'any')}<span className="dz-fword">between</span>
      </span>
    )
  }
  if (kind === 'unary') {
    return <span className="dz-fbox">{kindSelect}{sub('input', ex(c.args[0]), v => setArg(0, v), 'any')}</span>
  }
  if (kind === 'pathCost') {
    const lam = c.args[2] as Lambda
    const e2 = bindElem(env, lam.param, 'piece')
    return (
      <span className="dz-fbox dz-fstack">
        <span className="dz-frow">{kindSelect}{sub('from', ex(c.args[0]), v => setArg(0, v), 'any')}<span className="dz-fword">to</span>{sub('to', ex(c.args[1]), v => setArg(1, v), 'any')}</span>
        <span className="dz-frow"><span className="dz-fword">where each step along a link <strong>{lam.param}</strong> costs</span>
          <FormulaSlot label={`${label}: cost of a step`} node={lam.body} env={e2} ro={ro} depth={depth + 1} onChange={v => setArg(2, lambda(lam.param, v))} /></span>
      </span>
    )
  }
  if (kind === 'call') {
    const uc = userCall(c, env)
    if (!uc) return <span className="dz-fbox">{kindSelect}</span>
    return (
      <span className="dz-fbox">{kindSelect}
        {uc.params.length > 0 && <span className="dz-fword">for</span>}
        {uc.params.map((nm, i) => (
          <span key={nm} className="dz-callarg"><span className="dz-callarg-name">{nm}:</span>{sub(`input ${nm}`, ex(c.args[i]), v => setArg(i, v), 'any')}</span>
        ))}
      </span>
    )
  }

  if (kind === 'count' || kind === 'minOf' || kind === 'maxOf' || kind === 'sumOf' || kind === 'first' || kind === 'last' || kind === 'top') {
    return (
      <span className="dz-fbox dz-fstack"><span className="dz-frow">{kindSelect}
        <ListSlot label={`${label}: list`} node={ex(c.args[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} /></span>
        {kind === 'count' && !ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => {
          const nm = freshName(env, NAME_BASE[elemKindOf(c.args[0], env)])
          onChange(call('countWhere', c.args[0], lambda(nm, formulaCondition(bindElem(env, nm, elemKindOf(c.args[0], env))))))
        }}>only those that match a test</button>}
      </span>
    )
  }

  if (kind === 'countWhere' || kind === 'sum') {
    const lam = c.args[1] as Lambda
    const list = ex(c.args[0])
    const ek = elemKindOf(list, env)
    const e2 = bindElem(env, lam.param, ek)
    const setLam = (body: Expr): void => setArg(1, lambda(lam.param, body))
    return (
      <span className="dz-fbox dz-fstack">
        <span className="dz-frow">{kindSelect}
          {kind === 'sum' && sub('what to add up', lam.body, setLam, 'number', e2)}
          {kind === 'countWhere' && <ListSlot label={`${label}: list`} node={list} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} />}
        </span>
        {kind === 'sum' && (
          <span className="dz-frow"><span className="dz-fword">for each <strong>{lam.param}</strong> in</span>
            <ListSlot label={`${label}: list`} node={list} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} /></span>
        )}
        {kind === 'countWhere' && (
          <span className="dz-frow"><span className="dz-fword">that match</span>
            <CondInline label={`${label}: test`} node={lam.body} env={e2} ro={ro} onChange={setLam} />
            {!ro && <button type="button" className="dz-x dz-tap" aria-label="Count all of them instead" onClick={() => onChange(call('count', list))}><span aria-hidden="true">{'\u2715'}</span></button>}</span>
        )}
      </span>
    )
  }

  if (kind === 'at') {
    return (
      <span className="dz-fbox">{kindSelect}
        {sub('position', ex(c.args[1]), v => setArg(1, v))}
        <span className="dz-fword">of</span>
        <ListSlot label={`${label}: list`} node={ex(c.args[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} />
      </span>
    )
  }
  if (kind === 'indexOf') {
    return (
      <span className="dz-fbox">{kindSelect}
        {sub('what to find', ex(c.args[1]), v => setArg(1, v), 'any')}
        <span className="dz-fword">in</span>
        <ListSlot label={`${label}: list`} node={ex(c.args[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} />
      </span>
    )
  }
  return <span className="dz-fbox">{kindSelect}<Chip e={node} env={env} /></span>
}

/** One condition inside a formula, as a sentence (or words when it has none). */
export function CondInline({ node, env, onChange, ro, label }: { node: Expr; env: Env; onChange: (n: Expr) => void; ro: boolean; label: string }) {
  const starters = conditionStarters(env).filter(x => !x.disabled && x.make)
  return (
    <span className="dz-fcondin">
      {renderCond(node, env, onChange, ro, label) ?? <Chip e={node} env={env} />}
      {!ro && starters.length > 0 && (
        <select className="dz-sl dz-fchange" aria-label={`${label}: change the kind of test`} value="" onChange={e => { const st = starters.find(x => x.id === e.target.value); if (st?.make) onChange(st.make()) }}>
          <option value="">change the kind of test</option>
          {starters.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      )}
    </span>
  )
}

// ── Lists ────────────────────────────────────────────────────────────────────

type LKind = 'choice' | 'literal' | 'unary' | 'sortBy' | 'spaces' | 'filter' | 'map' | 'call' | 'without' | 'reverse' | 'take' | 'drop' | 'range' | 'chip'

function classifyList(n: Expr | Arg | undefined, env: Env): LKind {
  if (n === undefined || isLambda(n)) return 'chip'
  const k = keyOf(n)
  if (listChoices(env).some(c => keyOf(c.node) === k)) return 'choice'
  if (isRef(n)) return 'choice'
  if (isGet(n) && isRef(n.target)) return 'choice'
  if (isNodeExpr(n) && n.op === 'list') return 'literal'
  if (!isCall(n)) return 'chip'
  if (userCall(n, env)) return 'call'
  const a = n.args
  const lam = (i: number): boolean => a[i] !== undefined && isLambda(a[i])
  switch (n.fn) {
    case 'spaces': return a.length === 1 ? 'spaces' : 'chip'
    case 'filter': return a.length === 2 && lam(1) ? 'filter' : 'chip'
    case 'map': return a.length === 2 && lam(1) ? 'map' : 'chip'
    case 'without': return a.length === 2 ? 'without' : 'chip'
    case 'reverse': return a.length === 1 ? 'reverse' : 'chip'
    case 'take': return a.length === 2 ? 'take' : 'chip'
    case 'drop': return a.length === 2 ? 'drop' : 'chip'
    case 'range': return a.length === 2 ? 'range' : 'chip'
    case 'sortBy': return a.length === 2 && lam(1) ? 'sortBy' : 'chip'
    default: return n.fn in UNARY_LIST && a.length === 1 && !lam(0) ? 'unary' : 'chip'
  }
}

export const isList = (n: Expr | Arg | undefined, env: Env): boolean => classifyList(n, env) !== 'chip'

/** A list: a place, all players, every space of a board, the result of a calculation, or one of those narrowed down ("that match ..."). */
export function ListSlot({ label, node, env, onChange, ro, depth = 0 }: { label: string; node: Expr; env: Env; onChange: (n: Expr) => void; ro: boolean; depth?: number }) {
  const kind = classifyList(node, env)
  const choices = listChoices(env)
  const k = keyOf(node)
  const idx = kind === 'choice' ? choices.findIndex(c => keyOf(c.node) === k) : -1
  const boards = (env.def.boards ?? []).filter(b => b.id)
  const fns = (env.def.functions ?? []).filter(f => f.id)
  const ek = elemKindOf(node, env)
  const nest = depth < MAX_DEPTH
  const wrap = (make: (inner: Expr, nm: string, e2: Env) => Expr) => (): Expr => { const nm = freshName(env, NAME_BASE[ek]); return make(node, nm, bindElem(env, nm, ek)) }

  const value = kind === 'choice' ? (idx >= 0 ? `l:${idx}` : 'l:cur') : kind === 'unary' && isCall(node) ? `un:${node.fn}` : kind === 'call' && isCall(node) ? `call:${node.fn}` : kind === 'chip' ? 'chip' : `k:${kind}`
  const select = (
    <select className="dz-sl" aria-label={`${label}: kind`} value={value} disabled={ro} onChange={e => {
      const v = e.target.value
      if (v === 'chip' || v === 'l:cur') return
      if (v.startsWith('l:')) { onChange(choices[Number(v.slice(2))].node); return }
      if (v.startsWith('call:')) { const f = fns.find(x => x.id === v.slice(5)); if (f) onChange(call(f.id, ...f.params.map(() => 0 as Expr))); return }
      if (v.startsWith('un:')) { onChange(call(v.slice(3), ref(env.def.boards?.[0]?.id ?? 'me'))); return }
      if (v === 'k:sortBy') { onChange(wrap((inner, nm, e2) => call('sortBy', inner, lambda(nm, defaultBody(e2, nm, ek))))()); return }
      if (v === 'k:spaces') { onChange(call('spaces', ref(boards[0].id))); return }
      if (v === 'k:filter') { onChange(wrap((inner, nm, e2) => call('filter', inner, lambda(nm, formulaCondition(e2))))()); return }
      if (v === 'k:map') { onChange(wrap((inner, nm, e2) => call('map', inner, lambda(nm, defaultBody(e2, nm, ek))))()); return }
      if (v === 'k:take') onChange(call('take', node, 1))
      else if (v === 'k:drop') onChange(call('drop', node, 1))
      else if (v === 'k:reverse') onChange(call('reverse', node))
      else if (v === 'k:without') onChange(call('without', node, ref('me')))
      else if (v === 'k:range') onChange(call('range', 1, 3))
      else if (v === 'k:literal') onChange({ op: 'list', items: [1, 2] })
    }}>
      {kind === 'chip' && <option value="chip">{wordsOf(node, env).slice(0, 80)} (kept as it is)</option>}
      {kind === 'choice' && idx < 0 && <option value="l:cur">{wordsOf(node, env)}</option>}
      <optgroup label="Where the list comes from">
        {choices.map((c, i) => <option key={`${i}${keyOf(c.node)}`} value={`l:${i}`}>{c.label}</option>)}
        {boards.length > 0 && <option value="k:spaces">every space of a board</option>}
        {fns.map(f => <option key={f.id} value={`call:${f.id}`}>the result of {f.id}</option>)}
      </optgroup>
      {nest && kind !== 'chip' && (
        <optgroup label="Change a list">
          <option value="k:filter">only those that match a test</option>
          <option value="k:map">a value for each one</option>
          <option value="k:take">the first few</option>
          <option value="k:drop">all but the first few</option>
          <option value="k:reverse">in the opposite order</option>
          <option value="k:without">without one thing</option>
          <option value="k:sortBy">sorted by a value</option>
        </optgroup>
      )}
      <optgroup label="Look something up">{Object.entries(UNARY_LIST).map(([fn, lbl]) => <option key={fn} value={`un:${fn}`}>{lbl}</option>)}</optgroup>
      <optgroup label="Made up"><option value="k:range">the numbers from one to another</option><option value="k:literal">a list I write out</option></optgroup>
    </select>
  )
  const inner = (n: Arg | undefined): Expr => ex(n)
  const sub = (name: string, n: Expr, put: (v: Expr) => void, e2: Env = env): ReactNode => <ListSlot label={`${label}: ${name}`} node={n} env={e2} ro={ro} depth={depth + 1} onChange={put} />

  if (kind === 'literal' && isNodeExpr(node) && node.op === 'list') {
    const items = node.items
    const setItems = (next: Expr[]): void => onChange({ ...node, items: next })
    return (
      <span className="dz-fbox dz-fstack">
        <span className="dz-frow">{select}<span className="dz-fword">{items.length === 0 ? 'with nothing in it' : 'with, in order:'}</span></span>
        {items.map((it, i) => (
          <span key={i} className="dz-frow">
            <span className="dz-fword">{i + 1}.</span>
            <FormulaSlot label={`${label}: item ${i + 1}`} node={it} env={env} ro={ro} mode="any" depth={depth + 1} onChange={v => setItems(items.map((x, j) => (j === i ? v : x)))} />
            {!ro && <button type="button" className="dz-x dz-tap" aria-label={`Remove item ${i + 1}`} onClick={() => setItems(items.filter((_, j) => j !== i))}><span aria-hidden="true">{'\u2715'}</span></button>}
          </span>
        ))}
        {!ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setItems([...items, 0])}>Add an item</button>}
      </span>
    )
  }
  if (!isCall(node) || kind === 'choice' || kind === 'chip') {
    return <span className="dz-fbox">{select}{kind === 'chip' && <Chip e={node} env={env} />}</span>
  }
  const a = node.args
  const setArg = (i: number, v: Arg): void => onChange({ ...node, args: a.map((x, j) => (j === i ? v : x)) })

  switch (kind) {
    case 'filter': case 'map': {
      const lam = a[1] as Lambda
      const e2 = bindElem(env, lam.param, elemKindOf(a[0], env))
      const setBody = (b: Expr): void => setArg(1, lambda(lam.param, b))
      return (
        <span className="dz-fbox dz-fstack dz-flist">
          {kind === 'filter'
            ? <>
              <span className="dz-frow"><span className="dz-fword">all {NOUN[elemKindOf(a[0], env)]} in</span>{sub('which list', inner(a[0]), v => setArg(0, v))}</span>
              <span className="dz-frow"><span className="dz-fword">that match</span><CondInline label={`${label}: test`} node={lam.body} env={e2} ro={ro} onChange={setBody} />
                {!ro && <button type="button" className="dz-x dz-tap" aria-label="Use the whole list, not only those that match" onClick={() => onChange(inner(a[0]))}><span aria-hidden="true">{'\u2715'}</span></button>}</span>
            </>
            : <>
              <span className="dz-frow"><FormulaSlot label={`${label}: value`} node={lam.body} env={e2} ro={ro} mode="any" depth={depth + 1} onChange={setBody} /></span>
              <span className="dz-frow"><span className="dz-fword">for each <strong>{lam.param}</strong> in</span>{sub('which list', inner(a[0]), v => setArg(0, v))}
                {!ro && <button type="button" className="dz-x dz-tap" aria-label="Use the list itself" onClick={() => onChange(inner(a[0]))}><span aria-hidden="true">{'\u2715'}</span></button>}</span>
            </>}
        </span>
      )
    }
    case 'spaces': return <span className="dz-fbox">{select}<PickBoard label={label} node={inner(a[0])} env={env} ro={ro} onChange={v => setArg(0, v)} /></span>
    case 'call': {
      const uc = userCall(node, env)
      if (!uc) return <span className="dz-fbox">{select}</span>
      return (
        <span className="dz-fbox">{select}
          {uc.params.length > 0 && <span className="dz-fword">for</span>}
          {uc.params.map((nm, i) => <span key={nm} className="dz-callarg"><span className="dz-callarg-name">{nm}:</span><FormulaSlot label={`${label}: input ${nm}`} node={inner(a[i])} env={env} ro={ro} mode="any" depth={depth + 1} onChange={v => setArg(i, v)} /></span>)}
        </span>
      )
    }
    case 'without': return <span className="dz-fbox">{sub('list', inner(a[0]), v => setArg(0, v))}{select}<FormulaSlot label={`${label}: leave out`} node={inner(a[1])} env={env} ro={ro} mode="any" depth={depth + 1} onChange={v => setArg(1, v)} /></span>
    case 'unary': return <span className="dz-fbox">{select}<FormulaSlot label={`${label}: input`} node={inner(a[0])} env={env} ro={ro} mode="any" depth={depth + 1} onChange={v => setArg(0, v)} /></span>
    case 'sortBy': {
      const lam = a[1] as Lambda
      return (
        <span className="dz-fbox dz-fstack dz-flist">
          <span className="dz-frow">{sub('list', inner(a[0]), v => setArg(0, v))}<span className="dz-fword">sorted, smallest first, by <strong>{lam.param}</strong>{"\u2019"}s</span></span>
          <span className="dz-frow"><FormulaSlot label={`${label}: what to sort by`} node={lam.body} env={bindElem(env, lam.param, elemKindOf(a[0], env))} ro={ro} depth={depth + 1} onChange={v => setArg(1, lambda(lam.param, v))} />
            {!ro && <button type="button" className="dz-x dz-tap" aria-label="Use the list unsorted" onClick={() => onChange(inner(a[0]))}><span aria-hidden="true">{'\u2715'}</span></button>}</span>
        </span>
      )
    }
    case 'reverse': return <span className="dz-fbox">{sub('list', inner(a[0]), v => setArg(0, v))}{select}</span>
    case 'take': case 'drop': return <span className="dz-fbox">{select}<FormulaSlot label={`${label}: how many`} node={inner(a[1])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(1, v)} /><span className="dz-fword">of</span>{sub('list', inner(a[0]), v => setArg(0, v))}</span>
    case 'range': return <span className="dz-fbox">{select}<FormulaSlot label={`${label}: from`} node={inner(a[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} /><span className="dz-fword">to</span><FormulaSlot label={`${label}: to`} node={inner(a[1])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(1, v)} /></span>
    default: return <span className="dz-fbox">{select}</span>
  }
}

function PickBoard({ label, node, env, onChange, ro }: { label: string; node: Expr; env: Env; onChange: (n: Expr) => void; ro: boolean }) {
  const boards = (env.def.boards ?? []).filter(b => b.id)
  const cur = isRef(node) ? node.name : ''
  return (
    <select className="dz-sl" aria-label={`${label}: board`} value={cur} disabled={ro} onChange={e => onChange(ref(e.target.value))}>
      {!boards.some(b => b.id === cur) && <option value={cur}>{cur || '(choose a board)'}</option>}
      {boards.map(b => <option key={b.id} value={b.id}>{b.label || b.id}</option>)}
    </select>
  )
}


/** What kind of thing a "remember" step holds, so later steps can offer it where that kind is wanted. */
export function rememberOf(name: string, v: Expr, env: Env): Remembered {
  if (isCall(v) && v.args.length >= 1 && !isLambda(v.args[0])) {
    if (v.fn === 'top') return { name, kind: 'piece' }
    if (v.fn === 'first' || v.fn === 'last' || v.fn === 'at') {
      const ek = elemKindOf(v.args[0], env)
      return ek === 'unknown' ? { name, kind: 'number' } : { name, kind: ek }
    }
  }
  const lk = classifyList(v, env)
  if (lk === 'chip') return { name, kind: 'number' }
  if (lk === 'choice') return listChoices(env).some(c => keyOf(c.node) === keyOf(v)) ? { name, kind: 'list', elem: elemKindOf(v, env) } : { name, kind: 'number' }
  if (lk === 'call' && elemKindOf(v, env) === 'unknown') return { name, kind: 'number' }
  return { name, kind: 'list', elem: elemKindOf(v, env) }
}

/** Is this node a list (and not a single value or thing)? */
export function isListValue(n: Expr | Arg | undefined, env: Env): boolean {
  if (n === undefined) return false
  const lk = classifyList(n, env)
  if (lk === 'chip') return false
  if (lk === 'choice') return listChoices(env).some(c => keyOf(c.node) === keyOf(n))
  if (lk === 'call') return elemKindOf(n, env) !== 'unknown'
  return true
}

export const defaultListNode = (env: Env): Expr => defaultList(env)
