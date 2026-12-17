import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { TableView } from '../../../engine/types'
import styles from '../layout.module.css'
import { packColumns, resolveTable, stackColumns } from '../tableLayout'
import { GroupBlock } from './GroupBlock'
import type { Block } from './GroupBlock'

/** True on a phone-width screen (the same 700 px line the rest of the renderer uses). */
function usePhoneWidth(): boolean {
  const q = '(max-width: 699px)'
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(q).matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const m = window.matchMedia(q)
    const on = () => setPhone(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return phone
}

interface Props {
  table: TableView
  /** Shared zones and boards that are drawn, in definition order. */
  items: ReadonlyMap<string, Block>
  status: ReactNode
  /** Null when the viewer has no seat. */
  me: { node: ReactNode; actionable: boolean } | null
  players: { node: ReactNode; actionable: boolean } | null
  log: ReactNode
  /** The action bar, form, notices, waiting text or game-over panel. Null when there is none. */
  actions: ReactNode
  /** A form or the game-over panel is showing: it flows with the page (right under `me`) instead of sticking to the bottom. */
  actionsFlow: boolean
}

export function TableLayout({ table, items, status, me, players, log, actions, actionsFlow }: Props) {
  const phone = usePhoneWidth()
  const small = new Set([...items].filter(([, b]) => b.small).map(([n]) => n))
  const builtIns = new Set<string>(['status', 'log'])
  if (me) builtIns.add('me')
  if (players) builtIns.add('players')
  if (actions) builtIns.add('actions')
  const promoted = new Set([...items].filter(([, b]) => b.promoted).map(([n]) => n))
  const resolved = resolveTable({ table, items: [...items.keys()], small, builtIns, promoted })
  // Wide screens: an action bar the designer did not place sticks to the bottom of the screen, as it does on a phone,
  // so the page being taller than the window never pushes it out of sight. A form or the result flows under `me` instead.
  const followsMe = !resolved.cells.some(c => c.name === 'actions')
  const docked = !phone && followsMe && !actionsFlow && !!actions
  const dockRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = dockRef.current
    const parent = el?.parentElement
    if (!docked || !el || !parent) return
    const apply = () => parent.style.setProperty('--dock-h', `${el.offsetHeight}px`)
    apply()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => { ro.disconnect(); parent.style.removeProperty('--dock-h') }
  }, [docked])

  // A hidden or counted thing that just became a choice may sit off-screen: bring it into view, once.
  const rootRef = useRef<HTMLDivElement>(null)
  const seen = useRef<Set<string>>(new Set())
  const signature = [...promoted].join('|')
  useEffect(() => {
    const fresh = [...promoted].filter(n => !seen.current.has(n))
    seen.current = new Set(promoted)
    if (fresh.length === 0) return
    const el = [...(rootRef.current?.querySelectorAll<HTMLElement>('[data-area]') ?? [])].find(e => e.dataset.area === fresh[0])
    if (!el) return
    const r = el.getBoundingClientRect()
    if (r.top >= 0 && r.bottom <= window.innerHeight) return
    const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
  }, [signature]) // eslint-disable-line react-hooks/exhaustive-deps

  const blockOf = (name: string): Block | null => {
    if (name === 'status') return { label: 'Status', node: status, actionable: false }
    if (name === 'log') return { label: 'Game log', node: log, actionable: false }
    if (name === 'players') return players ? { label: 'Players', node: players.node, actionable: players.actionable } : null
    if (name === 'me') return me ? { label: 'You', node: me.node, actionable: me.actionable } : null
    return items.get(name) ?? null
  }
  const outside = (members: string[]) => [...items.entries()].some(([n, b]) => b.actionable && !members.includes(n)) || !!me?.actionable || !!players?.actionable

  const render = (name: string, withActions: boolean): ReactNode => {
    const info = resolved.groupInfo.get(name)
    if (info) {
      const names = resolved.groups.get(name) ?? []
      const members = names.flatMap(n => { const b = items.get(n); return b ? [{ name: n, block: b }] : [] })
      return <GroupBlock label={info.label} members={members} tabs={info.tabs} othersActionable={outside(names)} />
    }
    if (name === 'me' && withActions && actions) return <div className={styles.stack}>{me?.node}{actions}</div>
    return blockOf(name)?.node ?? null
  }

  if (phone) {
    const listed = resolved.phone.includes('actions')
    const order = [...resolved.phone]
    if (!listed && actions) {
      // Not placed by the designer: a sticky bar at the bottom, or flowing under `me` while a form or the result is open.
      const at = actionsFlow ? order.indexOf('me') + 1 : order.length
      order.splice(at, 0, 'actions')
    }
    return (
      <div className={styles.phone} data-layout="phone" ref={rootRef}>
        {order.map(name => name === 'actions'
          ? <div key={name} className={`${styles.actionsSlot} ${!listed && !actionsFlow ? styles.sticky : ''}`}>{actions}</div>
          : <div key={name} className={styles.phoneBlock} data-area={name}>{render(name, false)}</div>)}
      </div>
    )
  }

  return (
    <>
    <div className={styles.grid} data-layout="grid" ref={rootRef}>
      {(packColumns(resolved.cells) ?? stackColumns(resolved.cells)).map(c => {
        const pos: CSSProperties = { gridColumn: `${c.col} / span ${c.w}`, gridRow: `${c.row} / span ${c.h}` }
        const one = (name: string) => (
          <div key={name} className={`${styles.member} ${name === 'status' ? styles.cellStatus : name === 'players' ? styles.cellPlayers : name === 'me' ? styles.cellMe : ''}`} data-area={name}>
            {render(name, followsMe && !docked)}
          </div>
        )
        // Areas side by side in one line share the column's width on a grid of their own.
        const line = (l: { name: string; col: number; w: number }[]) => l.length === 1 && l[0].w === c.w
          ? one(l[0].name)
          : <div key={l.map(m => m.name).join('|')} className={styles.line} style={{ gridTemplateColumns: `repeat(${c.w}, minmax(0, 1fr))` }}>
            {l.map(m => <div key={m.name} className={styles.lineItem} style={{ gridColumn: `${m.col - c.col + 1} / span ${m.w}` }}>{one(m.name)}</div>)}
          </div>
        return <div key={c.lines.flat().map(m => m.name).join('|')} className={styles.cell} style={pos} data-stack={c.lines.length > 1 ? 'true' : undefined}>{c.lines.map(line)}</div>
      })}
    </div>
    {docked && <div className={styles.dock} ref={dockRef}>{actions}</div>}
    </>
  )
}
