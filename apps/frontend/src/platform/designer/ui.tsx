import { ReactNode, useEffect, useId, useRef, useState } from 'react'
import type { Diagnostic } from '../../engine/types'
import { fieldId, useDesigner, useFieldDiagnostics } from './context'

// ── Dialog ───────────────────────────────────────────────────────────────────

interface DialogProps {
  title: string
  onClose: () => void
  children: ReactNode
  role?: 'dialog' | 'alertdialog'
  /** Element to focus first; defaults to the first focusable element. */
  initialFocusSelector?: string
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Dialog({ title, onClose, children, role = 'dialog', initialFocusSelector }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const node = ref.current
    const target = (initialFocusSelector ? node?.querySelector<HTMLElement>(initialFocusSelector) : null)
      ?? node?.querySelector<HTMLElement>(FOCUSABLE)
    target?.focus()
    return () => previous?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function onKeyDown(e: React.KeyboardEvent): void {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return }
    if (e.key !== 'Tab' || !ref.current) return
    const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE))
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  return (
    <div className="dz-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div
        ref={ref}
        className="dz-dialog"
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
      >
        <h2 id={titleId} className="dz-dialog-title">{title}</h2>
        {children}
      </div>
    </div>
  )
}

// ── Diagnostics display ──────────────────────────────────────────────────────

export function DiagnosticList({ items, id }: { items: Diagnostic[]; id?: string }) {
  const shown = useRef(new Set<string>())
  const keyOf = (d: Diagnostic): string => `${d.severity}|${d.path}|${d.message}`
  const fresh = new Set(items.map(keyOf).filter(k => !shown.current.has(k)))
  useEffect(() => { items.forEach(d => shown.current.add(keyOf(d))) })
  if (items.length === 0) return null
  return (
    <ul className="dz-diags" id={id}>
      {items.map(d => (
        <li
          key={keyOf(d)}
          className={d.severity === 'error' ? 'dz-diag dz-diag-error' : 'dz-diag dz-diag-warning'}
          role={fresh.has(keyOf(d)) ? 'alert' : undefined}
        >
          <span aria-hidden="true">{d.severity === 'error' ? '\u2716' : '\u25B2'} </span>
          {d.severity === 'error' ? 'Error: ' : 'Warning: '}{d.message}
          {d.line ? ` (line ${d.line}${d.column ? `, column ${d.column}` : ''})` : ''}
        </li>
      ))}
    </ul>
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
      <label htmlFor={id} className="dz-label">{label}</label>
      {children({ id, describedBy, invalid: hasErr, readOnly })}
      {hint && <p id={hintId} className="dz-hint">{hint}</p>}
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
  children: ReactNode
}

export function ListItem(p: ListItemProps) {
  const { readOnly, focusRequest } = useDesigner()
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
    <li className="dz-item">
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
      </h2>
      {hint && <p className="dz-hint">{hint}</p>}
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
