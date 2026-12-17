// A proper tablist for the drawer: arrow keys, Home and End move between tabs; the chosen tab is remembered for the next thing of its kind.
import { KeyboardEvent, ReactNode, useId, useState } from 'react'
import './drawer.css'

export interface DrawerTab { id: string; label: string; body: ReactNode }

const remembered = new Map<string, string>()

export function DrawerTabs({ kind, label, tabs }: { kind: string; label: string; tabs: DrawerTab[] }) {
  const base = useId()
  const [picked, setPicked] = useState<string | undefined>(remembered.get(kind))
  const current = tabs.find(t => t.id === picked) ?? tabs[0]
  const choose = (id: string, focus = false): void => {
    setPicked(id); remembered.set(kind, id)
    if (focus) window.setTimeout(() => document.getElementById(`${base}-${id}`)?.focus(), 0)
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    const at = tabs.findIndex(t => t.id === current.id)
    let to = -1
    if (e.key === 'ArrowRight') to = (at + 1) % tabs.length
    else if (e.key === 'ArrowLeft') to = (at - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') to = tabs.length - 1
    if (to < 0) return
    e.preventDefault(); e.stopPropagation()
    choose(tabs[to].id, true)
  }
  if (tabs.length === 1) return <div className="dz-dr-panel">{tabs[0].body}</div>
  return (
    <>
      <div className="dz-dr-tabs" role="tablist" aria-label={label}>
        {tabs.map(t => (
          <button key={t.id} type="button" role="tab" id={`${base}-${t.id}`} className="dz-dr-tab" aria-selected={current.id === t.id} aria-controls={`${base}-panel`}
            tabIndex={current.id === t.id ? 0 : -1} onClick={() => choose(t.id)} onKeyDown={onKey}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-${current.id}`} className="dz-dr-panel">{current.body}</div>
    </>
  )
}
