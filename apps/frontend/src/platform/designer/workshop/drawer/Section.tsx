// A titled list of lines with an optional "+": the one list a thing's panel and the Rules page both draw.
import { Fragment, ReactNode, useEffect, useRef, useState } from 'react'
import { ActionMenu } from '../ActionMenu'
import { useWorkshop } from '../ctx'
import type { MenuEntry } from '../menus'
import './drawer.css'

const SHOWN = 6

export interface Plus { entries: MenuEntry[]; run: (id: string) => void }

/**
 * A titled list of lines, with a "+" when it has things to add: picking an entry adds a line, and that new line opens. Over `limit` lines the
 * rest sit behind "N more", unless `reveal` (the line that is open) is among them. A page that tracks which line is open itself ignores
 * the `open` and `toggle` it is handed.
 */
export function Section({ title, keys, line, plus, limit = SHOWN, reveal }: { title: string; keys: string[]; line: (key: string, open: boolean, toggle: () => void) => ReactNode; plus?: Plus; limit?: number; reveal?: string | null }) {
  const ws = useWorkshop()
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const armed = useRef(false)
  const sig = keys.join('\n')
  const seen = useRef(new Set(keys))
  const body = useRef<HTMLUListElement>(null)
  const plusBtn = useRef<HTMLButtonElement>(null)
  /** The menu is gone: focus goes back to the "+" that opened it (a new line then takes it, see below). */
  const closeMenu = (): void => { setAt(null); window.setTimeout(() => plusBtn.current?.focus(), 0) }
  // A chip on the Rules page sends you here with its line open.
  useEffect(() => {
    const want = ws.line.open
    if (want && keys.includes(want)) { setOpen(want); setAll(true) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.line.open, sig])
  // After "+", the line that appeared opens, and focus goes to its first field.
  useEffect(() => {
    const fresh = keys.find(k => !seen.current.has(k))
    seen.current = new Set(keys)
    if (!armed.current || !fresh) return
    armed.current = false
    setOpen(fresh); setAll(true)
    window.setTimeout(() => body.current?.querySelector<HTMLElement>('[data-open] .dz-tr-body input, [data-open] .dz-tr-body select, [data-open] .dz-tr-body textarea, [data-open] .dz-tr-body button')?.focus(), 60)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])
  const shown = all || (reveal != null && keys.indexOf(reveal) >= limit) ? keys : keys.slice(0, limit)
  return (
    <section className="dz-tr-list" aria-label={title}>
      <div className="dz-tr-head">
        <h3 className="dz-dr-head">{title}</h3>
        {!ws.readOnly && plus && plus.entries.length > 0 && (
          <button ref={plusBtn} type="button" className="dz-icon-btn dz-tr-plus" aria-label={`Add to ${title}`} aria-haspopup="menu" aria-expanded={at !== null} title={`Add to ${title}`}
            onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.left, y: r.bottom + 4 }) }}>+</button>
        )}
      </div>
      {at && plus && (
        <ActionMenu title={title} entries={plus.entries} at={at} plain onClose={closeMenu} onPick={e => { closeMenu(); armed.current = true; plus.run(e.id) }} />
      )}
      {keys.length > 0 && (
        <ul className="dz-tr-lines" ref={body}>
          {shown.map(k => <Fragment key={k}>{line(k, open === k, () => setOpen(open === k ? null : k))}</Fragment>)}
          {keys.length > shown.length && <li><button type="button" className="dz-tr-more" onClick={() => setAll(true)}>{keys.length - shown.length} more</button></li>}
        </ul>
      )}
    </section>
  )
}
