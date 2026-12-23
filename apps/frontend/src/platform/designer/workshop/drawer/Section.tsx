// A titled list of lines with an optional "+": the one list a thing's panel and the Rules page both draw.
import { Fragment, ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Picker } from '../Picker'
import { fromEntries } from '../pickerModel'
import { useWorkshop } from '../ctx'
import type { MenuEntry } from '../menus'
import './drawer.css'

const SHOWN = 6

export interface Plus { entries: MenuEntry[]; run: (id: string) => void; /** The list is somewhere else: the "+" opens it there. */ open?: (from: HTMLElement) => void; /** What the "+" is called, when not "Add to …". */ name?: string }

/**
 * A titled list of lines, with a "+" when it has things to add: picking an entry adds a line, and that new line opens. Over `limit` lines the
 * rest sit behind "N more", unless `reveal` (the line that is open) is among them. A page that tracks which line is open itself ignores
 * the `open` and `toggle` it is handed.
 */
export function Section({ title, keys, line, plus, limit = SHOWN, reveal, focus }: { title: string; focus?: string; keys: string[]; line: (key: string, open: boolean, toggle: () => void) => ReactNode; plus?: Plus; limit?: number; reveal?: string | null }) {
  const ws = useWorkshop()
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const armed = useRef(false)
  const sig = keys.join('\n')
  const seen = useRef(new Set(keys))
  const body = useRef<HTMLUListElement>(null)
    const nodes = useMemo(() => fromEntries(plus?.entries ?? []), [plus?.entries])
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
    <section className="dz-tr-list" aria-label={title} data-dz-focus={focus} tabIndex={focus ? -1 : undefined}>
      {/* The whole heading row presses the "+". */}
      <div className="dz-tr-head" onClick={e => { const plusButton = e.currentTarget.querySelector('button'); if (plusButton && !plusButton.contains(e.target as Node)) plusButton.click() }}>
        <h3 className="dz-dr-head">{title}</h3>
        {!ws.readOnly && plus && (
          <button type="button" className="dz-icon-btn dz-tr-plus" aria-label={plus.name ?? `Add to ${title}`} aria-haspopup="listbox" aria-expanded={at !== null} title={plus.name ?? `Add to ${title}`}
            onClick={e => { if (plus.open) { plus.open(e.currentTarget); return } const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.left, y: r.bottom + 4 }) }}>+</button>
        )}
      </div>
      {at && plus && (
        <Picker title={title} nodes={nodes} at={at} onClose={() => setAt(null)} onPick={n => { setAt(null); armed.current = true; plus.run(n.id) }} />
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
