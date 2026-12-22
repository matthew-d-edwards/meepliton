// A formula as a sentence you build with menus: a number, two things added, the smallest of a list, how many pieces are in a place,
// the total of a value over a list, a value of a thing, the result of a calculation, "if ... then ... otherwise ...". Every part is a
// menu or a slot, in plain words. A part this file does not know is shown in words and kept exactly as it is.
import { ReactNode, useContext } from 'react'
import { FoldItem } from './fold'
import type { Expr, Lambda } from '../../../../engine/types'
import { Arg, call, get, isBin, isNothing, isCall, isGet, isLambda, isLit, isNot, isRef, keyOf, lambda, lit, ref, bin } from './ast'
import { freshName } from './objectMenu'
import { Choice, DeclaredChoices, Env, callArgsFor, inputKindsOf, Expect, Remembered, boardChoices, isPiecePick, choiceLabel, choicesFor, declaredChoices, describe, isPlaceNode, knownProps, litOrNumber, playerish, userCall, valueNameOf } from './env'
import { MessageEditor, readMessage } from './LogMessage'
import { Blank, PATTERNS, PATTERN_BY_ID, Pattern, directionWord, directionsOfBoard, leadWords, readPattern, startPattern } from './patterns'
import { pickClass } from './picks'
import { printArith } from './arith'
import { DraftInput, NumberBox, ValueChips } from './Slots'
import { PickerButton } from '../Picker'
import { WhoChip } from './Who'
import { bareWords, directWho } from './who'
import {
  ARITH_OPS, Elem, OP_LABEL, SlotItem, SlotType, UNARY, UNARY_LIST, bindElem, callWants, childWants, currentItemId, elemKindOf, elemOfType, leafId, listChoices, makeByCount, readByCount,
  headingOf, newEntries, opId, slotItems, thingItem, typeOf, typeOfElem, writeByCount,
} from './slotTypes'
import { Chip, CondLines } from './Steps'
import { isTextish, sayExpr, spaced } from './words'
import './formula.css'

export { bindElem, elemKindOf, listChoices }

export type FKind =
  | 'num' | 'lit' | 'bool' | 'nothing' | 'leaf' | 'arith' | 'min' | 'max' | 'minList' | 'maxList' | 'sumList' | 'count' | 'countTest' | 'sum'
  | 'prop' | 'call' | 'cond' | 'test' | 'text' | 'first' | 'last' | 'at' | 'indexOf' | 'unary' | 'distance' | 'by' | 'pattern' | 'join' | 'list' | 'chip'

export type FMode = 'number' | 'any'

const COMPARE_OPS = ['==', '!=', '<', '<=', '>', '>=', '&&', '||']
const MAX_DEPTH = 4
const isNodeExpr = (n: unknown): n is Exclude<Expr, string | number | boolean | null> => typeof n === 'object' && n !== null && 'op' in (n as object)
const ex = (a: Arg | undefined): Expr => a as Expr
const wordsOf = (n: Expr | Arg, env: Env): string => describe(n, env) ?? sayExpr(n, env)

// ── Lists: what kind of thing a list holds (see slotTypes.ts) ────────────────

const NOUN: Record<Elem, string> = { player: 'players', place: 'spaces', piece: 'pieces', unknown: 'items' }
const NAME_BASE: Record<Elem, string> = { player: 'p', place: 's', piece: 'c', unknown: 'x' }

/** A first test to edit: "<something> is at least 1", where the something is the first value to hand. */
export function formulaCondition(env: Env): Expr {
  // "Only those that…" over spaces starts as "that space is empty": the test a space is asked most.
  const sp = env.placeVars?.[env.placeVars.length - 1]
  if (sp !== undefined) return isNothing(ref(sp))
  const first = leafChoices(env, 'any')[0]?.node
  if (first !== undefined && typeOf(first, env) === 'bool') return bin('==', first, true)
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
    if (readPattern(n)?.pattern.menu) return 'pattern'
    const lam = (i: number): boolean => a[i] !== undefined && isLambda(a[i])
    switch (n.fn) {
      // One word, two shapes: min(a, b) or min(list); count(list) or count(list, test); sum(list) or sum(list, value).
      case 'min': case 'max': return a.length === 2 && !lam(0) && !lam(1) ? n.fn : a.length === 1 && !lam(0) ? (n.fn === 'min' ? 'minList' : 'maxList') : 'chip'
      case 'count': return a.length === 1 && !lam(0) ? 'count' : a.length === 2 && lam(1) ? 'countTest' : 'chip'
      case 'sum': return a.length === 1 && !lam(0) ? 'sumList' : a.length === 2 && lam(1) ? 'sum' : 'chip'
      case 'first': case 'last': return a.length === 1 && !lam(0) ? n.fn : 'chip'
      case 'at': return a.length === 2 && !lam(0) && !lam(1) ? 'at' : 'chip'
      case 'indexOf': return a.length === 2 && !lam(0) && !lam(1) ? 'indexOf' : 'chip'
      case 'str': return readMessage(n) ? 'text' : 'chip'
      case 'minBy': case 'maxBy': return a.length === 2 && !lam(0) && lam(1) ? 'by' : 'chip'
      case 'join': return a.length === 2 && !lam(0) && !lam(1) ? 'join' : 'chip'
      case 'distance': return (a.length === 2 || (a.length === 3 && lam(2))) && !lam(0) && !lam(1) ? 'distance' : 'chip'
      case 'any': case 'all': case 'contains': case 'containsText': case 'startsWith': case 'endsWith': case 'has': return mode === 'any' ? 'test' : 'chip'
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
  return k === 'num' || k === 'leaf' || k === 'arith' || k === 'prop' || k === 'call' || k === 'count' || k === 'countTest' || k === 'sum' || k === 'cond' ? cur : 0
}

function listOver(env: Env, k: Elem, list: Expr, body: (name: string, e2: Env) => Expr): Expr {
  const name = freshName(env, NAME_BASE[k])
  return call('map', list, lambda(name, body(name, bindElem(env, name, k))))
}

/** The node each way of working something out starts as (the words and the slots that offer it are the BUILDERS table in slotTypes.ts). */
function makers(env: Env): Record<string, (cur: Expr) => Expr> {
  const L = defaultList(env)
  const k = elemKindOf(L, env)
  const defThing = (): Expr => (env.params.find(p => isPiecePick(p, env)) ? ref(env.params.find(p => isPiecePick(p, env))?.name ?? '') : choicesFor(env, 'player')[0]?.node ?? ref('me'))
  const defProp = (t: Expr): string => (playerish(t, env) ? env.def.vars.find(v => v.scope === 'player' && v.compute === undefined)?.id ?? 'name' : [...knownProps(env.def).keys()][0] ?? 'id')
  const byBody = (fn: string) => (): Expr => { const nm = freshName(env, NAME_BASE[k]); return call(fn, L, lambda(nm, defaultBody(bindElem(env, nm, k), nm, k))) }
  const out: Record<string, (cur: Expr) => Expr> = {
    num: () => 1, lit: () => lit(''), bool: () => true, nothing: () => null, text: () => bin('+', lit('Words '), call('str', 1)),
    min: cur => call('min', aNumber(cur, env), 0), max: cur => call('max', aNumber(cur, env), 0),
    count: () => call('count', L), sum: byBody('sum'),
    prop: () => { const t = defThing(); return get(t, defProp(t)) },
    first: () => call('first', L), last: () => call('last', L), at: () => call('at', L, 0), indexOf: () => call('indexOf', L, defThing()),
    list: () => L, minBy: byBody('minBy'), maxBy: byBody('maxBy'), join: () => call('join', L, lit(', ')),
    distance: () => call('distance', defThing(), defThing()), cond: cur => ({ op: 'cond', if: formulaCondition(env), then: aNumber(cur, env), else: 0 }), test: () => formulaCondition(env),
  }
  for (const p of PATTERNS) if (p.menu) out[p.id] = cur => startPattern(p.id, env, cur)
  for (const o of ARITH_OPS) out[`op:${o.op}`] = cur => bin(o.op, aNumber(cur, env), 1)
  for (const fn of Object.keys(UNARY)) out[`un:${fn}`] = cur => call(fn, fn === 'abs' ? aNumber(cur, env) : defThing())
  // A calculation with one input, in a move that has exactly one thing picked, is given that pick.
  const only = env.params.filter(p => pickClass(p) === 'one' && !p.numeric)
  for (const f of (env.def.functions ?? []).filter(x => x.id)) out[`call:${f.id}`] = cur => call(f.id, ...f.params.map((_, i) => (isCall(cur) && cur.fn === f.id && cur.args[i] !== undefined && !isLambda(cur.args[i]) ? ex(cur.args[i]) : callArgsFor(env, f)[i] !== 0 ? callArgsFor(env, f)[i] : f.params.length === 1 && only.length === 1 ? ref(only[0].name) : 0 as Expr)))
  return out
}

const KIND_OF_OPTION: Partial<Record<FKind, string>> = {
  num: 'num', lit: 'lit', bool: 'bool', nothing: 'nothing', text: 'text', min: 'min', max: 'max', minList: 'min', maxList: 'max', sumList: 'sum', count: 'count', countTest: 'count',
  sum: 'sum', distance: 'distance', list: 'list', join: 'join', prop: 'prop', first: 'first', last: 'last', at: 'at', indexOf: 'indexOf', cond: 'cond', test: 'test',
}

// ── The slot ─────────────────────────────────────────────────────────────────

interface FProps {
  label: string; node: Expr; env: Env; onChange: (n: Expr) => void; ro: boolean; mode?: FMode; depth?: number
  /** What the slot needs. Absent: a number when `mode` is number, else what the node already is. */
  want?: SlotType
  /** This slot is the value of a test and `left` is its subject: the subject says what the value can be. */
  left?: Expr
}

type PropValue = string | number | boolean

/** The values a subject can take, when they are known: a declared choice, or the values a piece column has in the game. */
function valueHint(left: Expr | undefined, env: Env): { values: PropValue[]; declared: DeclaredChoices | null } {
  const own = valueNameOf(left)
  const prop = (own === 'new' || own === 'old') && env.watchName ? env.watchName : own
  const declared = prop ? declaredChoices(env.def, prop) : null
  const values = declared ? declared.values : own && isGet(left) && prop ? knownProps(env.def).get(prop) ?? [] : []
  return { values, declared }
}

/** Words for one kind of working out, shown on the slot's button. */
function opWords(value: string, env: Env, node: Expr): string {
  if (value.startsWith('call:')) return spaced(value.slice(5))
  const w = (OP_LABEL[value] ?? wordsOf(node, env)).replace(/\u2026$/, '')
  if (value === 'count' && isCall(node) && node.args.length > 0) return `how many ${NOUN[elemKindOf(node.args[0], env)]} are in`
  return w
}

/** One formula, as a short menu of what it can be and the slots that kind needs. */
export function FormulaSlot(p: FProps) {
  const fold = useContext(FoldItem)
  return fold && isRef(p.node, fold.name) ? <>{fold.each}</> : <FormulaBody {...p} />
}

function FormulaBody({ label, node, env, onChange, ro, mode = 'number', depth = 0, want, left }: FProps) {
  const kind = classify(node, env, mode)
  const make = makers(env)
  const leaves = leafChoices(env, mode)
  const nk = keyOf(node)
  const leafIdx = kind === 'leaf' ? leaves.findIndex(c => keyOf(c.node) === nk) : -1
  const nodeType = typeOf(node, env)
  const slotWant: SlotType = left !== undefined ? typeOf(left, env) : want ?? (mode === 'number' ? 'number' : nodeType === 'any' ? 'any' : nodeType)
  const sub = (name: string, n: Expr, put: (v: Expr) => void, m: FMode = 'number', e2: Env = env, w?: SlotType): ReactNode => (
    <FormulaSlot label={`${label}: ${name}`} node={n} env={e2} ro={ro} mode={m} want={w} depth={depth + 1} onChange={put} />
  )

  // Two things combined: shown inside brackets when it sits inside something else.
  if (kind === 'arith' && isBin(node) && printArith(node, env) === null) {
    const b = node
    return (
      <span className="dz-fgroup" role="group" aria-label={`${label}: calculation`}>
        {depth > 0 && <span className="dz-fparen" aria-hidden="true">(</span>}
        {sub('first number', b.left, v => onChange({ ...b, left: v }), 'number', env, 'number')}
        <select className="dz-sl" aria-label={`${label}: how they combine`} value={b.operator} disabled={ro} onChange={e => {
          if (e.target.value === 'left') onChange(b.left); else if (e.target.value === 'right') onChange(b.right); else onChange({ ...b, operator: e.target.value })
        }}>
          {ARITH_OPS.map(o => <option key={o.op} value={o.op}>{o.label}</option>)}
          <option value="left">(keep only the first part)</option>
          <option value="right">(keep only the second part)</option>
        </select>
        {sub('second number', b.right, v => onChange({ ...b, right: v }), 'number', env, 'number')}
        {depth > 0 && <span className="dz-fparen" aria-hidden="true">)</span>}
      </span>
    )
  }

  const byCount = kind === 'cond' ? readByCount(node) : null
  const value = kind === 'leaf' ? (leafIdx >= 0 ? `l:${leafIdx}` : 'l:cur')
    : byCount ? 'byCount'
      : kind === 'call' && isCall(node) ? `call:${node.fn}`
        : kind === 'unary' && isCall(node) ? `un:${node.fn}`
          : kind === 'by' && isCall(node) ? node.fn
            : kind === 'pattern' ? readPattern(node)?.pattern.id ?? 'chip'
            : kind === 'chip' ? 'chip' : KIND_OF_OPTION[kind] ?? 'chip'
  const open = depth < MAX_DEPTH

  const hint = left !== undefined ? valueHint(left, env) : { values: [] as PropValue[], declared: null }
  const items = slotItems(env, slotWant, { allow: op => open || ['num', 'lit', 'bool'].includes(op), like: left })
    .map(it => (it.op === 'lit' && hint.values.length > 0 ? { ...it, label: 'a particular one' } : it))
  const opKind: string | null = kind === 'leaf' || kind === 'chip' ? null : value
  const curId = currentItemId(items, node, opKind === null ? null : opKind.startsWith('l:') ? null : opKind)
  const curItem = items.find(i => i.id === curId)
  const pick = (it: SlotItem): void => {
    if (it.node !== undefined) { onChange(it.node); return }
    if (it.op === 'byCount') { onChange(makeByCount(env, typeof node === 'number' ? node : 1)); return }
    const mk = it.op === undefined ? undefined : make[it.op]
    if (mk) onChange(mk(node))
  }
  const text = kind === 'nothing' && ['piece', 'place', 'space', 'player', 'number', 'list'].includes(slotWant) ? 'Choose'
    : kind === 'leaf' ? curItem?.label ?? (leafIdx >= 0 ? leaves[leafIdx].label : wordsOf(node, env))
    : kind === 'chip' ? `${wordsOf(node, env).slice(0, 80)} (kept as it is)`
      : kind === 'unary' && isCall(node) && UNARY[node.fn] ? UNARY[node.fn].words
        : kind === 'pattern' && readPattern(node) ? leadWords(readPattern(node)!.pattern, readPattern(node)!.blanks)
        : curItem?.label.replace(/\u2026$/, '') ?? opWords(value, env, node)
  const owned = kind === 'leaf' && directWho(node) !== null
  const menu = (small: boolean): ReactNode => (
    <>
      {owned && !small && <WhoChip node={node} label={label} ro={ro} onChange={onChange} />}
      <PickerButton label={label} text={owned && !small ? bareWords(text) : text} small={small} items={items} currentId={curId} ro={ro} onPick={pick} />
    </>
  )
  const kindMenu = menu(false)

  // When every part is a number or a name, it is one box of text: "Your score \u00D7 2 + 1".
  if (kind === 'arith' && isBin(node)) return <span className="dz-fbox"><NumberBox label={label} node={node} env={env} ro={ro} onChange={onChange} />{menu(true)}</span>

  switch (kind) {
    case 'num': {
      const cur = String(node)
      if (hint.values.length > 0) return <span className="dz-fbox">{valueChoice(label, hint.values, hint.declared, cur, v => onChange(toValueNode(v, hint.values)), ro)}{menu(true)}</span>
      return <span className="dz-fbox"><NumberBox label={label} node={node} env={env} ro={ro} onChange={onChange} />{menu(true)}</span>
    }
    case 'lit': {
      const cur = isLit(node) ? node.value : ''
      if (hint.values.length > 0) return <span className="dz-fbox">{valueChoice(label, hint.values, hint.declared, cur, v => onChange(toValueNode(v, hint.values)), ro)}{menu(true)}</span>
      return <span className="dz-fbox"><DraftInput label={label} value={cur} disabled={ro} onCommit={v => onChange(slotWant === 'number' || slotWant === 'any' ? litOrNumber(v) : lit(v))} />{menu(true)}</span>
    }
    case 'bool': return (
      <span className="dz-fbox">
        <ValueChips label={label} values={[{ id: 'yes', label: 'yes' }, { id: 'no', label: 'no' }]} current={node === true ? 'yes' : 'no'} disabled={ro} onPick={id => onChange(id === 'yes')} />
        {menu(true)}
      </span>
    )
    case 'nothing': case 'leaf': return <span className="dz-fbox">{kindMenu}</span>
    case 'list': return <span className="dz-fbox dz-fstack">{kindMenu}<ListSlot label={`${label}: list`} node={node} env={env} ro={ro} depth={depth + 1} onChange={onChange} /></span>
    case 'chip': return <span className="dz-fbox">{kindMenu}<Chip e={node} env={env} /></span>
    case 'text': return <span className="dz-fbox">{kindMenu}<MessageEditor node={node} env={env} ro={ro} onChange={onChange} /></span>
    case 'test': return <span className="dz-fbox">{kindMenu}<CondLines inline expr={node} env={env} ro={ro} optional={false} onChange={v => onChange(v as Expr)} /></span>
    default: break
  }
  if (!isNodeExpr(node)) return <span className="dz-fbox">{kindMenu}</span>

  if (kind === 'cond' && node.op === 'cond' && byCount) {
    const last = byCount.rows[byCount.rows.length - 1].count
    const consecutive = byCount.rows.every((r, i) => i === 0 || r.count === byCount.rows[i - 1].count + 1)
    const write = (rows: typeof byCount.rows, rest: Expr): void => onChange(writeByCount({ rows, rest }))
    return (
      <span className="dz-fbox dz-fstack dz-bycount">
        <span className="dz-frow">{kindMenu}
          {!ro && <button type="button" className="dz-x dz-tap" aria-label={`${label}: the same for any number of players`} title={`${label}: the same for any number of players`} onClick={() => onChange(byCount.rows[0].value)}><span aria-hidden="true">{'\u2715'}</span></button>}</span>
        {byCount.rows.map((r, i) => (
          <span key={r.count} className="dz-frow"><span className="dz-fword dz-bycount-k">{r.count} players</span>
            {sub(`${r.count} players`, r.value as Expr, v => write(byCount.rows.map((x, j) => (j === i ? { ...x, value: v } : x)), byCount.rest), mode, env, slotWant)}</span>
        ))}
        <span className="dz-frow"><span className="dz-fword dz-bycount-k">{consecutive ? `${last + 1}+ players` : 'other counts'}</span>
          {sub('other counts', byCount.rest, v => write(byCount.rows, v), mode, env, slotWant)}</span>
      </span>
    )
  }

  if (kind === 'cond' && node.op === 'cond') {
    const c = node
    return (
      <span className="dz-fbox dz-fstack">
        <span className="dz-frow">{kindMenu}<CondLines inline expr={c.if} env={env} ro={ro} optional={false} onChange={v => onChange({ ...c, if: v as Expr })} /></span>
        <span className="dz-frow"><span className="dz-fword">then</span>{sub('answer when true', c.then, v => onChange({ ...c, then: v }), mode, env, slotWant)}</span>
        <span className="dz-frow"><span className="dz-fword">otherwise</span>{sub('answer when not true', c.else, v => onChange({ ...c, else: v }), mode, env, slotWant)}</span>
      </span>
    )
  }

  if (isGet(node)) {
    const g = node
    const player = playerish(g.target, env)
    const props = player ? [...env.def.vars.filter(v => v.scope === 'player').map(v => v.id), 'name', 'seat'] : [...knownProps(env.def).keys(), 'id', 'kind']
    const list = Array.from(new Set(props.includes(g.prop) ? props : [g.prop, ...props]))
    const things: Choice[] = [...choicesFor(env, 'player'), ...choicesFor(env, 'piece'), ...choicesFor(env, 'place')]
    const k = keyOf(g.target)
    const tl = things.some(c => keyOf(c.node) === k) ? things : [{ node: g.target, label: wordsOf(g.target, env) }, ...things]
    const propItems: SlotItem[] = list.map((p, i) => ({ id: `p:${p}`, label: env.def.vars.find(v => v.id === p)?.label || p, group: 'Values', rank: i, op: `p:${p}` }))
    const thingItems: SlotItem[] = tl.map((c, i) => ({ id: leafId(c.node), label: c.label, group: headingOf(c.node, env).heading, rank: i, node: c.node }))
    return (
      <span className="dz-fbox">{kindMenu}
        <PickerButton label={`${label}: which value`} text={propItems.find(i => i.id === `p:${g.prop}`)?.label ?? g.prop} items={propItems} currentId={`p:${g.prop}`} ro={ro} onPick={it => onChange({ ...g, prop: it.id.slice(2) })} />
        <span className="dz-fword">of</span>
        <PickerButton label={`${label}: of which thing`} text={tl.find(c => keyOf(c.node) === k)?.label ?? wordsOf(g.target, env)} items={thingItems} currentId={leafId(g.target)} ro={ro} onPick={it => it.node !== undefined && onChange({ ...g, target: it.node })} />
      </span>
    )
  }

  if (!isCall(node)) return <span className="dz-fbox">{kindMenu}<Chip e={node} env={env} /></span>
  const c = node
  const setArg = (i: number, v: Arg): void => onChange({ ...c, args: c.args.map((x, j) => (j === i ? v : x)) })
  const cw = childWants(c, env)

  if (kind === 'min' || kind === 'max') {
    return (
      <span className="dz-fbox">{kindMenu}
        {sub('first', ex(c.args[0]), v => setArg(0, v), 'number', env, 'number')}
        <span className="dz-fword">and</span>
        {sub('second', ex(c.args[1]), v => setArg(1, v), 'number', env, 'number')}
        {!ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => {
          const L = defaultList(env); const k = elemKindOf(L, env)
          onChange(call(kind, listOver(env, k, L, (nm, e2) => defaultBody(e2, nm, k))))
        }}>of a list instead</button>}
      </span>
    )
  }

  if (kind === 'by' && isCall(node)) {
    const lam = c.args[1] as Lambda
    const ek = elemKindOf(c.args[0], env)
    return (
      <span className="dz-fbox dz-fstack">
        <span className="dz-frow">{kindMenu}<span className="dz-fword">in</span><ListSlot label={`${label}: list`} node={ex(c.args[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} /></span>
        <span className="dz-frow"><span className="dz-fword">judged by <strong>{lam.param}</strong>{"\u2019"}s</span>
          <FormulaSlot label={`${label}: what to compare`} node={lam.body} env={bindElem(env, lam.param, ek)} ro={ro} depth={depth + 1} onChange={v => setArg(1, lambda(lam.param, v))} /></span>
      </span>
    )
  }
  if (kind === 'pattern') {
    const r = readPattern(node)
    return r ? <PatternSlot label={label} pattern={r.pattern} blanks={r.blanks} env={env} ro={ro} depth={depth} lead={kindMenu} onChange={onChange} /> : <span className="dz-fbox">{kindMenu}</span>
  }
  if (kind === 'join') {
    return (
      <span className="dz-fbox">{kindMenu}
        <ListSlot label={`${label}: list`} node={ex(c.args[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} />
        <span className="dz-fword">with</span>{sub('between', ex(c.args[1]), v => setArg(1, v), 'any', env, 'text')}<span className="dz-fword">between</span>
      </span>
    )
  }
  if (kind === 'unary') {
    const after = UNARY[c.fn]?.after
    return <span className="dz-fbox">{kindMenu}{sub('input', ex(c.args[0]), v => setArg(0, v), 'any', env, cw[0])}{after && <span className="dz-fword">{after}</span>}</span>
  }
  if (kind === 'distance') {
    const lam = c.args[2] !== undefined && isLambda(c.args[2]) ? c.args[2] : null
    const e2 = lam ? bindElem(env, lam.param, 'piece') : env
    return (
      <span className="dz-fbox dz-fstack">
        <span className="dz-frow">{kindMenu}{sub('from', ex(c.args[0]), v => setArg(0, v), 'any', env, 'space')}<span className="dz-fword">to</span>{sub('to', ex(c.args[1]), v => setArg(1, v), 'any', env, 'space')}
          {!lam && !ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onChange(call('distance', c.args[0], c.args[1], lambda(freshName(env, 'l'), 1)))}>give each step a cost</button>}</span>
        {lam && (
          <span className="dz-frow"><span className="dz-fword">each step along a link <strong>{lam.param}</strong> costs</span>
            <FormulaSlot label={`${label}: cost of a step`} node={lam.body} env={e2} ro={ro} depth={depth + 1} onChange={v => setArg(2, lambda(lam.param, v))} />
            {!ro && <button type="button" className="dz-x dz-tap" aria-label="Count every step as one instead" title="Count every step as one instead" onClick={() => onChange(call('distance', c.args[0], c.args[1]))}><span aria-hidden="true">{'\u2715'}</span></button>}</span>
        )}
      </span>
    )
  }
  if (kind === 'call') {
    const uc = userCall(c, env)
    if (!uc) return <span className="dz-fbox">{kindMenu}</span>
    return (
      <span className="dz-fbox">{kindMenu}
        {uc.params.length > 0 && <span className="dz-fword">for</span>}
        {uc.params.map((nm, i) => (
          <span key={nm} className="dz-callarg">{argName(nm)}{sub(`input ${nm}`, ex(c.args[i]), v => setArg(i, v), 'any', env, inputWant(env, uc.fn, nm))}</span>
        ))}
      </span>
    )
  }

  if (kind === 'count' || kind === 'minList' || kind === 'maxList' || kind === 'sumList' || kind === 'first' || kind === 'last') {
    return (
      <span className="dz-fbox dz-fstack"><span className="dz-frow">{kindMenu}
        <ListSlot label={`${label}: list`} node={ex(c.args[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} /></span>
        {kind === 'count' && !ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => {
          const nm = freshName(env, NAME_BASE[elemKindOf(c.args[0], env)])
          onChange(call('count', c.args[0], lambda(nm, formulaCondition(bindElem(env, nm, elemKindOf(c.args[0], env))))))
        }}>only those that match a test</button>}
        {(kind === 'minList' || kind === 'maxList') && !ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onChange(call(kind === 'minList' ? 'min' : 'max', 0, 0))}>of two numbers instead</button>}
      </span>
    )
  }

  if (kind === 'countTest' || kind === 'sum') {
    const lam = c.args[1] as Lambda
    const list = ex(c.args[0])
    const ek = elemKindOf(list, env)
    const e2 = bindElem(env, lam.param, ek)
    const setLam = (body: Expr): void => setArg(1, lambda(lam.param, body))
    return (
      <span className="dz-fbox dz-fstack">
        <span className="dz-frow">{kindMenu}
          {kind === 'sum' && sub('what to add up', lam.body, setLam, 'number', e2, 'number')}
          {kind === 'countTest' && <ListSlot label={`${label}: list`} node={list} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} />}
        </span>
        {kind === 'sum' && (
          <span className="dz-frow"><span className="dz-fword">for each <strong>{lam.param}</strong> in</span>
            <ListSlot label={`${label}: list`} node={list} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} /></span>
        )}
        {kind === 'countTest' && (
          <span className="dz-frow"><span className="dz-fword">that match</span>
            <CondLines inline expr={lam.body} env={e2} ro={ro} optional={false} onChange={v => setLam(v as Expr)} />
            {!ro && <button type="button" className="dz-x dz-tap" aria-label="Count all of them instead" title="Count all of them instead" onClick={() => onChange(call('count', list))}><span aria-hidden="true">{'\u2715'}</span></button>}</span>
        )}
      </span>
    )
  }

  if (kind === 'at') {
    return (
      <span className="dz-fbox">{kindMenu}
        {sub('position', ex(c.args[1]), v => setArg(1, v), 'number', env, 'number')}
        <span className="dz-fword">of</span>
        <ListSlot label={`${label}: list`} node={ex(c.args[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} />
      </span>
    )
  }
  if (kind === 'indexOf') {
    return (
      <span className="dz-fbox">{kindMenu}
        {sub('what to find', ex(c.args[1]), v => setArg(1, v), 'any', env, cw[1])}
        <span className="dz-fword">in</span>
        <ListSlot label={`${label}: list`} node={ex(c.args[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} />
      </span>
    )
  }
  return <span className="dz-fbox">{kindMenu}<Chip e={node} env={env} /></span>
}

/** The name of one input of a calculation, when it is a word; a bare letter says nothing, so only its slot shows. */
const argName = (nm: string): ReactNode => (nm.length > 1 ? <span className="dz-callarg-name">{spaced(nm)}</span> : null)

const toValueNode = (raw: string, values: PropValue[]): Expr => { const v = values.find(x => String(x) === raw); return typeof v === 'number' || typeof v === 'boolean' ? v : typeof v === 'string' ? lit(v) : litOrNumber(raw) }

/** A value picked from the few the game knows: side-by-side chips when there are 6 or fewer, a menu you can search when there are more. */
function valueChoice(label: string, values: PropValue[], declared: DeclaredChoices | null, cur: string, onPick: (raw: string) => void, ro: boolean): ReactNode {
  const shownAs = (v: PropValue): string => (declared && (typeof v === 'string' || typeof v === 'number') ? choiceLabel(declared, v) : String(v) === '' ? '(nothing)' : String(v))
  const all = values.some(v => String(v) === cur) ? values : [cur, ...values]
  if (all.length <= 6) return <ValueChips label={label} values={all.map(v => ({ id: String(v), label: shownAs(v) }))} current={cur} disabled={ro} onPick={onPick} />
  const items: SlotItem[] = all.map((v, i) => ({ id: String(v), label: shownAs(v), group: 'Values', rank: i, op: `v:${String(v)}` }))
  return <PickerButton label={label} text={shownAs(cur)} items={items} currentId={cur} ro={ro} openOnAdd onPick={it => onPick(it.id)} />
}

// ── Lists ────────────────────────────────────────────────────────────────────

type LKind = 'pattern' | 'empty' | 'boardPieces' | 'choice' | 'literal' | 'unary' | 'sortBy' | 'spaces' | 'filter' | 'map' | 'call' | 'without' | 'reverse' | 'take' | 'drop' | 'range' | 'chip'

function classifyList(n: Expr | Arg | undefined, env: Env): LKind {
  if (n === '') return 'empty'
  if (n === undefined || isLambda(n)) return 'chip'
  const k = keyOf(n)
  if (listChoices(env).some(c => keyOf(c.node) === k)) return 'choice'
  if (isRef(n)) return 'choice'
  if (isGet(n) && isRef(n.target)) return 'choice'
  if (readPattern(n)?.pattern.menu) return 'pattern'
  if (isNodeExpr(n) && n.op === 'list') return 'literal'
  if (!isCall(n)) return 'chip'
  if (userCall(n, env)) return 'call'
  if (readPattern(n)?.pattern.menu) return 'pattern'
  const a = n.args
  const lam = (i: number): boolean => a[i] !== undefined && isLambda(a[i])
  switch (n.fn) {
    case 'spaces': return a.length === 1 ? 'spaces' : 'chip'
    case 'filter': return a.length === 2 && lam(1) ? (a[1] !== undefined && isLambda(a[1]) && a[1].body === true && boardChoices(env).some(c => keyOf(c.node) === keyOf(a[0])) ? 'boardPieces' : 'filter') : 'chip'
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

const LIST_KIND_WORDS: Record<string, string> = {
  sortBy: 'sorted by a value', spaces: 'every space of', filter: 'only those that match', map: 'a value for each one', without: 'without one thing', reverse: 'in the opposite order',
  take: 'the first few', drop: 'all but the first few', range: 'the numbers from one to another', literal: 'a list I write out', boardPieces: 'every piece on', empty: 'Choose',
}
function listKindWords(kind: LKind, node: Expr): string {
  if (kind === 'unary' && isCall(node)) return UNARY_LIST[node.fn]?.words ?? node.fn
  if (kind === 'call' && isCall(node)) return spaced(node.fn)
  if (kind === 'pattern') { const r = readPattern(node); return r ? leadWords(r.pattern, r.blanks) : 'a list' }
  return LIST_KIND_WORDS[kind] ?? 'a list'
}

/** A list: a place, all players, every space of a board, the result of a calculation, or one of those narrowed down ("that match ..."). */
export function ListSlot({ label, node, env, onChange, ro, depth = 0, want, extra = [] }: { label: string; node: Expr; env: Env; onChange: (n: Expr) => void; ro: boolean; depth?: number; want?: SlotType; /** More things to offer, by name (the kinds of a piece). */ extra?: SlotItem[] }) {
  const hit = extra.find(i => i.node !== undefined && leafId(i.node) === leafId(node))
  const kind: LKind = hit ? 'choice' : classifyList(node, env)
  const choices = listChoices(env)
  const k = keyOf(node)
  const idx = kind === 'choice' ? choices.findIndex(c => keyOf(c.node) === k) : -1
  const boards = boardChoices(env)
  const fns = (env.def.functions ?? []).filter(f => f.id)
  const ek = elemKindOf(node, env)
  const nest = depth < MAX_DEPTH
  const wrap = (make: (inner: Expr, nm: string, e2: Env) => Expr) => (): Expr => { const nm = freshName(env, NAME_BASE[ek]); return make(node, nm, bindElem(env, nm, ek)) }

  const value = kind === 'choice' ? (idx >= 0 ? `l:${idx}` : 'l:cur') : kind === 'unary' && isCall(node) ? `un:${node.fn}` : kind === 'call' && isCall(node) ? `call:${node.fn}` : kind === 'chip' ? 'chip' : kind === 'pattern' ? readPattern(node)?.pattern.id ?? 'chip' : `k:${kind}`
  const apply = (v: string): void => {
    if (v === 'chip' || v === 'l:cur') return
    if (v.startsWith('l:')) { onChange(choices[Number(v.slice(2))].node); return }
    if (PATTERN_BY_ID.has(v)) { onChange(startPattern(v, env, node)); return }
    if (v.startsWith('call:')) { const f = fns.find(x => x.id === v.slice(5)); if (f) onChange(call(f.id, ...callArgsFor(env, f))); return }
    if (v.startsWith('un:')) { onChange(call(v.slice(3), boards[0]?.node ?? ref('me'))); return }
    if (v === 'k:sortBy') { onChange(wrap((inner, nm, e2) => call('sortBy', inner, lambda(nm, defaultBody(e2, nm, ek))))()); return }
    if (v === 'k:spaces') { onChange(call('spaces', boards[0].node)); return }
    if (v === 'k:boardPieces') { onChange(call('filter', boards[0].node, lambda('x', true))); return }
    if (v === 'k:filter') { onChange(wrap((inner, nm, e2) => call('filter', inner, lambda(nm, formulaCondition(e2))))()); return }
    if (v === 'k:map') { onChange(wrap((inner, nm, e2) => call('map', inner, lambda(nm, defaultBody(e2, nm, ek))))()); return }
    if (v === 'k:take') onChange(call('take', node, 1))
    else if (v === 'k:drop') onChange(call('drop', node, 1))
    else if (v === 'k:reverse') onChange(call('reverse', node))
    else if (v === 'k:without') onChange(call('without', node, ref('me')))
    else if (v === 'k:range') onChange(call('range', 1, 3))
    else if (v === 'k:literal') onChange({ op: 'list', items: [1, 2] })
  }
  const select = (() => {
    const lw: SlotType = want ?? (ek === 'unknown' ? 'list' : typeOfElem(ek))
    const items: SlotItem[] = slotItems(env, lw, { allow: op => (nest || op === 'k:literal') && (boards.length > 0 || !['k:spaces', 'k:boardPieces'].includes(op)) })
    items.push(...extra)
    const curId = hit ? hit.id : kind === 'choice' && idx >= 0 ? leafId(choices[idx].node) : kind === 'chip' || kind === 'choice' || kind === 'empty' ? null : opId(value)
    const text = hit ? hit.label : kind === 'choice' ? (idx >= 0 ? choices[idx].label : wordsOf(node, env)) : kind === 'chip' ? `${wordsOf(node, env).slice(0, 80)} (kept as it is)` : listKindWords(kind, node)
    const owned = kind === 'choice' && directWho(node) !== null
    return (
      <>
        {owned && <WhoChip node={node} label={label} ro={ro} onChange={onChange} />}
        <PickerButton label={label} text={owned ? bareWords(text) : text} items={items} currentId={curId} ro={ro}
          onPick={it => { if (it.node !== undefined) onChange(it.node); else if (it.op) apply(it.op) }} />
      </>
    )
  })()
  const inner = (n: Arg | undefined): Expr => ex(n)
  const sub = (name: string, n: Expr, put: (v: Expr) => void, e2: Env = env): ReactNode => <ListSlot label={`${label}: ${name}`} node={n} env={e2} ro={ro} depth={depth + 1} onChange={put} />

  if (kind === 'pattern') { const r = readPattern(node); if (r) return <PatternSlot label={label} pattern={r.pattern} blanks={r.blanks} env={env} ro={ro} depth={depth} lead={select} onChange={onChange} /> }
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
            {!ro && <button type="button" className="dz-x dz-tap" aria-label={`Remove item ${i + 1}`} title={`Remove item ${i + 1}`} onClick={() => setItems(items.filter((_, j) => j !== i))}><span aria-hidden="true">{'\u2715'}</span></button>}
          </span>
        ))}
        {!ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => setItems([...items, 0])}>Add an item</button>}
      </span>
    )
  }
  if (!isCall(node) || kind === 'choice' || kind === 'chip' || kind === 'empty') {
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
              <span className="dz-frow"><span className="dz-fword">all {NOUN[elemKindOf(a[0], env)]} in</span>{sub('which list', inner(a[0]), v => { const k2 = elemKindOf(v, env); if (kind === 'filter' && k2 !== elemKindOf(a[0], env) && k2 !== 'unknown') onChange({ ...node, args: [v, lambda(lam.param, formulaCondition(bindElem(env, lam.param, k2)))] }); else setArg(0, v) })}</span>
              <span className="dz-frow"><span className="dz-fword">that match</span><CondLines inline expr={lam.body} env={e2} ro={ro} optional={false} onChange={v => setBody(v as Expr)} />
                {!ro && <button type="button" className="dz-x dz-tap" aria-label="Use the whole list, not only those that match" title="Use the whole list, not only those that match" onClick={() => onChange(inner(a[0]))}><span aria-hidden="true">{'\u2715'}</span></button>}</span>
            </>
            : <>
              <span className="dz-frow"><FormulaSlot label={`${label}: value`} node={lam.body} env={e2} ro={ro} mode="any" depth={depth + 1} onChange={setBody} /></span>
              <span className="dz-frow"><span className="dz-fword">for each <strong>{lam.param}</strong> in</span>{sub('which list', inner(a[0]), v => setArg(0, v))}
                {!ro && <button type="button" className="dz-x dz-tap" aria-label="Use the list itself" title="Use the list itself" onClick={() => onChange(inner(a[0]))}><span aria-hidden="true">{'\u2715'}</span></button>}</span>
            </>}
        </span>
      )
    }
    case 'pattern': { const r = readPattern(node); return r ? <PatternSlot label={label} pattern={r.pattern} blanks={r.blanks} env={env} ro={ro} depth={depth} lead={select} onChange={onChange} /> : <span className="dz-fbox">{select}</span> }
    case 'spaces': case 'boardPieces': return <span className="dz-fbox">{select}<PickBoard label={label} node={inner(a[0])} env={env} ro={ro} onChange={v => setArg(0, v)} /></span>
    case 'call': {
      const uc = userCall(node, env)
      if (!uc) return <span className="dz-fbox">{select}</span>
      return (
        <span className="dz-fbox">{select}
          {uc.params.length > 0 && <span className="dz-fword">for</span>}
          {uc.params.map((nm, i) => <span key={nm} className="dz-callarg">{argName(nm)}<FormulaSlot label={`${label}: input ${nm}`} node={inner(a[i])} env={env} ro={ro} mode="any" want={inputWant(env, node.fn, nm)} depth={depth + 1} onChange={v => setArg(i, v)} /></span>)}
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
            {!ro && <button type="button" className="dz-x dz-tap" aria-label="Use the list unsorted" title="Use the list unsorted" onClick={() => onChange(inner(a[0]))}><span aria-hidden="true">{'\u2715'}</span></button>}</span>
        </span>
      )
    }
    case 'reverse': return <span className="dz-fbox">{sub('list', inner(a[0]), v => setArg(0, v))}{select}</span>
    case 'take': case 'drop': return <span className="dz-fbox">{select}<FormulaSlot label={`${label}: how many`} node={inner(a[1])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(1, v)} /><span className="dz-fword">of</span>{sub('list', inner(a[0]), v => setArg(0, v))}</span>
    case 'range': return <span className="dz-fbox">{select}<FormulaSlot label={`${label}: from`} node={inner(a[0])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(0, v)} /><span className="dz-fword">to</span><FormulaSlot label={`${label}: to`} node={inner(a[1])} env={env} ro={ro} depth={depth + 1} onChange={v => setArg(1, v)} /></span>
    default: return <span className="dz-fbox">{select}</span>
  }
}

const BLANK_WORDS: Record<string, string> = { from: 'start', to: 'end', dirs: 'directions', test: 'test', yes: 'then', no: 'otherwise', dir: 'direction', board: 'board', space: 'space', who: 'player', n: 'how many' }

/** One row of the patterns table (patterns.ts) as its words with a menu or a chip set for each blank. `lead` stands for the first word: the menu that chose this row. */
export function PatternSlot({ label, pattern, blanks, env, ro, depth = 0, lead, onChange }: { label: string; pattern: Pattern; blanks: Record<string, Arg>; env: Env; ro: boolean; depth?: number; lead?: ReactNode; onChange: (n: Expr) => void }) {
  const set = (key: string, v: Arg): void => onChange(pattern.write({ ...blanks, [key]: v }, env))
  const slot = (b: Blank): ReactNode => {
    const name = `${label}: ${BLANK_WORDS[b.key] ?? b.key}`
    const node = blanks[b.key] as Expr
    switch (b.as) {
      case 'list': return <ListSlot label={name} node={node} env={env} ro={ro} depth={depth + 1} onChange={v => set(b.key, v)} />
      case 'player': return <PickSlot label={name} node={node} env={env} expect="player" ro={ro} onChange={v => set(b.key, v)} />
      case 'board': return <PickBoard label={name} node={node} env={env} ro={ro} onChange={v => set(b.key, v)} />
      case 'dir': return <DirSlot label={name} node={node} env={env} ro={ro} depth={depth} onChange={v => set(b.key, v)} />
      case 'dirs': return <DirsSlot label={name} node={node} env={env} ro={ro} onChange={v => set(b.key, v)} />
      case 'test': return <CondLines inline expr={node} env={env} ro={ro} optional={false} onChange={v => set(b.key, v as Expr)} />
      default: return <FormulaSlot label={name} node={node} env={env} mode={b.want === 'number' ? 'number' : 'any'} want={b.want} ro={ro} depth={depth + 1} onChange={v => set(b.key, v)} />
    }
  }
  return (
    <span className="dz-fbox dz-pattern">
      {pattern.say(blanks).map((t, i) => {
        if (typeof t === 'string') return i === 0 && lead ? <span key={i} className="dz-fcell">{lead}</span> : <span key={i} className="dz-fword">{t}</span>
        const b = pattern.blanks.find(x => x.key === t.blank) as Blank
        return <span key={i} className="dz-fcell">{slot(b)}{t.after && <span className="dz-fword dz-fpossess">{t.after}</span>}</span>
      })}
    </span>
  )
}

/** A direction: the board's own directions as chips (up, down, left, right...), or any value when it is not one of them. */
function DirSlot({ label, node, env, ro, depth, onChange }: { label: string; node: Expr; env: Env; ro: boolean; depth: number; onChange: (n: Expr) => void }) {
  const dirs = directionsOfBoard(env.def)
  const cur = isLit(node) ? node.value : null
  if (cur !== null && dirs.includes(cur)) return <ValueChips label={label} values={dirs.map(d => ({ id: d, label: directionWord(d) }))} current={cur} disabled={ro} onPick={id => onChange(lit(id))} />
  return <FormulaSlot label={label} node={node} env={env} mode="any" want="text" ro={ro} depth={depth + 1} onChange={onChange} />
}

/** Some of the board's directions: each a chip that is ticked or not. */
function DirsSlot({ label, node, env, ro, onChange }: { label: string; node: Expr; env: Env; ro: boolean; onChange: (n: Expr) => void }) {
  const all = directionsOfBoard(env.def)
  const items = typeof node === 'object' && node !== null && (node as { op?: string }).op === 'list' ? (node as { items: Expr[] }).items : []
  const on = items.filter(isLit).map(i => i.value)
  const flip = (d: string): void => {
    const next = on.includes(d) ? on.filter(x => x !== d) : [...on, d]
    if (next.length === 0) return
    onChange({ op: 'list', items: all.filter(x => next.includes(x)).concat(next.filter(x => !all.includes(x))).map(lit) })
  }
  return (
    <span className="dz-chips" role="group" aria-label={label}>
      {all.map(d => <button key={d} type="button" className={`dz-chipbtn dz-tap${on.includes(d) ? ' dz-on' : ''}`} aria-pressed={on.includes(d)} disabled={ro} onClick={() => flip(d)}>{directionWord(d)}</button>)}
    </span>
  )
}

function PickBoard({ label, node, env, onChange, ro }: { label: string; node: Expr; env: Env; onChange: (n: Expr) => void; ro: boolean }) {
  const boards = boardChoices(env)
  const cur = keyOf(node)
  return (
    <select className="dz-sl" aria-label={`${label}: board`} value={cur} disabled={ro} onChange={e => { const c = boards.find(x => keyOf(x.node) === e.target.value); if (c) onChange(c.node) }}>
      {!boards.some(b => keyOf(b.node) === cur) && <option value={cur}>{isRef(node) ? node.name : cur || '(choose a board)'}</option>}
      {boards.map(b => <option key={keyOf(b.node)} value={keyOf(b.node)}>{b.label}</option>)}
    </select>
  )
}


/** What kind of thing a "remember" step holds, so later steps can offer it where that kind is wanted. */
export function rememberOf(name: string, v: Expr, env: Env): Remembered {
  if (isCall(v) && v.args.length >= 1 && !isLambda(v.args[0])) {
    if (v.fn === 'first' || v.fn === 'last' || v.fn === 'at') {
      const ek = elemKindOf(v.args[0], env)
      if (v.fn !== 'at' && isPlaceNode(v.args[0], env)) return { name, kind: 'piece' }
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

// ── Slots that pick one thing from the game ──────────────────────────────────

/** Choose one thing (a place, a piece, a player...) from a short menu made from the game. */
export function PickSlot(p: PickProps) {
  const fold = useContext(FoldItem)
  return fold && isRef(p.node, fold.name) ? <>{fold.each}</> : <PickBody {...p} />
}

type PickProps = { label: string; node: Expr; env: Env; expect: Expect; onChange: (n: Expr) => void; ro: boolean }
function PickBody({ label, node, env, expect, onChange, ro }: PickProps) {
  const seen = new Set<string>()
  let items: SlotItem[] = []
  choicesFor(env, expect).forEach((c, i) => { const id = leafId(c.node); if (!seen.has(id)) { seen.add(id); items.push(thingItem(c, env, i)) } })
  items.push(...newEntries(env, expect === 'place' ? 'place' : expect === 'target' || expect === 'number' ? 'number' : expect === 'piece' ? 'piece' : expect === 'player' ? 'player' : 'any').filter(i => (expect !== 'number' && expect !== 'target') || i.make?.kind === 'value'))
  const cur = leafId(node)
  const mine = items.find(i => i.id === cur)
  const text = mine?.label ?? describe(node, env) ?? 'something else'
  if (!mine) items = [{ id: cur, label: text, group: headingOf(node, env).heading, node, rank: -20 }, ...items]
  const owned = directWho(node) !== null
  return (
    <>
      {owned && <WhoChip node={node} label={label} ro={ro} onChange={onChange} />}
      <PickerButton label={label} text={owned ? bareWords(text) : text} items={items} currentId={cur} ro={ro} onPick={it => it.node !== undefined && onChange(it.node)} />
      <CallArgs node={node} env={env} ro={ro} onChange={onChange} />
    </>
  )
}

const inputWant = (env: Env, fn: string, param: string): SlotType => inputKindsOf(env.def, fn)[param] ?? 'any'

/** The inputs of one of the game's own calculations, each a choice from the game or a word or number typed in. */
export function CallArgs({ node, env, onChange, ro }: { node: Expr; env: Env; onChange: (n: Expr) => void; ro: boolean }) {
  const uc = userCall(node, env)
  if (!uc || uc.args.length === 0 || !isCall(node)) return null
  return (
    <span className="dz-sl-group dz-callargs">
      {uc.args.map((a, i) => (
        <span key={i} className="dz-callarg">
          {argName(uc.params[i])}
          <FormulaSlot label={`Input ${uc.params[i]} of ${uc.fn}`} node={a as Expr} env={env} mode="any" want={inputWant(env, uc.fn, uc.params[i])} ro={ro}
            onChange={n => onChange({ ...node, args: node.args.map((x, j) => (j === i ? n : x)) })} />
        </span>
      ))}
    </span>
  )
}

/** The far side of "is": a value of the subject's kind (chips for the values it can take, a stepper, a word), or something from the game. */
export function ValueSlot({ label, node, env, left, onChange, ro }: { label: string; node: Expr; env: Env; left: Expr; onChange: (n: Expr) => void; ro: boolean }) {
  return <FormulaSlot label={label} node={node} env={env} mode="any" left={left} ro={ro} onChange={onChange} />
}

export { elemOfType, callWants }
