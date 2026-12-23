import { ReactNode, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Diagnostic, Expr } from '../../engine/types'
import { fieldId, useDesigner, useFieldDiagnostics } from './context'
import { WorkshopContext } from './workshop/ctx'
import { describeWhen, hasWhen, whenState } from './options'

// ── Popups ───────────────────────────────────────────────────────────────────

/** While `open`: a press outside `inside` calls `away`; Escape calls `escape`, and the key goes no further unless that returns false. */
export function useDismiss(open: boolean, inside: RefObject<Element | null>, away: () => void, escape?: (target: Node) => boolean | void, press: 'mousedown' | 'pointerdown' = 'mousedown'): void {
  const call = useRef({ away, escape })
  call.current = { away, escape }
  useEffect(() => {
    if (!open) return undefined
    const down = (e: Event): void => { if (inside.current && !inside.current.contains(e.target as Node)) call.current.away() }
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape' && call.current.escape && call.current.escape(e.target as Node) !== false) { e.preventDefault(); e.stopPropagation() } }
    document.addEventListener(press, down)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener(press, down); document.removeEventListener('keydown', key, true) }
  }, [open, inside, press])
}

/** Slide a panel under a button sideways until it is on the screen. */
export function useOnScreen(panel: RefObject<HTMLElement | null>, open: boolean): void {
  useLayoutEffect(() => {
    const el = panel.current
    if (!open || !el) return
    el.style.transform = ''
    const r = el.getBoundingClientRect()
    const shift = r.right > window.innerWidth - 8 ? window.innerWidth - 8 - r.right : r.left < 8 ? 8 - r.left : 0
    if (shift !== 0) el.style.transform = `translateX(${shift}px)`
  }, [panel, open])
}

// ── Dialog ───────────────────────────────────────────────────────────────────

interface DialogProps {
  title: string
  onClose: () => void
  children: ReactNode
  role?: 'dialog' | 'alertdialog'
  /** Element to focus first; defaults to the first focusable element. */
  initialFocusSelector?: string
  /** A roomy dialog for editors with pictures in them. */
  wide?: boolean
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Dialog({ title, onClose, children, role = 'dialog', initialFocusSelector, wide = false }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const node = ref.current
    const target = (initialFocusSelector ? node?.querySelector<HTMLElement>(initialFocusSelector) : null)
      ?? Array.from(node?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).find(x => x.tabIndex >= 0)
    target?.focus()
    return () => previous?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Escape closes the dialog even when focus has slipped out of it (a click on its text or background leaves focus on the page).
  // Inside the dialog the handler below deals with it; a menu or field that took the key stops it before it gets here.
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented || ref.current?.contains(e.target as Node)) return
      const open = document.querySelectorAll('.dz-dialog')
      if (open[open.length - 1] !== ref.current) return
      e.stopPropagation()
      close.current()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])

  function onKeyDown(e: React.KeyboardEvent): void {
    // Like "Done": leaving a field first lets it keep what was typed (fields save when they lose focus).
    if (e.key === 'Escape') { e.stopPropagation(); (document.activeElement as HTMLElement | null)?.blur?.(); onClose(); return }
    if (e.key !== 'Tab' || !ref.current) return
    // Only real tab stops: the unchosen radios of a group are not, so they cannot be the first or last.
    const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(x => x.tabIndex >= 0)
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  return (
    <div className="dz-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div
        ref={ref}
        className={`dz-dialog${wide ? ' dz-dialog-wide' : ''}`}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <h2 id={titleId} className="dz-dialog-title">{title}</h2>
        {children}
      </div>
    </div>
  )
}

// ── Diagnostics display ──────────────────────────────────────────────────────

/** "(only when Harbour buildings is on)": says which option setting a problem belongs to. */
export function SettingNote({ d }: { d: Diagnostic }) {
  if (!d.setting) return null
  return <> (only with {d.setting})</>
}

/** A problem under a field, said as the Workshop says it everywhere: the thing's on-screen name, what is wrong, and the one-click fix when there is one. */
export function DiagnosticList({ items, id }: { items: Diagnostic[]; id?: string }) {
  const shown = useRef(new Set<string>())
  const ws = useContext(WorkshopContext)
  const keyOf = (d: Diagnostic): string => `${d.severity}|${d.path}|${d.message}`
  const fresh = new Set(items.map(keyOf).filter(k => !shown.current.has(k)))
  useEffect(() => { items.forEach(d => shown.current.add(keyOf(d))) })
  if (items.length === 0) return null
  return (
    <ul className="dz-diags" id={id}>
      {items.map(d => {
        const p = ws ? ws.said(d) : null
        return (
          <li
            key={keyOf(d)}
            className={d.severity === 'error' ? 'dz-diag dz-diag-error' : 'dz-diag dz-diag-warning'}
            role={fresh.has(keyOf(d)) ? 'alert' : undefined}
          >
            <span aria-hidden="true">{d.severity === 'error' ? '\u2716' : '\u25B2'} </span>
            <span className="sr-only">{d.severity === 'error' ? 'Error: ' : 'Warning: '}</span>
            {p ? p.sentence : d.message}<SettingNote d={d} />
            {!p && d.line ? ` (line ${d.line}${d.column ? `, column ${d.column}` : ''})` : ''}
            {p?.fix && ws && !ws.readOnly && <> <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={e => p.fix?.run(e.currentTarget)}>{p.fix.label}</button></>}
          </li>
        )
      })}
    </ul>
  )
}


// ── InfoButton: the "?" that holds help text so the page does not have to ───────────────────────────────

/**
 * A small "?" button with a popover. Keyboard reachable; Enter or Space opens it, Escape or a click outside closes it
 * (and Escape returns focus to the button). `describes` is the id other controls can point `aria-describedby` at.
 */
export function InfoButton({ text, label = 'More information', describes }: { text: ReactNode; label?: string; describes?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLSpanElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useDismiss(open, root, () => setOpen(false), () => { setOpen(false); btn.current?.focus() })
  useOnScreen(panel, open)
  return (
    <span className="dz-info" ref={root}>
      <button ref={btn} type="button" className="dz-info-btn" aria-label={label} aria-expanded={open} aria-controls={open ? id : undefined} title={label} onClick={() => setOpen(o => !o)}>
        <span aria-hidden="true">?</span>
      </button>
      {open && <span ref={panel} id={describes ?? id} role="note" className="dz-info-pop">{text}</span>}
    </span>
  )
}

// ── Field ────────────────────────────────────────────────────────────────────

interface FieldProps {
  path: string
  label: string
  hint?: string
  className?: string
  children: (a: { id: string; describedBy: string | undefined; invalid: boolean; readOnly: boolean }) => ReactNode
}

export function Field({ path, label, hint, className, children }: FieldProps) {
  const { readOnly } = useDesigner()
  const diags = useFieldDiagnostics(path)
  const id = fieldId(path)
  const hintId = `${id}-hint`
  const errId = `${id}-diag`
  const hasErr = diags.some(d => d.severity === 'error')
  const describedBy = [hint ? hintId : null, diags.length > 0 ? errId : null].filter(Boolean).join(' ') || undefined
  return (
    <div className={`dz-field${hasErr ? ' dz-field-invalid' : diags.length > 0 ? ' dz-field-warn' : ''}${className ? ` ${className}` : ''}`}>
      <span className="dz-label-row">
        <label htmlFor={id} className="dz-label">{label}</label>
        {hint && <InfoButton text={hint} label={`About ${label}`} />}
      </span>
      {children({ id, describedBy, invalid: hasErr, readOnly })}
      {hint && <span id={hintId} hidden>{hint}</span>}
      <DiagnosticList items={diags} id={errId} />
    </div>
  )
}

// ── Disclosure list item ─────────────────────────────────────────────────────

interface ListItemProps {
  /** Definition path of this item, e.g. `actions[2]` — used to auto-open on problem jumps. */
  path: string
  title: string
  summary?: string
  noun: string
  index: number
  count: number
  defaultOpen?: boolean
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
  badge?: number
  /** Section 16.2: shows a "conditional" badge, and greys the item when the preview leaves it out. */
  when?: Expr
  /** Extra short labels shown beside the title (for example "Replaces the base game's version"). */
  tags?: string[]
  children: ReactNode
}

/** Badge text for an element that carries a `when`, and whether the previewed options leave it out. */
export function WhenBadge({ when }: { when: Expr | undefined }) {
  const { options, previewValues } = useDesigner()
  if (!hasWhen(when)) return null
  const state = whenState(when, previewValues)
  const text = describeWhen(when, options)
  return (
    <span className="dz-cond-badge" data-state={state}>
      <span aria-hidden="true">{'\u25D0'} </span>Only when {text}
      {state === 'excluded' && <span className="dz-cond-out"> {'\u2014'} left out in this preview</span>}
    </span>
  )
}

export function ListItem(p: ListItemProps) {
  const { readOnly, focusRequest, previewValues } = useDesigner()
  const excluded = hasWhen(p.when) && whenState(p.when, previewValues) === 'excluded'
  const [open, setOpen] = useState(p.defaultOpen ?? false)
  const [confirming, setConfirming] = useState(false)
  const bodyId = useId()

  useEffect(() => {
    if (focusRequest && (focusRequest.path === p.path || focusRequest.path.startsWith(`${p.path}.`) || focusRequest.path.startsWith(`${p.path}[`))) {
      setOpen(true)
    }
  }, [focusRequest, p.path])

  const name = p.title || `${p.noun} ${p.index + 1}`
  return (
    <li className={`dz-item${excluded ? ' dz-item-excluded' : ''}`}>
      <div className="dz-item-head">
        <button
          type="button"
          className="dz-item-toggle"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(o => !o)}
        >
          <span className="dz-chevron" aria-hidden="true">{open ? '\u25BE' : '\u25B8'}</span>
          <span className="dz-item-title">{name}</span>
          {p.summary && <span className="dz-item-summary">{p.summary}</span>}
          {p.badge ? <span className="dz-badge" aria-label={`${p.badge} problem${p.badge === 1 ? '' : 's'}`}>{p.badge}</span> : null}
        </button>
        {(p.tags ?? []).map(t => <span key={t} className="dz-tag">{t}</span>)}
        {hasWhen(p.when) && <span className="dz-item-when"><WhenBadge when={p.when} /></span>}
        {!readOnly && (
          <div className="dz-item-tools">
            <button type="button" className="dz-icon-btn" aria-label={`Move ${p.noun} ${name} up`} disabled={p.index === 0} onClick={() => p.onMove(-1)}>{'\u2191'}</button>
            <button type="button" className="dz-icon-btn" aria-label={`Move ${p.noun} ${name} down`} disabled={p.index === p.count - 1} onClick={() => p.onMove(1)}>{'\u2193'}</button>
            {confirming ? (
              <span className="dz-confirm" role="group" aria-label={`Remove ${name}?`}>
                Remove?
                <button type="button" className="dz-link-btn" onClick={() => { setConfirming(false); p.onRemove() }}>Yes</button>
                <button type="button" className="dz-link-btn" onClick={() => setConfirming(false)}>No</button>
              </span>
            ) : (
              <button type="button" className="dz-icon-btn" aria-label={`Remove ${p.noun} ${name}`} onClick={() => setConfirming(true)}>{'\u2715'}</button>
            )}
          </div>
        )}
      </div>
      {open && <div className="dz-item-body" id={bodyId}>{p.children}</div>}
    </li>
  )
}

export function Section({ title, hint, paths, children }: { title: string; hint?: string; paths: string[]; children: ReactNode }) {
  const { focusRequest } = useDesigner()
  const [open, setOpen] = useState(true)
  const id = useId()
  useEffect(() => {
    if (focusRequest && paths.some(x => focusRequest.path === x || focusRequest.path.startsWith(`${x}[`) || focusRequest.path.startsWith(`${x}.`))) setOpen(true)
  }, [focusRequest, paths])
  return (
    <section className="dz-section" aria-labelledby={`${id}-h`}>
      <h2 className="dz-section-title" id={`${id}-h`} tabIndex={-1}>
        <button type="button" className="dz-section-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
          <span className="dz-chevron" aria-hidden="true">{open ? '\u25BE' : '\u25B8'}</span> {title}
        </button>
        {hint && <InfoButton text={hint} label={`About ${title}`} />}
      </h2>
      {open && <div id={id} className="dz-section-body">{children}</div>}
    </section>
  )
}

export function moveItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const j = index + delta
  if (j < 0 || j >= list.length) return list
  const next = list.slice()
  ;[next[index], next[j]] = [next[j], next[index]]
  return next
}

// ── Chip input ───────────────────────────────────────────────────────────────

interface ChipInputProps {
  id: string
  label: string
  values: string[]
  onChange: (values: string[]) => void
  describedBy?: string
  invalid?: boolean
  readOnly?: boolean
  placeholder?: string
}

export function ChipInput({ id, label, values, onChange, describedBy, invalid, readOnly, placeholder }: ChipInputProps) {
  const [draft, setDraft] = useState('')

  function commit(raw: string): void {
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean)
    if (parts.length === 0) return
    onChange([...values, ...parts.filter(p => !values.includes(p))])
    setDraft('')
  }

  return (
    <div className="dz-chips">
      <ul className="dz-chip-list" aria-label={label}>
        {values.map(v => (
          <li key={v} className="dz-chip">
            <span>{v}</span>
            {!readOnly && (
              <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter(x => x !== v))}>{'\u2715'}</button>
            )}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <input
          id={id}
          type="text"
          value={draft}
          placeholder={placeholder ?? 'Type and press Enter'}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={e => {
            const v = e.target.value
            if (v.includes(',')) commit(v); else setDraft(v)
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); commit(draft) }
            else if (e.key === 'Backspace' && draft === '' && values.length > 0) onChange(values.slice(0, -1))
          }}
          onBlur={() => commit(draft)}
        />
      )}
    </div>
  )
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = (): void => setMatches(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return matches
}
