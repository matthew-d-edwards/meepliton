// The editable pieces inside a sentence: a place, a number, a word. Each is a plain labelled control.
import { useEffect, useRef, useState } from 'react'
import type { Expr } from '../../../../engine/types'
import { bin, isLit, isGet, keyOf, ref } from './ast'
import { Choice, Env, Expect, choiceLabel, choicesFor, declaredChoices, describe, knownProps, litOrNumber, userCall, valueNameOf } from './env'

const NUMBER = '__number__'
const WORD = '__word__'
const CALC = '__calc__'

/** A text or number box that saves when you leave it, press Enter, or pause. */
export function DraftInput({ value, onCommit, label, type = 'text', disabled, className }: { value: string; onCommit: (v: string) => void; label: string; type?: 'text' | 'number'; disabled?: boolean; className?: string }) {
  const [draft, setDraft] = useState(value)
  const timer = useRef<number | undefined>(undefined)
  const last = useRef(value)
  useEffect(() => { setDraft(value); last.current = value }, [value])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const commit = (v: string): void => {
    window.clearTimeout(timer.current)
    if (v === last.current || (type === 'number' && v.trim() === '')) return
    last.current = v
    onCommit(v)
  }
  return (
    <input
      type={type} inputMode={type === 'number' ? 'numeric' : undefined} aria-label={label} value={draft} disabled={disabled} autoComplete="off" spellCheck={false}
      className={`dz-sl dz-sl-input${type === 'number' ? ' dz-sl-num' : ''}${className ? ` ${className}` : ''}`}
      onChange={e => { setDraft(e.target.value); window.clearTimeout(timer.current); const v = e.target.value; timer.current = window.setTimeout(() => commit(v), 700) }}
      onBlur={e => commit(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(draft) } }}
    />
  )
}

function withCurrent(choices: Choice[], node: Expr, env: Env): { list: Choice[]; index: number } {
  const k = keyOf(node)
  const i = choices.findIndex(c => keyOf(c.node) === k)
  if (i >= 0) return { list: choices, index: i }
  return { list: [{ node, label: describe(node, env) ?? 'something else' }, ...choices], index: 0 }
}

/** Choose one thing (a place, a piece, a player...) from a list made from the game. */
export function PickSlot({ label, node, env, expect, onChange, ro }: { label: string; node: Expr; env: Env; expect: Expect; onChange: (n: Expr) => void; ro: boolean }) {
  const { list, index } = withCurrent(choicesFor(env, expect), node, env)
  return (
    <>
      <select className="dz-sl" aria-label={label} value={index} disabled={ro} onChange={e => onChange(list[Number(e.target.value)].node)}>
        {list.map((c, i) => <option key={`${i}${keyOf(c.node)}`} value={i}>{c.label}</option>)}
      </select>
      <CallArgs node={node} env={env} ro={ro} onChange={onChange} />
    </>
  )
}

/** The inputs of one of the game's own calculations, each a choice from the game or a word or number typed in. */
export function CallArgs({ node, env, onChange, ro }: { node: Expr; env: Env; onChange: (n: Expr) => void; ro: boolean }) {
  const uc = userCall(node, env)
  if (!uc || uc.args.length === 0 || !isCallNode(node)) return null
  return (
    <span className="dz-sl-group dz-callargs">
      {uc.args.map((a, i) => (
        <span key={i} className="dz-callarg">
          <span className="dz-callarg-name">{uc.params[i]}:</span>
          <ValueSlot label={`Input ${uc.params[i]} of ${uc.fn}`} node={a as Expr} env={env} left={ref('_')} ro={ro}
            onChange={n => onChange({ ...node, args: node.args.map((x, j) => (j === i ? n : x)) })} />
        </span>
      ))}
    </span>
  )
}
const isCallNode = (n: Expr): n is Extract<Expr, { op: 'call' }> => typeof n === 'object' && n !== null && n.op === 'call'


/** A number typed in, or something that works one out (a value, how many pieces are in a place). */
export function NumSlot({ label, node, env, onChange, ro }: { label: string; node: Expr; env: Env; onChange: (n: Expr) => void; ro: boolean }) {
  const isNum = typeof node === 'number'
  const choices = choicesFor(env, 'number')
  const { list, index } = isNum ? { list: choices, index: -1 } : withCurrent(choices, node, env)
  return (
    <span className="dz-sl-group">
      <select className="dz-sl" aria-label={`${label}: kind`} value={isNum ? NUMBER : String(index)} disabled={ro}
        onChange={e => { if (e.target.value === NUMBER) onChange(1); else onChange(list[Number(e.target.value)].node) }}>
        <option value={NUMBER}>a number</option>
        {list.map((c, i) => <option key={`${i}${keyOf(c.node)}`} value={i}>{c.label}</option>)}
      </select>
      {isNum && <DraftInput type="number" label={label} value={String(node)} disabled={ro} onCommit={v => onChange(Math.trunc(Number(v)))} />}
      <CallArgs node={node} env={env} ro={ro} onChange={onChange} />
    </span>
  )
}

/** The far side of "is": a piece's property, a value, or a word or number typed in. */
export function ValueSlot({ label, node, env, left, onChange, ro }: { label: string; node: Expr; env: Env; left: Expr; onChange: (n: Expr) => void; ro: boolean }) {
  const typed = typeof node === 'number' || isLit(node) || node === null
  const choices = choicesFor(env, 'any')
  const { list, index } = typed ? { list: choices, index: -1 } : withCurrent(choices, node, env)
  const own = valueNameOf(left)
  const prop = (own === 'new' || own === 'old') && env.watchName ? env.watchName : own
  const declared = prop ? declaredChoices(env.def, prop) : null
  const values = declared ? declared.values : own && isGet(left) && prop ? knownProps(env.def).get(prop) ?? [] : []
  const shown = (v: string | number | boolean): string => (declared && (typeof v === 'string' || typeof v === 'number') ? choiceLabel(declared, v) : String(v))
  const text = typeof node === 'number' ? String(node) : isLit(node) ? node.value : ''
  const toNode = (raw: string): Expr => { const v = values.find(x => String(x) === raw); return typeof v === 'number' ? v : typeof v === 'string' ? { op: 'lit', value: v } : litOrNumber(raw) }
  return (
    <span className="dz-sl-group">
      <select className="dz-sl" aria-label={`${label}: kind`} value={typed ? WORD : String(index)} disabled={ro}
        onChange={e => { if (e.target.value === WORD) onChange(values.length > 0 ? toNode(String(values[0])) : litOrNumber('1')); else if (e.target.value === CALC) onChange(bin('+', typeof node === 'number' ? node : 1, 1)); else onChange(list[Number(e.target.value)].node) }}>
        <option value={WORD}>{typeof node === 'number' ? 'a number' : values.length > 0 ? 'a particular one' : 'a word or number'}</option>
        <option value={CALC}>a calculation (plus, minus, how many...)</option>
        {list.map((c, i) => <option key={`${i}${keyOf(c.node)}`} value={i}>{c.label}</option>)}
      </select>
      {typed && (values.length > 0
        ? (
          <select className="dz-sl" aria-label={label} value={text} disabled={ro} onChange={e => onChange(toNode(e.target.value))}>
            {!values.some(v => String(v) === text) && <option value={text}>{text || '(nothing)'}</option>}
            {values.map(v => <option key={String(v)} value={String(v)}>{shown(v)}</option>)}
          </select>
        )
        : <DraftInput label={label} value={text} disabled={ro} onCommit={v => onChange(litOrNumber(v))} />)}
      <CallArgs node={node} env={env} ro={ro} onChange={onChange} />
    </span>
  )
}
