import { ReactNode, useEffect, useId, useRef } from 'react'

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
        className="dz-dialog"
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
