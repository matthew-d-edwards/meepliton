import { Fragment, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { buildMenu, MenuEntry } from './menus'
import { useWorkshop } from './ctx'
import { KindIcon } from './icons'
import { listThings, nameOf } from './model'

export interface PaletteCommand { id: string; label: string; hint?: string; run: () => void }

interface Result { id: string; group: string; label: string; hint: string; kind?: 'thing'; run: () => void; thingKind?: string }

function flatten(entries: MenuEntry[], prefix = ''): { entry: MenuEntry; label: string }[] {
  return entries.flatMap(e => (e.children ? flatten(e.children, `${prefix}${e.label} > `) : [{ entry: e, label: `${prefix}${e.label}` }]))
}

export function CommandPalette({ commands, onClose }: { commands: PaletteCommand[]; onClose: () => void }) {
  const ws = useWorkshop()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    inputRef.current?.focus()
    return () => prev?.focus()
  }, [])

  const results = useMemo<Result[]>(() => {
    const raw = q.trim()
    const mode = raw.startsWith('>') ? 'cmd' : raw.startsWith('#') ? 'thing' : 'all'
    const needle = (mode === 'all' ? raw : raw.slice(1)).trim().toLowerCase()
    const words = needle.split(/\s+/).filter(Boolean)
    const match = (s: string): boolean => { const l = s.toLowerCase(); return words.every(w => l.includes(w)) }
    const out: Result[] = []
    if (mode !== 'thing') {
      const sel = ws.selected
      const label = nameOf(ws.def, sel)
      for (const { entry, label: l } of flatten(buildMenu(ws.def, sel, { stage: ws.stageHint }))) {
        if (!match(l)) continue
        out.push({ id: `menu:${entry.id}:${l}`, group: `For ${sel.kind === 'game' ? 'the game' : label}`, label: l, hint: entry.disabled ?? entry.description ?? '', run: () => { onClose(); ws.runEntry(entry, sel) } })
      }
      for (const c of commands) if (match(c.label)) out.push({ id: `cmd:${c.id}`, group: 'Commands', label: c.label, hint: c.hint ?? '', run: () => { onClose(); c.run() } })
    }
    if (mode !== 'cmd') {
      for (const r of listThings(ws.def)) {
        if (!match(`${r.name} ${r.thing.id} ${r.group}`)) continue
        out.push({ id: `thing:${r.group}:${r.thing.id}`, group: 'Things in this game', label: r.name, hint: `${r.group.replace(/s$/, '')}, ${r.summary}`, thingKind: r.thing.kind, run: () => { onClose(); ws.select(r.thing) } })
      }
    }
    return out.slice(0, 60)
  }, [q, ws, commands, onClose])

  useEffect(() => { setActive(0) }, [q])
  useEffect(() => { listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }) }, [active])

  function onKey(e: KeyboardEvent<HTMLInputElement>): void {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(results.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); results[active]?.run() }
    else if (e.key === 'Escape') { e.preventDefault(); onClose() }
    else if (e.key === 'Tab') e.preventDefault() // the box is the only control: keep focus inside the dialog
  }

  let lastGroup = ''
  return (
    <div className="dz-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dz-dialog dz-palette-dialog" role="dialog" aria-modal="true" aria-label="Find or do anything">
        <label htmlFor="dz-cmd-input" className="dz-label">Find anything, or do anything</label>
        <input
          id="dz-cmd-input" ref={inputRef} type="text" role="combobox" aria-expanded="true" aria-controls="dz-cmd-list" aria-autocomplete="list"
          aria-activedescendant={results[active] ? `dz-cmd-${active}` : undefined}
          value={q} placeholder="Type a name, or an action like add a stage. Start with > for commands, # for things." autoComplete="off"
          onChange={e => setQ(e.target.value)} onKeyDown={onKey}
        />
        <p className="sr-only" role="status">{results.length} result{results.length === 1 ? '' : 's'}</p>
        <ul id="dz-cmd-list" ref={listRef} role="listbox" aria-label="Results" className="dz-cmd-list">
          {results.map((r, i) => {
            const head = r.group !== lastGroup ? <li key={`g-${r.group}-${i}`} role="presentation" className="dz-cmd-group">{r.group}</li> : null
            lastGroup = r.group
            return (
              <Fragment key={r.id}>
                {head}
                <li id={`dz-cmd-${i}`} role="option" aria-selected={i === active} className={`dz-cmd-item${i === active ? ' dz-on' : ''}`}
                  onMouseMove={() => setActive(i)} onClick={() => r.run()}>
                  {r.thingKind && <KindIcon kind={r.thingKind as 'piece'} />}
                  <span className="dz-cmd-label">{r.label}</span>
                  {r.hint && <span className="dz-cmd-hint">{r.hint}</span>}
                </li>
              </Fragment>
            )
          })}
          {results.length === 0 && <li role="presentation" className="dz-hint">Nothing found.</li>}
        </ul>
      </div>
    </div>
  )
}
