// The small controls inside a sentence: a stepper, a row of value chips, a text box. Each is a plain labelled control.
import { KeyboardEvent, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Expr } from '../../../../engine/types'
import { arithNames, parseArith, printArith, wordAt } from './arith'
import type { Env } from './env'

const escapeRe = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A line of a sentence with the names of the move's picks set as chips: the same words and style as the pick's own header. */
export function Said({ text, names }: { text: string; names: string[] }) {
  const ns = [...new Set(names.filter(n => n !== ''))].sort((a, b) => b.length - a.length)
  if (ns.length === 0) return <>{text}</>
  const parts = text.split(new RegExp(`(?<![\\p{L}\\p{N}])(${ns.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'u'))
  return <>{parts.map((t, i) => (i % 2 === 1 ? <span key={i} className="dz-ru-pick-name">{t}</span> : t))}</>
}

let openAt = 0
/** The next value menu that appears (within a moment) opens itself: a condition was just added and needs its value. */
export function openNextValueMenu(): void { openAt = Date.now() + 1500 }
export function takeOpenRequest(): boolean { if (openAt > Date.now()) { openAt = 0; return true } return false }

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

/** A whole number with a button each side. */
export function Stepper({ label, value, onChange, disabled, min }: { label: string; value: number; onChange: (n: number) => void; disabled?: boolean; min?: number }) {
  const set = (n: number): void => onChange(min !== undefined ? Math.max(min, n) : n)
  return (
    <span className="dz-stepper">
      <button type="button" className="dz-x dz-step-btn" aria-label={`${label}: one less`} title={!disabled && min !== undefined && value <= min ? 'At the least' : undefined} disabled={disabled || (min !== undefined && value <= min)} onClick={() => set(value - 1)}><span aria-hidden="true">{'\u2212'}</span></button>
      <DraftInput type="number" label={label} value={String(value)} disabled={disabled} onCommit={v => set(Math.trunc(Number(v)))} />
      <button type="button" className="dz-x dz-step-btn" aria-label={`${label}: one more`} title={`${label}: one more`} disabled={disabled} onClick={() => set(value + 1)}><span aria-hidden="true">+</span></button>
    </span>
  )
}

/**
 * A number typed as arithmetic: whole numbers, the names of the game's own values (offered as you type), + \u2212 \u00D7 \u00F7 and brackets.
 * It saves on Enter or when you leave the box, never half-typed, and shows what the saved value reads as. A plain number also has \u2212 and + buttons.
 */
export function NumberBox({ label, node, env, ro, onChange }: { label: string; node: Expr; env: Env; ro?: boolean; onChange: (n: Expr) => void }) {
  const names = useMemo(() => arithNames(env), [env])
  const saved = printArith(node, env, names) ?? ''
  const plain = typeof node === 'number'
  const [draft, setDraft] = useState(saved)
  const [error, setError] = useState<string | null>(null)
  const [caret, setCaret] = useState(0)
  const [shown, setShown] = useState(false)
  const [active, setActive] = useState(-1)
  const box = useRef<HTMLInputElement>(null)
  const at = useRef<number | null>(null)
  const uid = useId()
  useEffect(() => { setDraft(saved); setError(null) }, [saved])
  useLayoutEffect(() => { if (at.current !== null && box.current) { box.current.setSelectionRange(at.current, at.current); at.current = null } })
  const norm = (t: string): string => t.replace(/[\u2019\u2018]/g, "'").toLowerCase()
  const { word, from } = wordAt(draft, caret)
  const options = shown && /\p{L}/u.test(word) ? names.filter(n => norm(n.label).includes(norm(word)) && norm(n.label) !== norm(word) && norm(n.label.replace(/^(your|the|a|an|its)\s+/i, '')) !== norm(word)).slice(0, 6) : []
  const commit = (text: string): void => {
    if (text.trim() === saved) { setError(null); return }
    const r = parseArith(text, env, names)
    if ('error' in r) { setError(r.error); return }
    setError(null)
    onChange(r.node)
  }
  const choose = (i: number): void => {
    const o = options[i]
    if (!o) return
    const next = draft.slice(0, from) + o.label + draft.slice(caret)
    setDraft(next); setCaret(from + o.label.length); at.current = from + o.label.length; setActive(-1); setShown(false)
  }
  const step = (d: number): void => { if (typeof node === 'number') onChange(node + d) }
  return (
    <span className="dz-numbox">
      {plain && /^\d*$/.test(draft.trim()) && <button type="button" className="dz-x dz-step-btn" aria-label={`${label}: one less`} title={`${label}: one less`} disabled={ro} onClick={() => step(-1)}><span aria-hidden="true">{'\u2212'}</span></button>}
      <input ref={box} type="text" className="dz-sl dz-sl-input dz-numbox-in" role="combobox" aria-label={label} aria-invalid={error !== null} aria-autocomplete="list" aria-expanded={options.length > 0}
        aria-controls={options.length > 0 ? `${uid}-list` : undefined} aria-activedescendant={active >= 0 && options[active] ? `${uid}-opt-${active}` : undefined} aria-describedby={error ? `${uid}-err` : undefined}
        value={draft} disabled={ro} autoComplete="off" spellCheck={false} size={Math.max(plain ? 3 : 8, draft.length + 1)}
        onChange={e => { setDraft(e.target.value); setCaret(e.target.selectionStart ?? e.target.value.length); setShown(true); setActive(-1); setError(null) }}
        onSelect={e => setCaret(e.currentTarget.selectionStart ?? 0)}
        onBlur={e => { setShown(false); commit(e.target.value) }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown' && options.length > 0) { e.preventDefault(); setActive(a => (a + 1) % options.length) }
          else if (e.key === 'ArrowUp' && options.length > 0) { e.preventDefault(); setActive(a => (a <= 0 ? options.length - 1 : a - 1)) }
          else if (e.key === 'Enter') { e.preventDefault(); if (active >= 0 && options.length > 0) choose(active); else { setShown(false); commit(draft) } }
          else if (e.key === 'Escape' && options.length > 0) { e.stopPropagation(); setShown(false); setActive(-1) }
        }} />
      {plain && /^\d*$/.test(draft.trim()) && <button type="button" className="dz-x dz-step-btn" aria-label={`${label}: one more`} title={`${label}: one more`} disabled={ro} onClick={() => step(1)}><span aria-hidden="true">+</span></button>}
      {options.length > 0 && (
        <span id={`${uid}-list`} className="dz-numbox-list" role="listbox" aria-label={`${label}: names`}>
          {options.map((o, i) => (
            <span key={o.label} id={`${uid}-opt-${i}`} role="option" aria-selected={i === active} className={`dz-numbox-opt${i === active ? ' dz-on' : ''}`} onMouseDown={e => { e.preventDefault(); choose(i) }}>{o.label}</span>
          ))}
        </span>
      )}
      {error && <span id={`${uid}-err`} className="dz-numbox-err" role="alert">{error}</span>}
    </span>
  )
}

/** A few values to choose from, side by side. */
export function ValueChips({ label, values, current, onPick, disabled }: { label: string; values: { id: string; label: string }[]; current: string; onPick: (id: string) => void; disabled?: boolean }) {
  // One tab stop; the arrow keys move to and choose the next value, as a radio group does.
  const stop = values.some(v => v.id === current) ? current : values[0]?.id
  const arrow = (e: KeyboardEvent<HTMLSpanElement>): void => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (step === 0 || disabled || values.length === 0) return
    e.preventDefault()
    const at = values.findIndex(v => v.id === current)
    const next = values[(Math.max(0, at) + step + values.length) % values.length]
    onPick(next.id)
    const radios = e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')
    window.setTimeout(() => radios[values.indexOf(next)]?.focus(), 0)
  }
  return (
    <span className="dz-chips" role="radiogroup" aria-label={label} onKeyDown={arrow}>
      {values.map(v => (
        <button key={v.id} type="button" role="radio" aria-checked={v.id === current} tabIndex={v.id === stop ? 0 : -1} disabled={disabled} className={`dz-chipbtn dz-tap${v.id === current ? ' dz-on' : ''}`} onClick={() => onPick(v.id)}>{v.label}</button>
      ))}
    </span>
  )
}
