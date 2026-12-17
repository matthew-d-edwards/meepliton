import { KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { MenuEntry } from './menus'

interface Props {
  title: string
  subtitle?: string
  entries: MenuEntry[]
  /** Where to open: a point (right click) or the element that opened it. */
  at: { x: number; y: number }
  onPick: (entry: MenuEntry) => void
  onClose: () => void
  /** Hide the group headings (a short, flat menu such as the bar's More). */
  plain?: boolean
}

const GROUP_TITLE: Record<MenuEntry['group'], string> = { add: 'Add', change: 'Change', organise: 'Organise', remove: 'Remove' }

/** One action menu for every kind of thing. Opens at a point; a bottom sheet on narrow screens (see CSS). */
export function ActionMenu({ title, subtitle, entries, at, onPick, onClose, plain = false }: Props) {
  const [trail, setTrail] = useState<MenuEntry[]>([])
  const [active, setActive] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: at.x, top: at.y })
  const typed = useRef({ text: '', at: 0 })

  const current = trail.length > 0 ? trail[trail.length - 1].children ?? [] : entries
  const heading = trail.length > 0 ? trail[trail.length - 1].label : title

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setPos({ left: Math.max(8, Math.min(at.x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - r.height - 8)) })
  }, [at.x, at.y, trail.length])

  useEffect(() => {
    const items = ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')
    items?.[active]?.focus()
  }, [active, trail.length])

  useEffect(() => {
    const down = (e: MouseEvent): void => { if (ref.current && !ref.current.contains(e.target as Node)) onClose() }
    document.addEventListener('mousedown', down)
    return () => document.removeEventListener('mousedown', down)
  }, [onClose])

  function activate(e: MenuEntry): void {
    if (e.children && e.children.length > 0 && !e.disabled) { setTrail(t => [...t, e]); setActive(0); return }
    if (e.disabled && !e.children) return
    onPick(e)
  }

  function onKeyDown(ev: KeyboardEvent): void {
    const n = current.length
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); if (trail.length > 0) { setTrail(t => t.slice(0, -1)); setActive(0) } else onClose(); return }
    if (ev.key === 'ArrowDown') { ev.preventDefault(); setActive(a => (a + 1) % n) }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); setActive(a => (a - 1 + n) % n) }
    else if (ev.key === 'Home') { ev.preventDefault(); setActive(0) }
    else if (ev.key === 'End') { ev.preventDefault(); setActive(n - 1) }
    else if (ev.key === 'ArrowRight') { const e = current[active]; if (e?.children) { ev.preventDefault(); activate(e) } }
    else if (ev.key === 'ArrowLeft') { if (trail.length > 0) { ev.preventDefault(); setTrail(t => t.slice(0, -1)); setActive(0) } }
    else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); const e = current[active]; if (e) activate(e) }
    else if (ev.key === 'Tab') { ev.preventDefault(); onClose() }
    else if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const now = Date.now()
      typed.current = { text: (now - typed.current.at < 800 ? typed.current.text : '') + ev.key.toLowerCase(), at: now }
      const i = current.findIndex(e => e.label.toLowerCase().startsWith(typed.current.text))
      if (i >= 0) setActive(i)
    }
  }

  const groups: MenuEntry['group'][] = ['add', 'change', 'organise', 'remove']
  return (
    <div className="dz-menu-layer">
      <div className="dz-menu-scrim" aria-hidden="true" onClick={onClose} />
      <div ref={ref} className="dz-actionmenu" style={pos} onKeyDown={onKeyDown}>
        <div className="dz-actionmenu-head">
          {trail.length > 0 && <button type="button" className="dz-icon-btn" aria-label="Back" onClick={() => { setTrail(t => t.slice(0, -1)); setActive(0) }}>{'\u2190'}</button>}
          <div>
            <p className="dz-actionmenu-title">{heading}</p>
            {subtitle && trail.length === 0 && <p className="dz-actionmenu-sub">{subtitle}</p>}
          </div>
        </div>
        <div role="menu" aria-label={`Actions for ${title}`} className="dz-actionmenu-list">
          {groups.map(g => {
            const list = current.filter(e => e.group === g)
            if (list.length === 0) return null
            return (
              <div key={g} role="group" aria-label={plain ? undefined : GROUP_TITLE[g]}>
                {trail.length === 0 && !plain && <p className="dz-actionmenu-group" aria-hidden="true">{GROUP_TITLE[g]}</p>}
                {list.map(e => {
                  const idx = current.indexOf(e)
                  return (
                    <button
                      key={e.id}
                      type="button"
                      role="menuitem"
                      tabIndex={idx === active ? 0 : -1}
                      aria-disabled={e.disabled ? true : undefined}
                      aria-haspopup={e.children ? 'menu' : undefined}
                      className={`dz-actionmenu-item${e.disabled ? ' dz-disabled' : ''}${g === 'remove' ? ' dz-danger' : ''}`}
                      onMouseEnter={() => setActive(idx)}
                      onClick={() => activate(e)}
                    >
                      <span className="dz-actionmenu-label">{e.label}</span>
                      {e.children && <span aria-hidden="true">{'\u203A'}</span>}
                      {e.shortcut && <span className="dz-actionmenu-key">{e.shortcut}</span>}
                      {(e.disabled || e.description) && <span className="dz-actionmenu-desc">{e.disabled ?? e.description}</span>}
                    </button>
                  )
                })}
              </div>
            )
          })}
          {current.length === 0 && <p className="dz-actionmenu-desc">Nothing to choose from yet.</p>}
        </div>
      </div>
    </div>
  )
}
