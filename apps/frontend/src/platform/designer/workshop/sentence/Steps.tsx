// Steps and conditions as sentences. A node this file cannot say in plain words is left exactly as it is and shown as a code line.
import { ReactNode, useContext, useEffect, useRef, useState } from 'react'
import type { Expr, Lambda, Stmt } from '../../../../engine/types'
import { ActionMenu } from '../ActionMenu'
import type { MenuEntry } from '../menus'
import { WorkshopContext } from '../ctx'
import {
  andJoin, andList, assign, bin, call, formatNode, isBin, isCall, isGet, isLambda, isLit, isNot, isRef, keyOf, lambda, lit, not, orJoin, orList, ref,
} from './ast'
import { Starter, conditionStarters, defaultCondition, freshName, stepStarters } from './defaults'
import { COMPARATORS, Env, describe, playerish, withNumber, withPiece, withPlayer } from './env'
import { DraftInput, NumSlot, PickSlot, ValueSlot } from './Slots'
import { MessageEditor, readMessage } from './LogMessage'

type Set<T> = (n: T) => void

// ── Code line ────────────────────────────────────────────────────────────────

function CodeLine({ node, kind }: { node: Stmt | Expr; kind: 'expr' | 'script' }) {
  const [text, setText] = useState<string | null>(null)
  const key = keyOf(node)
  useEffect(() => {
    let live = true
    formatNode(kind === 'script' ? [node as Stmt] : (node as Expr), kind).then(t => { if (live) setText(t.trim()) }).catch(() => { if (live) setText('(could not be shown)') })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, kind])
  return (
    <span className="dz-codeline">
      <span className="dz-tag dz-codetag">Code</span>
      <code>{text ?? '\u2026'}</code>
      <span className="sr-only"> This is shown as code because it has no sentence yet. Use Edit as blocks or text to change it.</span>
    </span>
  )
}

// ── Add menus ────────────────────────────────────────────────────────────────

function AddMenu<T>({ label, title, starters, onPick, ro, small }: { label: string; title: string; starters: Starter<T>[]; onPick: (n: T) => void; ro: boolean; small?: boolean }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  if (ro) return null
  const entries: MenuEntry[] = starters.map(s => ({ id: s.id, label: s.label, group: 'add', description: s.description, disabled: s.disabled }))
  return (
    <>
      <button ref={btn} type="button" className={`btn btn-secondary btn-sm dz-tap dz-addstep${small ? ' dz-addstep-small' : ''}`} aria-haspopup="menu" aria-expanded={at !== null}
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.left, y: r.bottom + 4 }) }}>
        <span aria-hidden="true">+ </span>{label}
      </button>
      {at && (
        <ActionMenu title={title} entries={entries} at={at}
          onPick={e => { setAt(null); const s = starters.find(x => x.id === e.id); if (s?.make) onPick(s.make()); window.setTimeout(() => btn.current?.focus(), 0) }}
          onClose={() => { setAt(null); window.setTimeout(() => btn.current?.focus(), 0) }} />
      )}
    </>
  )
}

// ── Conditions ───────────────────────────────────────────────────────────────

const QUANT = [{ id: 'any', label: 'Any' }, { id: 'all', label: 'Every' }, { id: 'none', label: 'No' }]

/** One condition as a sentence, or null when it has no sentence yet. */
export function renderCond(e: Expr, env: Env, set: Set<Expr>, ro: boolean, key: string): ReactNode | null {
  if (typeof e !== 'object' || e === null) return null
  const cmp = isBin(e) ? e : null

  // A or B or C
  if (isBin(e, '||')) {
    const parts = orList(e)
    const nodes = parts.map((p, i) => renderCond(p, env, n => set(orJoin(parts.map((x, j) => (j === i ? n : x)))), ro, `${key}.${i}`))
    if (nodes.some(n => n === null)) return null
    return (
      <span className="dz-or">
        {nodes.map((n, i) => (
          <span key={i} className="dz-or-item">
            {i > 0 && <span className="dz-joiner">or</span>}
            {n}
            {!ro && parts.length > 1 && <button type="button" className="dz-x" aria-label={`Remove this part of the ${key} condition`} onClick={() => set(orJoin(parts.filter((_, j) => j !== i)))}>{'\u2715'}</button>}
          </span>
        ))}
      </span>
    )
  }
  // A and B inside a larger line
  if (isBin(e, '&&')) {
    const parts = andList(e)
    const nodes = parts.map((p, i) => renderCond(p, env, n => set(andJoin(parts.map((x, j) => (j === i ? n : x)))), ro, `${key}.${i}`))
    if (nodes.some(n => n === null)) return null
    return <span className="dz-and">{nodes.map((n, i) => <span key={i}>{i > 0 && <span className="dz-joiner">and</span>}{n}</span>)}</span>
  }

  // isEmpty(place) and not isEmpty(place)
  const neg = isNot(e)
  const core = neg ? e.operand : e
  if (isCall(core, 'isEmpty') && core.args.length === 1 && describe(core.args[0] as Expr, env)) {
    const p = core.args[0] as Expr
    const build = (place: Expr, isNo: boolean): Expr => (isNo ? not(call('isEmpty', place)) : call('isEmpty', place))
    return (
      <span className="dz-sl-group">
        <PickSlot label="Place" node={p} env={env} expect="place" ro={ro} onChange={n => set(build(n, neg))} />
        <select className="dz-sl" aria-label="Empty or not" value={neg ? 'no' : 'yes'} disabled={ro} onChange={ev => set(build(p, ev.target.value === 'no'))}>
          <option value="yes">is empty</option><option value="no">is not empty</option>
        </select>
      </span>
    )
  }

  // any / every / no  player (or piece) in a list where ...
  const q = isNot(e) && isCall(e.operand, 'any') ? 'none' : isCall(e, 'any') ? 'any' : isCall(e, 'all') ? 'all' : null
  const qc = q === 'none' ? (e as { operand: Expr }).operand : e
  if (q && isCall(qc) && qc.args.length === 2 && isLambda(qc.args[1])) {
    const list = qc.args[0] as Expr
    const lam = qc.args[1] as Lambda
    const players = isRef(list, 'players') || (isCall(list, 'opponents') && describe(list, env) !== null)
    const placeLike = !players && describe(list, env) !== null && !isCall(list)
    if (players || placeLike) {
      const inner = renderCond(lam.body, players ? withPlayer(env, lam.param) : withPiece(env, lam.param), b => set(rebuild(q, list, lam.param, b)), ro, `${key}.where`)
      if (inner === null) return null
      return (
        <span className="dz-quant">
          <select className="dz-sl" aria-label="How many" value={q} disabled={ro} onChange={ev => set(rebuild(ev.target.value as 'any' | 'all' | 'none', list, lam.param, lam.body))}>
            {QUANT.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          <span>{players ? 'player in' : 'piece in'}</span>
          <PickSlot label="Which group" node={list} env={env} expect={players ? 'players' : 'place'} ro={ro} onChange={n => set(rebuild(q, n, lam.param, lam.body))} />
          <span>where</span>
          {inner}
        </span>
      )
    }
    return null
  }

  // The pieces a "moved" rule hears about: where they arrive, where they leave, which kind they are
  if (cmp && cmp.operator === '==' && isGet(cmp.left) && isLit(cmp.right) && cmp.left.prop === 'id' && (isRef(cmp.left.target, 'to') || isRef(cmp.left.target, 'from'))) {
    const arrives = isRef(cmp.left.target, 'to')
    const val = cmp.right.value
    const zones = env.def.zones
    return (
      <span className="dz-sl-group">
        <span>the piece {arrives ? 'arrives in' : 'leaves'}</span>
        <select className="dz-sl" aria-label={arrives ? 'Place it arrives in' : 'Place it leaves'} value={val} disabled={ro} onChange={ev => set({ ...cmp, right: lit(ev.target.value) })}>
          {!zones.some(z => z.id === val) && <option value={val}>{val.includes('@') ? val.replace('@', ' / ') : val || '(choose a place)'}</option>}
          {zones.map(z => <option key={z.id} value={z.id}>{z.label || z.id}</option>)}
        </select>
      </span>
    )
  }
  if (cmp && cmp.operator === '!=' && (isRef(cmp.left, 'to') || isRef(cmp.left, 'from')) && cmp.right === null)
    return <span>{isRef(cmp.left, 'to') ? 'the piece ends up in a place' : 'the piece was in a place before'}</span>
  if (cmp && cmp.operator === '==' && isGet(cmp.left) && isRef(cmp.left.target, 'piece') && cmp.left.prop === 'kind' && isLit(cmp.right)) {
    const val = cmp.right.value
    return (
      <span className="dz-sl-group">
        <span>the piece is of kind</span>
        <select className="dz-sl" aria-label="Kind of piece" value={val} disabled={ro} onChange={ev => set({ ...cmp, right: lit(ev.target.value) })}>
          {!env.def.components.some(c => c.id === val) && <option value={val}>{val || '(choose a piece)'}</option>}
          {env.def.components.map(c => <option key={c.id} value={c.id}>{c.id}</option>)}
        </select>
      </span>
    )
  }

  // A is / is not / is at least B
  if (cmp && COMPARATORS.some(c => c.op === cmp.operator) && describe(cmp.left, env) !== null && (describe(cmp.right, env) !== null || isLit(cmp.right))) {
    return (
      <span className="dz-sl-group">
        <PickSlot label="First thing to compare" node={cmp.left} env={env} expect="any" ro={ro} onChange={n => set({ ...cmp, left: n })} />
        <select className="dz-sl" aria-label="How they compare" value={cmp.operator} disabled={ro} onChange={ev => set({ ...cmp, operator: ev.target.value })}>
          {COMPARATORS.map(c => <option key={c.op} value={c.op}>{c.label}</option>)}
        </select>
        <ValueSlot label="Second thing to compare" node={cmp.right} env={env} left={cmp.left} ro={ro} onChange={n => set({ ...cmp, right: n })} />
      </span>
    )
  }
  return null
}

function rebuild(q: 'any' | 'all' | 'none', list: Expr, param: string, body: Expr): Expr {
  const c = call(q === 'all' ? 'all' : 'any', list, lambda(param, body))
  return q === 'none' ? not(c) : c
}

/** The lines of a condition: top-level "and" parts, each a sentence or a code line. */
export function CondLines({ expr, env, onChange, ro, optional }: { expr: Expr | undefined; env: Env; onChange: (e: Expr | undefined) => void; ro: boolean; optional: boolean }) {
  const empty = expr === undefined || expr === '' || expr === null
  const lines = empty ? [] : andList(expr)
  const starters = conditionStarters(env)
  const write = (list: Expr[]): void => onChange(list.length === 0 ? (optional ? undefined : '') : andJoin(list))
  return (
    <div className="dz-cond">
      {empty && <p className="dz-hint">{optional ? 'No condition. This always happens.' : 'No condition yet. Add one below.'}</p>}
      <ol className="dz-lines">
        {lines.map((l, i) => {
          const sent = renderCond(l, env, n => write(lines.map((x, j) => (j === i ? n : x))), ro, `line ${i + 1}`)
          return (
            <li key={i} className="dz-line">
              <span className="dz-line-body">
                {i > 0 && <span className="dz-joiner">and</span>}
                {sent ?? <CodeLine node={l} kind="expr" />}
              </span>
              {!ro && (
                <span className="dz-line-actions">
                  {sent && <AddMenu small label="or another condition" title="Or another condition" starters={starters} ro={ro} onPick={n => write(lines.map((x, j) => (j === i ? bin('||', x, n) : x)))} />}
                  <button type="button" className="dz-x dz-tap" aria-label={`Remove condition ${i + 1}`}
                    onClick={e => { const root = e.currentTarget.closest('.dz-cond'); write(lines.filter((_, j) => j !== i)); window.setTimeout(() => root?.querySelector<HTMLElement>(':scope > .dz-addstep')?.focus(), 0) }}><span aria-hidden="true">{'\u2715'}</span></button>
                </span>
              )}
            </li>
          )
        })}
      </ol>
      <AddMenu label="Add a condition" title="Add a condition" starters={starters} ro={ro} onPick={n => write([...lines, n])} />
    </div>
  )
}

// ── Steps ────────────────────────────────────────────────────────────────────

const WINNERS = [
  { id: 'everyone', label: 'everyone shares the win' },
  { id: 'player', label: 'one player wins' },
  { id: 'where', label: 'the players who match win' },
  { id: 'draw', label: 'nobody wins (a draw)' },
]

function winnerMode(w: Expr, env: Env): 'everyone' | 'player' | 'where' | 'draw' | null {
  if (isRef(w, 'players')) return 'everyone'
  if (typeof w === 'object' && w !== null && w.op === 'list') return w.items.length === 0 ? 'draw' : w.items.length === 1 && playerish(w.items[0], env) ? 'player' : null
  if (isCall(w, 'filter') && w.args.length === 2 && isRef(w.args[0], 'players') && isLambda(w.args[1])) return 'where'
  return null
}

function winnerEditor(w: Expr, env: Env, set: Set<Expr>, ro: boolean): ReactNode | null {
  const mode = winnerMode(w, env)
  if (!mode) return null
  const pick = (m: string): Expr => {
    if (m === 'everyone') return ref('players')
    if (m === 'draw') return { op: 'list', items: [] }
    if (m === 'player') return { op: 'list', items: [ref('me')] }
    const nm = freshName(env, 'p')
    const z = env.def.zones.find(x => x.scope === 'player')
    return call('filter', ref('players'), lambda(nm, z ? call('isEmpty', { op: 'get', target: ref(nm), prop: z.id }) : bin('==', 1, 1)))
  }
  let extra: ReactNode = null
  if (mode === 'player' && typeof w === 'object' && w !== null && w.op === 'list') extra = <PickSlot label="Who wins" node={w.items[0]} env={env} expect="player" ro={ro} onChange={n => set({ op: 'list', items: [n] })} />
  if (mode === 'where' && isCall(w, 'filter')) {
    const lam = w.args[1] as Lambda
    const inner = renderCond(lam.body, withPlayer(env, lam.param), b => set(call('filter', ref('players'), lambda(lam.param, b))), ro, 'winners')
    if (inner === null) return null
    extra = <span className="dz-quant"><span>players where</span>{inner}</span>
  }
  return (
    <>
      <select className="dz-sl" aria-label="Who wins" value={mode} disabled={ro} onChange={e => set(pick(e.target.value))}>
        {WINNERS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      {extra}
    </>
  )
}

/** One step as a sentence, or null when it has none yet. */
function renderStep(s: Stmt, env: Env, set: Set<Stmt>, ro: boolean, nested: (steps: Stmt[], env: Env, onChange: Set<Stmt[]>) => ReactNode): ReactNode | null {
  const argD = (i: number, a: Stmt & { op: 'do' }): boolean => a.args[i] !== undefined && describe(a.args[i], env) !== null
  if (s.op === 'do') {
    const a = s
    const arg = (i: number): Expr => a.args[i]
    const setArg = (i: number, n: Expr): void => set({ ...a, args: a.args.map((x, j) => (j === i ? n : x)) })
    const P = (i: number, expect: 'place' | 'piece', label: string): ReactNode => <PickSlot label={label} node={arg(i)} env={env} expect={expect} ro={ro} onChange={n => setArg(i, n)} />
    switch (a.fn) {
      case 'move': return a.args.length === 2 && argD(0, a) && argD(1, a) ? <>Move {P(0, 'piece', 'Piece to move')} to {P(1, 'place', 'Place to move it to')}</> : null
      case 'moveToBottom': return a.args.length === 2 && argD(0, a) && argD(1, a) ? <>Move {P(0, 'piece', 'Piece to move')} to the bottom of {P(1, 'place', 'Place')}</> : null
      case 'moveTop': return a.args.length === 3 && argD(0, a) && argD(1, a) && argD(2, a)
        ? <>Move the top <NumSlot label="How many pieces" node={arg(2)} env={env} ro={ro} onChange={n => setArg(2, n)} /> piece(s) of {P(0, 'place', 'Place to take from')} to {P(1, 'place', 'Place to move them to')}</> : null
      case 'moveAll': return a.args.length === 2 && argD(0, a) && argD(1, a) ? <>Move everything from {P(0, 'place', 'Place to take from')} to {P(1, 'place', 'Place to move to')}</> : null
      case 'hide': return a.args.length === 1 && argD(0, a) ? <>Hide {P(0, 'piece', 'Piece to hide')} from everyone</> : null
      case 'unhide': return a.args.length === 1 && argD(0, a) ? <>Show {P(0, 'piece', 'Piece to show')} to everyone again</> : null
      case 'shuffle': return a.args.length === 1 && argD(0, a) ? <>Shuffle {P(0, 'place', 'Place to shuffle')}</> : null
      case 'goto': {
        const t = a.args[0]
        if (a.args.length !== 1 || !isLit(t)) return null
        const stages = env.def.phases
        return (
          <>Go to stage{' '}
            <select className="dz-sl" aria-label="Stage to go to" value={t.value} disabled={ro} onChange={e => set({ ...a, args: [lit(e.target.value)] })}>
              {!stages.some(p => p.id === t.value) && <option value={t.value}>{t.value || '(choose a stage)'}</option>}
              {stages.map(p => <option key={p.id} value={p.id}>{p.label || p.id}</option>)}
            </select>
          </>
        )
      }
      case 'log': {
        const t = a.args[0]
        if (a.args.length !== 1) return null
        if (isLit(t)) return <>Write <DraftInput label="Message" value={t.value} disabled={ro} onCommit={v => set({ ...a, args: [lit(v)] })} /> in the game log</>
        return readMessage(t) ? <>Write the message <MessageEditor node={t} env={env} ro={ro} onChange={n => set({ ...a, args: [n] })} /> in the game log</> : null
      }
      case 'endGame': {
        if (a.args.length !== 1) return null
        const w = winnerEditor(a.args[0], env, n => set({ ...a, args: [n] }), ro)
        return w === null ? null : <>End the game; {w}</>
      }
      default: {
        const proc = env.procedures.find(p => p.id === a.fn)
        if (!proc || a.args.length !== proc.params.length || !a.args.every((_, i) => argD(i, a))) return null
        return <>Run the routine <strong>{proc.id}</strong>{proc.params.map((nm, i) => <span key={nm}> {nm}: <NumSlot label={`Input ${nm}`} node={arg(i)} env={env} ro={ro} onChange={n => setArg(i, n)} /></span>)}</>
      }
    }
  }
  if (s.op === 'assign') {
    const t = s.target
    if (isRef(t, 'current')) {
      return describe(s.value, env) !== null && playerish(s.value, env)
        ? <>Pass the turn to <PickSlot label="Who plays next" node={s.value} env={env} expect="player" ro={ro} onChange={n => set({ ...s, value: n })} /></> : null
    }
    if (describe(t, env) === null) return null
    const T = (x: Expr, onC: (n: Expr) => void): ReactNode => <PickSlot label="Value to change" node={x} env={env} expect="target" ro={ro} onChange={onC} />
    const same = (x: unknown): boolean => keyOf(x) === keyOf(t)
    const val = s.value
    if (isBin(val, '+') && same(val.left) && describe(val.right, env) !== null)
      return <>Add <NumSlot label="Amount to add" node={val.right} env={env} ro={ro} onChange={n => set({ ...s, value: bin('+', val.left, n) })} /> to {T(t, n => set({ ...s, target: n, value: bin('+', n, val.right) }))}</>
    if (isBin(val, '-') && same(val.left) && describe(val.right, env) !== null)
      return <>Take <NumSlot label="Amount to take away" node={val.right} env={env} ro={ro} onChange={n => set({ ...s, value: bin('-', val.left, n) })} /> away from {T(t, n => set({ ...s, target: n, value: bin('-', n, val.right) }))}</>
    if (describe(s.value, env) !== null)
      return <>Set {T(t, n => set({ ...s, target: n }))} to <NumSlot label="New value" node={s.value} env={env} ro={ro} onChange={n => set({ ...s, value: n })} /></>
    return null
  }
  if (s.op === 'var') {
    const v = s.value
    if (isCall(v, 'random') && v.args.length === 2 && v.args[0] === 1) {
      return <>Roll a die with <NumSlot label="Sides on the die" node={v.args[1] as Expr} env={env} ro={ro} onChange={n => set({ ...s, value: call('random', 1, n) })} /> sides and call the result <strong>{s.name}</strong></>
    }
    return null
  }
  if (s.op === 'foreach') {
    const inList = s.in
    const players = isRef(inList, 'players') || (isCall(inList, 'opponents') && describe(inList, env) !== null)
    const placeLike = !players && describe(inList, env) !== null && !isCall(inList)
    if (!players && !placeLike) return null
    const env2 = players ? withPlayer(env, s.var) : withPiece(env, s.var)
    return (
      <>
        For each {players ? 'player in' : 'piece in'} <PickSlot label="Which group" node={inList} env={env} expect={players ? 'players' : 'place'} ro={ro} onChange={n => set({ ...s, in: n })} />:
        {nested(s.do, env2, steps => set({ ...s, do: steps }))}
      </>
    )
  }
  if (s.op === 'if') {
    return (
      <>
        <span className="dz-if">Only if</span>
        <CondLines expr={s.cond} env={env} ro={ro} optional={false} onChange={c => set({ ...s, cond: c ?? '' })} />
        <span className="dz-if">then:</span>
        {nested(s.then, env, steps => set({ ...s, then: steps }))}
        {s.else !== undefined ? (
          <>
            <span className="dz-if">Otherwise:</span>
            {nested(s.else, env, steps => { const n: Stmt = { ...s, else: steps }; if (steps.length === 0) delete (n as { else?: Stmt[] }).else; set(n) })}
          </>
        ) : !ro && <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => set({ ...s, else: [] })}>Add an {'\u201C'}otherwise{'\u201D'}</button>}
      </>
    )
  }
  return null
}

/**
 * A step button was pressed and the list is about to be redrawn: put keyboard focus back on the same kind of button
 * at the step's new place (or on the Add button when nothing is left), so it is not lost.
 */
function keepFocus(button: HTMLElement, index: number, which: 'up' | 'down' | 'remove'): void {
  const list = button.closest('ol')
  const root = button.closest('.dz-steps')
  window.setTimeout(() => {
    const rows = list && list.isConnected ? Array.from(list.children) : []
    const li = rows[Math.max(0, Math.min(index, rows.length - 1))]
    const mine = (sel: string): HTMLElement | null => li?.querySelector<HTMLElement>(`:scope > .dz-step-actions ${sel}`) ?? null
    const wanted = mine(`[data-move="${which}"]:not(:disabled)`) ?? mine('[data-move]:not(:disabled)')
    if (wanted) wanted.focus()
    else (root?.querySelector<HTMLElement>(':scope > .dz-addstep') ?? root?.querySelector<HTMLElement>('.dz-addstep'))?.focus()
  }, 0)
}

export function StepList({ steps, env, onChange, ro, addLabel = 'Add a step' }: { steps: Stmt[]; env: Env; onChange: Set<Stmt[]>; ro: boolean; addLabel?: string }) {
  const ws = useContext(WorkshopContext)
  const items: ReactNode[] = []
  let cur = env
  steps.forEach((s, i) => {
    const here = cur
    const set = (n: Stmt): void => onChange(steps.map((x, j) => (j === i ? n : x)))
    const body = renderStep(s, here, set, ro, (inner, e2, oc) => <StepList steps={inner} env={e2} onChange={oc} ro={ro} addLabel="Add a step here" />)
    if (s.op === 'var') cur = withNumber(cur, s.name)
    items.push(
      <li key={i} className="dz-step">
        <div className="dz-step-body">
          <span className="dz-step-word" aria-hidden="true">{i === 0 ? 'Do' : 'Then'}</span>
          <div className="dz-step-text">{body ?? <CodeLine node={s} kind="script" />}</div>
        </div>
        {!ro && (
          <div className="dz-step-actions" role="group" aria-label={`Step ${i + 1}`}>
            <button type="button" className="dz-x dz-tap" data-move="up" aria-label={`Move step ${i + 1} up`} disabled={i === 0}
              onClick={e => { const n = steps.slice(); [n[i - 1], n[i]] = [n[i], n[i - 1]]; onChange(n); keepFocus(e.currentTarget, i - 1, 'up'); ws?.announce(`Step moved up. It is now step ${i} of ${steps.length}.`) }}><span aria-hidden="true">{'\u2191'}</span></button>
            <button type="button" className="dz-x dz-tap" data-move="down" aria-label={`Move step ${i + 1} down`} disabled={i === steps.length - 1}
              onClick={e => { const n = steps.slice(); [n[i + 1], n[i]] = [n[i], n[i + 1]]; onChange(n); keepFocus(e.currentTarget, i + 1, 'down'); ws?.announce(`Step moved down. It is now step ${i + 2} of ${steps.length}.`) }}><span aria-hidden="true">{'\u2193'}</span></button>
            <button type="button" className="dz-x dz-tap" data-move="remove" aria-label={`Remove step ${i + 1}`}
              onClick={e => { onChange(steps.filter((_, j) => j !== i)); keepFocus(e.currentTarget, i, 'remove'); ws?.announce(`Step ${i + 1} removed.`) }}><span aria-hidden="true">{'\u2715'}</span></button>
          </div>
        )}
      </li>,
    )
  })
  return (
    <div className="dz-steps">
      {steps.length === 0 && <p className="dz-hint">No steps yet.</p>}
      {steps.length > 0 && <ol className="dz-steplist">{items}</ol>}
      <AddMenu label={addLabel} title="Add a step" starters={stepStarters(cur)} ro={ro} onPick={n => onChange([...steps, n])} />
    </div>
  )
}

export { assign, defaultCondition, isGet }
